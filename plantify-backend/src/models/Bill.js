import mongoose from 'mongoose';

export const BILL_TYPES = ['bill', 'quotation'];
// draft      : abhi ban rahi hai, edit ho sakti hai
// confirmed  : bill pakki, stock ghat chuka; paise abhi poore nahi aaye
// paid       : poore paise aa gaye
// cancelled  : cancel (record rehta hai, delete nahi hoti)
// converted  : quotation jo bill ban chuki
export const BILL_STATUSES = ['draft', 'confirmed', 'paid', 'cancelled', 'converted'];
export const DISCOUNT_TYPES = ['amount', 'percent'];
export const PAYMENT_METHODS = ['cash', 'bank_transfer', 'easypaisa', 'jazzcash', 'cheque', 'card', 'other'];

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

// Confirm par stock kahan se kitna ghata (cancel par bilkul wahi wapas jata hai)
const deductionSchema = new mongoose.Schema(
  {
    section: { type: mongoose.Schema.Types.ObjectId, ref: 'Section', required: true },
    quantity: { type: Number, required: true, min: 1 },
  },
  { _id: false }
);

// Bill ki ek line. Naam/price ka *snapshot* rakhte hain taake baad mein plant ka rate
// ya naam badle to purani bill na badle.
const itemSchema = new mongoose.Schema({
  // plant       = catalog ki plant (stock record ho to confirm par stock ghatega)
  // other_plant = plant jo catalog mein nahi (naam khud likha): bill + records mein track hoti hai, stock nahi ghatta
  // custom      = plant nahi (pot, khaad, service ...): stock nahi, passport nahi
  kind: { type: String, enum: ['plant', 'other_plant', 'custom'], required: true },
  plant: { type: mongoose.Schema.Types.ObjectId, ref: 'Plant' }, // sirf kind=plant
  affectsStock: { type: Boolean, default: false }, // true => confirm par stock ghatane ki koshish
  section: { type: mongoose.Schema.Types.ObjectId, ref: 'Section' }, // stock isi section se (na di to jahan ho wahan se)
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
  taxRate: { type: Number, min: 0, max: 100, default: 0 },

  // Confirm par bharta hai
  stockDeducted: { type: Boolean, default: false },
  stockDeductions: { type: [deductionSchema], default: undefined },
  stockNote: { type: String, enum: ['no_stock', 'insufficient_stock', 'stock_busy'] }, // stock kyun nahi ghata
});

const paymentSchema = new mongoose.Schema({
  amount: { type: Number, required: true, min: 0.01 },
  method: { type: String, enum: PAYMENT_METHODS, required: true },
  reference: { type: String, trim: true, maxlength: 100 }, // transaction id / cheque number
  note: { type: String, trim: true, maxlength: 300 },
  receivedAt: { type: Date, default: Date.now },
  receivedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
});

const billSchema = new mongoose.Schema(
  {
    number: { type: String, required: true, unique: true, uppercase: true, trim: true }, // PL-2026-0001 / QT-2026-0001
    type: { type: String, enum: BILL_TYPES, default: 'bill', index: true },
    // Secret key of the single QR printed on the bill (see services/passports.js)
    shareCode: { type: String }, // set explicitly when a bill is created (no schema default: legacy bills must not get an unsaved code)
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
    taxAmount: { type: Number, min: 0, default: 0 },
    total: { type: Number, required: true, min: 0 },

    // Payments (sirf confirmed bill par)
    payments: { type: [paymentSchema], default: [] },
    paidAmount: { type: Number, min: 0, default: 0 },
    paidAt: { type: Date }, // jab poori ada hui
    refundDue: { type: Number, min: 0 }, // paid bill cancel hui to wapas karne wali raqam

    notes: { type: String, trim: true, maxlength: 1000 },
    validUntil: { type: Date }, // sirf quotation

    // Quotation -> bill
    fromQuotation: { type: mongoose.Schema.Types.ObjectId, ref: 'Bill' },
    quotationNumber: { type: String },
    convertedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'Bill' },
    convertedAt: { type: Date },

    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    confirmedAt: { type: Date },
    confirmedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    cancelledAt: { type: Date },
    cancelledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    cancelReason: { type: String, trim: true, maxlength: 300 },
    stockRestoredAt: { type: Date },
  },
  { timestamps: true }
);

billSchema.index({ createdAt: -1 });
billSchema.index({ shareCode: 1 }, { unique: true, partialFilterExpression: { shareCode: { $type: 'string' } } });

// Baqi raqam (total - ada shuda)
billSchema.virtual('balance').get(function balance() {
  return round2(this.total - (this.paidAmount || 0));
});

// unpaid | partial | paid (draft/cancelled/converted par null)
billSchema.virtual('paymentStatus').get(function paymentStatus() {
  if (!['confirmed', 'paid'].includes(this.status)) return null;
  if ((this.paidAmount || 0) <= 0) return 'unpaid';
  return round2(this.total - this.paidAmount) <= 0 ? 'paid' : 'partial';
});

billSchema.set('toJSON', { virtuals: true, versionKey: false, transform: (_d, ret) => { delete ret.id; return ret; } });
billSchema.set('toObject', { virtuals: true });

export default mongoose.model('Bill', billSchema);
