const bcrypt = require('bcryptjs');
const { query } = require('../config/db');
const { generateAccessToken, generateRefreshToken, verifyRefreshToken } = require('../middleware/auth');
const { logAudit } = require('./audit.service');

/**
 * Authenticate user credentials and generate dual JWT tokens
 */
async function login(email, password, ipAddress = '127.0.0.1') {
  if (!email || !password) {
    throw new Error('Email and password are required.');
  }

  const users = await query('SELECT * FROM users WHERE email = ?', [email.trim().toLowerCase()]);
  if (!users || users.length === 0) {
    throw new Error('Invalid email or password.');
  }

  const user = users[0];
  if (!user.is_active) {
    throw new Error('User account is deactivated. Please contact an administrator.');
  }

  const isMatch = await bcrypt.compare(password, user.password_hash);
  if (!isMatch) {
    throw new Error('Invalid email or password.');
  }

  const accessToken = generateAccessToken(user);
  const refreshToken = generateRefreshToken(user);

  // Log successful login in audit trail
  await logAudit(null, {
    userId: user.id,
    action: 'LOGIN',
    entityType: 'USER',
    entityId: user.id,
    newValue: { email: user.email, role: user.role },
    ipAddress
  });

  return {
    accessToken,
    refreshToken,
    // Keep legacy 'token' property for backward compatibility with existing tests
    token: accessToken,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      avatar: user.avatar,
      theme: user.theme || 'light'
    }
  };
}

/**
 * Exchange a valid refresh token for a new access token
 */
async function refreshSession(refreshToken) {
  if (!refreshToken) {
    throw new Error('Refresh token is required.');
  }

  const decoded = await verifyRefreshToken(refreshToken);
  const users = await query('SELECT id, name, email, role, avatar, is_active FROM users WHERE id = ?', [decoded.id]);
  
  if (!users || users.length === 0 || !users[0].is_active) {
    throw new Error('User session invalid or account inactive.');
  }

  const user = users[0];
  const newAccessToken = generateAccessToken(user);
  const newRefreshToken = generateRefreshToken(user);

  return {
    accessToken: newAccessToken,
    refreshToken: newRefreshToken,
    token: newAccessToken,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      avatar: user.avatar
    }
  };
}

async function getUserById(id) {
  const users = await query('SELECT id, name, email, role, avatar, theme, is_active, created_at FROM users WHERE id = ?', [id]);
  return users && users.length > 0 ? users[0] : null;
}

async function updateUserTheme(id, theme) {
  const selectedTheme = theme === 'dark' ? 'dark' : 'light';
  await query('UPDATE users SET theme = ? WHERE id = ?', [selectedTheme, id]);
  return { id, theme: selectedTheme };
}

async function getAllUsers() {
  return await query('SELECT id, name, email, role, avatar, is_active, created_at, updated_at FROM users ORDER BY id ASC');
}

async function createUser({ name, email, password, role }, adminUserId, ipAddress) {
  const existing = await query('SELECT id FROM users WHERE email = ?', [email.trim().toLowerCase()]);
  if (existing.length > 0) {
    throw new Error('A user with this email already exists.');
  }

  const hash = await bcrypt.hash(password, 10);
  const result = await query(
    'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)',
    [name.trim(), email.trim().toLowerCase(), hash, role || 'store_manager']
  );

  const newId = result.insertId;

  await logAudit(null, {
    userId: adminUserId,
    action: 'CREATE_USER',
    entityType: 'USER',
    entityId: newId,
    newValue: { name, email, role },
    ipAddress
  });

  return getUserById(newId);
}

module.exports = {
  login,
  refreshSession,
  getUserById,
  getAllUsers,
  createUser,
  updateUserTheme
};
