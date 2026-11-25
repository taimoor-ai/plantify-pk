import QRCode from 'qrcode';
import env from '../config/env.js';
import Passport from '../models/Passport.js';
import { generatePassportCode } from '../utils/passportCode.js';

// QR is link ko encode karta hai (website/app ka public page)
export function passportUrl(code) {
  const base = env.PUBLIC_PASSPORT_URL;
  return base.endsWith('/') ? `${base}${code}` : `${base}/${code}`;
}

export const qrDataUrl = (code) => QRCode.toDataURL(passportUrl(code), { margin: 1, width: 300, errorCorrectionLevel: 'M' });
export const qrPngBuffer = (code) => QRCode.toBuffer(passportUrl(code), { margin: 1, width: 600, errorCorrectionLevel: 'M' });

// Bill/print ke liye chhota khulasa (andar ki koi cheez nahi)
export const passportSummary = (p) => ({
  code: p.code,
  url: passportUrl(p.code),
  plantName: p.plantName,
  quantity: p.quantity,
  status: p.status,
});

// Ek (bill, line, unit) ke liye pasport. Dobara chalane par naya nahi banta (idempotent).
async function ensurePassport(data) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      return { passport: await Passport.create({ ...data, code: generatePassportCode() }), created: true };
    } catch (err) {
      if (err?.code !== 11000) throw err;
      if (err.keyPattern?.code) continue; // code ka takrao (nihayat nadir): naya code
      const existing = await Passport.findOne({ bill: data.bill, itemId: data.itemId, unitIndex: data.unitIndex });
      if (existing) return { passport: existing, created: false };
      throw err;
    }
  }
  throw new Error('Could not generate a unique Plant ID, please retry');
}

/**
 * Confirm (ya paid) bill ki plant lines ke pasport banata hai.
 *  - catalog plant aur catalog-se-bahar plant (other_plant): dono ka pasport; custom (pot/khaad) ka nahi.
 *  - quantity <= PASSPORT_INDIVIDUAL_MAX: har plant ka apna pasport (apna QR).
 *    Us se zyada: poori line ka ek batch pasport (quantity ke saath).
 *  - Stock ghata ya nahi, isse pasport par farq nahi parhta: sale hui hai to track hoti hai.
 * Dobara chalana safe hai: sirf wahi banta hai jo pehle se na ho.
 */
export async function issuePassportsForBill(bill) {
  const soldAt = bill.confirmedAt || new Date();
  const created = [];

  for (const item of bill.items) {
    if (item.kind !== 'plant' && item.kind !== 'other_plant') continue;

    const individual = item.quantity <= env.PASSPORT_INDIVIDUAL_MAX;
    const units = individual ? item.quantity : 1;

    for (let unitIndex = 1; unitIndex <= units; unitIndex += 1) {
      const { passport, created: isNew } = await ensurePassport({
        bill: bill._id,
        billNumber: bill.number,
        itemId: item._id,
        unitIndex,
        kind: item.kind,
        plant: item.kind === 'plant' ? item.plant : undefined,
        plantName: item.name,
        quantity: individual ? 1 : item.quantity,
        customer: bill.customer || undefined,
        soldAt,
        history: [{ type: 'sale', at: soldAt, title: 'Sold by Plantify' }],
      });
      if (isNew) created.push(passport);
    }
  }

  const all = await Passport.find({ bill: bill._id }).sort({ createdAt: 1 });
  return { all, created: created.length };
}

// Bill cancel hui to uske pasport void (public page par "void" dikhega, details nahi)
export async function voidPassportsForBill(billId) {
  await Passport.updateMany({ bill: billId, status: 'active' }, { $set: { status: 'void', voidedAt: new Date() } });
}
