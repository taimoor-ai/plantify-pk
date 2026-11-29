import Branch from '../models/Branch.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { distanceKm, isOpenNow } from '../utils/geo.js';

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const isStaff = (req) => ['admin', 'staff'].includes(req.user?.role);

// Public view: no manager/notes
const publicBranch = (b) => ({
  _id: b._id, name: b.name, code: b.code, isMain: b.isMain, address: b.address, city: b.city, province: b.province,
  phone: b.phone, email: b.email, location: b.location, openTime: b.openTime, closeTime: b.closeTime,
  weeklyOff: b.weeklyOff, services: b.services, images: b.images, isOpenNow: isOpenNow(b),
});

export const listBranches = asyncHandler(async (req, res) => {
  const { city, province, q } = req.query;
  const filter = isStaff(req) && req.query.includeInactive === 'true' ? {} : { isActive: true };
  if (city) filter.city = new RegExp(`^${escapeRegex(city)}$`, 'i');
  if (province) filter.province = province;
  if (q) filter.$or = [{ name: new RegExp(escapeRegex(q), 'i') }, { code: new RegExp(escapeRegex(q), 'i') }, { city: new RegExp(escapeRegex(q), 'i') }];
  const rows = await Branch.find(filter).sort({ isMain: -1, city: 1, name: 1 });
  res.json({ success: true, data: isStaff(req) ? rows.map((b) => ({ ...b.toObject(), isOpenNow: isOpenNow(b) })) : rows.map(publicBranch) });
});

// GeoJSON for the map. `isOpenNow` is computed on every call, so a map that polls this endpoint stays live.
export const branchMap = asyncHandler(async (_req, res) => {
  const rows = await Branch.find({ isActive: true });
  res.set('Cache-Control', 'public, max-age=15');
  res.json({
    type: 'FeatureCollection',
    generatedAt: new Date().toISOString(),
    features: rows.map((b) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [b.location.lng, b.location.lat] }, // GeoJSON order: lng, lat
      properties: { id: b._id, name: b.name, code: b.code, city: b.city, address: b.address, phone: b.phone, isMain: b.isMain, openTime: b.openTime, closeTime: b.closeTime, isOpenNow: isOpenNow(b) },
    })),
  });
});

// Nearest branches to the visitor: ?lat=33.6&lng=73.0&limit=3
export const nearestBranches = asyncHandler(async (req, res) => {
  const { lat, lng, limit = 3 } = req.query;
  const rows = await Branch.find({ isActive: true });
  const data = rows
    .map((b) => ({ ...publicBranch(b), distanceKm: Math.round(distanceKm(lat, lng, b.location.lat, b.location.lng) * 10) / 10 }))
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, limit);
  res.json({ success: true, data });
});

export const getBranch = asyncHandler(async (req, res) => {
  const b = await Branch.findById(req.params.id).populate('manager', 'name employeeId phone');
  if (!b || (!b.isActive && !isStaff(req))) throw ApiError.notFound('Branch not found');
  res.json({ success: true, data: isStaff(req) ? { ...b.toObject(), isOpenNow: isOpenNow(b) } : publicBranch(b) });
});

// Only one main branch: setting a new one clears the old flag
async function demoteOtherMains(id) {
  await Branch.updateMany({ isMain: true, _id: { $ne: id } }, { $set: { isMain: false } });
}

export const createBranch = asyncHandler(async (req, res) => {
  const b = await Branch.create(req.body);
  if (b.isMain) await demoteOtherMains(b._id);
  res.status(201).json({ success: true, data: b });
});

export const updateBranch = asyncHandler(async (req, res) => {
  const b = await Branch.findByIdAndUpdate(req.params.id, { $set: req.body }, { new: true, runValidators: true });
  if (!b) throw ApiError.notFound('Branch not found');
  if (req.body.isMain) await demoteOtherMains(b._id);
  res.json({ success: true, data: b });
});

// Soft delete: orders, carriages and employees keep their reference
export const deactivateBranch = asyncHandler(async (req, res) => {
  const b = await Branch.findByIdAndUpdate(req.params.id, { $set: { isActive: false, isMain: false } }, { new: true });
  if (!b) throw ApiError.notFound('Branch not found');
  res.json({ success: true, message: 'Branch deactivated', data: b });
});
