const express = require('express');
const router = express.Router();
const suppliersController = require('../controllers/suppliers.controller');
const { authenticateToken } = require('../middleware/auth');
const { authorizePermission } = require('../middleware/role');
const { validateBody } = require('../middleware/validation');

// View POs (Store Manager, Founder, Admin - Chemist 403)
router.get(
  '/',
  authenticateToken,
  authorizePermission('purchase_orders.view'),
  suppliersController.getPurchaseOrders
);

router.get(
  '/:id',
  authenticateToken,
  authorizePermission('purchase_orders.view'),
  suppliersController.getPurchaseOrderById
);

// Create PO (Store Manager, Admin - Founder & Chemist 403)
router.post(
  '/',
  authenticateToken,
  authorizePermission('purchase_orders.create'),
  validateBody(['supplier_id']),
  suppliersController.createPurchaseOrder
);

// Submit Draft PO for Approval (Store Manager, Admin)
router.post(
  '/:id/submit',
  authenticateToken,
  authorizePermission('purchase_orders.edit'),
  suppliersController.submitPurchaseOrder
);

// Approve PO (Founder, Admin - Store Manager & Chemist 403)
router.post(
  '/:id/approve',
  authenticateToken,
  authorizePermission('purchase_orders.approve'),
  suppliersController.approvePurchaseOrder
);

// Reject PO (Founder, Admin - Store Manager & Chemist 403)
router.post(
  '/:id/reject',
  authenticateToken,
  authorizePermission('purchase_orders.reject'),
  suppliersController.rejectPurchaseOrder
);

// Mark Approved PO as ORDERED with vendor (Store Manager, Admin)
router.post(
  '/:id/order',
  authenticateToken,
  authorizePermission('purchase_orders.edit'),
  suppliersController.orderPurchaseOrder
);

// Inward PO / Receive Stock (Store Manager, Admin - Founder & Chemist 403)
router.post(
  '/:id/inward',
  authenticateToken,
  authorizePermission('purchase_orders.inward'),
  suppliersController.inwardPurchaseOrder
);

module.exports = router;
