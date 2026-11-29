import { Router } from 'express';
import { z } from 'zod';
import validate from '../middleware/validate.js';
import { protect, authorize } from '../middleware/auth.js';
import { MONTH_REGEX, DATE_REGEX, isRealDate } from '../utils/dates.js';
import { EMPLOYEE_STATUSES } from '../models/Employee.js';
import { ADVANCE_STATUSES } from '../models/Advance.js';
import { ADJUSTMENT_KINDS, ADJUSTMENT_CATEGORIES, ADJUSTMENT_STATUSES } from '../models/Adjustment.js';
import { ATTENDANCE_STATUSES } from '../models/Attendance.js';
import { PAYROLL_STATUSES } from '../models/Payroll.js';
import { PAYMENT_METHODS } from '../models/Bill.js';
import * as emp from '../controllers/employee.controller.js';
import * as adv from '../controllers/advance.controller.js';
import * as att from '../controllers/attendance.controller.js';
import * as pay from '../controllers/payroll.controller.js';

// Salary data is sensitive: every route here is admin-only.
const guard = [protect, authorize('admin')];

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid id');
const idParam = z.object({ id: objectId });
const month = z.string().regex(MONTH_REGEX, 'Use YYYY-MM, e.g. 2026-11');
const date = z.string().refine(isRealDate, 'Use a real date as YYYY-MM-DD');
const money = z.number().positive().max(100_000_000);
const page = { page: z.string().optional(), limit: z.string().optional() };
const nonEmpty = (o) => Object.keys(o).length > 0;
const phone = z.string().trim().max(20);

// ============================================================ employees
export const employeeRouter = Router();

const employeeBody = z.object({
  name: z.string().trim().min(2).max(100),
  fatherName: z.string().trim().max(100).optional(),
  phone: phone.optional(),
  cnic: z.string().trim().max(20).optional(),
  address: z.string().trim().max(300).optional(),
  emergencyContact: z.object({ name: z.string().trim().max(100).optional(), phone: phone.optional() }).optional(),
  designation: z.string().trim().max(80).optional(),
  department: z.string().trim().max(80).optional(),
  joiningDate: date,
  status: z.enum(EMPLOYEE_STATUSES).optional(),
  salary: z.number().min(0).max(100_000_000),
  workingDaysPerMonth: z.number().int().min(20).max(31).optional(),
  user: objectId.optional(),
  branch: objectId.optional(),
  notes: z.string().trim().max(1000).optional(),
});
const employeeUpdate = employeeBody
  .partial()
  .extend({
    leavingDate: date.optional(),
    salaryEffectiveFrom: date.optional(),
    salaryNote: z.string().trim().max(200).optional(),
  })
  .refine(nonEmpty, { message: 'Send at least one field to update' });

const employeeList = z.object({
  q: z.string().trim().max(60).optional(),
  status: z.enum(EMPLOYEE_STATUSES).optional(),
  department: z.string().trim().max(80).optional(),
  branch: objectId.optional(),
  ...page,
});
const terminateBody = z
  .object({ leavingDate: date.optional(), status: z.enum(['terminated', 'resigned']).optional(), note: z.string().trim().max(300).optional() })
  .default({});

employeeRouter.use(guard);
employeeRouter.get('/', validate({ query: employeeList }), emp.listEmployees);
employeeRouter.post('/', validate({ body: employeeBody }), emp.createEmployee);
employeeRouter.get('/:id', validate({ params: idParam }), emp.getEmployee);
employeeRouter.get('/:id/statement', validate({ params: idParam }), emp.getStatement);
employeeRouter.patch('/:id', validate({ params: idParam, body: employeeUpdate }), emp.updateEmployee);
employeeRouter.put('/:id', validate({ params: idParam, body: employeeUpdate }), emp.updateEmployee);
employeeRouter.post('/:id/terminate', validate({ params: idParam, body: terminateBody }), emp.terminateEmployee);
employeeRouter.delete('/:id', validate({ params: idParam }), emp.terminateEmployee); // soft: record is kept

// ============================================================ advances
export const advanceRouter = Router();

const advanceBody = z.object({
  employee: objectId,
  amount: money,
  date: date.optional(),
  method: z.enum(PAYMENT_METHODS).optional(),
  reason: z.string().trim().max(300).optional(),
  installment: money.optional(),
});
const advanceUpdate = z
  .object({ installment: money.optional(), reason: z.string().trim().max(300).optional() })
  .refine(nonEmpty, { message: 'Send installment and/or reason' });
const advanceList = z.object({ employee: objectId.optional(), status: z.enum(ADVANCE_STATUSES).optional(), ...page });
const reasonBody = z.object({ reason: z.string().trim().max(300).optional() }).default({});

advanceRouter.use(guard);
advanceRouter.get('/', validate({ query: advanceList }), adv.listAdvances);
advanceRouter.post('/', validate({ body: advanceBody }), adv.createAdvance);
advanceRouter.get('/:id', validate({ params: idParam }), adv.getAdvance);
advanceRouter.patch('/:id', validate({ params: idParam, body: advanceUpdate }), adv.updateAdvance);
advanceRouter.post('/:id/cancel', validate({ params: idParam, body: reasonBody }), adv.cancelAdvance);

// ============================================================ adjustments (bonus / deduction)
export const adjustmentRouter = Router();

const adjustmentBody = z.object({
  employee: objectId,
  kind: z.enum(ADJUSTMENT_KINDS),
  category: z.enum(ADJUSTMENT_CATEGORIES).optional(),
  amount: money,
  month,
  reason: z.string().trim().max(300).optional(),
});
const adjustmentUpdate = adjustmentBody
  .omit({ employee: true, kind: true })
  .partial()
  .refine(nonEmpty, { message: 'Send at least one field to update' });
const adjustmentList = z.object({
  employee: objectId.optional(),
  month: month.optional(),
  kind: z.enum(ADJUSTMENT_KINDS).optional(),
  status: z.enum(ADJUSTMENT_STATUSES).optional(),
  ...page,
});

adjustmentRouter.use(guard);
adjustmentRouter.get('/', validate({ query: adjustmentList }), adv.listAdjustments);
adjustmentRouter.post('/', validate({ body: adjustmentBody }), adv.createAdjustment);
adjustmentRouter.patch('/:id', validate({ params: idParam, body: adjustmentUpdate }), adv.updateAdjustment);
adjustmentRouter.delete('/:id', validate({ params: idParam }), adv.cancelAdjustment);

// ============================================================ attendance
export const attendanceRouter = Router();

const markBody = z.object({
  employee: objectId,
  date,
  status: z.enum(ATTENDANCE_STATUSES),
  note: z.string().trim().max(200).optional(),
});
const bulkBody = z.object({
  date,
  entries: z
    .array(z.object({ employee: objectId, status: z.enum(ATTENDANCE_STATUSES), note: z.string().trim().max(200).optional() }))
    .min(1)
    .max(500),
});
const attendanceList = z.object({
  employee: objectId.optional(),
  month: month.optional(),
  from: date.optional(),
  to: date.optional(),
  status: z.enum(ATTENDANCE_STATUSES).optional(),
});
const summaryQuery = z.object({ month });

attendanceRouter.use(guard);
attendanceRouter.get('/', validate({ query: attendanceList }), att.listAttendance);
attendanceRouter.get('/summary', validate({ query: summaryQuery }), att.monthSummary);
attendanceRouter.put('/', validate({ body: markBody }), att.markAttendance);
attendanceRouter.post('/bulk', validate({ body: bulkBody }), att.markBulk);

// ============================================================ payroll
export const payrollRouter = Router();

const generateBody = z.object({ month, employee: objectId.optional() });
const payBody = z.object({
  method: z.enum(PAYMENT_METHODS),
  reference: z.string().trim().max(100).optional(),
  paidAt: z.coerce.date().optional(),
});
const payrollList = z.object({ month: month.optional(), employee: objectId.optional(), status: z.enum(PAYROLL_STATUSES).optional(), ...page });
const voidBody = z.object({ reason: z.string().trim().max(300).optional() }).default({});

payrollRouter.use(guard);
payrollRouter.get('/', validate({ query: payrollList }), pay.listPayrolls);
payrollRouter.post('/generate', validate({ body: generateBody }), pay.generate);
payrollRouter.get('/:id', validate({ params: idParam }), pay.getPayroll);
payrollRouter.post('/:id/pay', validate({ params: idParam, body: payBody }), pay.pay);
payrollRouter.post('/:id/void', validate({ params: idParam, body: voidBody }), pay.voidIt);
payrollRouter.delete('/:id', validate({ params: idParam }), pay.discardDraft);
