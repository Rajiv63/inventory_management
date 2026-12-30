const express = require('express');
const router = express.Router();
const formulationsController = require('../controllers/formulations.controller');
const { authenticateToken } = require('../middleware/auth');
const { authorizePermission } = require('../middleware/role');
const { validateBody } = require('../middleware/validation');

// View Formulations (Chemist, Store Manager, Founder, Admin)
router.get(
  '/',
  authenticateToken,
  authorizePermission('formulations.view'),
  formulationsController.getFormulations
);

router.get(
  '/:id',
  authenticateToken,
  authorizePermission('formulations.view'),
  formulationsController.getFormulationById
);

router.get(
  '/product/:productId/versions',
  authenticateToken,
  authorizePermission('formulations.view'),
  formulationsController.getFormulationVersions
);

// Create Formulation (Chemist, Admin only - Store Manager & Founder 403)
router.post(
  '/',
  authenticateToken,
  authorizePermission('formulations.create'),
  validateBody(['product_id', 'formulation_code']),
  formulationsController.createFormulation
);

// Edit / Version Formulation (Chemist, Admin only - Store Manager & Founder 403)
router.put(
  '/:id',
  authenticateToken,
  authorizePermission('formulations.edit'),
  formulationsController.updateFormulation
);

module.exports = router;
