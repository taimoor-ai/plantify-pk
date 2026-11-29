import Inventory from '../models/Inventory.js';
import Plant from '../models/Plant.js';
import Section from '../models/Section.js';
import { announceNewStock } from '../services/newsletter.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { getPagination, pageMeta } from '../utils/pagination.js';

const populate = [
  { path: 'plant', select: 'name urduName category price images' },
  { path: 'section', select: 'name' },
];

export const listInventory = asyncHandler(async (req, res) => {
  const pg = getPagination(req.query);
  const { plant, section, lowStock } = req.query;

  const filter = {};
  if (plant) filter.plant = plant;
  if (section) filter.section = section;
  if (lowStock) filter.$expr = { $lte: ['$quantity', '$lowStockThreshold'] };

  const [items, total] = await Promise.all([
    Inventory.find(filter).populate(populate).sort({ updatedAt: -1 }).skip(pg.skip).limit(pg.limit),
    Inventory.countDocuments(filter),
  ]);

  res.json({ success: true, data: items, meta: pageMeta(pg, total) });
});

export const getInventory = asyncHandler(async (req, res) => {
  const item = await Inventory.findById(req.params.id).populate(populate);
  if (!item) throw ApiError.notFound('Inventory record not found');
  res.json({ success: true, data: item });
});

export const createInventory = asyncHandler(async (req, res) => {
  const { plant, section } = req.body;
  const [plantDoc, sectionDoc] = await Promise.all([Plant.exists({ _id: plant }), Section.exists({ _id: section })]);
  if (!plantDoc) throw ApiError.badRequest('Plant does not exist');
  if (!sectionDoc) throw ApiError.badRequest('Section does not exist');

  // A plant with no stock anywhere that now gets some is "new in stock": tell the subscribers once
  const firstStock = req.body.quantity > 0 && !(await Inventory.exists({ plant, quantity: { $gt: 0 } }));
  const item = await Inventory.create(req.body); // duplicate plant+section => 409
  let subscribersNotified;
  if (firstStock) {
    const p = await Plant.findOneAndUpdate({ _id: plant, isActive: true, isSellable: true, announcedAt: null }, { $set: { announcedAt: new Date() } });
    if (p) subscribersNotified = await announceNewStock({ kind: 'plant', name: p.name, price: p.price, description: p.description, path: `/plants/${p._id}` });
  }
  res.status(201).json({ success: true, data: await item.populate(populate), ...(subscribersNotified !== undefined ? { subscribersNotified } : {}) });
});

export const updateInventory = asyncHandler(async (req, res) => {
  const item = await Inventory.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true,
  }).populate(populate);
  if (!item) throw ApiError.notFound('Inventory record not found');
  res.json({ success: true, data: item });
});

// Stock add/remove (e.g. +50 naya stock, -3 bik gaye). Atomic taake race condition na ho.
export const adjustInventory = asyncHandler(async (req, res) => {
  const { delta } = req.body;
  const filter = { _id: req.params.id };
  if (delta < 0) filter.quantity = { $gte: -delta }; // negative stock nahi hone dena

  const item = await Inventory.findOneAndUpdate(filter, { $inc: { quantity: delta } }, { new: true }).populate(
    populate
  );

  if (!item) {
    const exists = await Inventory.exists({ _id: req.params.id });
    if (!exists) throw ApiError.notFound('Inventory record not found');
    throw ApiError.badRequest('Insufficient stock for this adjustment');
  }
  res.json({ success: true, data: item });
});

export const deleteInventory = asyncHandler(async (req, res) => {
  const item = await Inventory.findByIdAndDelete(req.params.id);
  if (!item) throw ApiError.notFound('Inventory record not found');
  res.json({ success: true, message: 'Inventory record deleted' });
});

// Moves stock between two sections of the same plant.
// Step 1 takes from the source with a conditional atomic decrement (never below zero),
// step 2 adds to the destination (upsert). If step 2 fails, step 1 is undone.
export const transferInventory = asyncHandler(async (req, res) => {
  const { plant, fromSection, toSection, quantity } = req.body;

  const [plantOk, toOk] = await Promise.all([Plant.exists({ _id: plant }), Section.exists({ _id: toSection })]);
  if (!plantOk) throw ApiError.badRequest('Plant does not exist');
  if (!toOk) throw ApiError.badRequest('Destination section does not exist');

  const source = await Inventory.findOneAndUpdate(
    { plant, section: fromSection, quantity: { $gte: quantity } },
    { $inc: { quantity: -quantity } },
    { new: true }
  );
  if (!source) throw ApiError.badRequest('Not enough stock in the source section');

  try {
    const destination = await Inventory.findOneAndUpdate(
      { plant, section: toSection },
      { $inc: { quantity } },
      { new: true, upsert: true, runValidators: true }
    );
    res.json({ success: true, data: { from: source, to: destination } });
  } catch (err) {
    await Inventory.updateOne({ _id: source._id }, { $inc: { quantity } }).catch(() => {});
    throw err;
  }
});
