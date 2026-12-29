function notFound(req, res, next) {
  const error = new Error(`Route not found: ${req.method} ${req.originalUrl}`);
  error.statusCode = 404;
  next(error);
}

function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);

  const statusCode = error.statusCode || error.status
    || (error.code === 11000 ? 409
      : error.name === 'ValidationError' || error.name === 'CastError' ? 400
      : error.code === 'LIMIT_FILE_SIZE' ? 413
        : error.code === 'LIMIT_FILE_COUNT' || error.code === 'LIMIT_UNEXPECTED_FILE' ? 400
          : 500);
  if (statusCode >= 500) {
    console.error(`API request failed (${req.method} ${req.originalUrl}):`, error.name);
  }
  res.status(statusCode).json({
    success: false,
    message: error.code === 11000
      ? 'A record with the same unique value already exists'
      : statusCode >= 500 && process.env.NODE_ENV === 'production'
      ? 'Unexpected server error'
      : error.type === 'entity.parse.failed'
        ? 'Invalid JSON request body'
      : error.message || 'Unexpected server error',
    ...(process.env.NODE_ENV === 'development' && error.stack ? { stack: error.stack } : {}),
  });
}

module.exports = { notFound, errorHandler };
