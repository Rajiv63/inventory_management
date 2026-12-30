const express = require('express');
const router = express.Router();
const dispatchController = require('../controllers/dispatch.controller');
const { authenticateToken } = require('../middleware/auth');
const { authorizePermission } = require('../middleware/role');
const { validateBody } = require('../middleware/validation');

// View Dispatches (Store Manager, Founder, Admin - Chemist 403)
router.get(
  '/',
  authenticateToken,
  authorizePermission('dispatch.view'),
  dispatchController.getDispatchOrders
);

router.get(
  '/:id',
  authenticateToken,
  authorizePermission('dispatch.view'),
  dispatchController.getDispatchOrderById
);

// Create Dispatch Order (Store Manager, Admin - Founder & Chemist 403)
router.post(
  '/',
  authenticateToken,
  authorizePermission('dispatch.create'),
  (req, res, next) => {
    const customer = req.body.customer || req.body.customer_name;
    const destination = req.body.destination || req.body.shipping_address;
    if (!customer) return res.status(400).json({ success: false, message: 'Customer is required' });
    if (!destination) return res.status(400).json({ success: false, message: 'Destination is required' });
    next();
  },
  dispatchController.createDispatchOrder
);

// Manage / Edit Dispatch Order (Store Manager, Admin - Founder & Chemist 403)
router.put(
  '/:id',
  authenticateToken,
  authorizePermission('dispatch.manage'),
  dispatchController.updateDispatchOrder
);

const { idempotency } = require('../middleware/idempotency');

// Execute Dispatch Stock OUT (Store Manager, Admin - Founder & Chemist 403)
router.post(
  '/:id/dispatch',
  authenticateToken,
  authorizePermission('dispatch.execute'),
  idempotency(),
  dispatchController.executeDispatch
);

module.exports = router;
