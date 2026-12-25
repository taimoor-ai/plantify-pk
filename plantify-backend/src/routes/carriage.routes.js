import { Router } from 'express';
import { z } from 'zod';
import validate from '../middleware/validate.js';
import { protect, authorize } from '../middleware/auth.js';
import { requirePermission as can } from '../middleware/permission.js';
import { VEHICLE_TYPES } from '../models/Vehicle.js';
import { CARRIAGE_STATUSES } from '../models/Carriage.js';
import * as c from '../controllers/carriage.controller.js';

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid id');
const idParam = z.object({ id: objectId });
const money = z.number().min(0).max(100_000_000);
const guard = [protect, authorize('admin', 'staff')];

const vehicleBody = z.object({
  name: z.string().trim().min(2).max(80),
  plate: z.string().trim().min(3).max(20),
  type: z.enum(VEHICLE_TYPES).optional(),
  ownership: z.enum(['own', 'hired']).optional(),
  capacityPlants: z.number().int().min(1).max(100000).optional(),
  driverName: z.string().trim().max(80).optional(),
  driverPhone: z.string().trim().max(20).optional(),
  branch: objectId.optional(),
  notes: z.string().trim().max(500).optional(),
});
const vehicleUpdate = vehicleBody.omit({ plate: true }).partial().extend({ isActive: z.boolean().optional() });

const trip = {
  driverName: z.string().trim().max(80).optional(),
  driverPhone: z.string().trim().max(20).optional(),
  destination: z.string().trim().max(200).optional(),
  plannedFor: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  distanceKm: z.number().min(0).max(10000).optional(),
  freightCost: money.optional(), fuelCost: money.optional(), otherCost: money.optional(),
  notes: z.string().trim().max(1000).optional(),
};
const carriageBody = z.object({ vehicle: objectId, fromBranch: objectId.optional(), ...trip });
const carriageUpdate = z.object(trip);
const listQuery = z.object({ status: z.enum(CARRIAGE_STATUSES).optional(), vehicle: objectId.optional(), plannedFor: z.string().optional(), page: z.string().optional(), limit: z.string().optional() });
const damageBody = z.object({ plantName: z.string().trim().min(1).max(120), quantity: z.number().int().min(1).max(100000), reason: z.string().trim().max(300).optional(), order: objectId.optional() });

export const vehicleRouter = Router();
vehicleRouter.use(...guard);
vehicleRouter.post('/', can('delivery.manage'), validate({ body: vehicleBody }), c.createVehicle);
vehicleRouter.get('/', can('delivery.manage'), validate({ query: z.object({ all: z.enum(['true', 'false']).optional() }) }), c.listVehicles);
vehicleRouter.patch('/:id', can('delivery.manage'), validate({ params: idParam, body: vehicleUpdate }), c.updateVehicle);
vehicleRouter.put('/:id', can('delivery.manage'), validate({ params: idParam, body: vehicleUpdate }), c.updateVehicle);
vehicleRouter.delete('/:id', can('delivery.manage'), validate({ params: idParam }), c.deactivateVehicle);

export const carriageRouter = Router();
carriageRouter.use(...guard);
carriageRouter.post('/', can('delivery.manage'), validate({ body: carriageBody }), c.createCarriage);
carriageRouter.get('/', can('delivery.manage'), validate({ query: listQuery }), c.listCarriages);
carriageRouter.get('/:id', can('delivery.manage'), validate({ params: idParam }), c.getCarriage);
carriageRouter.patch('/:id', can('delivery.manage'), validate({ params: idParam, body: carriageUpdate }), c.updateCarriage);
carriageRouter.post('/:id/orders', can('delivery.manage'), validate({ params: idParam, body: z.object({ orderId: objectId }) }), c.addOrder);
carriageRouter.delete('/:id/orders/:orderId', can('delivery.manage'), validate({ params: z.object({ id: objectId, orderId: objectId }) }), c.removeOrder);
carriageRouter.post('/:id/load', can('delivery.manage'), validate({ params: idParam }), c.load);
carriageRouter.post('/:id/depart', can('delivery.manage'), validate({ params: idParam }), c.depart);
carriageRouter.post('/:id/complete', can('delivery.manage'), validate({ params: idParam }), c.complete);
carriageRouter.post('/:id/cancel', can('delivery.manage'), validate({ params: idParam, body: z.object({ reason: z.string().trim().max(300).optional() }).default({}) }), c.cancel);
carriageRouter.post('/:id/damage', can('delivery.manage'), validate({ params: idParam, body: damageBody }), c.reportDamage);
