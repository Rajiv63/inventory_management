const { error } = require('../utils/response');

function errorHandler(err, req, res, next) {
  const isDev = process.env.NODE_ENV === 'development';
  const isTest = process.env.NODE_ENV === 'test';

  if (!isTest) {
    console.error('[API Error]', {
      path: req.originalUrl,
      method: req.method,
      message: err.message,
      stack: isDev ? err.stack : undefined
    });
  }

  const statusCode = err.statusCode || (err.status && !isNaN(err.status) ? err.status : 500);
  
  let message;
  if (statusCode >= 500 && process.env.NODE_ENV === 'production') {
    message = 'An unexpected internal server error occurred.';
  } else {
    message = err.message || 'An unexpected internal server error occurred.';
  }

  return error(res, message, statusCode, isDev ? err.stack : undefined);
}

module.exports = {
  errorHandler
};
