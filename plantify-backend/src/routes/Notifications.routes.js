import { Router } from 'express';
import { protect, authorize } from '../middleware/auth.js';
import { getNotifications } from '../controllers/Notifications.controller.js';

const router = Router();
router.use(protect, authorize('admin', 'staff'));
router.get('/', getNotifications);
export default router;

