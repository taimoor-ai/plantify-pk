import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import User from '../models/User.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';

export const JWT_ALGORITHM = 'HS256';

function extractToken(req) {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) return header.slice(7);
  return null;
}

// Password version carried inside the JWT: the time of the last password change (0 = never changed).
// A token is valid only while its version equals the user's current one, so changing/resetting the
// password instantly invalidates every older token (second-resolution `iat` could not do that reliably).
export const passwordVersion = (user) => (user.passwordChangedAt ? user.passwordChangedAt.getTime() : 0);

// Resolves a token to an active user, or null.
async function resolveUser(token) {
  let payload;
  try {
    payload = jwt.verify(token, env.JWT_SECRET, { algorithms: [JWT_ALGORITHM] });
  } catch {
    return null;
  }
  const user = await User.findById(payload.sub);
  if (!user || !user.isActive) return null;
  if ((payload.pv ?? 0) !== passwordVersion(user)) return null;
  return user;
}

// Login required
export const protect = asyncHandler(async (req, _res, next) => {
  const token = extractToken(req);
  if (!token) throw ApiError.unauthorized('Login required');

  const user = await resolveUser(token);
  if (!user) throw ApiError.unauthorized('Invalid or expired token');

  req.user = user;
  next();
});

// Attaches the user when logged in; otherwise continues as a guest
export const optionalAuth = asyncHandler(async (req, _res, next) => {
  const token = extractToken(req);
  if (token) {
    const user = await resolveUser(token);
    if (user) req.user = user;
  }
  next();
});

// Role check: authorize('admin', 'staff')
export const authorize =
  (...roles) =>
  (req, _res, next) => {
    if (!req.user) return next(ApiError.unauthorized('Login required'));
    if (!roles.includes(req.user.role)) {
      return next(ApiError.forbidden('You do not have permission to do this'));
    }
    next();
  };
