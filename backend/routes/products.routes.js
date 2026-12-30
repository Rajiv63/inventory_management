const express = require('express');
const router = express.Router();
const productsController = require('../controllers/products.controller');
const { authenticateToken } = require('../middleware/auth');
const { authorizePermission, authorizeRole } = require('../middleware/role');
const { validateBody } = require('../middleware/validation');
const { handleExcelUpload } = require('../middleware/upload');

// 1. Authenticated Read Access (All roles with products.view can view catalog)
router.get('/', authenticateToken, authorizePermission('products.view'), productsController.getProducts);
router.get('/categories', authenticateToken, authorizePermission('products.view'), productsController.getCategories);
router.get('/statuses', authenticateToken, authorizePermission('products.view'), productsController.getStatuses);

// 2. Excel Import Endpoints (Template is viewable by all with products.view; preview & commit are restricted to admin)
router.get('/import/template', authenticateToken, authorizePermission('products.view'), productsController.downloadTemplate);
router.post(
  '/import/preview',
  authenticateToken,
  authorizeRole('admin'),
  handleExcelUpload,
  productsController.previewImport
);
router.post(
  '/import/commit',
  authenticateToken,
  authorizeRole('admin'),
  handleExcelUpload,
  productsController.commitImport
);

// 3. Product Detail by ID or Code
router.get('/:id', authenticateToken, authorizePermission('products.view'), productsController.getProductById);

// 4. Manual Product Mutations (Admin & Chemist with formulation rights - FOUNDER & STORE MANAGER STRICTLY 403)
router.post(
  '/',
  authenticateToken,
  authorizePermission('formulations.create'),
  validateBody(['product_name']),
  productsController.createProduct
);

router.put(
  '/:id',
  authenticateToken,
  authorizePermission('formulations.edit'),
  productsController.updateProduct
);

router.patch(
  '/:id/status',
  authenticateToken,
  authorizeRole('admin'),
  productsController.toggleActive
);

router.delete(
  '/:id',
  authenticateToken,
  authorizeRole('admin'),
  productsController.deleteProduct
);

module.exports = router;
