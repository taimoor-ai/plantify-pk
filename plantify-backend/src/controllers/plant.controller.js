import Plant from '../models/Plant.js';
import Condition from '../models/Condition.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { getPagination, pageMeta } from '../utils/pagination.js';
import { attachStock } from '../services/availability.js';

const isStaff = (user) => user && ['admin', 'staff'].includes(user.role);

// mlClasses (model ka internal mapping) customers ko nahi dikhana
const publicProjection = '-mlClasses';

// body mein jo condition ids hain wo sach mein maujood hon
async function assertConditionsExist(body) {
  const ids = [
    ...(body.mlClasses || []).map((c) => c.condition),
    ...(body.commonConditions || []).map((c) => c.condition),
  ]
    .filter(Boolean)
    .map(String);
  const unique = [...new Set(ids)];
  if (!unique.length) return;

  const found = await Condition.countDocuments({ _id: { $in: unique } });
  if (found !== unique.length) throw ApiError.badRequest('One or more condition ids do not exist');
}

export const listPlants = asyncHandler(async (req, res) => {
  const pg = getPagination(req.query);
  const { q, category, minPrice, maxPrice, sellable } = req.query;
  const staff = isStaff(req.user);

  const filter = {};
  if (!staff) {
    filter.isActive = true; // customers/guests sirf active plants dekhein
  }
  if (category) filter.category = category;
  if (sellable !== undefined) filter.isSellable = sellable;
  if (q) filter.$text = { $search: q };
  if (minPrice !== undefined || maxPrice !== undefined) {
    filter.price = {};
    if (minPrice !== undefined) filter.price.$gte = minPrice;
    if (maxPrice !== undefined) filter.price.$lte = maxPrice;
  }

  const [items, total] = await Promise.all([
    Plant.find(filter)
      .select(staff ? '' : publicProjection)
      .sort(q ? { score: { $meta: 'textScore' } } : { createdAt: -1 })
      .skip(pg.skip)
      .limit(pg.limit)
      .lean(),
    Plant.countDocuments(filter),
  ]);

  const data = await attachStock(items, { includeQuantity: staff });
  res.json({ success: true, data, meta: pageMeta(pg, total) });
});

export const getPlant = asyncHandler(async (req, res) => {
  const staff = isStaff(req.user);

  let query = Plant.findById(req.params.id)
    .select(staff ? '' : publicProjection)
    .populate('commonConditions.condition');
  if (staff) query = query.populate('mlClasses.condition');
  const plant = await query.lean();

  if (!plant || (!plant.isActive && !staff)) throw ApiError.notFound('Plant not found');

  const [data] = await attachStock([plant], { includeQuantity: staff });
  res.json({ success: true, data });
});

export const createPlant = asyncHandler(async (req, res) => {
  await assertConditionsExist(req.body);
  const plant = await Plant.create(req.body);
  res.status(201).json({ success: true, data: plant });
});

// find + set + save, taake validators (price/sellable, duplicate labels) update par bhi chalein
export const updatePlant = asyncHandler(async (req, res) => {
  await assertConditionsExist(req.body);

  const plant = await Plant.findById(req.params.id);
  if (!plant) throw ApiError.notFound('Plant not found');

  plant.set(req.body);
  await plant.save();
  res.json({ success: true, data: plant });
});

// Soft delete: purani bills/inventory references toot na jayein
export const deletePlant = asyncHandler(async (req, res) => {
  const plant = await Plant.findByIdAndUpdate(req.params.id, { isActive: false }, { new: true });
  if (!plant) throw ApiError.notFound('Plant not found');
  res.json({ success: true, message: 'Plant deactivated', data: plant });
});
