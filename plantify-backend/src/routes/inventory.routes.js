import { Router } from 'express';
import { z } from 'zod';
import validate from '../middleware/validate.js';
import { protect, authorize } from '../middleware/auth.js';
import { requirePermission as can } from '../middleware/permission.js';
import {
  listInventory,
  getInventory,
  createInventory,
  updateInventory,
  adjustInventory,
  deleteInventory,
  transferInventory,
} from '../controllers/inventory.controller.js';

const router = Router();

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid id');
const idParam = z.object({ id: objectId });

const createBody = z.object({
  plant: objectId,
  section: objectId,
  quantity: z.number().int().min(0).default(0),
  lowStockThreshold: z.number().int().min(0).optional(),
});

const updateBody = z
  .object({
    quantity: z.number().int().min(0).optional(),
    lowStockThreshold: z.number().int().min(0).optional(),
  })
  .refine((o) => Object.keys(o).length > 0, { message: 'Send quantity and/or lowStockThreshold' });

// Move stock of one plant from one section to another
const transferBody = z
  .object({
    plant: objectId,
    fromSection: objectId,
    toSection: objectId,
    quantity: z.number().int().min(1),
  })
  .refine((b) => b.fromSection !== b.toSection, { message: 'fromSection and toSection must differ' });

const adjustBody = z.object({
  delta: z
    .number()
    .int()
    .refine((n) => n !== 0, 'delta cannot be 0'),
});

const listQuery = z.object({
  plant: objectId.optional(),
  section: objectId.optional(),
  lowStock: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  page: z.string().optional(),
  limit: z.string().optional(),
});

router.use(protect, authorize('admin', 'staff'));

router.get('/', can('inventory.manage', 'bills.manage'), validate({ query: listQuery }), listInventory);
router.post('/transfer', can('inventory.manage'), validate({ body: transferBody }), transferInventory); // before /:id routes
router.get('/:id', can('inventory.manage', 'bills.manage'), validate({ params: idParam }), getInventory);
router.post('/', can('inventory.manage'), validate({ body: createBody }), createInventory);
router.patch('/:id', can('inventory.manage'), validate({ params: idParam, body: updateBody }), updateInventory);
router.put('/:id', can('inventory.manage'), validate({ params: idParam, body: updateBody }), updateInventory);
router.patch('/:id/adjust', can('inventory.manage'), validate({ params: idParam, body: adjustBody }), adjustInventory);
router.delete('/:id', can('inventory.manage'), authorize('admin'), validate({ params: idParam }), deleteInventory);

export default router;
