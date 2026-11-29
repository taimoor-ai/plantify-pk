import Counter from '../models/Counter.js';

export const PREFIX = { bill: 'PL', quotation: 'QT' };

// Saal Pakistan ke waqt se (raat 12 baje ke baad naya saal UTC se pehle na ho)
export function currentYear(date = new Date()) {
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Karachi', year: 'numeric' }).format(date);
}

export function formatNumber(prefix, year, seq) {
  return `${prefix}-${year}-${String(seq).padStart(4, '0')}`;
}

// PL-2026-0001, PL-2026-0002 ... (bill)   |   QT-2026-0001 ... (quotation)
// Har type aur saal ka alag counter. $inc atomic hai, isliye duplicate number nahi banta.
export async function nextBillNumber(type) {
  const prefix = PREFIX[type];
  const year = currentYear();
  const counter = await Counter.findOneAndUpdate(
    { _id: `${prefix}-${year}` },
    { $inc: { seq: 1 } },
    { upsert: true, new: true }
  );
  return formatNumber(prefix, year, counter.seq);
}

// Generic yearly number for any prefix: ORD-2026-0001, PUR-2026-0001 ... (atomic counter per prefix and year)
export async function nextNumber(prefix) {
  const year = currentYear();
  const counter = await Counter.findOneAndUpdate({ _id: `${prefix}-${year}` }, { $inc: { seq: 1 } }, { upsert: true, new: true });
  return formatNumber(prefix, year, counter.seq);
}
