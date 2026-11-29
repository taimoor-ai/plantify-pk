import Product from '../models/Product.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { getPagination, pageMeta } from '../utils/pagination.js';
import { announceNewStock } from '../services/newsletter.js';

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const isStaff = (req) => ['admin', 'staff'].includes(req.user?.role);
// Customers see whether it is in stock, not how many
const publicView = (p) => { const o = p.toObject(); delete o.stock; delete o.lowStockThreshold; delete o.createdBy; delete o.announcedAt; return o; };

// First time a product is active and has stock, the subscribers are told (atomic: never twice)
async function announceIfNew(id) {
  const p = await Product.findOneAndUpdate({ _id: id, isActive: true, stock: { $gt: 0 }, announcedAt: null }, { $set: { announcedAt: new Date() } }, { new: true });
  if (!p) return undefined;
  return announceNewStock({ kind: p.type === 'kit' ? 'kit' : 'product', name: p.name, price: p.price, description: p.description, path: `/products/${p._id}` });
}

export const listProducts = asyncHandler(async (req, res) => {
  const pg = getPagination(req.query);
  const { type, q, inStock, includeInactive } = req.query;
  const filter = isStaff(req) && includeInactive === 'true' ? {} : { isActive: true };
  if (type) filter.type = type;
  if (inStock === 'true') filter.stock = { $gt: 0 };
  if (q) filter.name = new RegExp(escapeRegex(q), 'i');
  const [items, total] = await Promise.all([
    Product.find(filter).sort({ createdAt: -1 }).skip(pg.skip).limit(pg.limit),
    Product.countDocuments(filter),
  ]);
  res.json({ success: true, data: isStaff(req) ? items : items.map(publicView), meta: pageMeta(pg, total) });
});

export const getProduct = asyncHandler(async (req, res) => {
  const p = await Product.findById(req.params.id);
  if (!p || (!p.isActive && !isStaff(req))) throw ApiError.notFound('Product not found');
  res.json({ success: true, data: isStaff(req) ? p : publicView(p) });
});

export const createProduct = asyncHandler(async (req, res) => {
  const { notifySubscribers = true, ...data } = req.body;
  const p = await Product.create({ ...data, createdBy: req.user._id });
  // notifySubscribers:false marks it as announced already, so it never mails anyone later either
  if (!notifySubscribers) await Product.updateOne({ _id: p._id }, { $set: { announcedAt: new Date() } });
  const subscribersNotified = await announceIfNew(p._id);
  res.status(201).json({ success: true, data: await Product.findById(p._id), ...(subscribersNotified !== undefined ? { subscribersNotified } : {}) });
});

export const updateProduct = asyncHandler(async (req, res) => {
  const p = await Product.findByIdAndUpdate(req.params.id, { $set: req.body }, { new: true, runValidators: true });
  if (!p) throw ApiError.notFound('Product not found');
  res.json({ success: true, data: p });
});

// +N new stock, -N sold/damaged. Atomic; never below zero. The first stock of a product announces it.
export const adjustStock = asyncHandler(async (req, res) => {
  const { delta } = req.body;
  const filter = { _id: req.params.id };
  if (delta < 0) filter.stock = { $gte: -delta };
  const p = await Product.findOneAndUpdate(filter, { $inc: { stock: delta } }, { new: true });
  if (!p) {
    if (!(await Product.exists({ _id: req.params.id }))) throw ApiError.notFound('Product not found');
    throw ApiError.badRequest('Not enough stock to remove that many');
  }
  const subscribersNotified = delta > 0 ? await announceIfNew(p._id) : undefined;
  res.json({ success: true, data: p, ...(subscribersNotified !== undefined ? { subscribersNotified } : {}) });
});

export const deactivateProduct = asyncHandler(async (req, res) => {
  const p = await Product.findByIdAndUpdate(req.params.id, { $set: { isActive: false } }, { new: true });
  if (!p) throw ApiError.notFound('Product not found');
  res.json({ success: true, message: 'Product hidden from the shop', data: p });
});
