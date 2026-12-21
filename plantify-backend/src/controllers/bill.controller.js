import Bill from '../models/Bill.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { getPagination, pageMeta } from '../utils/pagination.js';
import { nextBillNumber } from '../services/numbering.js';
import { buildItems, computeTotals, assertCustomerUsable, stockWarnings } from '../services/billing.js';
import { confirmBill, addPayment, convertQuotation, cancelBill as cancelBillFlow } from '../services/billFlow.js';
import { generateShareCode } from '../utils/passportCode.js';
import { passportSummary, ensureShareCode, billShareSummary } from '../services/passports.js';

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const customerFields = 'name phone city companyName';

// Stock warnings sirf draft ke liye maani rakhti hain
const draftWarnings = async (bill) => (bill.status === 'draft' ? stockWarnings(bill.items) : []);

export const createBill = asyncHandler(async (req, res) => {
  console.log('createBill', req.body);
  const { type = 'bill', customer, items, discount, deliveryCharge = 0, notes, validUntil } = req.body;

  if (customer) await assertCustomerUsable(customer);

  const lines = await buildItems(items);
  const totals = computeTotals(lines, discount, deliveryCharge);
  const number = await nextBillNumber(type); // atomic: duplicate number nahi banta

  const bill = await Bill.create({
    number,
    type,
    shareCode: generateShareCode(),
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

// Sirf draft edit hoti hai. Update conditional hai (status abhi bhi draft ho), isliye agar isi
// dauran koi bill confirm kar de to edit reject ho jati hai; confirmed bill ke items kabhi nahi badalte.
export const updateBill = asyncHandler(async (req, res) => {
  const bill = await Bill.findById(req.params.id);
  if (!bill) throw ApiError.notFound('Bill not found');
  if (bill.status !== 'draft') throw ApiError.conflict(`Only draft bills can be edited (this one is ${bill.status})`);

  const { customer, items, discount, deliveryCharge, notes, validUntil } = req.body;
  if (customer) await assertCustomerUsable(customer);

  // items na aayen to purani lines rahengi; aayen to naye sire se (current price ke snapshot ke saath)
  const lines = items ? await buildItems(items) : bill.items.map((i) => i.toObject());
  const newDiscount = discount ?? bill.discount.toObject();
  const newDelivery = deliveryCharge ?? bill.deliveryCharge;
  const totals = computeTotals(lines, newDiscount, newDelivery);

  const set = { items: lines, itemCount: lines.length, discount: newDiscount, deliveryCharge: newDelivery, ...totals };
  const update = { $set: set };
  if (notes !== undefined) set.notes = notes;
  if (validUntil !== undefined && bill.type === 'quotation') set.validUntil = validUntil;
  if (customer !== undefined) {
    if (customer) set.customer = customer;
    else update.$unset = { customer: 1 }; // null => customer hata do
  }

  const updated = await Bill.findOneAndUpdate({ _id: bill._id, status: 'draft' }, update, {
    new: true,
    runValidators: true,
  });
  if (!updated) throw ApiError.conflict('This bill was just changed by someone else (maybe confirmed). Please reload.');

  res.json({ success: true, data: updated, warnings: await stockWarnings(lines) });
});

// Draft -> confirmed, stock minus, optional pehli payment
export const confirm = asyncHandler(async (req, res) => {
  const { bill, stock, paymentError, passports, passportError } = await confirmBill(req.params.id, req.user, req.body.payment);
  bill.shareCode = await ensureShareCode(bill);
  res.json({
    success: true,
    data: bill,
    stock,
    share: billShareSummary(bill), // the ONE QR to print on the bill (open it with GET /bills/:id/qr)
    passports: passports.map(passportSummary), // individual Plant IDs (optional plant tags)
    ...(paymentError ? { paymentError } : {}),
    ...(passportError ? { passportError } : {}),
  });
});

export const addBillPayment = asyncHandler(async (req, res) => {
  const bill = await addPayment(req.params.id, req.body, req.user);
  res.status(201).json({ success: true, data: bill });
});

export const convert = asyncHandler(async (req, res) => {
  const { bill, quotation, lines } = await convertQuotation(req.params.id, req.user);
  res.status(201).json({
    success: true,
    data: bill,
    quotation: { _id: quotation._id, number: quotation.number, status: quotation.status },
    warnings: await stockWarnings(lines),
  });
});

export const cancel = asyncHandler(async (req, res) => {
  const bill = await cancelBillFlow(req.params.id, req.body.reason, req.user);
  res.json({ success: true, message: 'Bill cancelled', data: bill });
});
