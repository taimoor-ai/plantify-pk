import mongoose from 'mongoose';
import { PAYMENT_METHODS } from './Bill.js';

export const PAYROLL_STATUSES = ['draft', 'paid', 'void'];

const lineSchema = new mongoose.Schema(
  {
    adjustment: { type: mongoose.Schema.Types.ObjectId, ref: 'Adjustment' },
    category: String,
    reason: String,
    amount: { type: Number, required: true },
  },
  { _id: false }
);

const recoverySchema = new mongoose.Schema(
  {
    advance: { type: mongoose.Schema.Types.ObjectId, ref: 'Advance', required: true },
    amount: { type: Number, required: true, min: 0.01 },
  },
  { _id: false }
);

// One payslip per employee per month. `draft` can be recomputed freely; `paid` is final
// (undo with void); `void` keeps the record of a payslip that was reversed.
const payrollSchema = new mongoose.Schema(
  {
    employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true, index: true },
    month: { type: String, required: true, index: true }, // YYYY-MM
    status: { type: String, enum: PAYROLL_STATUSES, default: 'draft', index: true },

    // snapshot of the employee at calculation time
    employeeName: String,
    employeeCode: String,
    monthlySalary: { type: Number, required: true },
    workingDaysPerMonth: Number,
    payableDays: Number, // days employed in the month (differs from the month's length in joining/leaving months)
    daysInMonth: Number,

    baseSalary: { type: Number, required: true }, // salary for the days employed
    unpaidDays: { type: Number, default: 0 }, // absent + half_day*0.5 + leave_unpaid
    absenceDeduction: { type: Number, default: 0 },
    bonuses: { type: [lineSchema], default: [] },
    deductions: { type: [lineSchema], default: [] },
    advanceRecoveries: { type: [recoverySchema], default: [] },

    totalBonuses: { type: Number, default: 0 },
    totalDeductions: { type: Number, default: 0 }, // manual deductions only
    totalAdvanceRecovery: { type: Number, default: 0 },
    netPay: { type: Number, required: true },

    paidAt: { type: Date },
    paidBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    method: { type: String, enum: PAYMENT_METHODS },
    reference: { type: String, trim: true, maxlength: 100 },
    voidedAt: { type: Date },
    voidReason: { type: String, trim: true, maxlength: 300 },
  },
  { timestamps: true }
);

// Only one live (draft or paid) payslip per employee per month; a voided one frees the slot
payrollSchema.index(
  { employee: 1, month: 1 },
  { unique: true, partialFilterExpression: { status: { $in: ['draft', 'paid'] } } }
);

export default mongoose.model('Payroll', payrollSchema);
