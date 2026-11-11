import { Router } from 'express';
import { z } from 'zod';
import validate from '../middleware/validate.js';
import { protect, optionalAuth, authorize } from '../middleware/auth.js';
import { listPlants, getPlant, createPlant, updatePlant, deletePlant } from '../controllers/plant.controller.js';
import { PLANT_CATEGORIES } from '../models/Plant.js';

const router = Router();

const idParam = z.object({ id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid id') });

const plantBody = z.object({
  name: z.string().trim().min(1).max(120),
  urduName: z.string().trim().optional(),
  scientificName: z.string().trim().optional(),
  category: z.enum(PLANT_CATEGORIES).optional(),
  price: z.number().min(0),
  description: z.string().trim().max(2000).optional(),
  careInfo: z
    .object({
      water: z.string().trim().optional(),
      sunlight: z.string().trim().optional(),
      soil: z.string().trim().optional(),
      temperature: z.string().trim().optional(),
    })
    .optional(),
  images: z.array(z.string().trim()).optional(),
  tags: z.array(z.string().trim()).optional(),
  isActive: z.boolean().optional(),
});

const listQuery = z.object({
  q: z.string().trim().optional(),
  category: z.enum(PLANT_CATEGORIES).optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  page: z.string().optional(),
  limit: z.string().optional(),
});

// Public catalog (website/app browse kar sakein), write sirf admin/staff
router.get('/', optionalAuth, validate({ query: listQuery }), listPlants);
router.get('/:id', optionalAuth, validate({ params: idParam }), getPlant);

router.use(protect, authorize('admin', 'staff'));
router.post('/', validate({ body: plantBody }), createPlant);
router.patch('/:id', validate({ params: idParam, body: plantBody.partial() }), updatePlant);
router.delete('/:id', authorize('admin'), validate({ params: idParam }), deletePlant);

export default router;
