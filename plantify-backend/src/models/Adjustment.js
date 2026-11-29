import mongoose from 'mongoose';

export const ADJUSTMENT_KINDS = ['bonus', 'deduction'];
export const ADJUSTMENT_CATEGORIES = [
  'bonus',
  'overtime',
  'allowance',
  'commission',
  'fine',
  'damage',
  'late',
  'tax',
  'other',
];
export const ADJUSTMENT_STATUSES = ['pending', 'applied', 'cancelled'];

// A one-off addition (bonus, overtime ...) or deduction (fine, damage ...) that goes into the salary
// of a given month. `pending` until that month's payroll is paid, then `applied`.
const adjustmentSchema = new mongoose.Schema(
  {
    employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true, index: true },
    kind: { type: String, enum: ADJUSTMENT_KINDS, required: true },
    category: { type: String, enum: ADJUSTMENT_CATEGORIES, default: 'other' },
    amount: { type: Number, required: true, min: 0.01 },
    month: { type: String, required: true, index: true }, // YYYY-MM
    reason: { type: String, trim: true, maxlength: 300 },
    status: { type: String, enum: ADJUSTMENT_STATUSES, default: 'pending', index: true },
    payroll: { type: mongoose.Schema.Types.ObjectId, ref: 'Payroll' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export default mongoose.model('Adjustment', adjustmentSchema);
