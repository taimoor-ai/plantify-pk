import { Router } from 'express';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import validate from '../middleware/validate.js';
import { protect, authorize } from '../middleware/auth.js';
import {
  getPublicPassport,
  lookupByBill,
  listPassports,
  getPassportDetails,
  addHistory,
  getQrPng,
} from '../controllers/passport.controller.js';
import { HISTORY_TYPES } from '../models/Passport.js';
import { normalizePassportCode, PASSPORT_CODE_REGEX } from '../utils/passportCode.js';

const router = Router();

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid id');

// "pp 7k4m 9qxe" bhi chalta hai
const codeParam = z.object({
  code: z
    .string()
    .transform(normalizePassportCode)
    .pipe(z.string().regex(PASSPORT_CODE_REGEX, 'Invalid Plant ID, e.g. PP-7K4M-9QXE')),
});
const billNumberParam = z.object({
  number: z.string().trim().regex(/^PL-\d{4}-\d{4,}$/i, 'Invalid bill number, e.g. PL-2026-0007'),
});

const limiter = (limit) =>
  rateLimit({
    windowMs: 60 * 1000,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: 'Too many requests, please slow down' },
  });

// ---------------- PUBLIC (login nahi chahiye). Kabhi customer/price/payments nahi dikhte ----------------
// Bill-number lookup par sakht limit: sequential numbers ko ek ek karke try karna mehnga ho
router.get('/bill/:number', limiter(15), validate({ params: billNumberParam }), lookupByBill);
router.get('/:code', limiter(120), validate({ params: codeParam }), getPublicPassport);

// ---------------- STAFF ----------------
router.use(protect, authorize('admin', 'staff'));

const listQuery = z.object({
  q: z.string().trim().max(60).optional(),
  status: z.enum(['active', 'void']).optional(),
  plant: objectId.optional(),
  bill: objectId.optional(),
  page: z.string().optional(),
  limit: z.string().optional(),
});

const historyBody = z
  .object({
    type: z.enum(HISTORY_TYPES.filter((t) => t !== 'sale')), // 'sale' sirf system banata hai
    title: z.string().trim().max(150).optional(),
    details: z.string().trim().max(2000).optional(),
    condition: objectId.optional(), // diagnosis ke liye
    confidence: z.number().min(0).max(1).optional(),
    photoUrl: z.string().trim().url().max(500).optional(),
    isPublic: z.boolean().optional(), // false => sirf staff ko dikhe
  })
  .refine((b) => b.title || b.details || b.condition, { message: 'Give a title, details or a condition' });

router.get('/', validate({ query: listQuery }), listPassports);
router.get('/:code/details', validate({ params: codeParam }), getPassportDetails);
router.get('/:code/qr', validate({ params: codeParam }), getQrPng);
router.post('/:code/history', validate({ params: codeParam, body: historyBody }), addHistory);

export default router;
