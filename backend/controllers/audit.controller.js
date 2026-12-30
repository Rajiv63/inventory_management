const auditService = require('../services/audit.service');
const { success } = require('../utils/response');

async function getAuditLogs(req, res, next) {
  try {
    const data = await auditService.getAuditLogs(req);
    return success(res, data);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getAuditLogs
};
