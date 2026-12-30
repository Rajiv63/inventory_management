const authService = require('../services/auth.service');
const { success } = require('../utils/response');

async function getUsers(req, res, next) {
  try {
    const users = await authService.getAllUsers();
    return success(res, users);
  } catch (err) {
    next(err);
  }
}

async function createUser(req, res, next) {
  try {
    const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const adminUserId = req.user ? req.user.id : null;
    const user = await authService.createUser(req.body, adminUserId, ipAddress);
    return success(res, user, 'User created successfully', 201);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getUsers,
  createUser
};
