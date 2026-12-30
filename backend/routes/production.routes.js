const express = require('express');
const router = express.Router();
const productionController = require('../controllers/production.controller');
const { authenticateToken } = require('../middleware/auth');
const { authorizePermission } = require('../middleware/role');
const { validateBody } = require('../middleware/validation');

// Read batches (Chemist, Store Manager, Founder, Admin)
router.get(
  '/batches',
  authenticateToken,
  authorizePermission('production.view'),
  productionController.getBatches
);

router.get(
  '/batches/:id',
  authenticateToken,
  authorizePermission('production.view'),
  productionController.getBatchById
);

// Create batch (Chemist, Admin only - Founder & Store Manager 403)
router.post(
  '/batches',
  authenticateToken,
  authorizePermission('production.create'),
  validateBody(['product_id', 'planned_quantity']),
  productionController.createBatch
);

// Schedule batch (Chemist, Admin only)
router.post(
  '/batches/:id/schedule',
  authenticateToken,
  authorizePermission('production.schedule'),
  productionController.scheduleBatch
);

// Update batch
router.put(
  '/batches/:id',
  authenticateToken,
  authorizePermission('production.create'),
  productionController.updateBatch
);

const { idempotency } = require('../middleware/idempotency');

// Material consumption (Chemist, Admin only - Store Manager & Founder 403)
router.post(
  '/batches/:id/consume',
  authenticateToken,
  authorizePermission('consumption.create'),
  idempotency(),
  validateBody(['material_type', 'material_id']),
  productionController.consumeMaterial
);

// Production return
router.post(
  '/batches/:id/return',
  authenticateToken,
  authorizePermission('consumption.create'),
  validateBody(['material_type', 'material_id', 'quantity']),
  productionController.returnMaterial
);

// Batch wastage
router.post(
  '/batches/:id/wastage',
  authenticateToken,
  authorizePermission('consumption.create'),
  validateBody(['material_type', 'material_id', 'quantity']),
  productionController.recordWastage
);

// Record QA Inspection & Yield (Chemist, Admin - Store Manager & Founder 403)
router.post(
  '/batches/:id/qa',
  authenticateToken,
  authorizePermission('qa.create'),
  validateBody(['actual_quantity']),
  productionController.recordQA
);

// QA Override (Founder, Admin only - Chemist & Store Manager 403)
router.post(
  '/batches/:id/qa-override',
  authenticateToken,
  authorizePermission('qa.override'),
  validateBody(['override_reason']),
  productionController.overrideQA
);

// Release Batch to Finished Goods (Chemist, Admin)
router.post(
  '/batches/:id/release',
  authenticateToken,
  authorizePermission('qa.complete'),
  productionController.releaseBatch
);

// Complete batch (backward compatibility)
router.post(
  '/batches/:id/complete',
  authenticateToken,
  authorizePermission('qa.complete'),
  validateBody(['actual_quantity']),
  productionController.completeBatch
);

module.exports = router;
