const express = require('express');
const router = express.Router();
const reportsController = require('../controllers/reports.controller');
const { authenticateToken } = require('../middleware/auth');
const { authorizePermission } = require('../middleware/role');

// Analytical & Valuation Reports (Founder & Admin - Chemist & Store Manager 403)
router.get(
  '/:type',
  authenticateToken,
  authorizePermission('reports.view'),
  reportsController.getReport
);

module.exports = router;
