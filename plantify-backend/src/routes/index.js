import { Router } from 'express';
import authRoutes from './auth.routes.js';
import plantRoutes from './plant.routes.js';
import sectionRoutes from './section.routes.js';
import inventoryRoutes from './inventory.routes.js';
import conditionRoutes from './condition.routes.js';
import detectionRoutes from './detection.routes.js';
import customerRoutes from './customer.routes.js';
import billRoutes from './bill.routes.js';
import passportRoutes from './passport.routes.js';
import reviewRoutes from './review.routes.js';
import { employeeRouter, advanceRouter, adjustmentRouter, attendanceRouter, payrollRouter } from './hr.routes.js';

const router = Router();

router.get('/health', (_req, res) => {
  res.json({ success: true, status: 'ok', uptime: process.uptime() });
});

router.use('/auth', authRoutes);
router.use('/plants', plantRoutes);
router.use('/sections', sectionRoutes);
router.use('/inventory', inventoryRoutes);
router.use('/conditions', conditionRoutes);
router.use('/detections', detectionRoutes);
router.use('/customers', customerRoutes);
router.use('/bills', billRoutes);
router.use('/passports', passportRoutes);
router.use('/reviews', reviewRoutes);
router.use('/employees', employeeRouter);
router.use('/advances', advanceRouter);
router.use('/adjustments', adjustmentRouter);
router.use('/attendance', attendanceRouter);
router.use('/payroll', payrollRouter);


export default router;
