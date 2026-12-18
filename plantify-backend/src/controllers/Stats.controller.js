import Plant from '../models/Plant.js';
import Inventory from '../models/Inventory.js';
import Bill from '../models/Bill.js';
import Order from '../models/Order.js';
import Customer from '../models/Customer.js';
import Review from '../models/Review.js';
import Subscription from '../models/Subscriber.js';
import Carriage from '../models/Carriage.js';
import Purchase from '../models/Purchase.js';
import SupplierPayment from '../models/SupplierPayment.js';
import Employee from '../models/Employee.js';

/* ------------------------------------------------------------------
 * CHECK THESE AGAINST YOUR MODELS. I only had the route files, so the
 * status values and money field names below are inferred, not read.
 * ------------------------------------------------------------------ */
export const CFG = {
  bill: { saleType: 'sale', cancelled: 'cancelled', total: '$total', paid: '$amountPaid' },
  order: {
    delivered: 'delivered',
    open: ['pending', 'confirmed', 'packed', 'dispatched'],
    lost: ['cancelled', 'returned'],
    total: '$total',
  },
  carriageActive: ['planned', 'loaded', 'in_transit'],
  lowStockDefault: 5, // used when an inventory row has no lowStockThreshold
  tz: 'Asia/Karachi',
};

const PK_OFFSET = 5 * 3600 * 1000; // Pakistan is UTC+5, no DST
const dayStart = (d = new Date()) => {
  const l = new Date(d.getTime() + PK_OFFSET);
  l.setUTCHours(0, 0, 0, 0);
  return new Date(l.getTime() - PK_OFFSET);
};
const monthStart = (d = new Date()) => {
  const l = new Date(d.getTime() + PK_OFFSET);
  l.setUTCDate(1);
  l.setUTCHours(0, 0, 0, 0);
  return new Date(l.getTime() - PK_OFFSET);
};

const sumOf = async (Model, match, field = '$total') => {
  const [r] = await Model.aggregate([
    { $match: match },
    { $group: { _id: null, sum: { $sum: field }, count: { $sum: 1 } } },
  ]);
  return { sum: r?.sum ?? 0, count: r?.count ?? 0 };
};

async function salesStats(today, month) {
  const base = { type: CFG.bill.saleType, status: { $ne: CFG.bill.cancelled } };
  const [t, m, all, owed, trend] = await Promise.all([
    sumOf(Bill, { ...base, createdAt: { $gte: today } }, CFG.bill.total),
    sumOf(Bill, { ...base, createdAt: { $gte: month } }, CFG.bill.total),
    sumOf(Bill, base, CFG.bill.total),
    Bill.aggregate([
      { $match: base },
      { $group: { _id: null, owed: { $sum: { $subtract: [CFG.bill.total, { $ifNull: [CFG.bill.paid, 0] }] } } } },
    ]),
    // last 7 days (including today), one row per day, zero-filled below
    Bill.aggregate([
      { $match: { ...base, createdAt: { $gte: new Date(today.getTime() - 6 * 86400000) } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: CFG.tz } },
          revenue: { $sum: CFG.bill.total },
          bills: { $sum: 1 },
        },
      },
    ]),
  ]);

  const byDay = new Map(trend.map((r) => [r._id, r]));
  const last7 = Array.from({ length: 6 + 1 }, (_, i) => {
    const d = new Date(today.getTime() + (i - 6) * 86400000);
    const key = new Date(d.getTime() + PK_OFFSET).toISOString().slice(0, 10);
    return { date: key, revenue: byDay.get(key)?.revenue ?? 0, bills: byDay.get(key)?.bills ?? 0 };
  });

  return {
    today: { revenue: t.sum, bills: t.count },
    month: { revenue: m.sum, bills: m.count },
    allTime: { revenue: all.sum, bills: all.count },
    outstanding: owed[0]?.owed ?? 0, // sold but not yet paid
    last7,
  };
}

async function orderStats(today, month) {
  const byStatus = await Order.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]);
  const counts = Object.fromEntries(byStatus.map((r) => [r._id, r.n]));
  const total = byStatus.reduce((a, r) => a + r.n, 0);
  const [todayN, monthDelivered] = await Promise.all([
    Order.countDocuments({ createdAt: { $gte: today } }),
    sumOf(Order, { status: CFG.order.delivered, createdAt: { $gte: month } }, CFG.order.total),
  ]);
  return {
    total,
    today: todayN,
    open: CFG.order.open.reduce((a, s) => a + (counts[s] ?? 0), 0),
    needsAction: counts.pending ?? 0, // new web orders waiting for staff to confirm
    delivered: counts[CFG.order.delivered] ?? 0,
    lost: CFG.order.lost.reduce((a, s) => a + (counts[s] ?? 0), 0),
    deliveredRevenueMonth: monthDelivered.sum,
    byStatus: counts,
  };
}

// Same three levels the Plants page uses: in / low / out (per plant, summed across sections)
export async function catalogStats() {
  const [plants, stock] = await Promise.all([
    Plant.find({ isActive: true }).select('_id isSellable').lean(),
    Inventory.aggregate([
      {
        $group: {
          _id: '$plant',
          qty: { $sum: '$quantity' },
          threshold: { $max: '$lowStockThreshold' },
        },
      },
    ]),
  ]);
  const stockBy = new Map(stock.map((s) => [String(s._id), s]));
  let inS = 0, low = 0, out = 0, units = 0;
  const lowList = [];
  for (const p of plants) {
    const s = stockBy.get(String(p._id));
    const qty = s?.qty ?? 0;
    const limit = s?.threshold ?? CFG.lowStockDefault;
    units += qty;
    if (qty <= 0) out++;
    else if (qty <= limit) { low++; lowList.push({ plant: p._id, qty, limit }); }
    else inS++;
  }
  lowList.sort((a, b) => a.qty - b.qty);
  return {
    totalPlants: plants.length,
    sellable: plants.filter((p) => p.isSellable).length,
    inStock: inS,
    lowStock: low,
    outOfStock: out,
    totalUnits: units,
    lowStockList: lowList.slice(0, 5),
  };
}

async function adminStats(month) {
  const [purchases, paid, staff, payrollDue] = await Promise.all([
    sumOf(Purchase, { status: { $ne: 'cancelled' }, createdAt: { $gte: month } }, '$total'),
    sumOf(SupplierPayment, { status: 'active', createdAt: { $gte: month } }, '$amount'),
    Employee.countDocuments({ status: 'active' }),
    // swap for your Payroll model if you want "unpaid payroll this month"
    Promise.resolve(null),
  ]);
  return {
    purchasesMonth: purchases.sum,
    supplierPaidMonth: paid.sum,
    activeEmployees: staff,
    payrollDue,
  };
}

export async function getDashboardStats(req, res, next) {
  try {
    const now = new Date();
    const today = dayStart(now);
    const month = monthStart(now);
    const isAdmin = req.user?.role === 'admin';

    const [sales, orders, catalog, customers, newCustomers, reviewsPending, subscribers, trips, admin] =
      await Promise.all([
        salesStats(today, month),
        orderStats(today, month),
        catalogStats(),
        Customer.countDocuments({ isActive: true }),
        Customer.countDocuments({ isActive: true, createdAt: { $gte: month } }),
        Review.countDocuments({ status: 'pending' }),
        Subscription.countDocuments({}),
        Carriage.countDocuments({ status: { $in: CFG.carriageActive } }),
        isAdmin ? adminStats(month) : null, // supplier costs are admin-only, like the supplier routes
      ]);

    res.json({
      success: true,
      data: {
        generatedAt: now,
        sales,
        orders,
        catalog,
        customers: { total: customers, newThisMonth: newCustomers },
        engagement: { reviewsPending, subscribers },
        logistics: { activeCarriages: trips },
        ...(admin && { admin }),
      },
    });
  } catch (err) {
    next(err);
  }
}