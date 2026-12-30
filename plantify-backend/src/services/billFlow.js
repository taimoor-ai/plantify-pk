import Bill from '../models/Bill.js';
import ApiError from '../utils/ApiError.js';
import { nextBillNumber } from './numbering.js';
import { computeTotals, round2 } from './billing.js';
import { deductStock, restoreStock, reapplyDeductions } from './stock.js';
import { generateShareCode } from '../utils/passportCode.js';
import { issuePassportsForBill, voidPassportsForBill } from './passports.js';

const EPS = 0.001;

/**
 * Bill confirm karna: draft -> confirmed, stock minus, (optional) pehli payment.
 *
 * Order: (1) bill ko atomically "claim" karo (draft -> confirmed) taake do log ek saath confirm
 * na kar sakein, (2) har plant line ka stock ghatao, (3) bill save. Beech mein koi DB error aaye
 * to jo stock ghata tha wapas aur bill dobara draft. (Transactions ke baghair ye compensation
 * tareeqa hai; Atlas par chahein to transactions baad mein laga sakte hain.)
 *
 * Stock sirf tab ghatta hai jab poori quantity maujood ho; warna us line par stock nahi ghatta
 * aur `stockNote` mein wajah likhi jati hai. Bill phir bhi confirm hoti hai.
 */
export async function confirmBill(id, user, payment) {
  const before = await Bill.findById(id);
  if (!before) throw ApiError.notFound('Bill not found');
  if (before.type !== 'bill') throw ApiError.conflict('A quotation cannot be confirmed; convert it to a bill first');
  if (before.status !== 'draft') throw ApiError.conflict(`Only draft bills can be confirmed (this one is ${before.status})`);
  if (payment && round2(payment.amount) - before.total > EPS) {
    throw ApiError.badRequest(`Payment (${payment.amount}) is more than the bill total (${before.total})`);
  }

  const bill = await Bill.findOneAndUpdate(
    { _id: id, type: 'bill', status: 'draft' },
    { $set: { status: 'confirmed', confirmedAt: new Date(), confirmedBy: user._id } },
    { new: true }
  );
  if (!bill) throw ApiError.conflict('This bill was just changed by someone else, please reload');

  const performed = [];
  const stock = [];

  try {
    for (let i = 0; i < bill.items.length; i += 1) {
      const item = bill.items[i];
      const entry = { item: i + 1, name: item.name };

      if (item.kind !== 'plant' || !item.affectsStock) {
        stock.push({ ...entry, deducted: false, reason: 'not_tracked' });
        continue;
      }

      const result = await deductStock({ plant: item.plant, section: item.section, quantity: item.quantity });
      if (result.ok) {
        item.stockDeducted = true;
        item.stockDeductions = result.deductions;
        performed.push({ plant: item.plant, deductions: result.deductions });
        stock.push({ ...entry, deducted: true, deductions: result.deductions });
      } else {
        item.stockDeducted = false;
        item.stockNote = result.reason;
        stock.push({ ...entry, deducted: false, reason: result.reason, available: result.available });
      }
    }
    await bill.save();
  } catch (err) {
    for (const p of performed.reverse()) await restoreStock(p.plant, p.deductions).catch(() => {});
    await Bill.updateOne({ _id: id }, { $set: { status: 'draft' }, $unset: { confirmedAt: 1, confirmedBy: 1 } });
    throw err;
  }

  let result = bill;
  let paymentError;
  if (payment) {
    try {
      result = await addPayment(id, payment, user);
    } catch (err) {
      paymentError = err.message; // bill confirm ho chuki hai; payment alag se dobara try ho sakti hai
    }
  }
  // Plant Passport (Plant ID + QR): har bechi gayi plant ka. Fail ho to confirm khatam nahi hoti;
  // staff POST /api/bills/:id/passports se dobara bana sakta hai (jo ban chuke wo nahi dohrate).
  let passports = [];
  let passportError;
  try {
    passports = (await issuePassportsForBill(result)).all;
  } catch (err) {
    passportError = err.message;
  }

  return { bill: result, stock, paymentError, passports, passportError };
}

/**
 * Payment lena. Overpay nahi ho sakta. Compare-and-swap: update tabhi lagti hai jab `paidAmount`
 * wohi ho jo humne parha tha, isliye do payments ek saath aayen to bhi hisaab ghalat nahi hota.
 * Poori raqam ada hote hi status `paid` ho jata hai.
 */
export async function addPayment(id, payment, user) {
  const amount = round2(payment.amount);
  if (!(amount > 0)) throw ApiError.badRequest('Payment amount must be greater than 0');

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const bill = await Bill.findById(id);
    if (!bill) throw ApiError.notFound('Bill not found');
    if (bill.status === 'paid') throw ApiError.conflict('This bill is already fully paid');
    if (bill.status !== 'confirmed') {
      throw ApiError.conflict(`Payments can only be taken on a confirmed bill (this one is ${bill.status})`);
    }

    const balance = round2(bill.total - bill.paidAmount);
    if (amount - balance > EPS) throw ApiError.badRequest(`Amount is more than the remaining balance (${balance})`);

    const paidAmount = round2(bill.paidAmount + amount);
    const full = round2(bill.total - paidAmount) <= 0;
    const now = new Date();

    const updated = await Bill.findOneAndUpdate(
      { _id: id, status: 'confirmed', paidAmount: bill.paidAmount },
      {
        $push: {
          payments: {
            amount,
            method: payment.method,
            reference: payment.reference,
            note: payment.note,
            receivedAt: now,
            receivedBy: user._id,
          },
        },
        $set: { paidAmount, ...(full ? { status: 'paid', paidAt: now } : {}) },
      },
      { new: true }
    );
    if (updated) return updated;
  }
  throw ApiError.conflict('This bill was just changed by someone else, please try again');
}

/**
 * Quotation -> bill. Quotation ki lines, rate aur discount jas ke tas jati hain (quoted price
 * customer se wada hai). Nayi bill `draft` mein banti hai taake confirm se pehle dekh li jaye.
 */
export async function convertQuotation(id, user) {
  const quotation = await Bill.findOneAndUpdate(
    { _id: id, type: 'quotation', status: 'draft' },
    { $set: { status: 'converted', convertedAt: new Date() } },
    { new: true }
  );

  if (!quotation) {
    const existing = await Bill.findById(id).select('type status');
    if (!existing) throw ApiError.notFound('Quotation not found');
    if (existing.type !== 'quotation') throw ApiError.conflict('Only a quotation can be converted to a bill');
    throw ApiError.conflict(`This quotation is already ${existing.status}`);
  }

  try {
    const lines = quotation.items.map((i) => ({
      kind: i.kind,
      plant: i.plant,
      section: i.section,
      affectsStock: i.affectsStock,
      name: i.name,
      listPrice: i.listPrice,
      unitPrice: i.unitPrice,
      quantity: i.quantity,
      lineTotal: i.lineTotal,
      taxRate: i.taxRate,
    }));
    const discount = quotation.discount.toObject();
    const totals = computeTotals(lines, discount, quotation.deliveryCharge);

    const bill = await Bill.create({
      number: await nextBillNumber('bill'),
      type: 'bill',
      shareCode: generateShareCode(),
      customer: quotation.customer,
      items: lines,
      itemCount: lines.length,
      discount,
      deliveryCharge: quotation.deliveryCharge,
      ...totals,
      notes: quotation.notes,
      fromQuotation: quotation._id,
      quotationNumber: quotation.number,
      createdBy: user._id,
    });

    await Bill.updateOne({ _id: quotation._id }, { $set: { convertedTo: bill._id } });
    return { bill, quotation, lines };
  } catch (err) {
    await Bill.updateOne({ _id: id }, { $set: { status: 'draft' }, $unset: { convertedAt: 1 } });
    throw err;
  }
}

/**
 * Cancel. Bill delete nahi hoti. Draft/quotation seedhi cancel. Confirmed/paid bill cancel hone par
 * stock wahi wapas jata hai jahan se ghata tha, aur agar paise aa chuke the to `refundDue` mein
 * wapas karne wali raqam likhi jati hai (payments ka record rehta hai).
 */
export async function cancelBill(id, reason, user) {
  const existing = await Bill.findById(id).select('status type');
  if (!existing) throw ApiError.notFound('Bill not found');

  const now = new Date();
  const base = {
    status: 'cancelled',
    cancelledAt: now,
    cancelledBy: user._id,
    ...(reason ? { cancelReason: reason } : {}),
  };

  if (existing.status === 'draft') {
    const draft = await Bill.findOneAndUpdate({ _id: id, status: 'draft' }, { $set: base }, { new: true });
    if (!draft) throw ApiError.conflict('This bill was just changed by someone else, please reload');
    return draft;
  }

  if (!['confirmed', 'paid'].includes(existing.status)) {
    throw ApiError.conflict(`A ${existing.status} ${existing.type} cannot be cancelled`);
  }

  const bill = await Bill.findOneAndUpdate({ _id: id, status: { $in: ['confirmed', 'paid'] } }, { $set: base }, { new: true });
  if (!bill) throw ApiError.conflict('This bill was just changed by someone else, please reload');

  const restored = [];
  try {
    for (const item of bill.items) {
      if (item.stockDeducted && item.stockDeductions?.length) {
        const deductions = item.stockDeductions.map((d) => ({ section: d.section, quantity: d.quantity }));
        await restoreStock(item.plant, deductions);
        restored.push({ plant: item.plant, deductions });
      }
    }
    bill.set({ stockRestoredAt: now, refundDue: bill.paidAmount > 0 ? bill.paidAmount : undefined });
    await bill.save();
  } catch (err) {
    for (const r of restored.reverse()) await reapplyDeductions(r.plant, r.deductions).catch(() => {});
    const previous = round2(bill.total - bill.paidAmount) <= 0 ? 'paid' : 'confirmed';
    await Bill.updateOne(
      { _id: id },
      { $set: { status: previous }, $unset: { cancelledAt: 1, cancelledBy: 1, cancelReason: 1 } }
    );
    throw err;
  }

  // Wapas hui plant ka pasport ab valid nahi (best effort: cancel ho chuki hai, isliye fail par bhi aage)
  try {
    await voidPassportsForBill(id);
  } catch (err) {
    console.error(`[passports] could not void passports of bill ${id}: ${err.message}`);
  }
  return bill;
}
