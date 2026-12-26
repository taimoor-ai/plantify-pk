import { Router } from 'express';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import validate from '../middleware/validate.js';
import { protect, authorize } from '../middleware/auth.js';
import {
  register,
  login,
  me,
  createStaff,
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
  changePassword,
  adminLogin,
  listStaff,
  updatePermissions,
} from '../controllers/auth.controller.js';
import { ROLES } from '../models/User.js';
import { PERMISSIONS } from '../utils/permissions.js';

const router = Router();

// Brute-force protection (per IP); per-account lockout is handled in the controller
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

const permissions = z.array(z.enum(PERMISSIONS));

const staffBody = registerBody.extend({
  permissions: permissions.default([]),
  role: z.enum([ROLES.ADMIN, ROLES.STAFF]).default(ROLES.STAFF),
});

// Mail-sending routes get a tighter limit so they cannot be used to spam inboxes
const mailLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests, please try again later' },
});

const tokenBody = z.object({ token: z.string().trim().regex(/^[a-f0-9]{64}$/, 'Invalid token') });
const verifyBody = z.object({ email, otp: z.string().regex(/^\d{6}$/, 'OTP must be 6 digits') });
const emailBody = z.object({ email });
const resetBody = tokenBody.extend({ password });
const changeBody = z.object({ currentPassword: z.string().min(1).max(72), newPassword: password });

router.post('/register', authLimiter, validate({ body: registerBody }), register);
router.post('/login', authLimiter, validate({ body: loginBody }), login);
router.get('/me', protect, me);
router.post('/admin/login', authLimiter, validate({ body: loginBody }), adminLogin);
router.post('/verify-email', authLimiter, validate({ body: verifyBody }), verifyEmail);
router.post('/resend-verification', mailLimiter, validate({ body: emailBody }), resendVerification);
router.post('/forgot-password', mailLimiter, validate({ body: emailBody }), forgotPassword);
router.post('/reset-password', authLimiter, validate({ body: resetBody }), resetPassword);
router.post('/change-password', authLimiter, protect, validate({ body: changeBody }), changePassword);
router.post('/staff', protect, authorize(ROLES.ADMIN), validate({ body: staffBody }), createStaff);
router.get('/staff', protect, authorize(ROLES.ADMIN), listStaff);
router.patch('/staff/:id/permissions', protect, authorize(ROLES.ADMIN), validate({ body: z.object({ permissions }), params: z.object({ id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid id') }) }), updatePermissions);
export default router;
