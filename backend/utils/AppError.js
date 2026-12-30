/**
 * Custom Operational Application Error
 * Used across services and controllers to return specific HTTP 4xx responses
 * while preserving consistent error payload formats and stack traces.
 */
class AppError extends Error {
  constructor(statusCode, message, code = null) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode || 500;
    this.code = code || (statusCode >= 500 ? 'INTERNAL_SERVER_ERROR' : 'BAD_REQUEST');
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

module.exports = { AppError };
