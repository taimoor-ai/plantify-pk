// Mirrors the backend Zod schemas. Keep both sides in sync.
import { z } from "zod";

// MATCH THESE to the constants in your backend models
export const EMP_STATUS = ["active", "inactive", "terminated", "resigned"] as const;
export const KINDS = ["bonus", "deduction"] as const;
export const METHODS = ["cash", "bank", "easypaisa", "jazzcash"] as const;
export const ATTENDANCE = ["present", "absent", "leave", "half-day"] as const;
export const LEFT = ["terminated", "resigned"] as const;

const isRealDate = (s: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
};
const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, "Please select a value");
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use YYYY-MM, e.g. 2026-11");
const date = z.string().refine(isRealDate, "Use a real date as YYYY-MM-DD");
const money = z.number().positive().max(100_000_000);
const text = (max: number) => z.string().trim().max(max).optional();
const nonEmpty = (o: object) => Object.keys(o).length > 0;

export const employeeBody = z.object({
  name: z.string().trim().min(2).max(100),
  fatherName: text(100),
  phone: text(20),
  cnic: text(20),
  address: text(300),
  emergencyContact: z.object({ name: text(100), phone: text(20) }).optional(),
  designation: text(80),
  department: text(80),
  joiningDate: date,
  status: z.enum(EMP_STATUS).optional(),
  salary: z.number().min(0).max(100_000_000),
  workingDaysPerMonth: z.number().int().min(20).max(31).optional(),
  notes: text(1000),
});
export const employeeUpdate = employeeBody
  .partial()
  .extend({ leavingDate: date.optional(), salaryEffectiveFrom: date.optional(), salaryNote: text(200) })
  .refine(nonEmpty, { message: "Change at least one field" });
export const terminateBody = z.object({ leavingDate: date.optional(), status: z.enum(LEFT).optional(), note: text(300) });

export const advanceBody = z.object({
  employee: objectId, amount: money, date: date.optional(),
  method: z.enum(METHODS).optional(), reason: text(300), installment: money.optional(),
});
export const advanceUpdate = z
  .object({ installment: money.optional(), reason: text(300) })
  .refine(nonEmpty, { message: "Send installment and/or reason" });
export const reasonBody = z.object({ reason: text(300) });

export const adjustmentBody = z.object({ employee: objectId, kind: z.enum(KINDS), amount: money, month, reason: text(300) });
export const adjustmentUpdate = adjustmentBody
  .omit({ employee: true, kind: true })
  .partial()
  .refine(nonEmpty, { message: "Change at least one field" });

export const bulkBody = z.object({
  date,
  entries: z.array(z.object({ employee: objectId, status: z.enum(ATTENDANCE) })).min(1).max(500),
});

export const generateBody = z.object({ month, employee: objectId.optional() });
export const payBody = z.object({ method: z.enum(METHODS), reference: text(100), paidAt: date.optional() });