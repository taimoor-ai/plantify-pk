import mongoose from 'mongoose';
import Review from '../models/Review.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { getPagination, pageMeta } from '../utils/pagination.js';

// ---------------------------------------------------------------- PUBLIC

// GET /api/reviews?plant=<id>   reviews of one plant
// GET /api/reviews              overall reviews of the nursery/purchase experience
// Published reviews only. Nothing that identifies the customer or the bill is returned.
export const listPublicReviews = asyncHandler(async (req, res) => {
  const pg = getPagination(req.query);
  const filter = { status: 'published', ...(req.query.plant ? { plant: req.query.plant } : { passport: null }) };

  const [items, total, stats] = await Promise.all([
    Review.find(filter).sort({ createdAt: -1 }).skip(pg.skip).limit(pg.limit).lean(),
    Review.countDocuments(filter),
    Review.aggregate([
      { $match: { ...filter, ...(filter.plant ? { plant: new mongoose.Types.ObjectId(filter.plant) } : {}) } },
      { $group: { _id: '$rating', n: { $sum: 1 } } },
    ]),
  ]);

  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let sum = 0;
  let count = 0;
  for (const row of stats) {
    distribution[row._id] = row.n;
    sum += row._id * row.n;
    count += row.n;
  }

  res.json({
    success: true,
    summary: { average: count ? Math.round((sum / count) * 10) / 10 : null, count, distribution },
    data: items.map((r) => ({
      rating: r.rating,
      comment: r.comment,
      displayName: r.displayName || 'Verified buyer',
      createdAt: r.createdAt,
      reply: r.reply?.text ? { text: r.reply.text, at: r.reply.at } : null,
    })),
    meta: pageMeta(pg, total),
  });
});

// ---------------------------------------------------------------- STAFF

export const listAllReviews = asyncHandler(async (req, res) => {
  const pg = getPagination(req.query);
  const { status, plant, rating } = req.query;
  const filter = {};
  if (status) filter.status = status;
  if (plant) filter.plant = plant;
  if (rating) filter.rating = rating;

  const [items, total] = await Promise.all([
    Review.find(filter)
      .populate('bill', 'number')
      .populate('reply.by', 'name')
      .sort({ createdAt: -1 })
      .skip(pg.skip)
      .limit(pg.limit),
    Review.countDocuments(filter),
  ]);
  res.json({ success: true, data: items, meta: pageMeta(pg, total) });
});

// Moderate (publish/hide) and/or reply publicly. reply: null removes the reply.
export const moderateReview = asyncHandler(async (req, res) => {
  const { status, reply } = req.body;
  const set = {};
  const unset = {};
  if (status) set.status = status;
  if (reply === null) unset.reply = 1;
  else if (reply !== undefined) set.reply = { text: reply, at: new Date(), by: req.user._id };

  const update = {};
  if (Object.keys(set).length) update.$set = set;
  if (Object.keys(unset).length) update.$unset = unset;

  const review = await Review.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });
  if (!review) throw ApiError.notFound('Review not found');
  res.json({ success: true, data: review });
});
