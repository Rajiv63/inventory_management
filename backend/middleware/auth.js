const jwt = require('jsonwebtoken');
const { error } = require('../utils/response');
const { query } = require('../config/db');

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  throw new Error('JWT_SECRET must be set in the environment.');
}
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || (JWT_SECRET + '_refresh_token_secret_salt_2026');

const ACCESS_TOKEN_EXPIRES = process.env.JWT_ACCESS_EXPIRES || '15m';
const REFRESH_TOKEN_EXPIRES = process.env.JWT_REFRESH_EXPIRES || '7d';

/**
 * Generate a short-lived access token (15m)
 */
function generateAccessToken(user) {
  const payload = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role
  };
  return jwt.sign(payload, JWT_SECRET, { expiresIn: ACCESS_TOKEN_EXPIRES });
}

/**
 * Generate a secure refresh token (7d)
 */
function generateRefreshToken(user) {
  const payload = {
    id: user.id,
    email: user.email,
    role: user.role,
    type: 'refresh'
  };
  return jwt.sign(payload, JWT_REFRESH_SECRET, { expiresIn: REFRESH_TOKEN_EXPIRES });
}

/**
 * Verify a refresh token
 */
function verifyRefreshToken(token) {
  return new Promise((resolve, reject) => {
    jwt.verify(token, JWT_REFRESH_SECRET, (err, decoded) => {
      if (err) return reject(err);
      if (decoded.type !== 'refresh') return reject(new Error('Invalid token type'));
      resolve(decoded);
    });
  });
}

/**
 * Production Authentication Middleware
 * Strictly requires a valid, cryptographically verified Bearer token.
 * INSECURE DEMO HEADERS (e.g. x-role) ARE COMPLETELY DISABLED.
 */
async function authenticateToken(req, res, next) {
  try {
    const authHeader = req.headers['authorization'] || req.headers['x-auth-token'];
    let token = null;

    if (authHeader) {
      if (authHeader.startsWith('Bearer ')) {
        token = authHeader.substring(7).trim();
      } else {
        token = authHeader.trim();
      }
    }

    if (!token) {
      return error(res, 'Authentication required. No bearer token provided.', 401);
    }

    jwt.verify(token, JWT_SECRET, async (err, decoded) => {
      if (err) {
        if (err.name === 'TokenExpiredError') {
          return error(res, 'Session token expired. Please refresh your session.', 401, { code: 'TOKEN_EXPIRED' });
        }
        return error(res, 'Invalid authentication token.', 401);
      }

      const users = await query('SELECT id, name, email, role, is_active FROM users WHERE id = ?', [decoded.id]);
      if (!users || users.length === 0 || !users[0].is_active) {
        return error(res, 'User account not found or deactivated.', 403);
      }

      req.user = users[0];
      next();
    });
  } catch (err) {
    return error(res, 'Authentication error.', 500, err.message);
  }
}

module.exports = {
  authenticateToken,
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
  JWT_SECRET,
  JWT_REFRESH_SECRET
};
