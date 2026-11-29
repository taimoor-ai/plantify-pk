import mongoose from 'mongoose';

// Newsletter / "new in stock" e-mail list. Double opt-in: only confirmed, active addresses are mailed.
const subscriberSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
    name: { type: String, trim: true, maxlength: 100 },
    confirmed: { type: Boolean, default: false },
    confirmedAt: { type: Date },
    isActive: { type: Boolean, default: true }, // false after unsubscribing
    unsubscribedAt: { type: Date },
  },
  { timestamps: true }
);

export default mongoose.model('Subscriber', subscriberSchema);
