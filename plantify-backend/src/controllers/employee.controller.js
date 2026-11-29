import Employee from '../models/Employee.js';
import Advance from '../models/Advance.js';
import Adjustment from '../models/Adjustment.js';
import Attendance from '../models/Attendance.js';
import Payroll from '../models/Payroll.js';
import Counter from '../models/Counter.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { getPagination, pageMeta } from '../utils/pagination.js';
import { todayKey, currentMonth } from '../utils/dates.js';
import { round2 } from '../services/billing.js';

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function nextEmployeeId() {
  const c = await Counter.findOneAndUpdate({ _id: 'EMP' }, { $inc: { seq: 1 } }, { upsert: true, new: true });
  return `EMP-${String(c.seq).padStart(4, '0')}`;
}

async function openAdvanceBalance(employeeId) {
  const open = await Advance.find({ employee: employeeId, status: 'open' }).select('amount recovered').lean();
  return round2(open.reduce((n, a) => n + (a.amount - a.recovered), 0));
}

export const createEmployee = asyncHandler(async (req, res) => {
  const body = req.body;
  const employee = new Employee({
    ...body,
    employeeId: 'EMP-PENDING', // replaced below; validating first keeps the EMP numbers free of gaps
    salaryHistory: [{ amount: body.salary, effectiveFrom: body.joiningDate, changedBy: req.user._id, note: 'Initial salary' }],
  });
  await employee.validate();
  if (employee.cnic && (await Employee.exists({ cnic: employee.cnic }))) {
    throw ApiError.conflict('An employee with this CNIC already exists');
  }
  employee.employeeId = await nextEmployeeId();
  await employee.save();
  res.status(201).json({ success: true, data: employee });
});

export const listEmployees = asyncHandler(async (req, res) => {
  const pg = getPagination(req.query);
  const { q, status, department, branch } = req.query;
  const filter = {};
  if (status) filter.status = status;
  if (department) filter.department = department;
  if (branch) filter.branch = branch;
  if (q) {
    const text = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: text }, { employeeId: text }, { phone: text }, { designation: text }];
  }
  const [items, total] = await Promise.all([
    Employee.find(filter).select('-salaryHistory').sort({ name: 1 }).skip(pg.skip).limit(pg.limit),
    Employee.countDocuments(filter),
  ]);
  res.json({ success: true, data: items, meta: pageMeta(pg, total) });
});

export const getEmployee = asyncHandler(async (req, res) => {
  const employee = await Employee.findById(req.params.id).populate('user', 'name email role');
  if (!employee) throw ApiError.notFound('Employee not found');

  const month = currentMonth();
  const [advanceBalance, pendingAdjustments, attendance] = await Promise.all([
    openAdvanceBalance(employee._id),
    Adjustment.countDocuments({ employee: employee._id, status: 'pending' }),
    Attendance.find({ employee: employee._id, month }).select('status').lean(),
  ]);
  const counts = {};
  for (const a of attendance) counts[a.status] = (counts[a.status] || 0) + 1;

  res.json({ success: true, data: employee, summary: { openAdvanceBalance: advanceBalance, pendingAdjustments, month, attendance: counts } });
});

// Update profile fields. A salary change is recorded in salaryHistory (effective from `salaryEffectiveFrom`,
// default today) and applies to payslips generated afterwards. Status active again clears the leaving date.
export const updateEmployee = asyncHandler(async (req, res) => {
  const employee = await Employee.findById(req.params.id);
  if (!employee) throw ApiError.notFound('Employee not found');

  const { salaryEffectiveFrom, salaryNote, ...fields } = req.body;
  if (fields.joiningDate && employee.leavingDate && fields.joiningDate > employee.leavingDate) {
    throw ApiError.badRequest('joiningDate cannot be after leavingDate');
  }
  if (fields.salary !== undefined && fields.salary !== employee.salary) {
    employee.salaryHistory.push({
      amount: fields.salary,
      effectiveFrom: salaryEffectiveFrom || todayKey(),
      changedBy: req.user._id,
      note: salaryNote,
    });
  }
  employee.set(fields);
  if (fields.status === 'active') employee.leavingDate = undefined;
  await employee.save();
  res.json({ success: true, data: employee });
});

// Terminate / resign. The record is kept (payslips, advances, history); nothing is deleted.
export const terminateEmployee = asyncHandler(async (req, res) => {
  const { leavingDate = todayKey(), status = 'terminated', note } = req.body || {};
  const employee = await Employee.findById(req.params.id);
  if (!employee) throw ApiError.notFound('Employee not found');
  if (['terminated', 'resigned'].includes(employee.status)) throw ApiError.conflict(`Employee is already ${employee.status}`);
  if (leavingDate < employee.joiningDate) throw ApiError.badRequest('leavingDate cannot be before joiningDate');

  employee.status = status;
  employee.leavingDate = leavingDate;
  if (note) employee.notes = [employee.notes, note].filter(Boolean).join('\n');
  await employee.save();

  const balance = await openAdvanceBalance(employee._id);
  res.json({
    success: true,
    message: `Employee ${status}`,
    data: employee,
    ...(balance > 0
      ? { warnings: [{ code: 'open_advance', message: `This employee still owes ${balance} in advances. It will be recovered from the final payslip if salary allows.`, balance }] }
      : {}),
  });
});

// Everything money-related about one employee
export const getStatement = asyncHandler(async (req, res) => {
  const employee = await Employee.findById(req.params.id).select('employeeId name salary status');
  if (!employee) throw ApiError.notFound('Employee not found');
  const e = employee._id;
  const [advances, adjustments, payrolls] = await Promise.all([
    Advance.find({ employee: e }).sort({ date: -1 }).limit(50),
    Adjustment.find({ employee: e }).sort({ createdAt: -1 }).limit(50),
    Payroll.find({ employee: e }).sort({ month: -1 }).limit(24).select('-bonuses -deductions -advanceRecoveries'),
  ]);
  res.json({ success: true, data: { employee, openAdvanceBalance: await openAdvanceBalance(e), advances, adjustments, payrolls } });
});
