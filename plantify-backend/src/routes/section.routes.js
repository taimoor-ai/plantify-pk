import { Router } from 'express';
import { z } from 'zod';
import validate from '../middleware/validate.js';
import { protect, authorize } from '../middleware/auth.js';
import { requirePermission as can } from '../middleware/permission.js';
import {
  listSections,
  getSection,
  createSection,
  updateSection,
  deleteSection,
} from '../controllers/section.controller.js';

const router = Router();

const idParam = z.object({ id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid id') });

const sectionBody = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500).optional(),
  branch: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid id').optional(),
  watering: z
    .object({
      moistureThreshold: z.number().min(0).max(100).optional(),
      durationMinutes: z.number().min(1).optional(),
      skipIfRain: z.boolean().optional(),
    })
    .optional(),
  isActive: z.boolean().optional(),
});

router.use(protect, authorize('admin', 'staff'));

router.get('/', can('inventory.manage', 'irrigation.manage', 'bills.manage'), listSections);
router.get('/:id', can('inventory.manage', 'irrigation.manage', 'bills.manage'), validate({ params: idParam }), getSection);
router.post('/', can('inventory.manage', 'irrigation.manage'), validate({ body: sectionBody }), createSection);
const nonEmpty = (o) => Object.keys(o).length > 0;
const sectionUpdate = sectionBody.partial().refine(nonEmpty, { message: 'Send at least one field to update' });
router.patch('/:id', can('inventory.manage', 'irrigation.manage'), validate({ params: idParam, body: sectionUpdate }), updateSection);
router.put('/:id', can('inventory.manage', 'irrigation.manage'), validate({ params: idParam, body: sectionUpdate }), updateSection);
router.delete('/:id', can('inventory.manage', 'irrigation.manage'), authorize('admin'), validate({ params: idParam }), deleteSection);

export default router;
