import Passport from '../models/Passport.js';
import Plant from '../models/Plant.js';
import Bill from '../models/Bill.js';
import Condition from '../models/Condition.js';
import Review from '../models/Review.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { getPagination, pageMeta } from '../utils/pagination.js';
import {
  issuePassportsForBill,
  passportSummary,
  qrDataUrl,
  qrPngBuffer,
  ensureShareCode,
  billShareSummary,
  billQrDataUrl,
  billQrPngBuffer,
} from '../services/passports.js';
import { CONDITION_PUBLIC, loadPublicPlants, toPublicPassport } from '../services/passportView.js';

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ---------------------------------------------------------------- PUBLIC

// Scan of a single plant's QR: GET /api/passports/:code
export const getPublicPassport = asyncHandler(async (req, res) => {
  const passport = await Passport.findOne({ code: req.params.code })
    .populate('history.condition', CONDITION_PUBLIC)
    .lean();
  if (!passport) throw ApiError.notFound('Plant ID not found');

  const plants = passport.status === 'void' ? new Map() : await loadPublicPlants([passport]);
  res.json({ success: true, data: toPublicPassport(passport, plants) });
});

// ---------------------------------------------------------------- PUBLIC: ONE QR PER BILL

// Only a confirmed/paid bill has a public page. Unknown, draft, cancelled: identical 404.
async function findShareableBill(shareCode) {
  const bill = await Bill.findOne({ shareCode, type: 'bill', status: { $in: ['confirmed', 'paid'] } }).select(
    'number confirmedAt'
  );
  if (!bill) throw ApiError.notFound('Bill page not found');
  return bill;
}

const publicReview = (r) => ({
  rating: r.rating,
  comment: r.comment,
  displayName: r.displayName,
  reply: r.reply?.text ? { text: r.reply.text, at: r.reply.at } : null,
  updatedAt: r.updatedAt,
});

// The single QR printed on the bill: GET /api/passports/share/:shareCode
// Opens the passports of ALL plants of the bill, plus the customer's own reviews. No customer/price/payment data.
export const getBillPage = asyncHandler(async (req, res) => {
  const bill = await findShareableBill(req.params.shareCode);

  const passports = await Passport.find({ bill: bill._id, status: 'active' })
    .populate('history.condition', CONDITION_PUBLIC)
    .sort({ createdAt: 1 })
    .lean();
  const plantMap = await loadPublicPlants(passports);
  const reviews = await Review.find({ bill: bill._id }).lean();

  const byPassport = new Map(reviews.filter((r) => r.passport).map((r) => [String(r.passport), r]));
  const overall = reviews.find((r) => !r.passport);

  res.json({
    success: true,
    data: {
      billNumber: bill.number,
      soldAt: bill.confirmedAt,
      plantCount: passports.reduce((n, p) => n + p.quantity, 0),
      plants: passports.map((p) => ({
        ...toPublicPassport(p, plantMap),
        review: byPassport.has(String(p._id)) ? publicReview(byPassport.get(String(p._id))) : null,
      })),
      review: overall ? publicReview(overall) : null, // overall review of the purchase
    },
  });
});

// Customer rating/review through the bill QR. Whoever holds the (unguessable) share code bought the plants.
// One review per plant and one overall; sending again edits it. Staff-hidden reviews stay hidden.
export const submitReview = asyncHandler(async (req, res) => {
  const bill = await findShareableBill(req.params.shareCode);
  const { passportCode, rating, comment, name } = req.body;

  let passport = null;
  if (passportCode) {
    passport = await Passport.findOne({ bill: bill._id, code: passportCode, status: 'active' }).select(
      'code plant plantName'
    );
    if (!passport) throw ApiError.notFound('That plant is not part of this bill');
  }

  const set = { rating, passportCode: passport?.code, plant: passport?.plant, plantName: passport?.plantName };
  if (comment !== undefined) set.comment = comment;
  if (name !== undefined) set.displayName = name;

  const filter = { bill: bill._id, passport: passport ? passport._id : null };
  let review;
  for (let attempt = 0; attempt < 2 && !review; attempt += 1) {
    try {
      review = await Review.findOneAndUpdate(filter, { $set: set }, { new: true, upsert: true, runValidators: true });
    } catch (err) {
      if (err?.code !== 11000 || attempt === 1) throw err; // two simultaneous first submissions: retry once
    }
  }
  res.json({ success: true, message: 'Thank you for your review', data: publicReview(review) });
});

// "Meri plants" bina account ke: bill number likho, us bill ki saari plants ke code mil jayen.
// Sirf plant ka naam/code; care details code kholne par. Customer ya paise ki koi cheez nahi.
// Draft/cancelled/na-maujood bill sab ke liye ek jaisa 404 (kisi ko andaza na ho).
export const lookupByBill = asyncHandler(async (req, res) => {
  const number = req.params.number.toUpperCase();
  const bill = await Bill.findOne({ number, type: 'bill', status: { $in: ['confirmed', 'paid'] } }).select('number');
  if (!bill) throw ApiError.notFound('No Plant Passports found for this bill number');

  const passports = await Passport.find({ bill: bill._id, status: 'active' })
    .select('code plantName quantity soldAt')
    .sort({ createdAt: 1 })
    .lean();

  res.json({ success: true, data: { billNumber: bill.number, passports } });
});

// ---------------------------------------------------------------- STAFF

export const listPassports = asyncHandler(async (req, res) => {
  const pg = getPagination(req.query);
  const { q, status, plant, bill } = req.query;

  const filter = {};
  if (status) filter.status = status;
  if (plant) filter.plant = plant;
  if (bill) filter.bill = bill;
  if (q) {
    const text = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ code: text }, { plantName: text }, { billNumber: text }];
  }

  const [items, total] = await Promise.all([
    Passport.find(filter).select('-history').sort({ createdAt: -1 }).skip(pg.skip).limit(pg.limit),
    Passport.countDocuments(filter),
  ]);
  res.json({ success: true, data: items, meta: pageMeta(pg, total) });
});

// Andar ka poora view: customer, bill, staff ke naam, aur private history bhi
export const getPassportDetails = asyncHandler(async (req, res) => {
  const passport = await Passport.findOne({ code: req.params.code })
    .populate('customer', 'name phone city')
    .populate('plant', 'name category')
    .populate('history.condition', 'key name severity')
    .populate('history.by', 'name');
  if (!passport) throw ApiError.notFound('Plant ID not found');
  res.json({ success: true, data: passport });
});

export const addHistory = asyncHandler(async (req, res) => {
  const { condition } = req.body;
  if (condition && !(await Condition.exists({ _id: condition }))) throw ApiError.badRequest('Condition does not exist');

  const passport = await Passport.findOneAndUpdate(
    { code: req.params.code, status: 'active' },
    { $push: { history: { ...req.body, at: new Date(), by: req.user._id } } },
    { new: true, runValidators: true }
  );

  if (!passport) {
    const existing = await Passport.findOne({ code: req.params.code }).select('status');
    if (!existing) throw ApiError.notFound('Plant ID not found');
    throw ApiError.conflict('This Plant Passport is void');
  }
  res.status(201).json({ success: true, data: passport.history[passport.history.length - 1] });
});

// Print ke liye QR image: GET /api/passports/:code/qr
export const getQrPng = asyncHandler(async (req, res) => {
  const exists = await Passport.exists({ code: req.params.code });
  if (!exists) throw ApiError.notFound('Plant ID not found');
  res.type('png').send(await qrPngBuffer(req.params.code));
});

// ---------------------------------------------------------------- BILL-LEVEL (staff)

async function loadIssuedBill(id) {
  const bill = await Bill.findById(id);
  if (!bill) throw ApiError.notFound('Bill not found');
  if (bill.type !== 'bill' || !['confirmed', 'paid'].includes(bill.status)) {
    throw ApiError.conflict(`Plant Passports exist only for confirmed bills (this one is ${bill.status})`);
  }
  return bill;
}

const printable = async (list, withQr) =>
  Promise.all(list.map(async (p) => ({ ...passportSummary(p), ...(withQr ? { qr: await qrDataUrl(p.code) } : {}) })));

// Bill ke saare pasport (+ ?qr=true par bill par print karne ke liye QR image data-URL)
export const listBillPassports = asyncHandler(async (req, res) => {
  const bill = await loadIssuedBill(req.params.id);
  const list = await Passport.find({ bill: bill._id }).sort({ createdAt: 1 });
  res.json({ success: true, billNumber: bill.number, data: await printable(list, req.query.qr) });
});

// Agar confirm ke waqt pasport nahi ban paye the to dobara banao (jo ban chuke wo nahi dohrate)
export const issueBillPassports = asyncHandler(async (req, res) => {
  const bill = await loadIssuedBill(req.params.id);
  const { all, created } = await issuePassportsForBill(bill);
  res.status(created ? 201 : 200).json({ success: true, created, data: await printable(all, req.query.qr) });
});

// ---------------------------------------------------------------- BILL QR (staff)

// The single QR to print on the bill: GET /api/bills/:id/share  (code, url and QR as a data URL)
export const getBillShare = asyncHandler(async (req, res) => {
  const bill = await loadIssuedBill(req.params.id);
  bill.shareCode = await ensureShareCode(bill);
  const data= billShareSummary(bill);
  console.log('Bill share summary:', data);
  res.json({ success: true, data: { ...data, qr: await billQrDataUrl(bill.shareCode) } });
});

// PNG of the bill QR for printing: GET /api/bills/:id/qr
export const getBillQrPng = asyncHandler(async (req, res) => {
  const bill = await loadIssuedBill(req.params.id);
  const code = await ensureShareCode(bill);
  res.type('png').send(await billQrPngBuffer(code));
});
