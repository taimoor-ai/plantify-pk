import Employee from '../models/Employee.js';
import Advance from '../models/Advance.js';
import Adjustment from '../models/Adjustment.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { getPagination, pageMeta } from '../utils/pagination.js';
import { todayKey } from '../utils/dates.js';
import { round2 } from '../services/billing.js';

// ---------------------------------------------------------------- advances

export const createAdvance = asyncHandler(async (req, res) => {
  const { employee: employeeId, amount, date = todayKey(), method, reason, installment } = req.body;
  const employee = await Employee.findById(employeeId);
  if (!employee) throw ApiError.badRequest('Employee does not exist');
  if (!['active', 'on_leave'].includes(employee.status)) throw ApiError.conflict(`Cannot give an advance to a ${employee.status} employee`);
  if (installment && installment > amount) throw ApiError.badRequest('installment cannot be more than the advance amount');

  const open = await Advance.find({ employee: employee._id, status: 'open' }).select('amount recovered').lean();
  const owed = round2(open.reduce((n, a) => n + (a.amount - a.recovered), 0));

  const advance = await Advance.create({ employee: employee._id, amount, date, method, reason, installment, givenBy: req.user._id });

  const warnings = [];
  if (owed + amount > employee.salary) {
    warnings.push({
      code: 'exceeds_salary',
      message: `Total outstanding advances (${round2(owed + amount)}) now exceed the monthly salary (${employee.salary}); recovery will take several months.`,
    });
  }
  res.status(201).json({ success: true, data: advance, warnings });
});

export const listAdvances = asyncHandler(async (req, res) => {
  const pg = getPagination(req.query);
  const { employee, status } = req.query;
  const filter = {};
  if (employee) filter.employee = employee;
  if (status) filter.status = status;
  const [items, total] = await Promise.all([
    Advance.find(filter).populate('employee', 'name employeeId').sort({ date: -1, createdAt: -1 }).skip(pg.skip).limit(pg.limit),
    Advance.countDocuments(filter),
  ]);
  res.json({ success: true, data: items, meta: pageMeta(pg, total) });
});

export const getAdvance = asyncHandler(async (req, res) => {
  const advance = await Advance.findById(req.params.id).populate('employee', 'name employeeId');
  if (!advance) throw ApiError.notFound('Advance not found');
  res.json({ success: true, data: advance });
});

// While open: change the installment or the reason
export const updateAdvance = asyncHandler(async (req, res) => {
  const existing = await Advance.findById(req.params.id);
  if (!existing) throw ApiError.notFound('Advance not found');
  if (req.body.installment && req.body.installment > existing.amount) throw ApiError.badRequest('installment cannot be more than the advance amount');

  const advance = await Advance.findOneAndUpdate({ _id: existing._id, status: 'open' }, { $set: req.body }, { new: true, runValidators: true });
  if (!advance) throw ApiError.conflict(`Only an open advance can be edited (this one is ${existing.status})`);
  res.json({ success: true, data: advance });
});

// Cancel a mistaken advance. Only if nothing has been recovered yet.
export const cancelAdvance = asyncHandler(async (req, res) => {
  const advance = await Advance.findOneAndUpdate(
    { _id: req.params.id, status: 'open', recovered: 0 },
    { $set: { status: 'cancelled', cancelledAt: new Date(), cancelReason: req.body.reason } },
    { new: true }
  );
  if (!advance) {
    const existing = await Advance.findById(req.params.id);
    if (!existing) throw ApiError.notFound('Advance not found');
    throw ApiError.conflict(existing.recovered > 0 ? 'Part of this advance is already recovered from salary; it cannot be cancelled' : `This advance is already ${existing.status}`);
  }
  res.json({ success: true, message: 'Advance cancelled', data: advance });
});

// ---------------------------------------------------------------- adjustments (bonus / deduction)

export const createAdjustment = asyncHandler(async (req, res) => {
  const employee = await Employee.findById(req.body.employee).select('status');
  if (!employee) throw ApiError.badRequest('Employee does not exist');
  const adjustment = await Adjustment.create({ ...req.body, createdBy: req.user._id });
  res.status(201).json({ success: true, data: adjustment });
});

export const listAdjustments = asyncHandler(async (req, res) => {
  const pg = getPagination(req.query);
  const { employee, month, kind, status } = req.query;
  const filter = {};
  if (employee) filter.employee = employee;
  if (month) filter.month = month;
  if (kind) filter.kind = kind;
  if (status) filter.status = status;
  const [items, total] = await Promise.all([
    Adjustment.find(filter).populate('employee', 'name employeeId').sort({ createdAt: -1 }).skip(pg.skip).limit(pg.limit),
    Adjustment.countDocuments(filter),
  ]);
  res.json({ success: true, data: items, meta: pageMeta(pg, total) });
});

export const updateAdjustment = asyncHandler(async (req, res) => {
  const adjustment = await Adjustment.findOneAndUpdate({ _id: req.params.id, status: 'pending' }, { $set: req.body }, { new: true, runValidators: true });
  if (!adjustment) {
    const existing = await Adjustment.findById(req.params.id).select('status');
    if (!existing) throw ApiError.notFound('Adjustment not found');
    throw ApiError.conflict(`Only a pending adjustment can be edited (this one is ${existing.status})`);
  }
  res.json({ success: true, data: adjustment });
});

// "Delete" = cancel (kept for the audit trail). Not possible once it was applied to a paid payslip.
export const cancelAdjustment = asyncHandler(async (req, res) => {
  const adjustment = await Adjustment.findOneAndUpdate({ _id: req.params.id, status: 'pending' }, { $set: { status: 'cancelled' } }, { new: true });
  if (!adjustment) {
    const existing = await Adjustment.findById(req.params.id).select('status');
    if (!existing) throw ApiError.notFound('Adjustment not found');
    throw ApiError.conflict(`Only a pending adjustment can be cancelled (this one is ${existing.status}); void the payroll first`);
  }
  res.json({ success: true, message: 'Adjustment cancelled', data: adjustment });
});
