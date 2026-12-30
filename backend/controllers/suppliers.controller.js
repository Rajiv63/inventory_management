const supplierService = require('../services/supplier.service');
const { success, error } = require('../utils/response');

async function getSuppliers(req, res, next) {
  try {
    const suppliers = await supplierService.getSuppliers();
    return success(res, suppliers);
  } catch (err) {
    next(err);
  }
}

async function getSupplierById(req, res, next) {
  try {
    const supplier = await supplierService.getSupplierById(req.params.id);
    if (!supplier) return error(res, 'Supplier not found', 404);
    return success(res, supplier);
  } catch (err) {
    next(err);
  }
}

async function createSupplier(req, res, next) {
  try {
    const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const userId = req.user ? req.user.id : null;
    const supplier = await supplierService.createSupplier(req.body, userId, ipAddress);
    return success(res, supplier, 'Supplier created successfully', 201);
  } catch (err) {
    next(err);
  }
}

async function getPurchaseOrders(req, res, next) {
  try {
    const pos = await supplierService.getPurchaseOrders(req.query);
    return success(res, pos);
  } catch (err) {
    next(err);
  }
}

async function getPurchaseOrderById(req, res, next) {
  try {
    const po = await supplierService.getPurchaseOrderById(req.params.id);
    if (!po) return error(res, `Purchase order #${req.params.id} not found`, 404);
    return success(res, po);
  } catch (err) {
    next(err);
  }
}

async function createPurchaseOrder(req, res, next) {
  try {
    const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const userId = req.user ? req.user.id : null;
    const poId = await supplierService.createPurchaseOrder(req.body, userId, ipAddress);
    const po = await supplierService.getPurchaseOrderById(poId);
    return success(res, po, 'Purchase order created successfully', 201);
  } catch (err) {
    next(err);
  }
}

async function submitPurchaseOrder(req, res, next) {
  try {
    const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const userId = req.user ? req.user.id : null;
    await supplierService.submitPurchaseOrder(req.params.id, userId, ipAddress);
    const po = await supplierService.getPurchaseOrderById(req.params.id);
    return success(res, po, 'Purchase order submitted for approval');
  } catch (err) {
    next(err);
  }
}

async function approvePurchaseOrder(req, res, next) {
  try {
    const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const userId = req.user ? req.user.id : null;
    await supplierService.approvePurchaseOrder(req.params.id, userId, ipAddress);
    const po = await supplierService.getPurchaseOrderById(req.params.id);
    return success(res, po, 'Purchase order APPROVED successfully');
  } catch (err) {
    next(err);
  }
}

async function rejectPurchaseOrder(req, res, next) {
  try {
    const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const userId = req.user ? req.user.id : null;
    const { rejection_reason } = req.body;
    await supplierService.rejectPurchaseOrder(req.params.id, rejection_reason, userId, ipAddress);
    const po = await supplierService.getPurchaseOrderById(req.params.id);
    return success(res, po, 'Purchase order REJECTED');
  } catch (err) {
    next(err);
  }
}

async function orderPurchaseOrder(req, res, next) {
  try {
    const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const userId = req.user ? req.user.id : null;
    await supplierService.orderPurchaseOrder(req.params.id, userId, ipAddress);
    const po = await supplierService.getPurchaseOrderById(req.params.id);
    return success(res, po, 'Purchase order marked as ORDERED with vendor');
  } catch (err) {
    next(err);
  }
}

async function inwardPurchaseOrder(req, res, next) {
  try {
    const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const userId = req.user ? req.user.id : null;
    const result = await supplierService.inwardPurchaseOrder(req.params.id, req.body, userId, ipAddress);
    const po = await supplierService.getPurchaseOrderById(req.params.id);
    return success(res, { result, po }, 'Material items inwarded and inventory updated successfully');
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getSuppliers,
  getSupplierById,
  createSupplier,
  getPurchaseOrders,
  getPurchaseOrderById,
  createPurchaseOrder,
  submitPurchaseOrder,
  approvePurchaseOrder,
  rejectPurchaseOrder,
  orderPurchaseOrder,
  inwardPurchaseOrder
};
