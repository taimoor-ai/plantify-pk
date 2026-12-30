import mongoose from 'mongoose';
import { DISCOUNT_TYPES } from './Bill.js';
import { todayKey } from '../utils/dates.js';
import { amountInWords } from '../utils/words.js';

// draft -> sent -> accepted / rejected -> converted (bill ban gayi) | cancelled. "expired" validTill se nikalta hai.
export const QUOTATION_STATUSES = ['draft', 'sent', 'accepted', 'rejected', 'converted', 'cancelled'];
export const EDITABLE_STATUSES = ['draft', 'sent'];

const { ObjectId } = mongoose.Schema.Types;
const str = (maxlength) => ({ type: String, trim: true, maxlength });

const fieldSchema = new mongoose.Schema({ label: { ...str(60), required: true }, value: str(300) }, { _id: false });

// "Your Details" aur "Client's Details" (snapshot: customer baad mein badle to quotation na badle)
const partySchema = new mongoose.Schema(
  {
    businessName: { ...str(150), required: true },
    country: { ...str(60), default: 'Pakistan' },
    phone: str(30),
    email: { ...str(120), lowercase: true },
    address: str(300),
    city: str(80),
    postalCode: str(20),
    state: str(80),
    customFields: [fieldSchema],
  },
  { _id: false }
);

const placeSchema = new mongoose.Schema(
  { name: str(150), country: str(60), address: str(300), city: str(80), postalCode: str(20), state: str(80) },
  { _id: false }
);

const shippingSchema = new mongoose.Schema(
  {
    from: placeSchema,
    to: placeSchema,
    transporter: str(100),
    mode: str(40),
    vehicleNumber: str(30),
    challanNumber: str(40),
    challanDate: Date,
    distanceKm: { type: Number, min: 0 },
  },
  { _id: false }
);

const itemSchema = new mongoose.Schema({
  kind: { type: String, enum: ['plant', 'other_plant', 'custom'], required: true },
  plant: { type: ObjectId, ref: 'Plant' },
  section: { type: ObjectId, ref: 'Section' },
  affectsStock: { type: Boolean, default: false },
  name: { ...str(150), required: true },
  description: str(1000),
  image: str(500),
  unit: str(20),
  listPrice: { type: Number, min: 0 },
  unitPrice: { type: Number, required: true, min: 0 },
  quantity: { type: Number, required: true, min: 1 },
  taxRate: { type: Number, min: 0, max: 100, default: 0 },
  lineTotal: { type: Number, required: true, min: 0 }, // amount (tax se pehle)
  taxAmount: { type: Number, min: 0, default: 0 }, // line ka tax, quotation discount se pehle
  customFields: [fieldSchema], // "Edit Columns" wale extra columns ki values
});

const quotationSchema = new mongoose.Schema(
  {
    number: { ...str(30), required: true, unique: true, uppercase: true },
    title: { ...str(80), default: 'Quotation' },
    logo: str(500),
    status: { type: String, enum: QUOTATION_STATUSES, default: 'draft', index: true },
    quotationDate: { type: Date, required: true },
    validTill: Date,
    customFields: [fieldSchema],

    from: { type: partySchema, required: true },
    client: { type: partySchema, required: true },
    customer: { type: ObjectId, ref: 'Customer', index: true },
    shipping: shippingSchema,

    currency: { type: String, uppercase: true, default: 'PKR', match: /^[A-Z]{3}$/ },
    taxLabel: { ...str(30), default: 'Tax' }, // "Configure Tax": GST / VAT / Sales Tax ...
    columns: [{ _id: false, label: { ...str(60), required: true }, visible: { type: Boolean, default: true } }],

    items: { type: [itemSchema], validate: [(v) => v.length > 0, 'At least one item is required'] },
    discount: {
      type: { type: String, enum: DISCOUNT_TYPES, default: 'amount' },
      value: { type: Number, min: 0, default: 0 },
    },
    deliveryCharge: { type: Number, min: 0, default: 0 },
    // Server hisaab lagata hai
    subtotal: { type: Number, required: true, min: 0 },
    discountAmount: { type: Number, required: true, min: 0 },
    taxAmount: { type: Number, required: true, min: 0 },
    total: { type: Number, required: true, min: 0 },
    totalFields: [fieldSchema],
    showTotalQuantity: { type: Boolean, default: false },

    signature: { image: str(500), name: str(100), designation: str(100) },
    terms: [str(500)],
    notes: str(1000),
    attachments: [{ _id: false, name: str(150), url: { ...str(500), required: true } }],
    additionalInfo: str(2000),
    contact: { email: str(120), phone: str(30), note: str(300) },
    design: { template: str(40), color: { type: String, match: /^#[0-9a-fA-F]{6}$/ } },

    shareCode: { type: String, required: true, unique: true },
    sentAt: Date,
    viewedAt: Date, // client ne pehli dafa kab khola
    viewCount: { type: Number, default: 0 },
    bill: { type: ObjectId, ref: 'Bill' },
    convertedAt: Date,
    cancelledAt: Date,
    cancelReason: str(300),
    createdBy: { type: ObjectId, ref: 'User', required: true },
  },
  // har save version check karta hai: do log ek saath edit/convert nahi kar sakte
  { timestamps: true, optimisticConcurrency: true }
);

quotationSchema.index({ createdAt: -1 });

quotationSchema.virtual('totalQuantity').get(function totalQuantity() {
  return this.items?.reduce((sum, i) => sum + i.quantity, 0);
});
quotationSchema.virtual('totalInWords').get(function totalInWords() {
  return this.currency === 'PKR' && this.total != null ? amountInWords(this.total) : null;
});
quotationSchema.virtual('isExpired').get(function isExpired() {
  return EDITABLE_STATUSES.includes(this.status) && !!this.validTill && todayKey() > todayKey(this.validTill);
});

quotationSchema.set('toJSON', { virtuals: true, versionKey: false, transform: (_d, ret) => { delete ret.id; return ret; } });

export default mongoose.model('Quotation', quotationSchema);
