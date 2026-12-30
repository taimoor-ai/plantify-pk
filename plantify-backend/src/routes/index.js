import { Router } from 'express';
import authRoutes from './auth.routes.js';
import plantRoutes from './plant.routes.js';
import sectionRoutes from './section.routes.js';
import inventoryRoutes from './inventory.routes.js';
import conditionRoutes from './condition.routes.js';
import detectionRoutes from './detection.routes.js';
import customerRoutes from './customer.routes.js';
import billRoutes from './bill.routes.js';
import quotationRoutes from './quotation.routes.js';
import passportRoutes from './passport.routes.js';
import reviewRoutes from './review.routes.js';
import branchRoutes from './branch.routes.js';
import faqRoutes from './faq.routes.js';
import { supplierRouter, purchaseRouter, supplierPaymentRouter } from './supplier.routes.js';
import productRoutes from './product.routes.js';
import subscriptionRoutes from './subscription.routes.js';
import orderRoutes from './order.routes.js';
import { vehicleRouter, carriageRouter } from './carriage.routes.js';
import { employeeRouter, advanceRouter, adjustmentRouter, attendanceRouter, payrollRouter } from './hr.routes.js';
import statsRoutes from './Stats.routes.js';

import notificationRoutes from './Notifications.routes.js';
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
router.use('/quotations', quotationRoutes);
router.use('/passports', passportRoutes);
router.use('/reviews', reviewRoutes);
router.use('/branches', branchRoutes);
router.use('/faqs', faqRoutes);
router.use('/suppliers', supplierRouter);
router.use('/purchases', purchaseRouter);
router.use('/supplier-payments', supplierPaymentRouter);
router.use('/products', productRoutes);
router.use('/subscriptions', subscriptionRoutes);
router.use('/orders', orderRoutes);
router.use('/vehicles', vehicleRouter);
router.use('/carriages', carriageRouter);
router.use('/employees', employeeRouter);
router.use('/advances', advanceRouter);
router.use('/adjustments', adjustmentRouter);
router.use('/attendance', attendanceRouter);
router.use('/payroll', payrollRouter);
router.use('/stats', statsRoutes)
router.use('/notifications', notificationRoutes);

export default router;
