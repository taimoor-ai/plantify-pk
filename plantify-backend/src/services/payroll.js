import Employee from '../models/Employee.js';
import Advance from '../models/Advance.js';
import Adjustment from '../models/Adjustment.js';
import Attendance from '../models/Attendance.js';
import Payroll from '../models/Payroll.js';
import ApiError from '../utils/ApiError.js';
import { daysInMonth, monthStart, monthEnd } from '../utils/dates.js';
import { round2 } from './billing.js';

const UNPAID_WEIGHT = { absent: 1, half_day: 0.5, leave_unpaid: 1 };

/**
 * Calculates (does not save) one employee's payslip for a month:
 *
 *   base            = monthly salary x (days employed in the month / days in the month)
 *   absence         = salary / workingDaysPerMonth x unpaid days  (absent 1, half_day 0.5, leave_unpaid 1), capped at base
 *   + bonuses       = pending bonus adjustments of that month
 *   - deductions    = pending deduction adjustments of that month
 *   - advance       = installments of open advances, limited so that net pay never goes below zero
 *   = net pay
 *
 * Returns null when the employee was not employed during that month.
 */
export async function computePayroll(employee, month) {
  const dim = daysInMonth(month);
  const first = monthStart(month);
  const last = monthEnd(month);

  if (employee.joiningDate > last) return null;
  if (employee.leavingDate && employee.leavingDate < first) return null;

  const from = employee.joiningDate > first ? employee.joiningDate : first;
  const to = employee.leavingDate && employee.leavingDate < last ? employee.leavingDate : last;
  const payableDays = Number(to.slice(8)) - Number(from.slice(8)) + 1;

  const salary = employee.salary;
  const baseSalary = round2((salary * payableDays) / dim);

  const [attendance, adjustments, advances] = await Promise.all([
    Attendance.find({ employee: employee._id, month, date: { $gte: from, $lte: to } }).select('status').lean(),
    Adjustment.find({ employee: employee._id, month, status: 'pending' }).sort({ createdAt: 1 }).lean(),
    Advance.find({ employee: employee._id, status: 'open' }).sort({ date: 1, createdAt: 1 }).lean(),
  ]);

  const unpaidDays = attendance.reduce((n, a) => n + (UNPAID_WEIGHT[a.status] || 0), 0);
  const perDay = salary / employee.workingDaysPerMonth;
  const absenceDeduction = Math.min(baseSalary, round2(perDay * unpaidDays));

  const line = (a) => ({ adjustment: a._id, category: a.category, reason: a.reason, amount: a.amount });
  const bonuses = adjustments.filter((a) => a.kind === 'bonus').map(line);
  const deductions = adjustments.filter((a) => a.kind === 'deduction').map(line);
  const totalBonuses = round2(bonuses.reduce((n, l) => n + l.amount, 0));
  const totalDeductions = round2(deductions.reduce((n, l) => n + l.amount, 0));

  // Advance recovery only takes what is left after everything else, so net pay is never negative
  let capacity = Math.max(0, round2(baseSalary + totalBonuses - absenceDeduction - totalDeductions));
  const advanceRecoveries = [];
  for (const adv of advances) {
    if (capacity <= 0) break;
    const balance = round2(adv.amount - adv.recovered);
    if (balance <= 0) continue;
    const amount = round2(Math.min(balance, adv.installment || balance, capacity));
    if (amount > 0) {
      advanceRecoveries.push({ advance: adv._id, amount });
      capacity = round2(capacity - amount);
    }
  }
  const totalAdvanceRecovery = round2(advanceRecoveries.reduce((n, r) => n + r.amount, 0));
  const netPay = round2(baseSalary + totalBonuses - absenceDeduction - totalDeductions - totalAdvanceRecovery);

  const warnings = [];
  if (netPay < 0) warnings.push('Deductions are more than the salary; reduce or cancel a deduction before paying.');

  return {
    fields: {
      employee: employee._id,
      month,
      employeeName: employee.name,
      employeeCode: employee.employeeId,
      monthlySalary: salary,
      workingDaysPerMonth: employee.workingDaysPerMonth,
      payableDays,
      daysInMonth: dim,
      baseSalary,
      unpaidDays,
      absenceDeduction,
      bonuses,
      deductions,
      advanceRecoveries,
      totalBonuses,
      totalDeductions,
      totalAdvanceRecovery,
      netPay,
    },
    warnings,
  };
}

/**
 * Creates or refreshes the DRAFT payslips of a month (all active employees, or just one).
 * Paid payslips are never touched. Safe to run repeatedly.
 */
export async function generatePayroll(month, employeeId) {
  const filter = employeeId ? { _id: employeeId } : { status: { $in: ['active', 'on_leave'] } };
  const employees = await Employee.find(filter);
  if (employeeId && !employees.length) throw ApiError.notFound('Employee not found');

  const result = { created: [], updated: [], skipped: [] };

  for (const emp of employees) {
    const existing = await Payroll.findOne({ employee: emp._id, month, status: { $in: ['draft', 'paid'] } });
    if (existing?.status === 'paid') {
      result.skipped.push({ employee: emp._id, name: emp.name, reason: 'already_paid' });
      continue;
    }
    const calc = await computePayroll(emp, month);
    if (!calc) {
      result.skipped.push({ employee: emp._id, name: emp.name, reason: 'not_employed_in_month' });
      continue;
    }
    if (existing) {
      const updated = await Payroll.findOneAndUpdate({ _id: existing._id, status: 'draft' }, { $set: calc.fields }, { new: true });
      if (updated) result.updated.push(updated);
      else result.skipped.push({ employee: emp._id, name: emp.name, reason: 'changed_meanwhile' });
    } else {
      try {
        result.created.push(await Payroll.create(calc.fields));
      } catch (err) {
        if (err?.code !== 11000) throw err;
        result.skipped.push({ employee: emp._id, name: emp.name, reason: 'changed_meanwhile' });
      }
    }
  }
  return result;
}

// ------------------------------------------------------------------ applying / reversing side effects

// Adds `amount` to an advance's recovered total, never beyond its amount (atomic). Returns true on success.
async function recoverAdvance(advanceId, amount) {
  const ok = await Advance.findOneAndUpdate(
    { _id: advanceId, status: 'open', $expr: { $lte: [{ $add: ['$recovered', amount] }, { $add: ['$amount', 0.001] }] } },
    { $inc: { recovered: amount } },
    { new: true }
  );
  if (!ok) return false;
  if (round2(ok.amount - ok.recovered) <= 0) await Advance.updateOne({ _id: ok._id, status: 'open' }, { $set: { status: 'settled' } });
  return true;
}

async function unrecoverAdvance(advanceId, amount) {
  await Advance.updateOne({ _id: advanceId, status: { $in: ['open', 'settled'] } }, { $inc: { recovered: -amount }, $set: { status: 'open' } });
}

/**
 * Pays a draft payslip.
 *  1. recalculate (so late bonuses/advances are included), 2. claim draft -> paid atomically,
 *  3. recover the advance installments and mark adjustments applied.
 * If step 3 fails midway everything done so far is undone and the payslip returns to draft.
 */
export async function payPayroll(id, { method, reference, paidAt }, user) {
  const draft = await Payroll.findById(id);
  if (!draft) throw ApiError.notFound('Payroll not found');
  if (draft.status !== 'draft') throw ApiError.conflict(`Only a draft payroll can be paid (this one is ${draft.status})`);

  const employee = await Employee.findById(draft.employee);
  if (!employee) throw ApiError.notFound('Employee not found');
  const calc = await computePayroll(employee, draft.month);
  if (!calc) throw ApiError.conflict('Employee was not employed in this month');
  if (calc.fields.netPay < 0) throw ApiError.conflict(calc.warnings[0]);

  const f = calc.fields;
  const payroll = await Payroll.findOneAndUpdate(
    { _id: id, status: 'draft' },
    { $set: { ...f, status: 'paid', paidAt: paidAt || new Date(), paidBy: user._id, method, reference } },
    { new: true }
  );
  if (!payroll) throw ApiError.conflict('This payroll was just changed by someone else, please reload');

  const recovered = [];
  try {
    for (const r of payroll.advanceRecoveries) {
      if (!(await recoverAdvance(r.advance, r.amount))) throw ApiError.conflict('An advance changed while paying; please retry');
      recovered.push(r);
    }
    const adjIds = [...payroll.bonuses, ...payroll.deductions].map((l) => l.adjustment).filter(Boolean);
    if (adjIds.length) {
      const res = await Adjustment.updateMany({ _id: { $in: adjIds }, status: 'pending' }, { $set: { status: 'applied', payroll: payroll._id } });
      if (res.modifiedCount !== adjIds.length) throw ApiError.conflict('An adjustment changed while paying; please retry');
    }
  } catch (err) {
    for (const r of recovered.reverse()) await unrecoverAdvance(r.advance, r.amount).catch(() => {});
    await Adjustment.updateMany({ payroll: payroll._id }, { $set: { status: 'pending' }, $unset: { payroll: 1 } }).catch(() => {});
    await Payroll.updateOne(
      { _id: id },
      { $set: { status: 'draft' }, $unset: { paidAt: 1, paidBy: 1, method: 1, reference: 1 } }
    );
    throw err;
  }
  return payroll;
}

// Undo a paid payslip (e.g. wrong amount): advance installments go back, adjustments become pending again.
export async function voidPayroll(id, reason) {
  const payroll = await Payroll.findOneAndUpdate(
    { _id: id, status: 'paid' },
    { $set: { status: 'void', voidedAt: new Date(), voidReason: reason } },
    { new: true }
  );
  if (!payroll) {
    const existing = await Payroll.findById(id).select('status');
    if (!existing) throw ApiError.notFound('Payroll not found');
    throw ApiError.conflict(`Only a paid payroll can be voided (this one is ${existing.status})`);
  }
  for (const r of payroll.advanceRecoveries) await unrecoverAdvance(r.advance, r.amount);
  await Adjustment.updateMany({ payroll: payroll._id }, { $set: { status: 'pending' }, $unset: { payroll: 1 } });
  return payroll;
}
