import { Router } from 'express';
import { z } from 'zod';
import validate from '../middleware/validate.js';
import { protect, authorize } from '../middleware/auth.js';
import { DATE_REGEX, isRealDate } from '../utils/dates.js';
import { PAYMENT_METHODS } from '../models/Bill.js';
import { PURCHASE_STATUSES } from '../models/Purchase.js';
import * as c from '../controllers/supplier.controller.js';

// Costs and supplier balances are business-sensitive: admin only.
const guard = [protect, authorize('admin')];
const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid id');
const idParam = z.object({ id: objectId });
const date = z.string().refine(isRealDate, 'Use a real date as YYYY-MM-DD');
const money = z.number().positive().max(1_000_000_000);
const page = { page: z.string().optional(), limit: z.string().optional() };
const range = { from: date.optional(), to: date.optional() };
const reasonBody = z.object({ reason: z.string().trim().max(300).optional() }).default({});

// ---------------- suppliers
export const supplierRouter = Router();
const supplierBody = z.object({
  name: z.string().trim().min(2).max(120),
  contactPerson: z.string().trim().max(100).optional(),
  phone: z.string().trim().max(20).optional(),
  email: z.string().trim().email().optional(),
  address: z.string().trim().max(300).optional(),
  city: z.string().trim().max(80).optional(),
  category: z.string().trim().max(60).optional(),
  openingBalance: z.number().min(-1_000_000_000).max(1_000_000_000).optional(),
  notes: z.string().trim().max(1000).optional(),
  isActive: z.boolean().optional(),
});
const supplierUpdate = supplierBody.partial().refine((o) => Object.keys(o).length > 0, { message: 'Send at least one field to update' });

supplierRouter.use(guard);
supplierRouter.get('/', validate({ query: z.object({ q: z.string().trim().max(60).optional(), includeInactive: z.enum(['true', 'false']).optional(), ...page }) }), c.listSuppliers);
supplierRouter.post('/', validate({ body: supplierBody }), c.createSupplier);
supplierRouter.get('/:id', validate({ params: idParam }), c.getSupplier);
supplierRouter.get('/:id/statement', validate({ params: idParam, query: z.object(range) }), c.statement);
supplierRouter.patch('/:id', validate({ params: idParam, body: supplierUpdate }), c.updateSupplier);
supplierRouter.put('/:id', validate({ params: idParam, body: supplierUpdate }), c.updateSupplier);
supplierRouter.delete('/:id', validate({ params: idParam }), c.deactivateSupplier);

// ---------------- purchases
export const purchaseRouter = Router();
const line = z.object({
  plant: objectId.optional(),
  name: z.string().trim().min(1).max(150).optional(),
  quantity: z.number().int().min(1).max(1_000_000),
  unitCost: z.number().min(0).max(100_000_000),
  section: objectId.optional(), // with a plant: the stock is added here
  addToStock: z.boolean().optional(), // false: record the cost only
}).refine((l) => l.plant || l.name, { message: 'A line needs a plant or a name' }).refine((l) => !l.section || l.plant, { message: 'section only applies to plant lines' });
const purchaseBody = z.object({
  supplier: objectId,
  date: date.optional(),
  invoiceNumber: z.string().trim().max(60).optional(),
  items: z.array(line).max(100).optional(), // leave out to record the slip by its total only
  total: z.number().min(0).max(1_000_000_000).optional(), // slip total (the amount owed when there are no items)
  discount: z.number().min(0).optional(),
  notes: z.string().trim().max(1000).optional(),
}).refine((b) => b.items?.length || b.total !== undefined, { message: 'Send the items, or the slip total' });

purchaseRouter.use(guard);
purchaseRouter.get('/', validate({ query: z.object({ supplier: objectId.optional(), status: z.enum(PURCHASE_STATUSES).optional(), ...range, ...page }) }), c.listPurchases);
purchaseRouter.post('/', validate({ body: purchaseBody }), c.createPurchase);
purchaseRouter.get('/:id', validate({ params: idParam }), c.getPurchase);
purchaseRouter.post('/:id/deductions', validate({ params: idParam, body: z.object({ amount: money, date: date.optional(), description: z.string().trim().min(2).max(300) }) }), c.addDeduction);
purchaseRouter.delete('/:id/deductions/:deductionId', validate({ params: z.object({ id: objectId, deductionId: objectId }) }), c.removeDeduction);
purchaseRouter.post('/:id/cancel', validate({ params: idParam, body: reasonBody }), c.cancelPurchase);

// ---------------- payments to suppliers
export const supplierPaymentRouter = Router();
const paymentBody = z.object({
  supplier: objectId,
  purchase: objectId.optional(), // the slip this payment is for
  amount: money,
  date: date.optional(),
  method: z.enum(PAYMENT_METHODS).optional(),
  reference: z.string().trim().max(100).optional(),
  note: z.string().trim().max(300).optional(),
});

supplierPaymentRouter.use(guard);
supplierPaymentRouter.get('/', validate({ query: z.object({ supplier: objectId.optional(), status: z.enum(['active', 'cancelled']).optional(), ...range, ...page }) }), c.listPayments);
supplierPaymentRouter.post('/', validate({ body: paymentBody }), c.createPayment);
supplierPaymentRouter.post('/:id/cancel', validate({ params: idParam, body: reasonBody }), c.cancelPayment);
