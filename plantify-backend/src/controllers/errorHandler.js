// Central error handler. Every error leaves in one shape:
// { success: false, message, errors: [{ field, message }] }

const label = (path = "") =>
  path.replace(/\.\d+/g, "").replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());

function normalize(err) {
  // Mongoose schema validation
  if (err.name === "ValidationError" && err.errors) {
    return {
      status: 400,
      errors: Object.values(err.errors).map((e) => ({
        field: e.path,
        message:
          e.name === "CastError" ? `${label(e.path)} has an invalid value`
          : e.kind === "required" ? `${label(e.path)} is required`
          : e.message,
      })),
    };
  }
  // Zod
  if (err.name === "ZodError") {
    return { status: 400, errors: err.issues.map((i) => ({ field: i.path.join("."), message: i.message })) };
  }
  // Duplicate value on a unique index
  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern ?? {})[0] ?? "value";
    return { status: 409, message: `${label(field)} already exists`, errors: [{ field, message: "Already exists" }] };
  }
  if (err.name === "CastError") {
    return { status: 400, message: `Invalid ${label(err.path)}` };
  }
  if (err.type === "entity.parse.failed") {
    return { status: 400, message: "Request body is not valid JSON" };
  }
  // ApiError and other errors that carry a 4xx status
  const status = err.statusCode ?? err.status;
  if (status >= 400 && status < 500) {
    const details = err.errors ?? err.details;
    return { status, message: err.message, errors: Array.isArray(details) ? details : [] };
  }
  // Unknown: never leak internals to the user
  return { status: 500, message: "Something went wrong on the server. Please try again." };
}

export default function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  const { status, message, errors = [] } = normalize(err);

  // Log without the request body: it holds salary and CNIC data
  if (status >= 500) console.error(`[${req.method} ${req.originalUrl}]`, err);
  else console.warn(`[${req.method} ${req.originalUrl}] ${status}`, errors.map((e) => e.field).join(", ") || message);

  res.status(status).json({
    success: false,
    message: message || errors.map((e) => e.message).join(", ") || "Request failed",
    errors,
  });
}