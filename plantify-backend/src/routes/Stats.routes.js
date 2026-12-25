import { Router } from 'express';
import { protect, authorize } from '../middleware/auth.js';
import { requirePermission as can } from '../middleware/permission.js';
import { getDashboardStats } from '../controllers/Stats.controller.js';

const router = Router();

router.use(protect, authorize('admin', 'staff'), can('reports.view'));
router.get('/', getDashboardStats);

export default router;

