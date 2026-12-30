const express = require('express');
const router = express.Router();
const traceabilityController = require('../controllers/traceability.controller');
const { authenticateToken } = require('../middleware/auth');
const { authorizePermission } = require('../middleware/role');

// Traceability Matrix (Chemist, Founder, Admin)
router.get('/search', authenticateToken, authorizePermission('traceability.view'), traceabilityController.search);
router.get('/batch/:batchNumber', authenticateToken, authorizePermission('traceability.view'), traceabilityController.getByBatch);
router.get('/material-lot/:lotNumber', authenticateToken, authorizePermission('traceability.view'), traceabilityController.getByMaterialLot);

module.exports = router;
