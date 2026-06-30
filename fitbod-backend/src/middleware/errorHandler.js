// middleware/errorHandler.js - Global error handling middleware

function errorHandler(err, req, res, _next) {
  console.error(`[${new Date().toISOString()}] Error:`, err.message);
  if (process.env.NODE_ENV !== 'production') {
    console.error(err.stack);
  }

  // Handle known error types
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: 'bad_request',
      message: 'Invalid JSON in request body',
    });
  }

  if (err.status) {
    return res.status(err.status).json({
      error: err.code || 'error',
      message: err.message,
    });
  }

  // Default 500
  res.status(500).json({
    error: 'internal_error',
    message: 'An unexpected error occurred',
  });
}

// 404 handler for unknown routes
function notFound(req, res) {
  res.status(404).json({
    error: 'not_found',
    message: `Route ${req.method} ${req.path} not found`,
  });
}

module.exports = { errorHandler, notFound };