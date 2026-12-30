const notificationService = require('../services/notification.service');
const { success } = require('../utils/response');

async function getNotifications(req, res, next) {
  try {
    const unreadOnly = req.query.unreadOnly === 'true';
    const limit = req.query.limit || 20;
    const userId = req.user ? req.user.id : null;
    const role = req.user ? req.user.role : null;

    const data = await notificationService.getNotifications({ userId, role, limit, unreadOnly });
    return success(res, data);
  } catch (err) {
    next(err);
  }
}

async function markAsRead(req, res, next) {
  try {
    const userId = req.user ? req.user.id : null;
    const result = await notificationService.markAsRead(req.params.id, userId);
    return success(res, result, 'Notification marked as read');
  } catch (err) {
    next(err);
  }
}

async function markAllAsRead(req, res, next) {
  try {
    const userId = req.user ? req.user.id : null;
    const role = req.user ? req.user.role : null;
    const result = await notificationService.markAllAsRead(userId, role);
    return success(res, result, 'All notifications marked as read');
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getNotifications,
  markAsRead,
  markAllAsRead
};
