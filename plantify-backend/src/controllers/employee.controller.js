import Employee from "../models/Employee.js";
import Advance from "../models/Advance.js";
import Adjustment from "../models/Adjustment.js";
import Attendance from "../models/Attendance.js";
import Payroll from "../models/Payroll.js";
import Counter from "../models/Counter.js";
import ApiError from "../utils/ApiError.js";
import asyncHandler from "../utils/asyncHandler.js";
import { getPagination, pageMeta } from "../utils/pagination.js";
import { todayKey, currentMonth } from "../utils/dates.js";
import { round2 } from "../services/billing.js";

const LEFT = ["terminated", "resigned"];
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

async function nextEmployeeId() {
  const c = await Counter.findOneAndUpdate(
    { _id: "EMP" },
    { $inc: { seq: 1 } },
    { upsert: true, new: true },
  );
  return `EMP-${String(c.seq).padStart(4, "0")}`;
}

async function openAdvanceBalance(employeeId) {
  const open = await Advance.find({ employee: employeeId, status: "open" })
    .select("amount recovered")
    .lean();
  return round2(open.reduce((n, a) => n + (a.amount - a.recovered), 0));
}

async function findEmployee(id, select) {
  const query = Employee.findById(id);
  const employee = await (select ? query.select(select) : query);
  if (!employee) throw ApiError.notFound("Employee not found");
  return employee;
}

async function assertCnicFree(cnic, ownId) {
  if (!cnic) return;
  const filter = { cnic, ...(ownId && { _id: { $ne: ownId } }) };
  if (await Employee.exists(filter)) {
    throw ApiError.conflict("An employee with this CNIC already exists");
  }
}

export const createEmployee = asyncHandler(async (req, res) => {
  const body = req.body;
  const employee = new Employee({
    ...body,
    employeeId: "EMP-PENDING", // replaced below; validating first keeps the EMP numbers free of gaps
    salaryHistory: [
      { amount: body.salary, effectiveFrom: body.joiningDate, changedBy: req.user._id, note: "Initial salary" },
    ],
  });

  await employee.validate(); // errors are formatted by errorHandler
  await assertCnicFree(employee.cnic);
  employee.employeeId = await nextEmployeeId();
  await employee.save();

  res.status(201).json({ success: true, message: "Employee added", data: employee });
});

export const listEmployees = asyncHandler(async (req, res) => {
  const pg = getPagination(req.query);
  const { q, status, department, branch } = req.query;
  const filter = {};
  if (status) filter.status = status;
  if (department) filter.department = department;
  if (branch) filter.branch = branch;
  if (q) {
    const text = new RegExp(escapeRegex(q), "i");
    filter.$or = [{ name: text }, { employeeId: text }, { phone: text }, { designation: text }];
  }

  const [items, total] = await Promise.all([
    Employee.find(filter).select("-salaryHistory").sort({ name: 1 }).skip(pg.skip).limit(pg.limit),
    Employee.countDocuments(filter),
  ]);
  res.json({ success: true, data: items, meta: pageMeta(pg, total) });
});

export const getEmployee = asyncHandler(async (req, res) => {
  const employee = await findEmployee(req.params.id);
  await employee.populate("user", "name email role");

  const month = currentMonth();
  const [advanceBalance, pendingAdjustments, attendance] = await Promise.all([
    openAdvanceBalance(employee._id),
    Adjustment.countDocuments({ employee: employee._id, status: "pending" }),
    Attendance.find({ employee: employee._id, month }).select("status").lean(),
  ]);
  const counts = {};
  for (const a of attendance) counts[a.status] = (counts[a.status] || 0) + 1;

  res.json({
    success: true,
    data: employee,
    summary: { openAdvanceBalance: advanceBalance, pendingAdjustments, month, attendance: counts },
  });
});

// A salary change is recorded in salaryHistory (effective from `salaryEffectiveFrom`, default today).
export const updateEmployee = asyncHandler(async (req, res) => {
  const employee = await findEmployee(req.params.id);
  const { salaryEffectiveFrom, salaryNote, ...fields } = req.body;

  const status = fields.status ?? employee.status;
  const joiningDate = fields.joiningDate ?? employee.joiningDate;
  let leavingDate = fields.leavingDate ?? employee.leavingDate;
  if (!LEFT.includes(status)) leavingDate = undefined; // working again
  else leavingDate ??= todayKey();

  if (leavingDate && leavingDate < joiningDate) {
    throw ApiError.badRequest("Leaving date cannot be before joining date");
  }
  if (fields.cnic && fields.cnic !== employee.cnic) {
    await assertCnicFree(fields.cnic, employee._id);
  }
  if (fields.salary !== undefined && fields.salary !== employee.salary) {
    employee.salaryHistory.push({
      amount: fields.salary,
      effectiveFrom: salaryEffectiveFrom || todayKey(),
      changedBy: req.user._id,
      note: salaryNote,
    });
  }

  employee.set({ ...fields, leavingDate });
  await employee.save();
  res.json({ success: true, message: "Employee updated", data: employee });
});

// Terminate / resign. The record is kept; nothing is deleted.
export const terminateEmployee = asyncHandler(async (req, res) => {
  const { leavingDate = todayKey(), status = "terminated", note } = req.body || {};
  const employee = await findEmployee(req.params.id);
  if (LEFT.includes(employee.status)) throw ApiError.conflict(`Employee is already ${employee.status}`);
  if (leavingDate < employee.joiningDate) throw ApiError.badRequest("Leaving date cannot be before joining date");

  employee.status = status;
  employee.leavingDate = leavingDate;
  if (note) employee.notes = [employee.notes, note].filter(Boolean).join("\n");
  await employee.save();

  const balance = await openAdvanceBalance(employee._id);
  res.json({
    success: true,
    message: `Employee ${status}`,
    data: employee,
    ...(balance > 0 && {
      warnings: [{
        code: "open_advance",
        message: `This employee still owes ${balance} in advances. It will be recovered from the final payslip if salary allows.`,
        balance,
      }],
    }),
  });
});

// Everything money-related about one employee
export const getStatement = asyncHandler(async (req, res) => {
  const employee = await findEmployee(req.params.id, "employeeId name salary status");
  const e = employee._id;
  const [advances, adjustments, payrolls, openBalance] = await Promise.all([
    Advance.find({ employee: e }).sort({ date: -1 }).limit(50),
    Adjustment.find({ employee: e }).sort({ createdAt: -1 }).limit(50),
    Payroll.find({ employee: e }).sort({ month: -1 }).limit(24).select("-bonuses -deductions -advanceRecoveries"),
    openAdvanceBalance(e),
  ]);
  res.json({ success: true, data: { employee, openAdvanceBalance: openBalance, advances, adjustments, payrolls } });
});