import { Router } from 'express';
import { z } from 'zod';
import validate from '../middleware/validate.js';
import { protect, optionalAuth, authorize } from '../middleware/auth.js';
import { requirePermission as can } from '../middleware/permission.js';
import {
  listConditions,
  getCondition,
  createCondition,
  updateCondition,
  deleteCondition,
} from '../controllers/condition.controller.js';
import { CONDITION_TYPES, SEVERITIES } from '../models/Condition.js';

const router = Router();

const idParam = z.object({ id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid id') });
const list = (max = 500) => z.array(z.string().trim().min(1).max(max));

const conditionBody = z.object({
  key: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]+$/, 'key can only contain a-z, 0-9 and _'),
  name: z.string().trim().min(1).max(120),
  urduName: z.string().trim().max(120).optional(),
  type: z.enum(CONDITION_TYPES).optional(),
  severity: z.enum(SEVERITIES).optional(),
  description: z.string().trim().max(2000).optional(),
  symptoms: list().optional(),
  causes: list().optional(),
  treatment: list().optional(),
  prevention: list().optional(),
  recoveryNote: z.string().trim().max(500).optional(),
  needsExpert: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

const listQuery = z.object({
  type: z.enum(CONDITION_TYPES).optional(),
  q: z.string().trim().max(100).optional(),
  page: z.string().optional(),
  limit: z.string().optional(),
});

// Bimariyon ki info public hai (app/website par dikhane ke liye), likhna sirf staff
router.get('/', optionalAuth, validate({ query: listQuery }), listConditions);
router.get('/:id', optionalAuth, validate({ params: idParam }), getCondition);

router.use(protect, authorize('admin', 'staff'), can('products.manage'));
router.post('/', validate({ body: conditionBody }), createCondition);
const nonEmpty = (o) => Object.keys(o).length > 0;
const conditionUpdate = conditionBody.partial().refine(nonEmpty, { message: 'Send at least one field to update' });
// PATCH and PUT are equivalent: both update only the fields that are sent
router.patch('/:id', validate({ params: idParam, body: conditionUpdate }), updateCondition);
router.put('/:id', validate({ params: idParam, body: conditionUpdate }), updateCondition);
router.delete('/:id', authorize('admin'), validate({ params: idParam }), deleteCondition);

export default router;
