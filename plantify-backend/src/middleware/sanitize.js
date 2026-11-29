import ApiError from '../utils/ApiError.js';

// NoSQL-injection guard: reject any key that starts with "$" or contains "." anywhere in the
// body, query string or route params (e.g. {"email": {"$ne": null}} or ?q[$regex]=.*).
// Zod validation already rejects such shapes on most routes; this is defense in depth.
function hasUnsafeKey(value, depth = 0) {
  if (value === null || typeof value !== 'object') return false;
  if (depth > 12) return true; // absurdly deep payload
  for (const key of Object.keys(value)) {
    if (key.startsWith('$') || key.includes('.')) return true;
    if (hasUnsafeKey(value[key], depth + 1)) return true;
  }
  return false;
}

export default function sanitize(req, _res, next) {
  if (hasUnsafeKey(req.body) || hasUnsafeKey(req.query) || hasUnsafeKey(req.params)) {
    return next(ApiError.badRequest('Invalid request: keys may not start with "$" or contain "."'));
  }
  next();
}
