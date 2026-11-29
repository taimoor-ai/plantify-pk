import Employee from '../models/Employee.js';
import Attendance from '../models/Attendance.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { todayKey, monthOf, isRealDate } from '../utils/dates.js';

// Validates a date for marking: real calendar date, not in the future
function assertMarkable(date) {
  if (!isRealDate(date)) throw ApiError.badRequest(`Invalid date: ${date}`);
  if (date > todayKey()) throw ApiError.badRequest('Attendance cannot be marked for a future date');
}

async function markOne(employee, date, status, note, userId) {
  if (date < employee.joiningDate) throw ApiError.badRequest(`${employee.name} joined on ${employee.joiningDate}`);
  if (employee.leavingDate && date > employee.leavingDate) throw ApiError.badRequest(`${employee.name} left on ${employee.leavingDate}`);
  return Attendance.findOneAndUpdate(
    { employee: employee._id, date },
    { $set: { status, month: monthOf(date), markedBy: userId, ...(note !== undefined ? { note } : {}) } },
    { new: true, upsert: true, runValidators: true }
  );
}

// PUT /attendance  { employee, date, status, note? }   (marking again simply corrects it)
export const markAttendance = asyncHandler(async (req, res) => {
  const { employee: id, date, status, note } = req.body;
  assertMarkable(date);
  const employee = await Employee.findById(id);
  if (!employee) throw ApiError.badRequest('Employee does not exist');
  res.json({ success: true, data: await markOne(employee, date, status, note, req.user._id) });
});

// POST /attendance/bulk  { date, entries: [{ employee, status, note? }] }  - mark the whole nursery in one call
export const markBulk = asyncHandler(async (req, res) => {
  const { date, entries } = req.body;
  assertMarkable(date);

  const ids = [...new Set(entries.map((e) => e.employee))];
  if (ids.length !== entries.length) throw ApiError.badRequest('An employee appears more than once');
  const employees = await Employee.find({ _id: { $in: ids } });
  const byId = new Map(employees.map((e) => [String(e._id), e]));

  const saved = [];
  const failed = [];
  for (const entry of entries) {
    const employee = byId.get(entry.employee);
    if (!employee) {
      failed.push({ employee: entry.employee, error: 'Employee does not exist' });
      continue;
    }
    try {
      saved.push(await markOne(employee, date, entry.status, entry.note, req.user._id));
    } catch (err) {
      failed.push({ employee: entry.employee, error: err.message });
    }
  }
  res.status(failed.length && !saved.length ? 400 : 200).json({ success: !!saved.length, saved: saved.length, failed, data: saved });
});

export const listAttendance = asyncHandler(async (req, res) => {
  const { employee, month, from, to, status } = req.query;
  const filter = {};
  if (employee) filter.employee = employee;
  if (month) filter.month = month;
  if (from || to) filter.date = { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) };
  if (status) filter.status = status;
  const items = await Attendance.find(filter).populate('employee', 'name employeeId').sort({ date: 1 }).limit(2000);
  res.json({ success: true, data: items });
});

// GET /attendance/summary?month=2026-11 : per employee counts for the month
export const monthSummary = asyncHandler(async (req, res) => {
  const { month } = req.query;
  const rows = await Attendance.aggregate([
    { $match: { month } },
    { $group: { _id: { employee: '$employee', status: '$status' }, n: { $sum: 1 } } },
  ]);
  const byEmployee = new Map();
  for (const r of rows) {
    const key = String(r._id.employee);
    if (!byEmployee.has(key)) byEmployee.set(key, {});
    byEmployee.get(key)[r._id.status] = r.n;
  }
  const employees = await Employee.find({ _id: { $in: [...byEmployee.keys()] } }).select('name employeeId');
  res.json({
    success: true,
    month,
    data: employees.map((e) => ({ employee: { _id: e._id, name: e.name, employeeId: e.employeeId }, counts: byEmployee.get(String(e._id)) })),
  });
});
