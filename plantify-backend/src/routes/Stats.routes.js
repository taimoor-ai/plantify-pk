import { Router } from 'express';
import { protect, authorize } from '../middleware/auth.js';
import { getDashboardStats } from '../controllers/Stats.controller.js';

const router = Router();

router.use(protect, authorize('admin', 'staff'));
router.get('/', getDashboardStats);

export default router;

