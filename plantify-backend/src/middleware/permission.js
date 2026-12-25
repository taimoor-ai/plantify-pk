import { ROLES } from '../models/User.js';
import ApiError from '../utils/ApiError.js';

// Admin ko sab allowed hai. Staff ko di gayi permissions mein se koi ek chahiye.
export const requirePermission = (...needed) => (req, _res, next) => {
  const { role, permissions = [] } = req.user ?? {};
  if (role === ROLES.ADMIN || (role === ROLES.STAFF && needed.some((p) => permissions.includes(p)))) return next();
  next(ApiError.forbidden('You do not have access to this'));
};
