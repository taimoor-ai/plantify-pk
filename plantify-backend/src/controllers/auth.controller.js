import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import env from '../config/env.js';
import User, { ROLES } from '../models/User.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { createToken, hashToken } from '../utils/tokens.js';
import { sendVerificationEmail, sendPasswordResetEmail } from '../services/mailer.js';
import { JWT_ALGORITHM, passwordVersion } from '../middleware/auth.js';

const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_RESEND_MS = 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const RESET_TTL_MS = 30 * 60 * 1000;

// Compared against when the e-mail is unknown, so response time does not reveal whether an account exists
const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', 12);

function signToken(user) {
  return jwt.sign({ sub: user._id.toString(), role: user.role, pv: passwordVersion(user) }, env.JWT_SECRET, {
    algorithm: JWT_ALGORITHM,
    expiresIn: env.JWT_EXPIRES_IN,
  });
}

function authResponse(res, status, user) {
  res.status(status).json({ success: true, token: signToken(user), user });
}

// Keyed hash: a plain hash of a 6-digit code is easy to reverse if the DB leaks
const hashOtp = (otp) => crypto.createHmac('sha256', env.JWT_SECRET).update(String(otp)).digest('hex');

// Stores a fresh OTP and e-mails it. Does nothing if one was sent in the last minute.
async function issueVerification(user) {
  const otp = crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
  const now = Date.now();

  const result = await User.updateOne(
    {
      _id: user._id,
      $or: [{ emailOtpSentAt: null }, { emailOtpSentAt: { $lte: new Date(now - OTP_RESEND_MS) } }],
    },
    {
      $set: {
        emailOtpHash: hashOtp(otp),
        emailOtpExpires: new Date(now + OTP_TTL_MS),
        emailOtpSentAt: new Date(now),
        emailOtpAttempts: 0,
      },
    }
  );
  if (!result.modifiedCount) return;

  // not awaited on purpose
  Promise.resolve(sendVerificationEmail(user, otp)).catch((err) => console.error('OTP e-mail failed:', err));
}

// Public signup: always creates a customer (the role is never taken from the body)
export const register = asyncHandler(async (req, res) => {
  const { name, email, password, phone } = req.body;
  const exists = await User.findOne({ email });
  if (exists) throw ApiError.conflict('Email already registered');

  const user = await User.create({ name, email, password, phone, role: ROLES.CUSTOMER, emailVerified: false });
  await issueVerification(user);

  // No JWT here: the user must verify the OTP and then log in
  res.status(201).json({
    success: true,
    message: 'Account created. We sent an OTP to your e-mail. Verify it before logging in.',
    user,
  });
});

const makeLogin = (allowedRoles) =>
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    const user = await User.findOne({ email }).select('+password +failedLogins +lockUntil');

    const generic = () => ApiError.unauthorized('Invalid email or password');

    if (!user) {
      await bcrypt.compare(password, DUMMY_HASH);
      throw generic();
    }
    if (user.lockUntil && user.lockUntil > new Date()) {
      await bcrypt.compare(password, DUMMY_HASH);
      throw generic();
    }
    if (!(await user.comparePassword(password))) {
      const failed = (user.failedLogins || 0) + 1;
      const set = { failedLogins: failed };
      if (failed >= env.MAX_LOGIN_ATTEMPTS) {
        set.lockUntil = new Date(Date.now() + env.LOCKOUT_MINUTES * 60 * 1000);
        set.failedLogins = 0;
      }
      await User.updateOne({ _id: user._id }, { $set: set });
      throw generic();
    }

    // Password is correct. Now enforce the role, with the same generic error.
    if (allowedRoles && !allowedRoles.includes(user.role)) throw generic();

    if (!user.isActive) throw ApiError.forbidden('Account is disabled');
    if (!user.emailVerified) {
      throw ApiError.forbidden('Please verify your e-mail address first');
    }

    if (user.failedLogins || user.lockUntil) {
      await User.updateOne({ _id: user._id }, { $set: { failedLogins: 0 }, $unset: { lockUntil: 1 } });
    }
    authResponse(res, 200, user);
  });

export const login = makeLogin();                                  // customer website
export const adminLogin = makeLogin([ROLES.ADMIN, ROLES.STAFF]);   // admin desktop app

export const me = asyncHandler(async (req, res) => {
  res.json({ success: true, user: req.user });
});

export const updatePermissions = asyncHandler(async (req, res) => {
  const user = await User.findOneAndUpdate(
    { _id: req.params.id, role: ROLES.STAFF },
    { $set: { permissions: req.body.permissions } },
    { new: true, runValidators: true }
  );
  if (!user) throw ApiError.badRequest('Staff user not found');
  res.json({ success: true, user });
});

// Admin only: staff/admin accounts. They must confirm their e-mail by OTP before the first login.
export const createStaff = asyncHandler(async (req, res) => {
  const { name, email, password, phone, role, permissions = [] } = req.body;
  if (await User.findOne({ email })) throw ApiError.conflict('Email already registered');

  const user = await User.create({
    name, email, password, phone, role, emailVerified: false,
    permissions: role === ROLES.STAFF ? permissions : [],
  });
  res.status(201).json({ success: true, user });
});

export const listStaff = asyncHandler(async (req, res) => {
  const users = await User.find({ role: { $in: [ROLES.ADMIN, ROLES.STAFF] } })
    .select('name email role isActive permissions ')
    .sort({ createdAt: -1 });
  res.json({ success: true, users });
});

// ------------------------------------------------------------------ e-mail verification

export const verifyEmail = asyncHandler(async (req, res) => {
  const { email, otp } = req.body;
  const invalid = () => ApiError.badRequest('Invalid or expired OTP. Please request a new one.');

  // Count the attempt first (atomic), so parallel requests cannot get extra guesses
  const user = await User.findOneAndUpdate(
    {
      email,
      emailVerified: false,
      emailOtpExpires: { $gt: new Date() },
      emailOtpAttempts: { $lt: OTP_MAX_ATTEMPTS },
    },
    { $inc: { emailOtpAttempts: 1 } },
    { new: true }
  ).select('+emailOtpHash');

  if (!user || user.emailOtpHash !== hashOtp(otp)) throw invalid();

  await User.updateOne(
    { _id: user._id },
    {
      $set: { emailVerified: true },
      $unset: { emailOtpHash: 1, emailOtpExpires: 1, emailOtpSentAt: 1, emailOtpAttempts: 1 },
    }
  );
  res.json({ success: true, message: 'E-mail verified. You can now log in.' });
});

// Send / resend OTP. Always answers the same way, whether or not the account exists
export const resendVerification = asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.body.email });
  if (user && user.isActive && !user.emailVerified) await issueVerification(user);
  res.json({ success: true, message: 'If that account exists and is not yet verified, an OTP has been sent.' });
});

// ------------------------------------------------------------------ password reset

// Always answers the same way (no account enumeration). Token: 32 random bytes, stored hashed, 30 min, single use.
export const forgotPassword = asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.body.email });
  if (user && user.isActive) {
    const { token, hash } = createToken();
    await User.updateOne(
      { _id: user._id },
      { $set: { passwordResetTokenHash: hash, passwordResetExpires: new Date(Date.now() + RESET_TTL_MS) } }
    );
    sendPasswordResetEmail(user, token); // not awaited on purpose
  }
  res.json({ success: true, message: 'If that e-mail is registered, a password reset link has been sent.' });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const { token, password } = req.body;
  const user = await User.findOne({
    passwordResetTokenHash: hashToken(token),
    passwordResetExpires: { $gt: new Date() },
  }).select('+passwordResetTokenHash +passwordResetExpires');
  if (!user) throw ApiError.badRequest('This reset link is invalid or has expired');

  user.password = password; // hashed by the pre-save hook; also bumps passwordChangedAt
  user.passwordResetTokenHash = undefined;
  user.passwordResetExpires = undefined;
  user.failedLogins = 0;
  user.lockUntil = undefined;
  user.emailVerified = true; // they proved control of the mailbox
  await user.save();

  res.json({ success: true, message: 'Password updated. Please log in with your new password.' });
});

export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = await User.findById(req.user._id).select('+password');
  if (!(await user.comparePassword(currentPassword))) throw ApiError.badRequest('Current password is incorrect');
  if (currentPassword === newPassword) throw ApiError.badRequest('New password must be different');

  user.password = newPassword;
  await user.save();
  // Old tokens are now invalid; hand back a fresh one so this session keeps working
  const fresh = await User.findById(user._id);
  authResponse(res, 200, fresh);
});