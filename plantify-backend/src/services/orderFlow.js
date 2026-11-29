import Order from '../models/Order.js';
import Bill from '../models/Bill.js';
import Customer from '../models/Customer.js';
import ApiError from '../utils/ApiError.js';
import { normalizePhone } from '../utils/phone.js';
import { generateShareCode } from '../utils/passportCode.js';
import { buildItems, computeTotals, round2 } from './billing.js';
import { nextBillNumber } from './numbering.js';
import { confirmBill, addPayment, cancelBill } from './billFlow.js';

/** Moves an order from one of `from` statuses to `to` (atomic) and records who/when. */
export async function transition(id, from, to, user, { set = {}, note } = {}) {
  const order = await Order.findOneAndUpdate(
    { _id: id, status: { $in: from } },
    { $set: { status: to, ...set }, $push: { history: { status: to, at: new Date(), by: user?._id, note } } },
    { new: true }
  );
  if (order) return order;
  const existing = await Order.findById(id).select('status');
  if (!existing) throw ApiError.notFound('Order not found');
  throw ApiError.conflict(`An order that is ${existing.status} cannot be moved to ${to}`);
}

// The customer record that the bill is made out to (created from the order the first time)
async function customerFor(order) {
  const phone = normalizePhone(order.phone);
  const found = await Customer.findOne({ phone });
  if (found) return found;
  return Customer.create({
    name: order.customerName, phone, email: order.email, address: order.address?.line, city: order.address?.city,
    type: 'registered', user: order.user,
  });
}

/**
 * Staff confirms an order: a Bill is created (prices the customer saw) and confirmed, which deducts stock,
 * issues the Plant Passports and the bill QR. If anything fails the order goes back to "placed".
 * Lines whose stock could not be deducted are returned as `warnings` (the order is still confirmed: staff decide).
 */
export async function confirmOrder(id, user, { deliveryCharge = 0, branch } = {}) {
  const before = await Order.findById(id);
  if (!before) throw ApiError.notFound('Order not found');
  const claimed = await Order.findOneAndUpdate(
    { _id: id, status: 'placed' },
    { $set: { status: 'confirmed', deliveryCharge, total: round2(before.subtotal + deliveryCharge), ...(branch ? { branch } : {}) } },
    { new: true }
  );
  if (!claimed) throw ApiError.conflict(`An order that is ${before.status} cannot be confirmed`);

  let bill;
  try {
    const customer = await customerFor(claimed);
    const lines = await buildItems(claimed.items.map((i) => ({ plant: i.plant, quantity: i.quantity, unitPrice: i.unitPrice })));
    const totals = computeTotals(lines, undefined, deliveryCharge);
    bill = await Bill.create({
      number: await nextBillNumber('bill'), type: 'bill', shareCode: generateShareCode(), customer: customer._id,
      items: lines, itemCount: lines.length, discount: { type: 'amount', value: 0 }, deliveryCharge, ...totals,
      notes: `Online order ${claimed.number}`, createdBy: user._id,
    });
    const result = await confirmBill(bill._id, user);
    const order = await Order.findOneAndUpdate(
      { _id: id },
      { $set: { bill: bill._id }, $push: { history: { status: 'confirmed', at: new Date(), by: user._id } } },
      { new: true }
    );
    const warnings = result.stock
      .filter((s) => !s.deducted && s.reason !== 'not_tracked')
      .map((s) => ({ code: s.reason, item: s.name, message: `Stock was not deducted for "${s.name}" (${s.reason})`, available: s.available }));
    return { order, bill: result.bill, warnings };
  } catch (err) {
    if (bill) await Bill.updateOne({ _id: bill._id, status: 'draft' }, { $set: { status: 'cancelled', cancelReason: 'order confirmation failed' } }).catch(() => {});
    await Order.updateOne({ _id: id, status: 'confirmed', bill: { $exists: false } }, { $set: { status: 'placed' } }).catch(() => {});
    throw err;
  }
}

export const packOrder = (id, user) => transition(id, ['confirmed'], 'packed', user);

// Courier or own rider. (Own-vehicle trips are dispatched by the carriage: see carriage.controller)
export const dispatchOrder = (id, user, d) =>
  transition(id, ['packed'], 'dispatched', user, {
    set: {
      'delivery.method': d.method, 'delivery.courier': d.courier, 'delivery.trackingNumber': d.trackingNumber,
      'delivery.riderName': d.riderName, 'delivery.riderPhone': d.riderPhone, 'delivery.expectedAt': d.expectedAt,
      'delivery.dispatchedAt': new Date(),
    },
    note: d.method === 'courier' ? `Courier ${d.courier || ''} ${d.trackingNumber || ''}`.trim() : 'Rider',
  });

/**
 * Delivered (or collected, for pickup orders). Cash on delivery: the balance is recorded as a cash payment on the bill.
 */
export async function deliverOrder(id, user, { receivedBy, collectedAmount } = {}) {
  const current = await Order.findById(id).select('status fulfilment bill paymentMethod');
  if (!current) throw ApiError.notFound('Order not found');
  if (current.status === 'packed' && current.fulfilment !== 'pickup') throw ApiError.conflict('Dispatch the order first (only pickup orders go straight from packed to delivered)');

  const order = await transition(id, current.fulfilment === 'pickup' ? ['packed', 'dispatched'] : ['dispatched'], 'delivered', user, {
    set: { 'delivery.deliveredAt': new Date(), 'delivery.receivedBy': receivedBy },
  });

  let paymentError;
  if (order.paymentMethod === 'cod' && order.bill) {
    try {
      const bill = await Bill.findById(order.bill).select('total paidAmount status');
      const balance = round2(bill.total - bill.paidAmount);
      if (bill.status === 'confirmed' && balance > 0) {
        await addPayment(order.bill, { amount: Math.min(collectedAmount ?? balance, balance), method: 'cash', note: `COD ${order.number}` }, user);
      }
    } catch (err) {
      paymentError = err.message; // delivered is true; record the cash through POST /orders/:id/payments
    }
  }
  return { order, paymentError };
}

// Order status change + bill reversal. If the bill cannot be cancelled the order goes back to where it was,
// so an order is never "cancelled" while its bill still holds stock.
async function endOrder(id, from, to, user, reason) {
  const prev = (await Order.findById(id).select('status'))?.status;
  const order = await transition(id, from, to, user, { set: { cancelReason: reason }, note: reason });
  if (order.bill) {
    try {
      await cancelBill(order.bill, `Order ${order.number} ${to}`, user);
    } catch (err) {
      await Order.updateOne({ _id: id, status: to }, { $set: { status: prev }, $unset: { cancelReason: 1 }, $pull: { history: { status: to } } });
      throw err;
    }
  }
  return order;
}

// Cancel before dispatch: stock returns, passports void, refund noted on the bill.
export const cancelOrder = (id, user, reason, { onlyCustomerStages = false } = {}) =>
  endOrder(id, onlyCustomerStages ? ['placed', 'confirmed'] : ['placed', 'confirmed', 'packed'], 'cancelled', user, reason);

// After dispatch: failed delivery or customer return. Same bill reversal.
export const returnOrder = (id, user, reason) => endOrder(id, ['dispatched', 'delivered'], 'returned', user, reason);

// Online/prepaid payment received (bank transfer, Easypaisa ...) or cash recorded later
export async function payOrder(id, payment, user) {
  const order = await Order.findById(id).select('bill status number');
  if (!order) throw ApiError.notFound('Order not found');
  if (!order.bill) throw ApiError.conflict('Confirm the order first; payments are recorded on its bill');
  return addPayment(order.bill, payment, user);
}
