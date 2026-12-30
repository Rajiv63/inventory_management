const express = require('express');
const router = express.Router();
const auditController = require('../controllers/audit.controller');
const { authenticateToken } = require('../middleware/auth');
const { authorizePermission } = require('../middleware/role');

// Read-only access for Founder & Admin (Chemist & Store Manager strictly 403 Forbidden)
router.get(
  '/',
  authenticateToken,
  authorizePermission('audit.view'),
  auditController.getAuditLogs
);

module.exports = router;
