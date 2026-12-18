import Order from '../models/Order.js';
import Bill from '../models/Bill.js';
import Review from '../models/Review.js';
import asyncHandler from '../utils/asyncHandler.js';
// In stats.controller.js add `export` before `const CFG` and before `async function catalogStats`
import { CFG, catalogStats } from './stats.controller.js';

// Computed on every request from live data: nothing is stored, so an item
// disappears the moment the problem is fixed. "Read" state lives in the browser.
export const getNotifications = asyncHandler(async (_req, res) => {
  const [pendingOrders, latestPending, catalog, unpaid, reviews] = await Promise.all([
    Order.countDocuments({ status: 'pending' }),
    Order.findOne({ status: 'pending' }).sort({ createdAt: -1 }).select('createdAt').lean(),
    catalogStats(),
    Bill.aggregate([
      { $match: { type: CFG.bill.saleType, status: { $ne: CFG.bill.cancelled } } },
      { $addFields: { due: { $subtract: [CFG.bill.total, { $ifNull: [CFG.bill.paid, 0] }] } } },
      { $match: { due: { $gt: 0 } } },
      { $group: { _id: null, count: { $sum: 1 }, amount: { $sum: '$due' } } },
    ]),
    Review.countDocuments({ status: 'pending' }),
  ]);

  const owed = unpaid[0] ?? { count: 0, amount: 0 };

  const all = [
    {
      id: 'orders-pending', type: 'order', tone: 'amber', page: 'orders',
      count: pendingOrders, at: latestPending?.createdAt ?? null,
      title: `${pendingOrders} new order${pendingOrders === 1 ? '' : 's'} waiting`,
      body: 'Confirm them so packing can start.',
    },
    {
      id: 'stock-out', type: 'stock-out', tone: 'red', page: 'plants',
      count: catalog.outOfStock, at: null,
      title: `${catalog.outOfStock} plant${catalog.outOfStock === 1 ? '' : 's'} out of stock`,
      body: 'These cannot be sold until restocked.',
    },
    {
      id: 'stock-low', type: 'stock-low', tone: 'amber', page: 'plants',
      count: catalog.lowStock, at: null,
      title: `${catalog.lowStock} plant${catalog.lowStock === 1 ? '' : 's'} running low`,
      body: 'Stock is at or below the alert limit.',
    },
    {
      id: 'bills-unpaid', type: 'bill', tone: 'blue', page: 'orders',
      count: owed.count, at: null,
      title: `${owed.count} unpaid bill${owed.count === 1 ? '' : 's'}`,
      body: `Rs. ${Math.round(owed.amount).toLocaleString()} still to collect.`,
    },
    {
      id: 'reviews-pending', type: 'review', tone: 'blue', page: null, // no reviews page in the app yet
      count: reviews, at: null,
      title: `${reviews} review${reviews === 1 ? '' : 's'} to moderate`,
      body: 'Customer reviews are waiting for approval.',
    },
  ];

  res.json({ success: true, data: { items: all.filter((i) => i.count > 0) } });
});