export default class ApiError extends Error {
  constructor(statusCode, message, details) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
    this.isOperational = true;
  }

  static badRequest(msg = 'Bad request', details) {
    return new ApiError(400, msg, details);
  }
  static unauthorized(msg = 'Unauthorized', details) {
    return new ApiError(401, msg, details);
  }
  static forbidden(msg = 'Forbidden', details) {
    return new ApiError(403, msg, details);
  }
  static notFound(msg = 'Not found', details) {
    return new ApiError(404, msg, details);
  }
  static conflict(msg = 'Conflict', details) {
    return new ApiError(409, msg, details);
  }
}
