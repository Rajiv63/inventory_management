const express = require('express');
const router = express.Router();
const inventoryController = require('../controllers/inventory.controller');
const { authenticateToken } = require('../middleware/auth');
const { authorizePermission } = require('../middleware/role');
const { validateBody } = require('../middleware/validation');
const { idempotency } = require('../middleware/idempotency');

// Read inventory ledger (Store Manager, Founder, Admin)
router.get(
  '/',
  authenticateToken,
  authorizePermission('inventory.view'),
  inventoryController.getInventory
);

router.get(
  '/summary',
  authenticateToken,
  authorizePermission('inventory.view'),
  inventoryController.getInventorySummary
);

router.get(
  '/transactions',
  authenticateToken,
  authorizePermission('inventory.view'),
  inventoryController.getTransactions
);

// Read-only Inventory Reconciliation Report
router.get(
  '/reconciliation',
  authenticateToken,
  authorizePermission('inventory.view'),
  inventoryController.getReconciliationReport
);

// Material Lots & FEFO
router.get(
  '/lots',
  authenticateToken,
  authorizePermission('lots.view'),
  inventoryController.getLots
);

router.get(
  '/lots/fefo/:materialId',
  authenticateToken,
  authorizePermission('lots.view'),
  inventoryController.getFEFOLots
);

// Stock movements (Store Manager, Admin - Founder & Chemist 403)
router.post(
  ['/stock-in', '/inward'],
  authenticateToken,
  authorizePermission('inventory.stock_in'),
  idempotency(),
  validateBody(['item_type', 'item_id', 'quantity']),
  inventoryController.stockIn
);

router.post(
  ['/stock-out', '/outward'],
  authenticateToken,
  authorizePermission('inventory.stock_out'),
  idempotency(),
  validateBody(['item_type', 'item_id', 'quantity']),
  inventoryController.stockOut
);

router.post(
  ['/return', '/returns'],
  authenticateToken,
  authorizePermission('inventory.return'),
  idempotency(),
  validateBody(['item_type', 'item_id', 'quantity', 'reason']),
  inventoryController.recordReturn
);

router.post(
  '/transfer',
  authenticateToken,
  authorizePermission('inventory.transfer'),
  idempotency(),
  validateBody(['from_location', 'to_location', 'item_type', 'item_id', 'quantity']),
  inventoryController.recordTransfer
);

router.post(
  '/wastage',
  authenticateToken,
  authorizePermission('inventory.wastage'),
  idempotency(),
  validateBody(['item_type', 'item_id', 'quantity', 'reason']),
  inventoryController.recordWastage
);

router.post(
  '/reconciliation',
  authenticateToken,
  authorizePermission('inventory.stock_in'),
  idempotency(),
  validateBody(['item_type', 'item_id', 'physical_count']),
  inventoryController.reconcile
);

module.exports = router;
