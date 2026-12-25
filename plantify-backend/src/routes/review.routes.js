import { Router } from 'express';
import { z } from 'zod';
import validate from '../middleware/validate.js';
import { protect, authorize } from '../middleware/auth.js';
import { requirePermission as can } from '../middleware/permission.js';
import { listPublicReviews, listAllReviews, moderateReview } from '../controllers/review.controller.js';
import { REVIEW_STATUSES } from '../models/Review.js';

const router = Router();
const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid id');

const publicQuery = z.object({ plant: objectId.optional(), page: z.string().optional(), limit: z.string().optional() });
const manageQuery = z.object({
  status: z.enum(REVIEW_STATUSES).optional(),
  plant: objectId.optional(),
  rating: z.coerce.number().int().min(1).max(5).optional(),
  page: z.string().optional(),
  limit: z.string().optional(),
});
const moderateBody = z
  .object({
    status: z.enum(REVIEW_STATUSES).optional(),
    reply: z.string().trim().min(1).max(1000).nullable().optional(),
  })
  .refine((b) => b.status !== undefined || b.reply !== undefined, { message: 'Send status and/or reply' });

// Public: published reviews (customers write them through the bill QR page, see /passports/share/...)
router.get('/', validate({ query: publicQuery }), listPublicReviews);

// Staff: moderation
router.get('/manage', protect, authorize('admin', 'staff'), can('content.manage'), validate({ query: manageQuery }), listAllReviews);
router.patch(
  '/:id',
  protect,
  authorize('admin', 'staff'),
  can('content.manage'),
  validate({ params: z.object({ id: objectId }), body: moderateBody }),
  moderateReview
);

export default router;
