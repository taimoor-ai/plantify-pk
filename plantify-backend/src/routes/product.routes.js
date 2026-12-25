import { Router } from 'express';
import { z } from 'zod';
import validate from '../middleware/validate.js';
import { protect, authorize, optionalAuth } from '../middleware/auth.js';
import { requirePermission as can } from '../middleware/permission.js';
import { PRODUCT_TYPES } from '../models/Product.js';
import * as c from '../controllers/product.controller.js';

const router = Router();
const idParam = z.object({ id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid id') });
const staff = [protect, authorize('admin', 'staff'), can('products.manage')];

const body = z.object({
  name: z.string().trim().min(2).max(150),
  type: z.enum(PRODUCT_TYPES).optional(),
  description: z.string().trim().max(2000).optional(),
  includes: z.array(z.string().trim().min(1).max(120)).max(30).optional(),
  price: z.number().min(0).max(100_000_000),
  stock: z.number().int().min(0).max(1_000_000).optional(),
  lowStockThreshold: z.number().int().min(0).optional(),
  images: z.array(z.string().url()).max(10).optional(),
  isActive: z.boolean().optional(),
});
const createBody = body.extend({ notifySubscribers: z.boolean().optional() });
const update = body.partial().refine((o) => Object.keys(o).length > 0, { message: 'Send at least one field to update' });
const listQuery = z.object({ type: z.enum(PRODUCT_TYPES).optional(), q: z.string().trim().max(60).optional(), inStock: z.enum(['true', 'false']).optional(), includeInactive: z.enum(['true', 'false']).optional(), page: z.string().optional(), limit: z.string().optional() });

router.get('/', optionalAuth, validate({ query: listQuery }), c.listProducts);
router.get('/:id', optionalAuth, validate({ params: idParam }), c.getProduct);
router.post('/', ...staff, validate({ body: createBody }), c.createProduct);
router.patch('/:id', ...staff, validate({ params: idParam, body: update }), c.updateProduct);
router.put('/:id', ...staff, validate({ params: idParam, body: update }), c.updateProduct);
router.post('/:id/stock', ...staff, validate({ params: idParam, body: z.object({ delta: z.number().int().refine((n) => n !== 0, 'delta cannot be 0').refine((n) => Math.abs(n) <= 1_000_000) }) }), c.adjustStock);
router.delete('/:id', ...staff, validate({ params: idParam }), c.deactivateProduct);

export default router;
