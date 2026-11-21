import mongoose from 'mongoose';

export const BILL_TYPES = ['bill', 'quotation'];
// Step 2 sirf draft/cancelled use karta hai. Baqi statuses Step 3 (confirm + payments) mein.
export const BILL_STATUSES = ['draft', 'confirmed', 'paid', 'cancelled', 'converted'];
export const DISCOUNT_TYPES = ['amount', 'percent'];

// Bill ki ek line. Naam/price ka *snapshot* rakhte hain taake baad mein plant ka rate
// ya naam badle to purani bill na badle.
const itemSchema = new mongoose.Schema({
  // plant       = catalog ki plant (stock record ho to confirm par stock ghatega)
  // other_plant = plant jo catalog mein nahi (naam khud likha): bill + records mein track hoti hai, stock nahi ghatta
  // custom      = plant nahi (pot, khaad, service ...): stock nahi, passport nahi
  kind: { type: String, enum: ['plant', 'other_plant', 'custom'], required: true },
  plant: { type: mongoose.Schema.Types.ObjectId, ref: 'Plant' }, // sirf kind=plant
  affectsStock: { type: Boolean, default: false }, // true => confirm par stock ghatane ki koshish (Step 3)
  section: { type: mongoose.Schema.Types.ObjectId, ref: 'Section' }, // stock kis section se (Step 3 mein zaroori)
  name: { type: String, required: true, trim: true, maxlength: 150 },
  listPrice: { type: Number, min: 0 }, // catalog price us waqt (custom item mein nahi)
  unitPrice: { type: Number, required: true, min: 0 }, // asal bechne ka rate (bargaining ho sakti hai)
  quantity: {
    type: Number,
    required: true,
    min: 1,
    validate: { validator: Number.isInteger, message: 'quantity must be a whole number' },
  },
  lineTotal: { type: Number, required: true, min: 0 },
});

const billSchema = new mongoose.Schema(
  {
    number: { type: String, required: true, unique: true, uppercase: true, trim: true }, // PL-2026-0001 / QT-2026-0001
    type: { type: String, enum: BILL_TYPES, default: 'bill', index: true },
    status: { type: String, enum: BILL_STATUSES, default: 'draft', index: true },

    // Optional: jo customer kuch detail na de, uski bill bina customer ke banti hai
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', index: true },

    items: {
      type: [itemSchema],
      validate: { validator: (v) => v.length > 0, message: 'At least one item is required' },
    },
    itemCount: { type: Number, default: 0 },

    discount: {
      type: { type: String, enum: DISCOUNT_TYPES, default: 'amount' },
      value: { type: Number, min: 0, default: 0 },
    },
    deliveryCharge: { type: Number, min: 0, default: 0 },

    // Server hisaab lagata hai; client se kabhi nahi lete
    subtotal: { type: Number, required: true, min: 0 },
    discountAmount: { type: Number, required: true, min: 0, default: 0 },
    total: { type: Number, required: true, min: 0 },

    notes: { type: String, trim: true, maxlength: 1000 },
    validUntil: { type: Date }, // sirf quotation

    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    cancelledAt: { type: Date },
    cancelReason: { type: String, trim: true, maxlength: 300 },
  },
  { timestamps: true }
);

billSchema.index({ createdAt: -1 });

export default mongoose.model('Bill', billSchema);
