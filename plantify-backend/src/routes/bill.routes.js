import { Router } from 'express';
import { z } from 'zod';
import validate from '../middleware/validate.js';
import { protect, authorize } from '../middleware/auth.js';
import { requirePermission as can } from '../middleware/permission.js';
import {
  createBill,
  listBills,
  getBill,
  getBillByNumber,
  updateBill,
  confirm,
  addBillPayment,
  convert,
  cancel,
} from '../controllers/bill.controller.js';
import { listBillPassports, issueBillPassports, getBillShare, getBillQrPng } from '../controllers/passport.controller.js';
import { BILL_TYPES, BILL_STATUSES, DISCOUNT_TYPES, PAYMENT_METHODS } from '../models/Bill.js';

const router = Router();

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid id');
const idParam = z.object({ id: objectId });
const numberParam = z.object({
  number: z.string().trim().regex(/^(PL|QT)-\d{4}-\d{4,}$/i, 'Invalid bill number, e.g. PL-2026-0007'),
});

// 1) Catalog ki plant:  { plant, quantity, section?, unitPrice?, affectsStock? }
// 2) Catalog mein nahi:  { kind: "other_plant", name, unitPrice, quantity }   (track hoti hai, stock nahi ghatta)
// 3) Custom (pot, khaad, service): { name, unitPrice, quantity }   (kind likhna zaroori nahi)
const item = z
  .object({
    plant: objectId.optional(),
    section: objectId.optional(),
    kind: z.enum(['other_plant', 'custom']).optional(), // sirf plant id ke baghair wali lines ke liye
    affectsStock: z.boolean().optional(), // false => catalog plant ho kar bhi stock na ghatao
    name: z.string().trim().min(1).max(150).optional(),
    unitPrice: z.number().min(0).max(10_000_000).optional(),
    quantity: z.number().int().min(1).max(100_000),
    taxRate: z.number().min(0).max(100).optional(),
  })
  .refine((i) => i.plant || (i.name && i.unitPrice !== undefined), {
    message: 'An item without a plant id needs name and unitPrice',
  })
  .refine((i) => !(i.plant && i.kind), { message: 'kind is only for items without a plant id' });

const discount = z
  .object({
    type: z.enum(DISCOUNT_TYPES),
    value: z.number().min(0),
  })
  .refine((d) => d.type !== 'percent' || d.value <= 100, { message: 'Percent discount cannot exceed 100' });

const billBody = z.object({
  type: z.enum(BILL_TYPES).optional(),
  customer: objectId.nullable().optional(), // optional: bina customer ke bhi bill ban sakti hai
  items: z.array(item).min(1, 'At least one item is required').max(100),
  discount: discount.optional(),
  deliveryCharge: z.number().min(0).optional(),
  notes: z.string().trim().max(1000).optional(),
  validUntil: z.coerce.date().optional(), // sirf quotation
});

const updateBody = billBody.omit({ type: true }).partial();

const listQuery = z.object({
  type: z.enum(BILL_TYPES).optional(),
  status: z.enum(BILL_STATUSES).optional(),
  customer: objectId.optional(),
  q: z.string().trim().max(30).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  page: z.string().optional(),
  limit: z.string().optional(),
});

const cancelBody = z.object({ reason: z.string().trim().max(300).optional() });

const paymentBody = z.object({
  amount: z.number().positive().max(1_000_000_000),
  method: z.enum(PAYMENT_METHODS),
  reference: z.string().trim().max(100).optional(), // transaction id / cheque number
  note: z.string().trim().max(300).optional(),
});

// Confirm ke saath chahein to pehli payment bhi (counter par paise lete waqt)
const confirmBody = z.object({ payment: paymentBody.optional() });

// ?qr=true => har pasport ke saath QR image (data URL), bill par print karne ke liye
const qrQuery = z.object({
  qr: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});

router.use(protect, authorize('admin', 'staff')); // Bills poori tarah staff-only; kuch public nahi

router.get('/', can('bills.manage'), validate({ query: listQuery }), listBills);
router.post('/', can('bills.manage'), validate({ body: billBody }), createBill);
router.get('/number/:number', can('bills.manage'), validate({ params: numberParam }), getBillByNumber); // /:id se pehle
router.get('/:id', can('bills.manage'), validate({ params: idParam }), getBill);
router.patch('/:id', can('bills.manage'), validate({ params: idParam, body: updateBody }), updateBill);
router.post('/:id/confirm', can('bills.manage'), validate({ params: idParam, body: confirmBody }), confirm);
router.post('/:id/payments', can('bills.manage'), validate({ params: idParam, body: paymentBody }), addBillPayment);
router.post('/:id/convert', can('bills.manage'), validate({ params: idParam }), convert);
router.get('/:id/passports', can('bills.manage'), validate({ params: idParam, query: qrQuery }), listBillPassports);
router.get('/:id/share', can('bills.manage'), validate({ params: idParam }), getBillShare);
router.get('/:id/qr', can('bills.manage'), validate({ params: idParam }), getBillQrPng);
router.post('/:id/passports', can('bills.manage'), validate({ params: idParam, query: qrQuery }), issueBillPassports);
router.post('/:id/cancel', can('bills.manage'), validate({ params: idParam, body: cancelBody }), cancel);

export default router;
