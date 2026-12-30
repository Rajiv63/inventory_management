const express = require('express');
const router = express.Router();
const costingController = require('../controllers/costing.controller');
const { authenticateToken } = require('../middleware/auth');
const { authorizePermission, authorizeRole } = require('../middleware/role');

// All costing routes require authentication
router.use(authenticateToken);

// Valuation and cost reports (Founder, Store Manager, Admin)
router.get('/valuation', authorizePermission('valuation.view'), costingController.getValuation);
router.get('/cogs', authorizePermission('valuation.view'), costingController.getCOGS);
router.get('/wastage-value', authorizePermission('valuation.view'), costingController.getWastageValue);
router.get('/batch-costs', authorizePermission('valuation.view'), costingController.getBatchCosts);
router.get('/batch-cost/:id', authorizePermission('valuation.view'), costingController.getBatchCost);
router.get('/material-wac/:type/:id', authorizePermission('valuation.view'), costingController.getMaterialWAC);
router.get('/material-wac-history/:type/:id', authorizePermission('valuation.view'), costingController.getMaterialWACHistory);
router.get('/cost-variance', authorizePermission('valuation.view'), costingController.getCostVariance);

// Snapshots (List & Compare: valuation.view; Create: valuation.manage)
router.get('/snapshots/compare', authorizePermission('valuation.view'), costingController.compareSnapshots);
router.get('/snapshots', authorizePermission('valuation.view'), costingController.listSnapshots);
router.post('/snapshots', authorizePermission('valuation.manage'), costingController.createSnapshot);

// Costing Adjustments
// List: valuation.view
// Create: Admin only (store_manager cannot create costing adjustments)
// Approve: valuation.adjust (Founder, Admin)
router.get('/adjustments', authorizePermission('valuation.view'), costingController.listAdjustments);
router.post('/adjustments', authorizeRole('admin'), costingController.createAdjustment);
router.post('/adjustments/:id/approve', authorizePermission('valuation.adjust'), costingController.approveAdjustment);

module.exports = router;
