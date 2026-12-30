const express = require('express');
const router = express.Router();
const suppliersController = require('../controllers/suppliers.controller');
const { authenticateToken } = require('../middleware/auth');
const { authorizePermission } = require('../middleware/role');
const { validateBody } = require('../middleware/validation');

// View Suppliers (Store Manager, Founder, Admin - Chemist 403)
router.get(
  '/',
  authenticateToken,
  authorizePermission('procurement.view'),
  suppliersController.getSuppliers
);

router.get(
  '/:id',
  authenticateToken,
  authorizePermission('procurement.view'),
  suppliersController.getSupplierById
);

// Create Supplier (Store Manager, Admin - Founder & Chemist 403)
router.post(
  '/',
  authenticateToken,
  authorizePermission('suppliers.create'),
  validateBody(['name']),
  suppliersController.createSupplier
);

module.exports = router;
