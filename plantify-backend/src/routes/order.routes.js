import { Router } from 'express';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import validate from '../middleware/validate.js';
import { protect, authorize } from '../middleware/auth.js';
import { requirePermission as can } from '../middleware/permission.js';
import { ORDER_STATUSES, FULFILMENT, ORDER_PAYMENT_METHODS } from '../models/Order.js';
import { PAYMENT_METHODS } from '../models/Bill.js';
import * as c from '../controllers/order.controller.js';

const router = Router();
const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid id');
const idParam = z.object({ id: objectId });
const page = { page: z.string().optional(), limit: z.string().optional() };
const reasonBody = z.object({ reason: z.string().trim().max(300).optional() }).default({});
const staff = authorize('admin', 'staff');

const placeBody = z.object({
  items: z.array(z.object({ plant: objectId, quantity: z.number().int().min(1).max(1000) })).min(1).max(50),
  fulfilment: z.enum(FULFILMENT).optional(),
  name: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().min(10).max(20),
  address: z.object({ line: z.string().trim().min(3).max(300), city: z.string().trim().min(2).max(80), landmark: z.string().trim().max(150).optional() }).optional(),
  branch: objectId.optional(),
  paymentMethod: z.enum(ORDER_PAYMENT_METHODS).optional(),
  notes: z.string().trim().max(500).optional(),
});
const placeLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false, message: { success: false, message: 'Too many orders, please try again later' } });

const listQuery = z.object({
  status: z.enum(ORDER_STATUSES).optional(), branch: objectId.optional(), fulfilment: z.enum(FULFILMENT).optional(),
  q: z.string().trim().max(40).optional(), from: z.coerce.date().optional(), to: z.coerce.date().optional(), ...page,
});
const confirmBody = z.object({ deliveryCharge: z.number().min(0).max(1_000_000).optional(), branch: objectId.optional() }).default({});
const dispatchBody = z
  .object({
    method: z.enum(['courier', 'rider']),
    courier: z.string().trim().max(80).optional(),
    trackingNumber: z.string().trim().max(80).optional(),
    riderName: z.string().trim().max(80).optional(),
    riderPhone: z.string().trim().max(20).optional(),
    expectedAt: z.coerce.date().optional(),
  })
  .refine((d) => d.method !== 'courier' || d.courier, { message: 'A courier dispatch needs the courier name' })
  .refine((d) => d.method !== 'rider' || d.riderName, { message: 'A rider dispatch needs riderName' });
const deliverBody = z.object({ receivedBy: z.string().trim().max(100).optional(), collectedAmount: z.number().positive().optional() }).default({});
const payBody = z.object({ amount: z.number().positive().max(1_000_000_000), method: z.enum(PAYMENT_METHODS), reference: z.string().trim().max(100).optional(), note: z.string().trim().max(300).optional() });

router.use(protect);

// Customer (any logged-in account)
router.post('/', placeLimiter, validate({ body: placeBody }), c.placeOrder);
router.get('/mine', validate({ query: z.object({ status: z.enum(ORDER_STATUSES).optional(), ...page }) }), c.myOrders);
router.get('/mine/:id', validate({ params: idParam }), c.myOrder);
router.post('/mine/:id/cancel', validate({ params: idParam, body: reasonBody }), c.cancelMine);

// Staff
router.get('/', staff, can('orders.view', 'orders.update'), validate({ query: listQuery }), c.listOrders);
router.get('/:id', staff, can('orders.view', 'orders.update'), validate({ params: idParam }), c.getOrder);
router.post('/:id/confirm', staff, can('orders.update'), validate({ params: idParam, body: confirmBody }), c.confirm);
router.post('/:id/pack', staff, can('orders.update'), validate({ params: idParam }), c.pack);
router.post('/:id/dispatch', staff, can('orders.update'), validate({ params: idParam, body: dispatchBody }), c.dispatch);
router.post('/:id/deliver', staff, can('orders.update'), validate({ params: idParam, body: deliverBody }), c.deliver);
router.post('/:id/cancel', staff, can('orders.update'), validate({ params: idParam, body: reasonBody }), c.cancel);
router.post('/:id/return', staff, can('orders.update'), validate({ params: idParam, body: reasonBody }), c.returned);
router.post('/:id/payments', staff, can('orders.update'), validate({ params: idParam, body: payBody }), c.pay);

export default router;
