import Plant from '../models/Plant.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { getPagination, pageMeta } from '../utils/pagination.js';

const isStaff = (user) => user && ['admin', 'staff'].includes(user.role);

export const listPlants = asyncHandler(async (req, res) => {
  const pg = getPagination(req.query);
  const { q, category, minPrice, maxPrice } = req.query;

  const filter = {};
  if (!isStaff(req.user)) filter.isActive = true; // customers/guests sirf active plants dekhein
  if (category) filter.category = category;
  if (q) filter.$text = { $search: q };
  if (minPrice !== undefined || maxPrice !== undefined) {
    filter.price = {};
    if (minPrice !== undefined) filter.price.$gte = minPrice;
    if (maxPrice !== undefined) filter.price.$lte = maxPrice;
  }

  const [items, total] = await Promise.all([
    Plant.find(filter).sort(q ? { score: { $meta: 'textScore' } } : { createdAt: -1 }).skip(pg.skip).limit(pg.limit),
    Plant.countDocuments(filter),
  ]);

  res.json({ success: true, data: items, meta: pageMeta(pg, total) });
});

export const getPlant = asyncHandler(async (req, res) => {
  const plant = await Plant.findById(req.params.id);
  if (!plant || (!plant.isActive && !isStaff(req.user))) throw ApiError.notFound('Plant not found');
  res.json({ success: true, data: plant });
});

export const createPlant = asyncHandler(async (req, res) => {
  const plant = await Plant.create(req.body);
  res.status(201).json({ success: true, data: plant });
});

export const updatePlant = asyncHandler(async (req, res) => {
  const plant = await Plant.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true,
  });
  if (!plant) throw ApiError.notFound('Plant not found');
  res.json({ success: true, data: plant });
});

// Soft delete: purani bills/inventory references toot na jayein
export const deletePlant = asyncHandler(async (req, res) => {
  const plant = await Plant.findByIdAndUpdate(req.params.id, { isActive: false }, { new: true });
  if (!plant) throw ApiError.notFound('Plant not found');
  res.json({ success: true, message: 'Plant deactivated', data: plant });
});
