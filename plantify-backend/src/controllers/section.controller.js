import Section from '../models/Section.js';
import Inventory from '../models/Inventory.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';

export const listSections = asyncHandler(async (_req, res) => {
  const sections = await Section.find().sort({ name: 1 });
  res.json({ success: true, data: sections });
});

export const getSection = asyncHandler(async (req, res) => {
  const section = await Section.findById(req.params.id);
  if (!section) throw ApiError.notFound('Section not found');
  res.json({ success: true, data: section });
});

export const createSection = asyncHandler(async (req, res) => {
  const section = await Section.create(req.body);
  res.status(201).json({ success: true, data: section });
});

export const updateSection = asyncHandler(async (req, res) => {
  const section = await Section.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true,
  });
  if (!section) throw ApiError.notFound('Section not found');
  res.json({ success: true, data: section });
});

export const deleteSection = asyncHandler(async (req, res) => {
  const inUse = await Inventory.exists({ section: req.params.id });
  if (inUse) throw ApiError.conflict('Section has inventory; move or remove it first');

  const section = await Section.findByIdAndDelete(req.params.id);
  if (!section) throw ApiError.notFound('Section not found');
  res.json({ success: true, message: 'Section deleted' });
});
