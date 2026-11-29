import mongoose from 'mongoose';
import Payroll from '../models/Payroll.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { getPagination, pageMeta } from '../utils/pagination.js';
import { generatePayroll, payPayroll, voidPayroll } from '../services/payroll.js';
import { round2 } from '../services/billing.js';
import { currentMonth } from '../utils/dates.js';

// POST /payroll/generate { month, employee? }
export const generate = asyncHandler(async (req, res) => {
  const { month, employee } = req.body;
  if (month > currentMonth()) throw ApiError.badRequest('Payroll cannot be generated for a future month');
  const result = await generatePayroll(month, employee);
  res.status(201).json({
    success: true,
    month,
    counts: { created: result.created.length, updated: result.updated.length, skipped: result.skipped.length },
    skipped: result.skipped,
    data: [...result.created, ...result.updated],
  });
});

export const listPayrolls = asyncHandler(async (req, res) => {
  const pg = getPagination(req.query);
  const { month, employee, status } = req.query;
  const filter = {};
  if (month) filter.month = month;
  if (employee) filter.employee = employee;
  if (status) filter.status = status;

  const [items, total, totals] = await Promise.all([
    Payroll.find(filter).select('-bonuses -deductions -advanceRecoveries').sort({ month: -1, employeeName: 1 }).skip(pg.skip).limit(pg.limit),
    Payroll.countDocuments(filter),
    Payroll.aggregate([
      { $match: { ...filter, ...(filter.employee ? { employee: new mongoose.Types.ObjectId(filter.employee) } : {}), status: { $in: ['draft', 'paid'] } } },
      { $group: { _id: '$status', net: { $sum: '$netPay' }, advance: { $sum: '$totalAdvanceRecovery' }, n: { $sum: 1 } } },
    ]),
  ]);
  const t = { draft: { count: 0, net: 0 }, paid: { count: 0, net: 0, advanceRecovered: 0 } };
  for (const r of totals) {
    t[r._id].count = r.n;
    t[r._id].net = round2(r.net);
    if (r._id === 'paid') t.paid.advanceRecovered = round2(r.advance);
  }
  res.json({ success: true, data: items, totals: t, meta: pageMeta(pg, total) });
});

export const getPayroll = asyncHandler(async (req, res) => {
  const payroll = await Payroll.findById(req.params.id).populate('employee', 'name employeeId designation phone');
  if (!payroll) throw ApiError.notFound('Payroll not found');
  res.json({ success: true, data: payroll });
});

// POST /payroll/:id/pay { method, reference?, paidAt? }
export const pay = asyncHandler(async (req, res) => {
  const payroll = await payPayroll(req.params.id, req.body, req.user);
  res.json({ success: true, message: 'Salary paid', data: payroll });
});

export const voidIt = asyncHandler(async (req, res) => {
  const payroll = await voidPayroll(req.params.id, req.body.reason);
  res.json({ success: true, message: 'Payroll voided: advance installments restored and adjustments are pending again', data: payroll });
});

// A draft can simply be discarded (it can be generated again)
export const discardDraft = asyncHandler(async (req, res) => {
  const payroll = await Payroll.findOneAndDelete({ _id: req.params.id, status: 'draft' });
  if (!payroll) {
    const existing = await Payroll.findById(req.params.id).select('status');
    if (!existing) throw ApiError.notFound('Payroll not found');
    throw ApiError.conflict(`Only a draft payroll can be discarded (this one is ${existing.status})`);
  }
  res.json({ success: true, message: 'Draft payroll discarded' });
});
