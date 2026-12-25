import { Router } from 'express';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import validate from '../middleware/validate.js';
import { protect, authorize } from '../middleware/auth.js';
import { requirePermission as can } from '../middleware/permission.js';
import * as c from '../controllers/subscription.controller.js';

const router = Router();
// Public sign-up must not be usable to spam other people's inboxes
const limiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false, message: { success: false, message: 'Too many requests, try again later' } });
const email = z.string().trim().toLowerCase().email().max(254);
const link = z.object({ email, token: z.string().regex(/^[a-f0-9]{64}$/, 'Invalid token') });

router.post('/', limiter, validate({ body: z.object({ email, name: z.string().trim().max(100).optional() }) }), c.subscribe);
router.post('/confirm', limiter, validate({ body: link }), c.confirm);
router.post('/unsubscribe', limiter, validate({ body: link }), c.unsubscribe);
router.get('/', protect, authorize('admin', 'staff'), can('content.manage'), c.listSubscribers);

export default router;
