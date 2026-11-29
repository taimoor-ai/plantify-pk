import mongoose from 'mongoose';
import { PAYMENT_METHODS } from './Bill.js';

export const ADVANCE_STATUSES = ['open', 'settled', 'cancelled'];

// Money given to an employee before it is earned. It is recovered from salary, in installments,
// when payroll is paid (see services/payroll.js).
const advanceSchema = new mongoose.Schema(
  {
    employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true, index: true },
    amount: { type: Number, required: true, min: 0.01 },
    date: { type: String, required: true }, // YYYY-MM-DD the money was handed over
    method: { type: String, enum: PAYMENT_METHODS, default: 'cash' },
    reason: { type: String, trim: true, maxlength: 300 },
    installment: { type: Number, min: 0.01 }, // recovered per payroll; omitted => recover as much as possible each month
    recovered: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: ADVANCE_STATUSES, default: 'open', index: true },
    givenBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    cancelledAt: { type: Date },
    cancelReason: { type: String, trim: true, maxlength: 300 },
  },
  { timestamps: true }
);

advanceSchema.virtual('balance').get(function balance() {
  return Math.round((this.amount - this.recovered + Number.EPSILON) * 100) / 100;
});
advanceSchema.set('toJSON', { virtuals: true });
advanceSchema.set('toObject', { virtuals: true });

export default mongoose.model('Advance', advanceSchema);
