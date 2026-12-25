import { Router } from 'express';
import { z } from 'zod';
import validate from '../middleware/validate.js';
import { protect, authorize } from '../middleware/auth.js';
import { requirePermission as can } from '../middleware/permission.js';
import { listFaqs, createFaq, updateFaq, deleteFaq } from '../controllers/faq.controller.js';
import { FAQ_CATEGORIES } from '../models/Faq.js';

const router = Router();
const idParam = z.object({ id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid id') });
const body = z.object({
  question: z.string().trim().min(3).max(300),
  answer: z.string().trim().min(1).max(3000),
  urduQuestion: z.string().trim().max(300).optional(),
  urduAnswer: z.string().trim().max(3000).optional(),
  category: z.enum(FAQ_CATEGORIES).optional(),
  sortOrder: z.number().int().min(0).max(10000).optional(),
  isPublished: z.boolean().optional(),
});
const update = body.partial().refine((o) => Object.keys(o).length > 0, { message: 'Send at least one field to update' });
const query = z.object({ category: z.enum(FAQ_CATEGORIES).optional(), q: z.string().trim().max(60).optional() });
const staff = [protect, authorize('admin', 'staff'), can('content.manage')];

router.get('/', validate({ query }), listFaqs); // public: published only
router.get('/manage', ...staff, validate({ query }), listFaqs); // staff: includes unpublished
router.post('/', ...staff, validate({ body }), createFaq);
router.patch('/:id', ...staff, validate({ params: idParam, body: update }), updateFaq);
router.put('/:id', ...staff, validate({ params: idParam, body: update }), updateFaq);
router.delete('/:id', ...staff, validate({ params: idParam }), deleteFaq);

export default router;
