import Condition from '../models/Condition.js';
import Plant from '../models/Plant.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { getPagination, pageMeta } from '../utils/pagination.js';

const isStaff = (user) => user && ['admin', 'staff'].includes(user.role);

export const listConditions = asyncHandler(async (req, res) => {
  const pg = getPagination(req.query);
  const { type, q } = req.query;

  const filter = {};
  if (!isStaff(req.user)) filter.isActive = true;
  if (type) filter.type = type;
  if (q) filter.$or = [{ name: new RegExp(escapeRegex(q), 'i') }, { key: new RegExp(escapeRegex(q), 'i') }];

  const [items, total] = await Promise.all([
    Condition.find(filter).sort({ name: 1 }).skip(pg.skip).limit(pg.limit),
    Condition.countDocuments(filter),
  ]);
  res.json({ success: true, data: items, meta: pageMeta(pg, total) });
});

export const getCondition = asyncHandler(async (req, res) => {
  const condition = await Condition.findById(req.params.id);
  if (!condition || (!condition.isActive && !isStaff(req.user))) throw ApiError.notFound('Condition not found');
  res.json({ success: true, data: condition });
});

export const createCondition = asyncHandler(async (req, res) => {
  const condition = await Condition.create(req.body);
  res.status(201).json({ success: true, data: condition });
});

export const updateCondition = asyncHandler(async (req, res) => {
  const condition = await Condition.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true,
  });
  if (!condition) throw ApiError.notFound('Condition not found');
  res.json({ success: true, data: condition });
});

export const deleteCondition = asyncHandler(async (req, res) => {
  const id = req.params.id;
  const used = await Plant.exists({ $or: [{ 'mlClasses.condition': id }, { 'commonConditions.condition': id }] });
  if (used) throw ApiError.conflict('Condition is used by a plant; remove it from the plant first');

  const condition = await Condition.findByIdAndDelete(id);
  if (!condition) throw ApiError.notFound('Condition not found');
  res.json({ success: true, message: 'Condition deleted' });
});

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
