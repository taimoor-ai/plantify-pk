import Customer from '../models/Customer.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { getPagination, pageMeta } from '../utils/pagination.js';
import { normalizePhone } from '../utils/phone.js';

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Search: naam, phone ya company ka koi bhi hissa (counter par "0300" likh kar dhoondna)
export const listCustomers = asyncHandler(async (req, res) => {
  const pg = getPagination(req.query);
  const { q, type, includeInactive } = req.query;

  const filter = {};
  if (!includeInactive) filter.isActive = true;
  if (type) filter.type = type;
  if (q) {
    const text = new RegExp(escapeRegex(q), 'i');
    const digits = normalizePhone(q);
    filter.$or = [{ name: text }, { companyName: text }];
    if (digits && digits !== '0') filter.$or.push({ phone: new RegExp(escapeRegex(digits.replace(/^0/, '')), 'i') });
  }

  const [items, total] = await Promise.all([
    Customer.find(filter).sort({ createdAt: -1 }).skip(pg.skip).limit(pg.limit),
    Customer.countDocuments(filter),
  ]);
  res.json({ success: true, data: items, meta: pageMeta(pg, total) });
});

export const getCustomer = asyncHandler(async (req, res) => {
  const customer = await Customer.findById(req.params.id);
  if (!customer) throw ApiError.notFound('Customer not found');
  res.json({ success: true, data: customer });
});

export const createCustomer = asyncHandler(async (req, res) => {
  if (req.body.phone) {
    const existing = await Customer.findOne({ phone: req.body.phone });
    if (existing) {
      // UI is id se existing customer ko dobara use kar sakti hai
      throw ApiError.conflict('A customer with this phone number already exists', {
        customerId: existing._id,
        name: existing.name,
      });
    }
  }
  const customer = await Customer.create(req.body);
  res.status(201).json({ success: true, data: customer });
});

// find + set + save taake setters (phone normalize) aur validators update par bhi chalein
export const updateCustomer = asyncHandler(async (req, res) => {
  const customer = await Customer.findById(req.params.id);
  if (!customer) throw ApiError.notFound('Customer not found');

  if (req.body.phone && req.body.phone !== customer.phone) {
    const clash = await Customer.findOne({ phone: req.body.phone, _id: { $ne: customer._id } });
    if (clash) {
      throw ApiError.conflict('Another customer already has this phone number', {
        customerId: clash._id,
        name: clash.name,
      });
    }
  }

  customer.set(req.body);
  await customer.save();
  res.json({ success: true, data: customer });
});

// Soft delete: purani bills/quotations ka reference na tootay
export const deactivateCustomer = asyncHandler(async (req, res) => {
  const customer = await Customer.findByIdAndUpdate(req.params.id, { isActive: false }, { new: true });
  if (!customer) throw ApiError.notFound('Customer not found');
  res.json({ success: true, message: 'Customer deactivated', data: customer });
});
