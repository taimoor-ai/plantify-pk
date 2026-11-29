import mongoose from 'mongoose';
import { normalizePhone, PHONE_REGEX } from '../utils/phone.js';

// A company/person we buy from (seed company, pot maker, fertilizer dealer ...).
// Running account: balance = openingBalance + purchases - payments  (positive = we owe the supplier).
const supplierSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true }, // SUP-0001
    name: { type: String, required: true, trim: true, maxlength: 120 },
    contactPerson: { type: String, trim: true, maxlength: 100 },
    phone: { type: String, trim: true, set: normalizePhone, match: [PHONE_REGEX, 'Invalid phone number'] },
    email: { type: String, trim: true, lowercase: true, maxlength: 120 },
    address: { type: String, trim: true, maxlength: 300 },
    city: { type: String, trim: true, maxlength: 80 },
    category: { type: String, trim: true, maxlength: 60 }, // seeds, pots, fertilizer, plants ...
    openingBalance: { type: Number, default: 0 }, // what we already owed (negative: they owe us) when the ledger was started
    notes: { type: String, trim: true, maxlength: 1000 },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

supplierSchema.index({ name: 1 });

export default mongoose.model('Supplier', supplierSchema);
