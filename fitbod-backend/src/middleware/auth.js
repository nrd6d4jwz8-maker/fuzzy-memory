// middleware/auth.js - JWT Authentication Middleware
const { getClient } = require('../db/client');

/**
 * Middleware that verifies Supabase JWT from the Authorization header
 * and attaches the authenticated user to req.user.
 */
async function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      error: 'unauthorized',
      message: 'Missing or invalid Authorization header. Expected: Bearer <token>',
    });
  }

  const token = authHeader.split(' ')[1];

  try {
    const { data: { user }, error } = await getClient().auth.getUser(token);

    if (error || !user) {
      return res.status(401).json({
        error: 'unauthorized',
        message: 'Invalid or expired token',
      });
    }

    req.user = user;
    req.userId = user.id;
    next();
  } catch (err) {
    console.error('Auth error:', err.message);
    return res.status(500).json({
      error: 'internal_error',
      message: 'Authentication service unavailable',
    });
  }
}

module.exports = { authenticate };