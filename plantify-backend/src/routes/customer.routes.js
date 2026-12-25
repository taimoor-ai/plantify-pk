import { Router } from 'express';
import { z } from 'zod';
import validate from '../middleware/validate.js';
import { protect, authorize } from '../middleware/auth.js';
import { requirePermission as can } from '../middleware/permission.js';
import {
  listCustomers,
  getCustomer,
  createCustomer,
  updateCustomer,
  deactivateCustomer,
} from '../controllers/customer.controller.js';
import { CUSTOMER_TYPES } from '../models/Customer.js';
import { normalizePhone, PHONE_REGEX } from '../utils/phone.js';

const router = Router();

const idParam = z.object({ id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid id') });

// Khali string ko "diya hi nahi" samjho (form se aksar '' aata hai)
const optional = (schema) => z.preprocess((v) => (v === '' ? undefined : v), schema.optional());

const phone = z
  .string()
  .transform(normalizePhone)
  .pipe(z.string().regex(PHONE_REGEX, 'Enter a valid phone number, e.g. 0300-1234567'));

const customerBody = z.object({
  name: z.string().trim().min(2).max(100),
  phone: optional(phone),
  email: optional(z.string().trim().toLowerCase().email()),
  address: optional(z.string().trim().max(300)),
  city: optional(z.string().trim().max(80)),
  companyName: optional(z.string().trim().max(120)),
  type: z.enum(CUSTOMER_TYPES).optional(),
  notes: optional(z.string().trim().max(1000)),
});

const listQuery = z.object({
  q: z.string().trim().max(100).optional(),
  type: z.enum(CUSTOMER_TYPES).optional(),
  includeInactive: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  page: z.string().optional(),
  limit: z.string().optional(),
});

router.use(protect, authorize('admin', 'staff'));

router.get('/', can('customers.manage', 'bills.manage'), validate({ query: listQuery }), listCustomers);
router.get('/:id', can('customers.manage', 'bills.manage'), validate({ params: idParam }), getCustomer);
router.post('/', can('customers.manage', 'bills.manage'), validate({ body: customerBody }), createCustomer);
router.patch('/:id', can('customers.manage'), validate({ params: idParam, body: customerBody.partial() }), updateCustomer);
router.delete('/:id', can('customers.manage'), authorize('admin'), validate({ params: idParam }), deactivateCustomer);

export default router;
