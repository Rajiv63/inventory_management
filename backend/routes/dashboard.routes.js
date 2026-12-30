const express = require('express');
const router = express.Router();
const dashboardController = require('../controllers/dashboard.controller');
const { authenticateToken } = require('../middleware/auth');
const { authorizePermission } = require('../middleware/role');

// Executive and Role-Adaptive Dashboard Summary (All 4 authenticated roles)
router.get(
  '/summary',
  authenticateToken,
  authorizePermission('dashboard.view'),
  dashboardController.getSummary
);

module.exports = router;
