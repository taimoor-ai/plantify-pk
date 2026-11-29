import Vehicle from '../models/Vehicle.js';
import Carriage from '../models/Carriage.js';
import Order from '../models/Order.js';
import Branch from '../models/Branch.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { getPagination, pageMeta } from '../utils/pagination.js';
import { nextNumber } from '../services/numbering.js';
import { transition } from '../services/orderFlow.js';

// ---------------------------------------------------------------- vehicles
export const createVehicle = asyncHandler(async (req, res) => {
  if (await Vehicle.exists({ plate: req.body.plate.toUpperCase() })) throw ApiError.conflict('A vehicle with this plate already exists');
  res.status(201).json({ success: true, data: await Vehicle.create(req.body) });
});

export const listVehicles = asyncHandler(async (req, res) => {
  const filter = req.query.all === 'true' ? {} : { isActive: true };
  res.json({ success: true, data: await Vehicle.find(filter).sort({ name: 1 }) });
});

export const updateVehicle = asyncHandler(async (req, res) => {
  const v = await Vehicle.findByIdAndUpdate(req.params.id, { $set: req.body }, { new: true, runValidators: true });
  if (!v) throw ApiError.notFound('Vehicle not found');
  res.json({ success: true, data: v });
});

export const deactivateVehicle = asyncHandler(async (req, res) => {
  if (await Carriage.exists({ vehicle: req.params.id, status: { $in: ['planned', 'loaded', 'in_transit'] } })) {
    throw ApiError.conflict('This vehicle has an open carriage; complete or cancel it first');
  }
  const v = await Vehicle.findByIdAndUpdate(req.params.id, { $set: { isActive: false } }, { new: true });
  if (!v) throw ApiError.notFound('Vehicle not found');
  res.json({ success: true, data: v });
});

// ---------------------------------------------------------------- carriages
async function mustGet(id) {
  const c = await Carriage.findById(id);
  if (!c) throw ApiError.notFound('Carriage not found');
  return c;
}

// Same atomic guard as orders: only change a carriage that is still in an allowed status
async function move(id, from, set) {
  const c = await Carriage.findOneAndUpdate({ _id: id, status: { $in: from } }, { $set: set }, { new: true });
  if (c) return c;
  const cur = await Carriage.findById(id).select('status');
  if (!cur) throw ApiError.notFound('Carriage not found');
  throw ApiError.conflict(`Carriage is ${cur.status}; allowed only from: ${from.join(', ')}`);
}

// Plants carried = sum of the attached orders' items, minus nothing: damage is reported separately
async function detail(c) {
  const orders = await Order.find({ _id: { $in: c.orders } }).select('number customerName phone address status items');
  const manifest = {};
  let totalPlants = 0;
  for (const o of orders) for (const i of o.items) {
    manifest[i.name] = (manifest[i.name] || 0) + i.quantity;
    totalPlants += i.quantity;
  }
  const damagedPlants = c.damage.reduce((n, d) => n + d.quantity, 0);
  const v = c.toObject();
  return { ...v, ordersDetail: orders, manifest: Object.entries(manifest).map(([name, quantity]) => ({ name, quantity })), totalPlants, damagedPlants };
}

export const createCarriage = asyncHandler(async (req, res) => {
  const b = req.body;
  const vehicle = await Vehicle.findOne({ _id: b.vehicle, isActive: true });
  if (!vehicle) throw ApiError.badRequest('Vehicle does not exist or is inactive');
  if (b.fromBranch && !(await Branch.exists({ _id: b.fromBranch, isActive: true }))) throw ApiError.badRequest('Branch does not exist');
  const c = await Carriage.create({
    ...b,
    driverName: b.driverName ?? vehicle.driverName,
    driverPhone: b.driverPhone ?? vehicle.driverPhone,
    number: await nextNumber('CAR'),
    createdBy: req.user._id,
  });
  res.status(201).json({ success: true, data: c });
});

export const listCarriages = asyncHandler(async (req, res) => {
  const pg = getPagination(req.query);
  const filter = {};
  for (const k of ['status', 'vehicle', 'plannedFor']) if (req.query[k]) filter[k] = req.query[k];
  const [items, total] = await Promise.all([
    Carriage.find(filter).populate('vehicle', 'name plate').sort({ createdAt: -1 }).skip(pg.skip).limit(pg.limit),
    Carriage.countDocuments(filter),
  ]);
  res.json({ success: true, data: items, meta: pageMeta(pg, total) });
});

export const getCarriage = asyncHandler(async (req, res) => {
  const c = await mustGet(req.params.id);
  res.json({ success: true, data: await detail(c) });
});

export const updateCarriage = asyncHandler(async (req, res) => {
  const c = await move(req.params.id, ['planned', 'loaded', 'in_transit'], req.body);
  res.json({ success: true, data: c });
});

export const addOrder = asyncHandler(async (req, res) => {
  const { orderId } = req.body;
  const order = await Order.findById(orderId).select('status fulfilment delivery.carriage');
  if (!order) throw ApiError.badRequest('Order does not exist');
  if (order.status !== 'packed' || order.fulfilment !== 'delivery') throw ApiError.conflict('Only packed delivery orders can be loaded on a carriage');
  if (order.delivery?.carriage) throw ApiError.conflict('Order is already on a carriage');

  // claim the order first (atomic), then attach it; undo the claim if the carriage moved on meanwhile
  const claimed = await Order.findOneAndUpdate({ _id: orderId, status: 'packed', 'delivery.carriage': { $exists: false } }, { $set: { 'delivery.carriage': req.params.id } });
  if (!claimed) throw ApiError.conflict('Order is already on a carriage');
  const c = await Carriage.findOneAndUpdate({ _id: req.params.id, status: { $in: ['planned', 'loaded'] } }, { $addToSet: { orders: orderId } }, { new: true });
  if (!c) {
    await Order.updateOne({ _id: orderId }, { $unset: { 'delivery.carriage': '' } });
    await mustGet(req.params.id); // 404 if missing
    throw ApiError.conflict('Carriage can no longer take orders');
  }
  res.json({ success: true, data: c });
});

export const removeOrder = asyncHandler(async (req, res) => {
  const c = await Carriage.findOneAndUpdate({ _id: req.params.id, status: { $in: ['planned', 'loaded'] } }, { $pull: { orders: req.params.orderId } }, { new: true });
  if (!c) { await mustGet(req.params.id); throw ApiError.conflict('Orders can only be removed before the carriage departs'); }
  await Order.updateOne({ _id: req.params.orderId, 'delivery.carriage': req.params.id }, { $unset: { 'delivery.carriage': '' } });
  res.json({ success: true, data: c });
});

export const load = asyncHandler(async (req, res) => {
  res.json({ success: true, data: await move(req.params.id, ['planned'], { status: 'loaded' }) });
});

export const depart = asyncHandler(async (req, res) => {
  const cur = await mustGet(req.params.id);
  if (!cur.orders.length) throw ApiError.badRequest('Add at least one order before departing');
  const c = await move(req.params.id, ['planned', 'loaded'], { status: 'in_transit', departedAt: new Date() });
  const failed = [];
  for (const id of c.orders) {
    try {
      await transition(id, ['packed'], 'dispatched', req.user, { set: { 'delivery.method': 'own_vehicle', 'delivery.carriage': c._id, 'delivery.dispatchedAt': new Date() }, note: `Carriage ${c.number}` });
    } catch (err) { failed.push({ order: id, reason: err.message }); }
  }
  res.json({ success: true, data: c, ...(failed.length ? { warnings: failed } : {}) });
});

export const complete = asyncHandler(async (req, res) => {
  const cur = await mustGet(req.params.id);
  const open = await Order.countDocuments({ _id: { $in: cur.orders }, status: 'dispatched' });
  if (open) throw ApiError.conflict(`${open} order(s) are still not delivered; deliver or return them first`);
  res.json({ success: true, data: await move(req.params.id, ['in_transit'], { status: 'completed', arrivedAt: new Date() }) });
});

export const cancel = asyncHandler(async (req, res) => {
  const c = await move(req.params.id, ['planned', 'loaded'], { status: 'cancelled', cancelReason: req.body.reason });
  await Order.updateMany({ _id: { $in: c.orders }, 'delivery.carriage': c._id }, { $unset: { 'delivery.carriage': '' } });
  res.json({ success: true, data: c });
});

export const reportDamage = asyncHandler(async (req, res) => {
  const c = await Carriage.findOneAndUpdate(
    { _id: req.params.id, status: { $in: ['in_transit', 'completed'] } },
    { $push: { damage: { ...req.body, reportedBy: req.user._id } } },
    { new: true }
  );
  if (!c) { await mustGet(req.params.id); throw ApiError.conflict('Damage can be reported once the carriage has departed'); }
  res.status(201).json({ success: true, data: c });
});
