import { Router } from 'express';
import { z } from 'zod';
import validate from '../middleware/validate.js';
import { protect, optionalAuth, authorize } from '../middleware/auth.js';
import { requirePermission as can } from '../middleware/permission.js';
import { listPlants, getPlant, createPlant, updatePlant, deletePlant } from '../controllers/plant.controller.js';
import {
  PLANT_CATEGORIES,
  SEASONS,
  DIFFICULTY,
  PLACEMENT,
  SUNLIGHT_LEVELS,
  RISK_LEVELS,
} from '../models/Plant.js';
import { normalizeLabel } from '../utils/labels.js';
import multer from 'multer';
import ApiError from '../utils/ApiError.js';
import { uploadPlantImage } from '../controllers/plant.controller.js';



// router.use(protect, authorize('admin', 'staff')) ke BAAD, POST '/' se pehle:
const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) =>
    ['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)
      ? cb(null, true)
      : cb(ApiError.badRequest('Only JPG, PNG or WebP images are allowed')),
});

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid id');
const idParam = z.object({ id: objectId });
const text = (max = 500) => z.string().trim().max(max);

const careBody = z.object({
  difficulty: z.enum(DIFFICULTY).optional(),
  placement: z.enum(PLACEMENT).optional(),
  sunlight: z.object({ level: z.enum(SUNLIGHT_LEVELS).optional(), note: text(300).optional() }).optional(),
  water: z
    .object({
      intervalDays: z
        .object({ min: z.number().min(0).optional(), max: z.number().min(0).optional() })
        .optional(),
      overwateringRisk: z.enum(RISK_LEVELS).optional(),
      note: text().optional(),
    })
    .optional(),
  soil: text(300).optional(),
  temperature: z.object({ minC: z.number().optional(), maxC: z.number().optional() }).optional(),
  humidity: z.enum(RISK_LEVELS).optional(),
  fertilizer: z.object({ intervalDays: z.number().min(1).optional(), note: text(300).optional() }).optional(),
  toxicToPets: z.boolean().optional(),
  bestSeason: z.array(z.enum(SEASONS)).optional(),
  notes: text(1000).optional(),
});

const routineTask = z.object({
  task: z.string().trim().min(1).max(200),
  frequencyDays: z.number().min(1).optional(),
  season: z.enum(['all', ...SEASONS]).optional(),
  note: text().optional(),
});

// label ko normalize karke check karte hain: "Money Plant" -> "money_plant"
const mlClass = z.object({
  label: z
    .string()
    .transform(normalizeLabel)
    .pipe(z.string().regex(/^[a-z0-9_]+$/, 'label can only contain letters, numbers, spaces, - and _')),
  condition: objectId.nullable().optional(), // null/omit => healthy
});

const plantBody = z.object({
  name: z.string().trim().min(1).max(120),
  urduName: text(120).optional(),
  scientificName: text(160).optional(),
  family: text(120).optional(),
  localNames: z.array(text(120)).optional(),
  category: z.enum(PLANT_CATEGORIES).optional(),
  description: text(2000).optional(),
  images: z.array(z.string().trim()).optional(),
  tags: z.array(z.string().trim()).optional(),
  isSellable: z.boolean().optional(),
  price: z.number().min(0).optional(),
  care: careBody.optional(),
  careRoutine: z.array(routineTask).optional(),
  commonConditions: z.array(z.object({ condition: objectId, notes: text().optional() })).optional(),
  mlClasses: z.array(mlClass).optional(),
  isActive: z.boolean().optional(),
});

const listQuery = z.object({
  q: z.string().trim().optional(),
  category: z.enum(PLANT_CATEGORIES).optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  sellable: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  page: z.string().optional(),
  limit: z.string().optional(),
});

// Public catalog (website/app browse kar sakein), write sirf admin/staff
router.get('/', optionalAuth, validate({ query: listQuery }), listPlants);
router.get('/:id', optionalAuth, validate({ params: idParam }), getPlant);

router.use(protect, authorize('admin', 'staff'), can('products.manage'));
router.post('/images', upload.single('image'), uploadPlantImage);
router.post('/', validate({ body: plantBody }), createPlant);
router.patch('/:id', validate({ params: idParam, body: plantBody.partial() }), updatePlant);
router.delete('/:id', authorize('admin'), validate({ params: idParam }), deletePlant);


export default router;
