import Bill from '../models/Bill.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { getPagination, pageMeta } from '../utils/pagination.js';
import { nextBillNumber } from '../services/numbering.js';
import { buildItems, computeTotals, assertCustomerUsable, stockWarnings } from '../services/billing.js';

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const customerFields = 'name phone city companyName';

export const createBill = asyncHandler(async (req, res) => {
  const { type = 'bill', customer, items, discount, deliveryCharge = 0, notes, validUntil } = req.body;

  if (customer) await assertCustomerUsable(customer);

  const lines = await buildItems(items);
  const totals = computeTotals(lines, discount, deliveryCharge);
  const number = await nextBillNumber(type); // atomic: duplicate number nahi banta

  const bill = await Bill.create({
    number,
    type,
    customer: customer || undefined,
    items: lines,
    itemCount: lines.length,
    discount: discount ?? { type: 'amount', value: 0 },
    deliveryCharge,
    ...totals,
    notes,
    validUntil: type === 'quotation' ? validUntil : undefined,
    createdBy: req.user._id,
  });

  // Stock na ho to bill phir bhi banti hai; warnings sirf batati hain ke us line par stock nahi ghatega
  res.status(201).json({ success: true, data: bill, warnings: await stockWarnings(lines) });
});

export const listBills = asyncHandler(async (req, res) => {
  const pg = getPagination(req.query);
  const { type, status, customer, q, from, to } = req.query;

  const filter = {};
  if (type) filter.type = type;
  if (status) filter.status = status;
  if (customer) filter.customer = customer;
  if (q) filter.number = new RegExp(escapeRegex(q.toUpperCase())); // "0007" likhne se PL-2026-0007 mil jaye
  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = from;
    if (to) filter.createdAt.$lte = to;
  }

  const [items, total] = await Promise.all([
    Bill.find(filter)
      .select('-items') // list halki rakho; items detail mein
      .populate('customer', customerFields)
      .sort({ createdAt: -1 })
      .skip(pg.skip)
      .limit(pg.limit),
    Bill.countDocuments(filter),
  ]);

  res.json({ success: true, data: items, meta: pageMeta(pg, total) });
});

export const getBill = asyncHandler(async (req, res) => {
  const bill = await Bill.findById(req.params.id)
    .populate('customer', customerFields)
    .populate('createdBy', 'name');
  if (!bill) throw ApiError.notFound('Bill not found');
  res.json({ success: true, data: bill, warnings: await draftWarnings(bill) });
});

// Counter par bill number se seedha dhoondna: GET /api/bills/number/PL-2026-0007
export const getBillByNumber = asyncHandler(async (req, res) => {
  const bill = await Bill.findOne({ number: req.params.number.toUpperCase() })
    .populate('customer', customerFields)
    .populate('createdBy', 'name');
  if (!bill) throw ApiError.notFound('Bill not found');
  res.json({ success: true, data: bill, warnings: await draftWarnings(bill) });
});

// Stock warnings sirf draft ke liye maani rakhti hain
const draftWarnings = async (bill) => (bill.status === 'draft' ? stockWarnings(bill.items) : []);

// Sirf draft edit hoti hai. Confirm ke baad bill badalti nahi (cancel/return alag tareeqe se).
export const updateBill = asyncHandler(async (req, res) => {
  const bill = await Bill.findById(req.params.id);
  if (!bill) throw ApiError.notFound('Bill not found');
  if (bill.status !== 'draft') throw ApiError.conflict(`Only draft bills can be edited (this one is ${bill.status})`);

  const { customer, items, discount, deliveryCharge, notes, validUntil } = req.body;

  if (customer) await assertCustomerUsable(customer);
  if (customer !== undefined) bill.customer = customer || undefined; // null => customer hata do

  // items na aayen to purani lines rahengi; aayen to naye sire se (current price ke snapshot ke saath)
  const lines = items ? await buildItems(items) : bill.items.map((i) => i.toObject());
  const newDiscount = discount ?? bill.discount.toObject();
  const newDelivery = deliveryCharge ?? bill.deliveryCharge;
  const totals = computeTotals(lines, newDiscount, newDelivery);

  bill.set({
    items: lines,
    itemCount: lines.length,
    discount: newDiscount,
    deliveryCharge: newDelivery,
    ...totals,
  });
  if (notes !== undefined) bill.notes = notes;
  if (validUntil !== undefined && bill.type === 'quotation') bill.validUntil = validUntil;

  await bill.save();
  res.json({ success: true, data: bill, warnings: await stockWarnings(lines) });
});

// Bill delete nahi hoti (hisaab ka record), cancel hoti hai. Abhi sirf draft cancel hoti hai;
// confirmed bill ka cancel (stock wapas) Step 3 mein aayega.
export const cancelBill = asyncHandler(async (req, res) => {
  const bill = await Bill.findOneAndUpdate(
    { _id: req.params.id, status: 'draft' }, // atomic: sirf draft ko cancel karo
    { status: 'cancelled', cancelledAt: new Date(), cancelReason: req.body.reason },
    { new: true }
  );

  if (!bill) {
    const existing = await Bill.findById(req.params.id).select('status');
    if (!existing) throw ApiError.notFound('Bill not found');
    throw ApiError.conflict(`Only draft bills can be cancelled for now (this one is ${existing.status})`);
  }
  res.json({ success: true, message: 'Bill cancelled', data: bill });
});
