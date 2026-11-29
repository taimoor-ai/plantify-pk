import mongoose from 'mongoose';
import { normalizePhone, PHONE_REGEX } from '../utils/phone.js';

export const EMPLOYEE_STATUSES = ['active', 'on_leave', 'terminated', 'resigned'];

const cnicSet = (v) => {
  if (typeof v !== 'string') return v;
  const d = v.replace(/\D/g, '');
  return d.length === 13 ? `${d.slice(0, 5)}-${d.slice(5, 12)}-${d.slice(12)}` : v.trim();
};

const salaryChangeSchema = new mongoose.Schema(
  {
    amount: { type: Number, required: true, min: 0 },
    effectiveFrom: { type: String, required: true }, // YYYY-MM-DD
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    note: { type: String, trim: true, maxlength: 200 },
  },
  { _id: false, timestamps: { createdAt: 'at', updatedAt: false } }
);

// A person who works at the nursery. Separate from User (login) - a labourer has no login -
// but `user` can link an employee to a staff account.
const employeeSchema = new mongoose.Schema(
  {
    employeeId: { type: String, required: true, unique: true }, // EMP-0001
    name: { type: String, required: true, trim: true, maxlength: 100 },
    fatherName: { type: String, trim: true, maxlength: 100 },
    phone: { type: String, trim: true, set: normalizePhone, match: [PHONE_REGEX, 'Invalid phone number'] },
    cnic: { type: String, trim: true, set: cnicSet, match: [/^\d{5}-\d{7}-\d$/, 'CNIC must have 13 digits'] },
    address: { type: String, trim: true, maxlength: 300 },
    emergencyContact: {
      name: { type: String, trim: true, maxlength: 100 },
      phone: { type: String, trim: true, set: normalizePhone, match: [PHONE_REGEX, 'Invalid phone number'] },
    },

    designation: { type: String, trim: true, maxlength: 80 }, // gardener, salesman, driver ...
    department: { type: String, trim: true, maxlength: 80 },
    joiningDate: { type: String, required: true }, // YYYY-MM-DD
    leavingDate: { type: String },
    status: { type: String, enum: EMPLOYEE_STATUSES, default: 'active', index: true },

    salary: { type: Number, required: true, min: 0 }, // monthly
    workingDaysPerMonth: { type: Number, min: 20, max: 31, default: 30 }, // per-day rate = salary / this
    salaryHistory: { type: [salaryChangeSchema], default: [] },

    branch: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', index: true },
    branch: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    notes: { type: String, trim: true, maxlength: 1000 },
  },
  { timestamps: true }
);

employeeSchema.index({ cnic: 1 }, { unique: true, partialFilterExpression: { cnic: { $type: 'string' } } });
employeeSchema.index({ name: 1 });
employeeSchema.index({ user: 1 }, { unique: true, partialFilterExpression: { user: { $type: 'objectId' } } });

export default mongoose.model('Employee', employeeSchema);
