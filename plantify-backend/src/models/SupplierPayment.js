import mongoose from 'mongoose';
import { PAYMENT_METHODS } from './Bill.js';

// Money paid to a supplier. Decreases what we owe (can exceed it: then the supplier holds our advance).
const supplierPaymentSchema = new mongoose.Schema(
  {
    supplier: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', required: true, index: true },
    purchase: { type: mongoose.Schema.Types.ObjectId, ref: 'Purchase', index: true }, // the slip this payment is for (optional)
    amount: { type: Number, required: true, min: 0.01 },
    date: { type: String, required: true }, // YYYY-MM-DD
    method: { type: String, enum: PAYMENT_METHODS, default: 'cash' },
    reference: { type: String, trim: true, maxlength: 100 },
    note: { type: String, trim: true, maxlength: 300 },
    status: { type: String, enum: ['active', 'cancelled'], default: 'active', index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    cancelledAt: { type: Date },
    cancelReason: { type: String, trim: true, maxlength: 300 },
  },
  { timestamps: true }
);

export default mongoose.model('SupplierPayment', supplierPaymentSchema);
