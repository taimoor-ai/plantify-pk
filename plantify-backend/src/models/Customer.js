import mongoose from 'mongoose';
import { normalizePhone, PHONE_REGEX } from '../utils/phone.js';

export const CUSTOMER_TYPES = ['walk_in', 'registered', 'corporate'];

// Bill/quotation jis ke naam banti hai. User (login account) se alag hai:
// walk-in customer ka koi online account nahi hota, magar bill phir bhi banta hai.
const customerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    phone: {
      type: String,
      trim: true,
      set: normalizePhone,
      match: [PHONE_REGEX, 'Invalid phone number'],
    },
    email: { type: String, trim: true, lowercase: true },
    address: { type: String, trim: true, maxlength: 300 },
    city: { type: String, trim: true, maxlength: 80 },
    companyName: { type: String, trim: true, maxlength: 120 }, // corporate rental module ke liye
    type: { type: String, enum: CUSTOMER_TYPES, default: 'walk_in', index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // website/app account ho to link
    notes: { type: String, trim: true, maxlength: 1000 },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

// Phone unique hai (counter par jaldi dhoondne ke liye), magar optional: bina phone wale
// customers index mein nahi aate.
customerSchema.index(
  { phone: 1 },
  { unique: true, partialFilterExpression: { phone: { $type: 'string' } } }
);
customerSchema.index({ name: 1 });
customerSchema.index({ user: 1 }, { sparse: true });

export default mongoose.model('Customer', customerSchema);
