import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import User, { ROLES } from '../models/User.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';

function signToken(user) {
  return jwt.sign({ sub: user._id.toString(), role: user.role }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN,
  });
}

function authResponse(res, status, user) {
  res.status(status).json({ success: true, token: signToken(user), user });
}

// Public signup: hamesha customer banta hai (role body se kabhi nahi lete)
export const register = asyncHandler(async (req, res) => {
  const { name, email, password, phone } = req.body;
  const exists = await User.findOne({ email });
  if (exists) throw ApiError.conflict('Email already registered');

  const user = await User.create({ name, email, password, phone, role: ROLES.CUSTOMER });
  authResponse(res, 201, user);
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select('+password');

  // Same message dono cases mein taake email enumeration na ho
  if (!user || !(await user.comparePassword(password))) {
    throw ApiError.unauthorized('Invalid email or password');
  }
  if (!user.isActive) throw ApiError.forbidden('Account is disabled');

  authResponse(res, 200, user);
});

export const me = asyncHandler(async (req, res) => {
  res.json({ success: true, user: req.user });
});

// Sirf admin staff/admin accounts bana sakta hai
export const createStaff = asyncHandler(async (req, res) => {
  const { name, email, password, phone, role } = req.body;
  const exists = await User.findOne({ email });
  if (exists) throw ApiError.conflict('Email already registered');

  const user = await User.create({ name, email, password, phone, role });
  res.status(201).json({ success: true, user });
});
