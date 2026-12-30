const authService = require('../services/auth.service');
const { success, error } = require('../utils/response');

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
};

async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const result = await authService.login(email, password, ipAddress);

    // Set refresh token as an HttpOnly secure cookie
    if (result.refreshToken) {
      res.cookie('refreshToken', result.refreshToken, COOKIE_OPTIONS);
    }

    return success(res, result, 'Login successful');
  } catch (err) {
    return error(res, err.message, 401, err);
  }
}

async function refresh(req, res, next) {
  try {
    const token = req.body?.refreshToken || req.cookies?.refreshToken;
    if (!token) {
      return error(res, 'No refresh token provided.', 401);
    }

    const result = await authService.refreshSession(token);
    
    // Rotate refresh token cookie
    res.cookie('refreshToken', result.refreshToken, COOKIE_OPTIONS);

    return success(res, result, 'Session refreshed successfully');
  } catch (err) {
    return error(res, 'Invalid or expired refresh token. Please login again.', 401, err.message);
  }
}

async function logout(req, res, next) {
  res.clearCookie('refreshToken', COOKIE_OPTIONS);
  return success(res, { logged_out: true }, 'Logout successful');
}

async function getMe(req, res, next) {
  try {
    if (!req.user) {
      return error(res, 'Not authenticated', 401);
    }
    const user = await authService.getUserById(req.user.id);
    return success(res, user);
  } catch (err) {
    next(err);
  }
}

async function updateTheme(req, res, next) {
  try {
    if (!req.user) {
      return error(res, 'Not authenticated', 401);
    }
    const { theme } = req.body;
    const result = await authService.updateUserTheme(req.user.id, theme);
    return success(res, result, 'Theme updated successfully');
  } catch (err) {
    next(err);
  }
}

module.exports = {
  login,
  refresh,
  logout,
  getMe,
  updateTheme
};
