/**
 * Standard API Response Formatter
 */
function success(res, data = {}, message = 'Success', statusCode = 200) {
  return res.status(statusCode).json({
    success: true,
    message,
    data
  });
}

function error(res, message = 'Internal Server Error', statusCode = 500, err = null) {
  const response = {
    success: false,
    message,
    error: err && typeof err === 'object' ? (err.message || String(err)) : err
  };
  return res.status(statusCode).json(response);
}

module.exports = {
  success,
  error
};
