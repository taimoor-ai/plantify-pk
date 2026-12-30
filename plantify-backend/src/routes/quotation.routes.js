import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import validate from '../middleware/validate.js';
import { protect, authorize } from '../middleware/auth.js';
import { requirePermission as can } from '../middleware/permission.js';
import ApiError from '../utils/ApiError.js';
import { SHARE_CODE_REGEX, normalizeShareCode } from '../utils/passportCode.js';
import { DISCOUNT_TYPES } from '../models/Bill.js';
import { QUOTATION_STATUSES } from '../models/Quotation.js';
import {
  createQuotation,
  listQuotations,
  getQuotation,
  updateQuotation,
  sendQuotation,
  setQuotationStatus,
  cancelQuotation,
  convertToBill,
  getPublicQuotation,
  uploadQuotationFile,
} from '../controllers/quotation.controller.js';

const router = Router();

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid id');
const idParam = z.object({ id: objectId });
const text = (max) => z.string().trim().max(max);
const money = z.number().min(0).max(10_000_000);
const url = text(500).url().startsWith('https://');
const date = z.coerce.date();
const fields = z.array(z.object({ label: text(60).min(1), value: text(300).optional() })).max(20);

const party = z.object({
  businessName: text(150).min(1),
  country: text(60).optional(),
  phone: text(30).optional(),
  email: text(120).email().optional(),
  address: text(300).optional(),
  city: text(80).optional(),
  postalCode: text(20).optional(),
  state: text(80).optional(),
  customFields: fields.optional(),
});

const place = z.object({
  name: text(150).optional(),
  country: text(60).optional(),
  address: text(300).optional(),
  city: text(80).optional(),
  postalCode: text(20).optional(),
  state: text(80).optional(),
});

const item = z
  .object({
    plant: objectId.optional(),
    section: objectId.optional(),
    kind: z.enum(['other_plant', 'custom']).optional(),
    affectsStock: z.boolean().optional(),
    name: text(150).min(1).optional(),
    description: text(1000).optional(),
    image: url.optional(),
    unit: text(20).optional(),
    unitPrice: money.optional(),
    quantity: z.number().int().min(1).max(100_000),
    taxRate: z.number().min(0).max(100).optional(),
    customFields: fields.optional(),
  })
  .refine((i) => i.plant || (i.name && i.unitPrice !== undefined), { message: 'An item without a plant id needs name and unitPrice' })
  .refine((i) => !(i.plant && i.kind), { message: 'kind is only for items without a plant id' });

const body = z.object({
  // "QT-" auto numbering ke liye reserved hai
  number: text(30).regex(/^(?!QT-)[A-Z0-9/-]+$/i, 'Letters, digits, "-" or "/"; "QT-" is reserved').optional(),
  title: text(80).min(1).optional(),
  logo: url.optional(),
  quotationDate: date.optional(),
  validTill: z.union([z.null(), date]).optional(),
  customFields: fields.optional(),
  from: party,
  client: party.optional(),
  customer: objectId.nullable().optional(),
  shipping: z
    .object({
      from: place.optional(),
      to: place.optional(),
      transporter: text(100).optional(),
      mode: text(40).optional(),
      vehicleNumber: text(30).optional(),
      challanNumber: text(40).optional(),
      challanDate: date.optional(),
      distanceKm: z.number().min(0).optional(),
    })
    .optional(),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).optional(),
  taxLabel: text(30).optional(),
  columns: z.array(z.object({ label: text(60).min(1), visible: z.boolean().optional() })).max(20).optional(),
  items: z.array(item).min(1, 'At least one item is required').max(100),
  discount: z
    .object({ type: z.enum(DISCOUNT_TYPES), value: z.number().min(0) })
    .refine((d) => d.type !== 'percent' || d.value <= 100, { message: 'Percent discount cannot exceed 100' })
    .optional(),
  deliveryCharge: money.optional(),
  totalFields: fields.optional(),
  showTotalQuantity: z.boolean().optional(),
  signature: z.object({ image: url.optional(), name: text(100).optional(), designation: text(100).optional() }).optional(),
  terms: z.array(text(500).min(1)).max(30).optional(),
  notes: text(1000).optional(),
  attachments: z.array(z.object({ name: text(150).optional(), url })).max(10).optional(),
  additionalInfo: text(2000).optional(),
  contact: z.object({ email: text(120).email().optional(), phone: text(30).optional(), note: text(300).optional() }).optional(),
  design: z.object({ template: text(40).optional(), color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional() }).optional(),
});

const listQuery = z.object({
  status: z.enum(QUOTATION_STATUSES).optional(),
  customer: objectId.optional(),
  q: text(60).optional(),
  from: date.optional(),
  to: date.optional(),
  page: z.string().optional(),
  limit: z.string().optional(),
});

const sendBody = z.object({ channel: z.enum(['email', 'link']).optional(), email: text(120).email().optional(), message: text(1000).optional() });
const statusBody = z.object({ status: z.enum(['accepted', 'rejected']) });
const cancelBody = z.object({ reason: text(300).optional() });
const codeParam = z.object({ code: z.preprocess(normalizeShareCode, z.string().regex(SHARE_CODE_REGEX, 'Invalid code')) });

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) =>
    ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(file.mimetype)
      ? cb(null, true)
      : cb(ApiError.badRequest('Only JPG, PNG, WebP or PDF files are allowed')),
});

router.get('/public/:code', validate({ params: codeParam }), getPublicQuotation); // login ke baghair

router.use(protect, authorize('admin', 'staff'), can('bills.manage'));

router.get('/', validate({ query: listQuery }), listQuotations);
router.post('/', validate({ body }), createQuotation);
router.post('/uploads', upload.single('file'), uploadQuotationFile);
router.get('/:id', validate({ params: idParam }), getQuotation);
router.patch('/:id', validate({ params: idParam, body: body.partial() }), updateQuotation);
router.post('/:id/send', validate({ params: idParam, body: sendBody }), sendQuotation);
router.post('/:id/status', validate({ params: idParam, body: statusBody }), setQuotationStatus);
router.post('/:id/convert', validate({ params: idParam }), convertToBill);
router.post('/:id/cancel', validate({ params: idParam, body: cancelBody }), cancelQuotation);

export default router;
