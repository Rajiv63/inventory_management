const dashboardService = require('../services/dashboard.service');
const { success } = require('../utils/response');

async function getSummary(req, res, next) {
  try {
    const role = req.user ? req.user.role : 'admin';
    const summary = await dashboardService.getDashboardSummary(role);
    return success(res, summary);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getSummary
};
