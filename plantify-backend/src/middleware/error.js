import { ZodError } from 'zod';
import mongoose from 'mongoose';
import env from '../config/env.js';
import ApiError from '../utils/ApiError.js';

export function notFound(req, _res, next) {
  next(ApiError.notFound(`Route not found: ${req.method} ${req.originalUrl}`));
}

// "salaryHistory.0.amount" -> "Salary History Amount"
const label = (path = '') =>
  String(path)
    .replace(/\.\d+/g, '')
    .replace(/\./g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/^./, (c) => c.toUpperCase());

// One line per field, so the message alone tells the user what is wrong
const describe = (details) =>
  details.map((d) => (d.field ? `${label(d.field)}: ${d.message}` : d.message)).join('\n');

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  let status = err.statusCode || err.status || 500;
  let message = err.message || 'Internal server error';
  let details = err.details;

  if (err instanceof ZodError) {
    status = 400;
    details = err.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    message = describe(details);
  } else if (err instanceof mongoose.Error.ValidationError) {
    status = 400;
    details = Object.values(err.errors).map((e) => ({
      field: e.path,
      message:
        e.name === 'CastError' ? 'Invalid value' : e.kind === 'required' ? 'This field is required' : e.message,
    }));
    message = describe(details);
  } else if (err instanceof mongoose.Error.CastError) {
    status = 400;
    message = `Invalid ${label(err.path)}: ${err.value}`;
  } else if (err.code === 11000) {
    status = 409;
    const field = Object.keys(err.keyValue || {})[0] || 'field';
    message = `${label(field)} already exists`;
    details = [{ field, message: 'Already exists' }];
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Invalid JSON body';
  } else if (err.type === 'entity.too.large') {
    status = 413;
    message = 'Request body too large';
  } else if (Array.isArray(details) && details.length && details[0]?.message) {
    // ApiError with field details, e.g. thrown by the validate middleware
    message = describe(details);
  } else if (status >= 500 && !err.isOperational) {
    // Unexpected bug: never leak internals in production
    if (env.isProd) message = 'Something went wrong. Please try again.';
  }

  if (status >= 500) console.error(`[${req.method} ${req.originalUrl}]`, err);
  else console.warn(`[${req.method} ${req.originalUrl}] ${status} ${message}`);

  res.status(status).json({
    success: false,
    message,
    ...(details ? { details } : {}),
    ...(!env.isProd && status === 500 ? { stack: err.stack } : {}),
  });
}