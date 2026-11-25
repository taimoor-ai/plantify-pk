import Passport from '../models/Passport.js';
import Plant from '../models/Plant.js';
import Bill from '../models/Bill.js';
import Condition from '../models/Condition.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { getPagination, pageMeta } from '../utils/pagination.js';
import { issuePassportsForBill, passportSummary, qrDataUrl, qrPngBuffer } from '../services/passports.js';

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Public page par sirf plant ki info jati hai: kabhi customer, price, payments ya staff ke naam nahi.
const PLANT_PUBLIC_FIELDS =
  'name urduName scientificName family localNames category description images tags care careRoutine commonConditions';
const CONDITION_PUBLIC =
  'key name urduName type severity description symptoms causes treatment prevention recoveryNote needsExpert';

// ---------------------------------------------------------------- PUBLIC

// QR scan: GET /api/passports/:code
export const getPublicPassport = asyncHandler(async (req, res) => {
  const passport = await Passport.findOne({ code: req.params.code })
    .populate('history.condition', CONDITION_PUBLIC)
    .lean();
  if (!passport) throw ApiError.notFound('Plant ID not found');

  if (passport.status === 'void') {
    return res.json({
      success: true,
      data: { code: passport.code, status: 'void', message: 'This Plant Passport is no longer valid.' },
    });
  }

  const plant = passport.plant
    ? await Plant.findById(passport.plant)
        .select(PLANT_PUBLIC_FIELDS)
        .populate('commonConditions.condition', CONDITION_PUBLIC)
        .lean()
    : null; // catalog-se-bahar plant: abhi care profile nahi

  const history = (passport.history || [])
    .filter((h) => h.isPublic !== false)
    .sort((a, b) => new Date(a.at) - new Date(b.at))
    .map((h) => ({
      type: h.type,
      at: h.at,
      title: h.title,
      details: h.details,
      condition: h.condition ?? null,
      confidence: h.confidence ?? null,
      photoUrl: h.photoUrl,
    })); // `by` jaan-boojh kar nahi

  const lastDiagnosis = [...history].reverse().find((h) => h.type === 'diagnosis');

  res.json({
    success: true,
    data: {
      code: passport.code,
      status: passport.status,
      plantName: passport.plantName,
      quantity: passport.quantity,
      billNumber: passport.billNumber, // sirf hawala: is se customer ki koi detail nahi milti
      soldAt: passport.soldAt,
      plant,
      health: lastDiagnosis
        ? { isHealthy: !lastDiagnosis.condition, condition: lastDiagnosis.condition, checkedAt: lastDiagnosis.at }
        : null,
      history,
    },
  });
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
