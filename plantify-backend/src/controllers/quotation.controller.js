import Quotation, { EDITABLE_STATUSES } from '../models/Quotation.js';
import Bill from '../models/Bill.js';
import Customer from '../models/Customer.js';
import env from '../config/env.js';
import cloudinary from '../config/cloudinary.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { getPagination, pageMeta } from '../utils/pagination.js';
import { generateShareCode } from '../utils/passportCode.js';
import { nextNumber, nextBillNumber, PREFIX } from '../services/numbering.js';
import { buildItems, computeTotals, assertCustomerUsable, stockWarnings, round2 } from '../services/billing.js';
import { sendMail } from '../services/mailer.js';

const VALID_DAYS = 15;
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const shareUrl = (q) => `${env.PUBLIC_QUOTATION_URL}${q.shareCode}`;

async function load(id) {
  const quotation = await Quotation.findById(id);
  if (!quotation) throw ApiError.notFound('Quotation not found');
  return quotation;
}

async function save(quotation) {
  try {
    return await quotation.save();
  } catch (err) {
    if (err.name === 'VersionError') throw ApiError.conflict('This quotation was just changed by someone else, please reload');
    throw err;
  }
}

function assertStatus(quotation, allowed, action) {
  if (!allowed.includes(quotation.status)) throw ApiError.conflict(`A ${quotation.status} quotation cannot be ${action}`);
}

async function quotationLines(input) {
  const lines = await buildItems(input);
  return lines.map((line, i) => {
    const { description, image, unit, customFields } = input[i];
    return { ...line, description, image, unit, customFields, taxAmount: round2((line.lineTotal * line.taxRate) / 100) };
  });
}

async function clientFromCustomer(id) {
  const c = await Customer.findById(id);
  return { businessName: c.companyName || c.name, phone: c.phone, email: c.email, address: c.address, city: c.city };
}

function assertDates(q) {
  if (q.validTill && q.validTill < q.quotationDate) throw ApiError.badRequest('Valid till date cannot be before the quotation date');
}

export const createQuotation = asyncHandler(async (req, res) => {
  const { items, customer, number, quotationDate = new Date(), validTill, ...rest } = req.body;
  if (customer) await assertCustomerUsable(customer);
  const client = rest.client ?? (customer ? await clientFromCustomer(customer) : undefined);
  if (!client) throw ApiError.badRequest("Client details or a customer are required");

  const lines = await quotationLines(items);
  const data = {
    ...rest,
    client,
    customer: customer || undefined,
    items: lines,
    ...computeTotals(lines, rest.discount, rest.deliveryCharge),
    quotationDate,
    // null => koi expiry nahi; na bhejo to 15 din
    validTill: validTill === undefined ? new Date(quotationDate.getTime() + VALID_DAYS * 86_400_000) : validTill,
    shareCode: generateShareCode(),
    createdBy: req.user._id,
  };
  assertDates(data);
  data.number = number || (await nextNumber(PREFIX.quotation)); // purani bill-quotations wala hi counter

  const quotation = await Quotation.create(data);
  res.status(201).json({ success: true, data: quotation, warnings: await stockWarnings(lines) });
});

export const listQuotations = asyncHandler(async (req, res) => {
  const pg = getPagination(req.query);
  const { status, customer, q, from, to } = req.query;

  const filter = {};
  if (status) filter.status = status;
  if (customer) filter.customer = customer;
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ number: rx }, { 'client.businessName': rx }];
  }
  if (from || to) filter.quotationDate = { ...(from && { $gte: from }), ...(to && { $lte: to }) };

  const [rows, total] = await Promise.all([
    Quotation.find(filter)
      .select('number title status quotationDate validTill client.businessName customer currency total viewedAt bill createdAt')
      .sort({ createdAt: -1 })
      .skip(pg.skip)
      .limit(pg.limit),
    Quotation.countDocuments(filter),
  ]);
  res.json({ success: true, data: rows, meta: pageMeta(pg, total) });
});

export const getQuotation = asyncHandler(async (req, res) => {
  const quotation = await load(req.params.id);
  res.json({ success: true, data: quotation, shareUrl: shareUrl(quotation) });
});

export const updateQuotation = asyncHandler(async (req, res) => {
  const quotation = await load(req.params.id);
  assertStatus(quotation, EDITABLE_STATUSES, 'edited');

  const { items, customer, ...rest } = req.body;
  if (customer) await assertCustomerUsable(customer);
  quotation.set(rest);
  if (customer !== undefined) quotation.customer = customer || undefined;
  if (items) quotation.items = await quotationLines(items);
  quotation.set(computeTotals(quotation.items, quotation.discount, quotation.deliveryCharge));
  assertDates(quotation);

  await save(quotation);
  res.json({ success: true, data: quotation, warnings: await stockWarnings(quotation.items) });
});

// channel: email => client ko mail; link => sirf link lo (WhatsApp waghera). Dono "sent" mark karte hain.
export const sendQuotation = asyncHandler(async (req, res) => {
  const quotation = await load(req.params.id);
  assertStatus(quotation, ['draft', 'sent', 'accepted'], 'sent');
  const { channel = 'link', email = quotation.client.email, message } = req.body;
  const url = shareUrl(quotation);

  if (channel === 'email') {
    if (!email) throw ApiError.badRequest('Client has no email, please give one');
    const result = await sendMail({
      to: email,
      subject: `${quotation.title} ${quotation.number} from ${quotation.from.businessName}`,
      text: `${message ? `${message}\n\n` : ''}${quotation.title} ${quotation.number}: ${quotation.currency} ${quotation.total}\n${url}`,
    });
    if (!result.delivered && !result.dev) throw new ApiError(502, 'Could not send the e-mail, please try again');
  }

  if (quotation.status === 'draft') quotation.status = 'sent';
  quotation.sentAt = new Date();
  await save(quotation);

  const text = encodeURIComponent(`${quotation.title} ${quotation.number}: ${url}`);
  res.json({ success: true, data: quotation, shareUrl: url, whatsappUrl: `https://wa.me/?text=${text}` });
});

export const setQuotationStatus = asyncHandler(async (req, res) => {
  const quotation = await load(req.params.id);
  assertStatus(quotation, ['draft', 'sent', 'accepted', 'rejected'], `marked ${req.body.status}`);
  quotation.status = req.body.status;
  await save(quotation);
  res.json({ success: true, data: quotation });
});

export const cancelQuotation = asyncHandler(async (req, res) => {
  const quotation = await load(req.params.id);
  assertStatus(quotation, ['draft', 'sent', 'accepted', 'rejected'], 'cancelled');
  quotation.set({ status: 'cancelled', cancelledAt: new Date(), cancelReason: req.body.reason });
  await save(quotation);
  res.json({ success: true, data: quotation });
});

// Quotation -> draft bill (quoted rate, tax aur discount jas ke tas)
export const convertToBill = asyncHandler(async (req, res) => {
  const quotation = await load(req.params.id);
  assertStatus(quotation, ['draft', 'sent', 'accepted'], 'converted');
  if (quotation.currency !== 'PKR') throw ApiError.conflict('Bills are in PKR only; this quotation cannot be converted');

  const previous = quotation.status;
  quotation.set({ status: 'converted', convertedAt: new Date() });
  await save(quotation); // claim: dobara convert nahi ho sakti

  try {
    const lines = quotation.items.map(({ kind, plant, section, affectsStock, name, listPrice, unitPrice, quantity, taxRate, lineTotal }) =>
      ({ kind, plant, section, affectsStock, name, listPrice, unitPrice, quantity, taxRate, lineTotal }));
    const discount = { type: quotation.discount.type, value: quotation.discount.value };
    const bill = await Bill.create({
      number: await nextBillNumber('bill'),
      type: 'bill',
      shareCode: generateShareCode(),
      customer: quotation.customer,
      items: lines,
      itemCount: lines.length,
      discount,
      deliveryCharge: quotation.deliveryCharge,
      ...computeTotals(lines, discount, quotation.deliveryCharge),
      notes: quotation.notes,
      quotationNumber: quotation.number,
      createdBy: req.user._id,
    });
    quotation.bill = bill._id;
    await save(quotation);
    res.status(201).json({ success: true, data: bill, quotation: { _id: quotation._id, number: quotation.number, status: quotation.status }, warnings: await stockWarnings(lines) });
  } catch (err) {
    // bill ban chuki ho to wapas draft na karo, warna double bill ban sakti hai
    if (!quotation.bill) await Quotation.updateOne({ _id: quotation._id }, { $set: { status: previous }, $unset: { convertedAt: 1 } });
    throw err;
  }
});

// Public: client ka link. Draft/cancelled nahi dikhti; har khulne par view count.
export const getPublicQuotation = asyncHandler(async (req, res) => {
  const quotation = await Quotation.findOneAndUpdate(
    { shareCode: req.params.code, status: { $nin: ['draft', 'cancelled'] } },
    { $inc: { viewCount: 1 }, $min: { viewedAt: new Date() } }, // $min: pehli dafa wala time rehta hai
    { new: true, timestamps: false }
  );
  if (!quotation) throw ApiError.notFound('Quotation not found');

  const data = quotation.toJSON();
  for (const key of ['_id', 'createdBy', 'customer', 'bill', 'shareCode', 'viewCount', 'viewedAt', 'cancelReason']) delete data[key];
  data.items = data.items.map(({ plant, section, affectsStock, listPrice, kind, _id, ...line }) => line);
  res.json({ success: true, data });
});

// Logo, item image, signature, attachments: Cloudinary par jate hain, url quotation mein save karo
export const uploadQuotationFile = asyncHandler(async (req, res) => {
  if (!req.file) throw ApiError.badRequest('File is required (field name: file)');
  const result = await new Promise((resolve, reject) => {
    cloudinary.uploader
      .upload_stream(
        { folder: 'plantify/quotations', resource_type: 'auto', allowed_formats: ['jpg', 'jpeg', 'png', 'webp', 'pdf'] },
        (err, r) => (err ? reject(err) : resolve(r))
      )
      .end(req.file.buffer);
  });
  res.status(201).json({ success: true, data: { url: result.secure_url, name: req.file.originalname } });
});
