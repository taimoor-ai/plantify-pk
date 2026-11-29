import Supplier from '../models/Supplier.js';
import Purchase from '../models/Purchase.js';
import SupplierPayment from '../models/SupplierPayment.js';
import Plant from '../models/Plant.js';
import Section from '../models/Section.js';
import Inventory from '../models/Inventory.js';
import Counter from '../models/Counter.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { getPagination, pageMeta } from '../utils/pagination.js';
import { todayKey } from '../utils/dates.js';
import { round2 } from '../services/billing.js';
import { nextNumber } from '../services/numbering.js';

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// shortcut: balance is summed in JS from all rows of one supplier (fine for a nursery's volume);
// move to an aggregation when a single supplier has tens of thousands of entries.
async function ledger(supplier) {
  const [purchases, payments] = await Promise.all([
    Purchase.find({ supplier: supplier._id, status: 'received' }).select('number date total deducted deductions createdAt invoiceNumber').lean(),
    SupplierPayment.find({ supplier: supplier._id, status: 'active' }).select('date amount method reference note createdAt').lean(),
  ]);
  const purchased = round2(purchases.reduce((n, p) => n + p.total, 0));
  const deducted = round2(purchases.reduce((n, p) => n + (p.deducted || 0), 0));
  const paid = round2(payments.reduce((n, p) => n + p.amount, 0));
  return { purchases, payments, purchased, deducted, paid, balance: round2(supplier.openingBalance + purchased - deducted - paid) };
}

// ---------------------------------------------------------------- suppliers

export const createSupplier = asyncHandler(async (req, res) => {
  const c = await Counter.findOneAndUpdate({ _id: 'SUP' }, { $inc: { seq: 1 } }, { upsert: true, new: true });
  const supplier = await Supplier.create({ ...req.body, code: `SUP-${String(c.seq).padStart(4, '0')}` });
  res.status(201).json({ success: true, data: supplier });
});

export const listSuppliers = asyncHandler(async (req, res) => {
  const pg = getPagination(req.query);
  const { q, includeInactive } = req.query;
  const filter = includeInactive === 'true' ? {} : { isActive: true };
  if (q) {
    const t = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: t }, { code: t }, { phone: t }, { category: t }];
  }
  const [items, total] = await Promise.all([
    Supplier.find(filter).sort({ name: 1 }).skip(pg.skip).limit(pg.limit),
    Supplier.countDocuments(filter),
  ]);
  const data = await Promise.all(items.map(async (s) => ({ ...s.toObject(), balance: (await ledger(s)).balance })));
  res.json({ success: true, data, meta: pageMeta(pg, total) });
});

export const getSupplier = asyncHandler(async (req, res) => {
  const supplier = await Supplier.findById(req.params.id);
  if (!supplier) throw ApiError.notFound('Supplier not found');
  const { purchased, deducted, paid, balance } = await ledger(supplier);
  res.json({ success: true, data: supplier, account: { openingBalance: supplier.openingBalance, purchased, deducted, paid, balance } });
});

export const updateSupplier = asyncHandler(async (req, res) => {
  const s = await Supplier.findByIdAndUpdate(req.params.id, { $set: req.body }, { new: true, runValidators: true });
  if (!s) throw ApiError.notFound('Supplier not found');
  res.json({ success: true, data: s });
});

export const deactivateSupplier = asyncHandler(async (req, res) => {
  const s = await Supplier.findByIdAndUpdate(req.params.id, { $set: { isActive: false } }, { new: true });
  if (!s) throw ApiError.notFound('Supplier not found');
  const { balance } = await ledger(s);
  res.json({
    success: true,
    message: 'Supplier deactivated (ledger kept)',
    data: s,
    ...(balance !== 0 ? { warnings: [{ code: 'open_balance', message: `Account balance is ${balance}`, balance }] } : {}),
  });
});

// Running account: ?from=2026-01-01&to=2026-03-31. Rows carry a running balance (positive = we owe them).
export const statement = asyncHandler(async (req, res) => {
  const supplier = await Supplier.findById(req.params.id);
  if (!supplier) throw ApiError.notFound('Supplier not found');
  const { from, to } = req.query;
  const { purchases, payments, balance } = await ledger(supplier);

  const all = [
    ...purchases.map((p) => ({ date: p.date, at: p.createdAt, type: 'purchase', ref: p.number, detail: p.invoiceNumber, owed: p.total, paid: 0 })),
    ...purchases.flatMap((p) => (p.deductions || []).map((d) => ({ date: d.date, at: p.createdAt, type: 'deduction', ref: p.invoiceNumber || p.number, detail: d.description, owed: 0, paid: d.amount }))),
    ...payments.map((p) => ({ date: p.date, at: p.createdAt, type: 'payment', ref: p.reference, detail: p.note || p.method, owed: 0, paid: p.amount })),
  ].sort((a, b) => (a.date === b.date ? new Date(a.at) - new Date(b.at) : a.date < b.date ? -1 : 1));

  let run = supplier.openingBalance;
  const rows = [];
  let opening = supplier.openingBalance;
  for (const r of all) {
    run = round2(run + r.owed - r.paid);
    if (from && r.date < from) { opening = run; continue; }
    if (to && r.date > to) continue;
    rows.push({ date: r.date, type: r.type, ref: r.ref, detail: r.detail, purchased: r.owed || undefined, paid: r.paid || undefined, balance: run });
  }
  res.json({
    success: true,
    data: { supplier: { _id: supplier._id, code: supplier.code, name: supplier.name }, openingBalance: round2(opening), rows, closingBalance: rows.length ? rows.at(-1).balance : round2(opening), currentBalance: balance },
  });
});

// ---------------------------------------------------------------- purchases

async function addStock(line) {
  await Inventory.updateOne({ plant: line.plant, section: line.section }, { $inc: { quantity: line.quantity } }, { upsert: true });
}
// Takes the stock back out only if it is still there (conditional, never below zero)
async function removeStock(line) {
  return Inventory.findOneAndUpdate({ plant: line.plant, section: line.section, quantity: { $gte: line.quantity } }, { $inc: { quantity: -line.quantity } });
}

export const createPurchase = asyncHandler(async (req, res) => {
  const { supplier: supplierId, date = todayKey(), invoiceNumber, items = [], discount = 0, notes, total: slipTotal } = req.body;
  const supplier = await Supplier.findById(supplierId).select('isActive');
  if (!supplier || !supplier.isActive) throw ApiError.badRequest('Supplier does not exist or is inactive');

  if (invoiceNumber && (await Purchase.exists({ supplier: supplier._id, invoiceNumber, status: 'received' }))) {
    throw ApiError.conflict(`Invoice ${invoiceNumber} of this supplier is already entered`);
  }

  const plantIds = [...new Set(items.filter((i) => i.plant).map((i) => i.plant))];
  const sectionIds = [...new Set(items.filter((i) => i.section).map((i) => i.section))];
  const [plants, sections] = await Promise.all([
    Plant.find({ _id: { $in: plantIds } }).select('name').lean(),
    Section.find({ _id: { $in: sectionIds } }).select('_id').lean(),
  ]);
  if (plants.length !== plantIds.length) throw ApiError.badRequest('One or more plants do not exist');
  if (sections.length !== sectionIds.length) throw ApiError.badRequest('One or more sections do not exist');
  const plantName = new Map(plants.map((p) => [String(p._id), p.name]));

  const lines = items.map((i) => ({
    plant: i.plant,
    name: i.name || plantName.get(i.plant),
    quantity: i.quantity,
    unitCost: i.unitCost,
    lineTotal: round2(i.quantity * i.unitCost),
    section: i.section,
    stockAdded: false,
  }));
  // No items: the slip is recorded by its total alone. With items: the total is computed from them and the printed total is only compared.
  const subtotal = lines.length ? round2(lines.reduce((n, l) => n + l.lineTotal, 0)) : slipTotal;
  if (discount > subtotal) throw ApiError.badRequest('Discount cannot be more than the subtotal');

  const purchase = await Purchase.create({
    number: await nextNumber('PUR'), supplier: supplier._id, date, invoiceNumber, items: lines,
    subtotal, discount, total: round2(subtotal - discount), notes, createdBy: req.user._id,
    ...(lines.length && slipTotal !== undefined ? { slipTotal } : {}),
  });

  // Stock-in for catalog plants that have a section (and are not switched off with addToStock: false)
  const added = [];
  try {
    for (let i = 0; i < purchase.items.length; i += 1) {
      const line = purchase.items[i];
      if (line.plant && line.section && items[i].addToStock !== false) {
        await addStock(line);
        line.stockAdded = true;
        added.push(line);
      }
    }
    await purchase.save();
  } catch (err) {
    for (const l of added.reverse()) await removeStock(l).catch(() => {});
    await Purchase.deleteOne({ _id: purchase._id });
    throw err;
  }
  const diff = purchase.slipTotal === undefined ? 0 : round2(purchase.slipTotal - purchase.total);
  res.status(201).json({
    success: true,
    data: purchase,
    ...(diff ? { warnings: [{ code: 'total_mismatch', message: `The slip says ${purchase.slipTotal} but the items add up to ${purchase.total} (difference ${diff}). A page may be missing.`, difference: diff }] } : {}),
  });
});

export const listPurchases = asyncHandler(async (req, res) => {
  const pg = getPagination(req.query);
  const { supplier, status, from, to } = req.query;
  const filter = {};
  if (supplier) filter.supplier = supplier;
  if (status) filter.status = status;
  if (from || to) filter.date = { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) };
  const [items, total] = await Promise.all([
    Purchase.find(filter).select('-items').populate('supplier', 'name code').sort({ date: -1, createdAt: -1 }).skip(pg.skip).limit(pg.limit),
    Purchase.countDocuments(filter),
  ]);
  res.json({ success: true, data: items, meta: pageMeta(pg, total) });
});

export const getPurchase = asyncHandler(async (req, res) => {
  const p = await Purchase.findById(req.params.id).populate('supplier', 'name code phone');
  if (!p) throw ApiError.notFound('Purchase not found');
  const payments = await SupplierPayment.find({ purchase: p._id, status: 'active' }).select('amount date method reference note').lean();
  const paid = round2(payments.reduce((n, x) => n + x.amount, 0));
  res.json({ success: true, data: p, payments, paid, remaining: round2(p.net - paid) });
});

// Cancel: the received stock must still be in the inventory, otherwise nothing changes (409).
export const cancelPurchase = asyncHandler(async (req, res) => {
  const p = await Purchase.findOneAndUpdate(
    { _id: req.params.id, status: 'received' },
    { $set: { status: 'cancelled', cancelledAt: new Date(), cancelReason: req.body.reason } },
    { new: true }
  );
  if (!p) {
    const existing = await Purchase.findById(req.params.id).select('status');
    if (!existing) throw ApiError.notFound('Purchase not found');
    throw ApiError.conflict('This purchase is already cancelled');
  }

  const removed = [];
  for (const line of p.items.filter((l) => l.stockAdded)) {
    if (await removeStock(line)) removed.push(line);
    else {
      for (const l of removed.reverse()) await addStock(l).catch(() => {});
      await Purchase.updateOne({ _id: p._id }, { $set: { status: 'received' }, $unset: { cancelledAt: 1, cancelReason: 1 } });
      throw ApiError.conflict(`Cannot cancel: "${line.name}" stock from this purchase is no longer in the inventory (already sold or moved)`);
    }
  }
  res.json({ success: true, message: 'Purchase cancelled', data: p });
});

// Take an amount off the slip total (it stops being owed). Never more than what is still on the slip.
export const addDeduction = asyncHandler(async (req, res) => {
  const { amount, date = todayKey(), description } = req.body;
  const p = await Purchase.findOneAndUpdate(
    { _id: req.params.id, status: 'received', $expr: { $lte: [{ $add: ['$deducted', amount] }, { $add: ['$total', 0.001] }] } },
    { $push: { deductions: { amount, date, description, by: req.user._id } }, $inc: { deducted: amount } },
    { new: true }
  );
  if (!p) {
    const cur = await Purchase.findById(req.params.id).select('status');
    if (!cur) throw ApiError.notFound('Purchase not found');
    throw ApiError.conflict(cur.status === 'received' ? 'Deduction is more than what is left on this slip' : 'This purchase is cancelled');
  }
  res.status(201).json({ success: true, data: p });
});

// Remove a deduction by mistake: the amount goes back onto the slip total.
export const removeDeduction = asyncHandler(async (req, res) => {
  const cur = await Purchase.findOne({ _id: req.params.id, status: 'received' }).select('deductions');
  const d = cur?.deductions.find((x) => String(x._id) === req.params.deductionId);
  if (!d) throw ApiError.notFound('Deduction not found');
  const p = await Purchase.findOneAndUpdate(
    { _id: req.params.id, status: 'received', 'deductions._id': req.params.deductionId },
    { $pull: { deductions: { _id: req.params.deductionId } }, $inc: { deducted: -d.amount } },
    { new: true }
  );
  if (!p) throw ApiError.notFound('Deduction not found'); // someone removed it first: nothing is subtracted twice
  res.json({ success: true, data: p });
});

// ---------------------------------------------------------------- payments to suppliers

export const createPayment = asyncHandler(async (req, res) => {
  const { supplier: supplierId, purchase, amount, date = todayKey(), method, reference, note } = req.body;
  const supplier = await Supplier.findById(supplierId);
  if (!supplier) throw ApiError.badRequest('Supplier does not exist');
  if (purchase && !(await Purchase.exists({ _id: purchase, supplier: supplier._id, status: 'received' }))) {
    throw ApiError.badRequest('That slip does not belong to this supplier or is cancelled');
  }
  const before = (await ledger(supplier)).balance;

  const payment = await SupplierPayment.create({ supplier: supplier._id, purchase, amount, date, method, reference, note, createdBy: req.user._id });
  const balance = round2(before - amount);
  res.status(201).json({
    success: true,
    data: payment,
    balance,
    ...(balance < 0 ? { warnings: [{ code: 'overpaid', message: `This payment is more than what we owed; the supplier now holds ${-balance} of our advance.` }] } : {}),
  });
});

export const listPayments = asyncHandler(async (req, res) => {
  const pg = getPagination(req.query);
  const { supplier, status, from, to } = req.query;
  const filter = {};
  if (supplier) filter.supplier = supplier;
  if (status) filter.status = status;
  if (from || to) filter.date = { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) };
  const [items, total] = await Promise.all([
    SupplierPayment.find(filter).populate('supplier', 'name code').sort({ date: -1, createdAt: -1 }).skip(pg.skip).limit(pg.limit),
    SupplierPayment.countDocuments(filter),
  ]);
  res.json({ success: true, data: items, meta: pageMeta(pg, total) });
});

export const cancelPayment = asyncHandler(async (req, res) => {
  const p = await SupplierPayment.findOneAndUpdate(
    { _id: req.params.id, status: 'active' },
    { $set: { status: 'cancelled', cancelledAt: new Date(), cancelReason: req.body.reason } },
    { new: true }
  );
  if (!p) {
    if (!(await SupplierPayment.exists({ _id: req.params.id }))) throw ApiError.notFound('Payment not found');
    throw ApiError.conflict('This payment is already cancelled');
  }
  res.json({ success: true, message: 'Payment cancelled', data: p });
});
