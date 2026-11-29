import Order from '../models/Order.js';
import Plant from '../models/Plant.js';
import Bill from '../models/Bill.js';
import Branch from '../models/Branch.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { getPagination, pageMeta } from '../utils/pagination.js';
import { nextNumber } from '../services/numbering.js';
import { buildItems, stockWarnings, round2 } from '../services/billing.js';
import { billShareSummary } from '../services/passports.js';
import * as flow from '../services/orderFlow.js';

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const billFields = 'number status total paidAmount payments shareCode';

// What a customer may see: no internal ids of staff, bill details limited to totals and the bill QR link
function customerView(order, bill) {
  const o = order.toObject ? order.toObject({ virtuals: true }) : order;
  return {
    ...o,
    history: (o.history || []).map((h) => ({ status: h.status, at: h.at, note: h.note })),
    bill: bill ? { number: bill.number, status: bill.status, total: bill.total, paidAmount: bill.paidAmount, balance: round2(bill.total - bill.paidAmount) } : undefined,
    share: bill?.shareCode ? billShareSummary(bill) : undefined, // opens the Plant Passports of the bought plants
    cancelReason: o.status === 'cancelled' || o.status === 'returned' ? o.cancelReason : undefined,
  };
}

// ---------------------------------------------------------------- customer

export const placeOrder = asyncHandler(async (req, res) => {
  const { items, fulfilment = 'delivery', name, phone, address, branch, paymentMethod = 'cod', notes } = req.body;

  if (fulfilment === 'delivery' && !(address?.line && address?.city)) throw ApiError.badRequest('A delivery order needs address.line and address.city');
  if (fulfilment === 'pickup' && !branch) throw ApiError.badRequest('A pickup order needs a branch');
  if (branch && !(await Branch.exists({ _id: branch, isActive: true }))) throw ApiError.badRequest('Branch does not exist');

  // Online customers can only order what is sellable and in stock (unlike counter bills)
  const ids = [...new Set(items.map((i) => i.plant))];
  const plants = await Plant.find({ _id: { $in: ids }, isActive: true, isSellable: true }).select('_id').lean();
  if (plants.length !== ids.length) throw ApiError.badRequest('One or more plants are not available for sale');

  const lines = await buildItems(items.map((i) => ({ plant: i.plant, quantity: i.quantity })));
  const warnings = await stockWarnings(lines);
  if (warnings.length) throw ApiError.badRequest('Not enough stock for: ' + warnings.map((w) => w.name).join(', '), warnings);

  const subtotal = round2(lines.reduce((n, l) => n + l.lineTotal, 0));
  const order = await Order.create({
    number: await nextNumber('ORD'),
    user: req.user._id,
    customerName: name || req.user.name,
    phone: phone || req.user.phone,
    email: req.user.email,
    fulfilment,
    address: fulfilment === 'delivery' ? address : undefined,
    branch,
    items: lines.map((l) => ({ plant: l.plant, name: l.name, unitPrice: l.unitPrice, quantity: l.quantity, lineTotal: l.lineTotal })),
    subtotal,
    total: subtotal,
    paymentMethod,
    notes,
    history: [{ status: 'placed', at: new Date(), by: req.user._id }],
  });
  res.status(201).json({ success: true, message: 'Order placed. We will confirm it shortly.', data: customerView(order) });
});

export const myOrders = asyncHandler(async (req, res) => {
  const pg = getPagination(req.query);
  const filter = { user: req.user._id, ...(req.query.status ? { status: req.query.status } : {}) };
  const [items, total] = await Promise.all([
    Order.find(filter).select('-history').sort({ createdAt: -1 }).skip(pg.skip).limit(pg.limit),
    Order.countDocuments(filter),
  ]);
  res.json({ success: true, data: items, meta: pageMeta(pg, total) });
});

export const myOrder = asyncHandler(async (req, res) => {
  const order = await Order.findOne({ _id: req.params.id, user: req.user._id });
  if (!order) throw ApiError.notFound('Order not found'); // same answer for someone else's order
  const bill = order.bill ? await Bill.findById(order.bill).select(billFields) : null;
  res.json({ success: true, data: customerView(order, bill) });
});

// A customer can cancel until packing starts
export const cancelMine = asyncHandler(async (req, res) => {
  if (!(await Order.exists({ _id: req.params.id, user: req.user._id }))) throw ApiError.notFound('Order not found');
  const order = await flow.cancelOrder(req.params.id, req.user, req.body.reason || 'Cancelled by customer', { onlyCustomerStages: true });
  res.json({ success: true, message: 'Order cancelled', data: customerView(order) });
});

// ---------------------------------------------------------------- staff

export const listOrders = asyncHandler(async (req, res) => {
  const pg = getPagination(req.query);
  const { status, branch, q, from, to, fulfilment } = req.query;
  const filter = {};
  if (status) filter.status = status;
  if (branch) filter.branch = branch;
  if (fulfilment) filter.fulfilment = fulfilment;
  if (q) filter.$or = [{ number: new RegExp(escapeRegex(q.toUpperCase())) }, { phone: new RegExp(escapeRegex(q)) }, { customerName: new RegExp(escapeRegex(q), 'i') }];
  if (from || to) filter.createdAt = { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) };
  const [items, total] = await Promise.all([
    Order.find(filter).select('-history').populate('bill', 'number status total paidAmount').sort({ createdAt: -1 }).skip(pg.skip).limit(pg.limit),
    Order.countDocuments(filter),
  ]);
  res.json({ success: true, data: items, meta: pageMeta(pg, total) });
});

export const getOrder = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id).populate('bill', billFields).populate('branch', 'name code city').populate('delivery.carriage', 'number status');
  if (!order) throw ApiError.notFound('Order not found');
  res.json({ success: true, data: order });
});

export const confirm = asyncHandler(async (req, res) => {
  if (req.body.branch && !(await Branch.exists({ _id: req.body.branch, isActive: true }))) throw ApiError.badRequest('Branch does not exist');
  const { order, bill, warnings } = await flow.confirmOrder(req.params.id, req.user, req.body);
  res.json({ success: true, data: order, bill: { _id: bill._id, number: bill.number, total: bill.total, share: billShareSummary(bill) }, warnings });
});

const simple = (fn, message) => asyncHandler(async (req, res) => res.json({ success: true, message, data: await fn(req.params.id, req.user, req.body.reason) }));
export const pack = simple(flow.packOrder, 'Order packed');
export const cancel = simple((id, user, reason) => flow.cancelOrder(id, user, reason), 'Order cancelled');
export const returned = simple(flow.returnOrder, 'Order returned: stock restored and the bill cancelled');

export const dispatch = asyncHandler(async (req, res) => {
  res.json({ success: true, message: 'Order dispatched', data: await flow.dispatchOrder(req.params.id, req.user, req.body) });
});

export const deliver = asyncHandler(async (req, res) => {
  const { order, paymentError } = await flow.deliverOrder(req.params.id, req.user, req.body);
  res.json({ success: true, message: 'Order delivered', data: order, ...(paymentError ? { paymentError } : {}) });
});

export const pay = asyncHandler(async (req, res) => {
  const bill = await flow.payOrder(req.params.id, req.body, req.user);
  res.status(201).json({ success: true, data: { number: bill.number, status: bill.status, total: bill.total, paidAmount: bill.paidAmount, balance: bill.balance } });
});
