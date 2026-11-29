import Faq from '../models/Faq.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Public: published only. Staff use ?includeUnpublished=true (route /faqs/manage).
export const listFaqs = asyncHandler(async (req, res) => {
  const { category, q } = req.query;
  const filter = req.path === '/manage' ? {} : { isPublished: true };
  if (category) filter.category = category;
  if (q) filter.$or = [{ question: new RegExp(escapeRegex(q), 'i') }, { answer: new RegExp(escapeRegex(q), 'i') }];
  const data = await Faq.find(filter).sort({ category: 1, sortOrder: 1, createdAt: 1 });
  res.json({ success: true, data });
});

export const createFaq = asyncHandler(async (req, res) => res.status(201).json({ success: true, data: await Faq.create(req.body) }));

export const updateFaq = asyncHandler(async (req, res) => {
  const f = await Faq.findByIdAndUpdate(req.params.id, { $set: req.body }, { new: true, runValidators: true });
  if (!f) throw ApiError.notFound('FAQ not found');
  res.json({ success: true, data: f });
});

export const deleteFaq = asyncHandler(async (req, res) => {
  if (!(await Faq.findByIdAndDelete(req.params.id))) throw ApiError.notFound('FAQ not found');
  res.json({ success: true, message: 'FAQ deleted' });
});
