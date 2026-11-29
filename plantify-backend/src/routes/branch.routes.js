import { Router } from 'express';
import { z } from 'zod';
import validate from '../middleware/validate.js';
import { protect, authorize, optionalAuth } from '../middleware/auth.js';
import { listBranches, branchMap, nearestBranches, getBranch, createBranch, updateBranch, deactivateBranch } from '../controllers/branch.controller.js';
import { PROVINCES, PK_BOUNDS } from '../models/Branch.js';

const router = Router();
const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid id');
const idParam = z.object({ id: objectId });
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM (24h)');
const lat = z.number().min(PK_BOUNDS.minLat).max(PK_BOUNDS.maxLat);
const lng = z.number().min(PK_BOUNDS.minLng).max(PK_BOUNDS.maxLng);

const body = z.object({
  name: z.string().trim().min(2).max(100),
  code: z.string().trim().min(2).max(12),
  isMain: z.boolean().optional(),
  isActive: z.boolean().optional(),
  address: z.string().trim().min(3).max(300),
  city: z.string().trim().min(2).max(80),
  province: z.enum(PROVINCES).optional(),
  phone: z.string().trim().max(20).optional(),
  email: z.string().trim().email().optional(),
  manager: objectId.optional(),
  location: z.object({ lat, lng }),
  openTime: hhmm.optional(),
  closeTime: hhmm.optional(),
  weeklyOff: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  services: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  images: z.array(z.string().url()).max(10).optional(),
  notes: z.string().trim().max(1000).optional(),
});
const update = body.partial().extend({ location: z.object({ lat, lng }).optional() }).refine((o) => Object.keys(o).length > 0, { message: 'Send at least one field to update' });

const listQuery = z.object({ city: z.string().trim().max(80).optional(), province: z.enum(PROVINCES).optional(), q: z.string().trim().max(60).optional(), includeInactive: z.enum(['true', 'false']).optional() });
const nearQuery = z.object({ lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180), limit: z.coerce.number().int().min(1).max(20).optional() });

// Public
router.get('/', optionalAuth, validate({ query: listQuery }), listBranches);
router.get('/map', branchMap); // GeoJSON, polled by the live map
router.get('/nearest', validate({ query: nearQuery }), nearestBranches);
router.get('/:id', optionalAuth, validate({ params: idParam }), getBranch);

// Admin
router.post('/', protect, authorize('admin'), validate({ body }), createBranch);
router.patch('/:id', protect, authorize('admin'), validate({ params: idParam, body: update }), updateBranch);
router.put('/:id', protect, authorize('admin'), validate({ params: idParam, body: update }), updateBranch);
router.delete('/:id', protect, authorize('admin'), validate({ params: idParam }), deactivateBranch);

export default router;
