import { Router } from 'express';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import validate from '../middleware/validate.js';
import { resolveDetection } from '../controllers/detection.controller.js';

const router = Router();

const limiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests, please slow down' },
});

const resolveBody = z.object({
  label: z.string().trim().min(1).max(120),
  confidence: z.number().min(0).max(1).optional(),
});

// Public: guest bhi photo se plant pehchan sakta hai
router.post('/resolve', limiter, validate({ body: resolveBody }), resolveDetection);

export default router;
