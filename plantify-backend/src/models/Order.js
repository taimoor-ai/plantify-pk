import mongoose from 'mongoose';
import { normalizePhone, PHONE_REGEX } from '../utils/phone.js';

export const ORDER_STATUSES = ['placed', 'confirmed', 'packed', 'dispatched', 'delivered', 'cancelled', 'returned'];
export const FULFILMENT = ['delivery', 'pickup'];
export const ORDER_PAYMENT_METHODS = ['cod', 'bank_transfer', 'easypaisa', 'jazzcash', 'card'];

const itemSchema = new mongoose.Schema({
  plant: { type: mongoose.Schema.Types.ObjectId, ref: 'Plant', required: true },
  name: { type: String, required: true },
  unitPrice: { type: Number, required: true, min: 0 }, // price the customer saw when ordering
  quantity: { type: Number, required: true, min: 1 },
  lineTotal: { type: Number, required: true, min: 0 },
});

const historySchema = new mongoose.Schema(
  {
    status: { type: String, enum: ORDER_STATUSES, required: true },
    at: { type: Date, default: Date.now },
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    note: { type: String, trim: true, maxlength: 300 },
  },
  { _id: false }
);

/**
 * An online/phone order. Life cycle:
 *   placed -> confirmed (a Bill is created and confirmed: stock out, Plant Passports, bill QR)
 *          -> packed -> dispatched (courier / rider / own vehicle trip) -> delivered
 *   cancel: placed, confirmed, packed   |   return: dispatched, delivered (stock goes back, refund noted on the bill)
 */
const orderSchema = new mongoose.Schema(
  {
    number: { type: String, required: true, unique: true }, // ORD-2026-0001
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true }, // the customer's login account
    customerName: { type: String, required: true, trim: true, maxlength: 100 },
    phone: { type: String, required: true, trim: true, set: normalizePhone, match: [PHONE_REGEX, 'Invalid phone number'] },
    email: { type: String, trim: true, lowercase: true },

    fulfilment: { type: String, enum: FULFILMENT, default: 'delivery' },
    address: {
      line: { type: String, trim: true, maxlength: 300 },
      city: { type: String, trim: true, maxlength: 80 },
      landmark: { type: String, trim: true, maxlength: 150 },
    },
    branch: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', index: true }, // pickup branch / dispatching branch

    items: { type: [itemSchema], validate: [(v) => v.length > 0, 'At least one item is required'] },
    subtotal: { type: Number, required: true, min: 0 },
    deliveryCharge: { type: Number, default: 0, min: 0 }, // set by staff when confirming
    total: { type: Number, required: true, min: 0 },
    paymentMethod: { type: String, enum: ORDER_PAYMENT_METHODS, default: 'cod' },
    notes: { type: String, trim: true, maxlength: 500 },

    status: { type: String, enum: ORDER_STATUSES, default: 'placed', index: true },
    history: { type: [historySchema], default: [] },
    bill: { type: mongoose.Schema.Types.ObjectId, ref: 'Bill' },

    delivery: {
      method: { type: String, enum: ['courier', 'rider', 'own_vehicle'] },
      courier: { type: String, trim: true, maxlength: 80 },
      trackingNumber: { type: String, trim: true, maxlength: 80 },
      riderName: { type: String, trim: true, maxlength: 80 },
      riderPhone: { type: String, trim: true, set: normalizePhone },
      carriage: { type: mongoose.Schema.Types.ObjectId, ref: 'Carriage' },
      expectedAt: { type: Date },
      dispatchedAt: { type: Date },
      deliveredAt: { type: Date },
      receivedBy: { type: String, trim: true, maxlength: 100 },
    },
    cancelReason: { type: String, trim: true, maxlength: 300 },
  },
  { timestamps: true }
);

orderSchema.index({ createdAt: -1 });

export default mongoose.model('Order', orderSchema);
