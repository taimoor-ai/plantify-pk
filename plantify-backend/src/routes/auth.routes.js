import { Router } from 'express';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import validate from '../middleware/validate.js';
import { protect, authorize } from '../middleware/auth.js';
import { register, login, me, createStaff } from '../controllers/auth.controller.js';
import { ROLES } from '../models/User.js';

const router = Router();

// Brute force se bachne ke liye
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many attempts, please try again later' },
});

const email = z.string().trim().toLowerCase().email();
const password = z.string().min(8, 'Password must be at least 8 characters').max(72);

const registerBody = z.object({
  name: z.string().trim().min(2).max(80),
  email,
  password,
  phone: z.string().trim().max(20).optional(),
});

const loginBody = z.object({ email, password: z.string().min(1) });

const staffBody = registerBody.extend({
  role: z.enum([ROLES.ADMIN, ROLES.STAFF]).default(ROLES.STAFF),
});

router.post('/register', authLimiter, validate({ body: registerBody }), register);
router.post('/login', authLimiter, validate({ body: loginBody }), login);
router.get('/me', protect, me);
router.post('/staff', protect, authorize(ROLES.ADMIN), validate({ body: staffBody }), createStaff);

export default router;
