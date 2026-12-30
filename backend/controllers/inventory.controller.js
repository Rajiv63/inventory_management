const inventoryService = require('../services/inventory.service');
const { success, error } = require('../utils/response');

async function getInventory(req, res, next) {
  try {
    const data = await inventoryService.getInventoryList(req);
    return success(res, data);
  } catch (err) {
    next(err);
  }
}

async function getInventorySummary(req, res, next) {
  try {
    const summary = await inventoryService.getInventorySummary();
    return success(res, summary);
  } catch (err) {
    next(err);
  }
}

async function getTransactions(req, res, next) {
  try {
    const data = await inventoryService.getInventoryTransactions(req);
    return success(res, data);
  } catch (err) {
    next(err);
  }
}

async function getLots(req, res, next) {
  try {
    const lots = await inventoryService.getMaterialLots(req.query);
    return success(res, lots);
  } catch (err) {
    next(err);
  }
}

async function getFEFOLots(req, res, next) {
  try {
    const { materialId } = req.params;
    const { type = 'RAW_MATERIAL', quantity } = req.query;
    const data = await inventoryService.getFEFOLots(type, materialId, quantity);
    return success(res, data);
  } catch (err) {
    next(err);
  }
}

async function stockIn(req, res, next) {
  try {
    const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const userId = req.user ? req.user.id : null;
    const result = await inventoryService.stockIn(req.body, userId, ipAddress);
    return success(res, result, 'Stock IN recorded successfully', 201);
  } catch (err) {
    next(err);
  }
}

async function stockOut(req, res, next) {
  try {
    const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const userId = req.user ? req.user.id : null;
    const result = await inventoryService.stockOut(req.body, userId, ipAddress);
    return success(res, result, 'Stock OUT dispatched successfully', 201);
  } catch (err) {
    next(err);
  }
}

async function recordReturn(req, res, next) {
  try {
    const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const userId = req.user ? req.user.id : null;
    const result = await inventoryService.recordReturn(req.body, userId, ipAddress);
    return success(res, result, 'Return recorded successfully', 201);
  } catch (err) {
    next(err);
  }
}

async function recordTransfer(req, res, next) {
  try {
    const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const userId = req.user ? req.user.id : null;
    const result = await inventoryService.recordTransfer(req.body, userId, ipAddress);
    return success(res, result, 'Transfer executed successfully', 201);
  } catch (err) {
    next(err);
  }
}

async function recordWastage(req, res, next) {
  try {
    const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const userId = req.user ? req.user.id : null;
    const result = await inventoryService.recordWastage(req.body, userId, ipAddress);
    return success(res, result, 'Wastage recorded successfully', 201);
  } catch (err) {
    next(err);
  }
}

async function reconcile(req, res, next) {
  try {
    const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const userId = req.user ? req.user.id : null;
    const result = await inventoryService.recordReconciliation(req.body, userId, ipAddress);
    return success(res, result, 'Stock reconciliation applied successfully');
  } catch (err) {
    next(err);
  }
}

async function getReconciliationReport(req, res, next) {
  try {
    const report = await inventoryService.getReconciliationReport(req.query);
    return success(res, report, 'Inventory reconciliation report retrieved');
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getInventory,
  getInventorySummary,
  getTransactions,
  getLots,
  getFEFOLots,
  stockIn,
  stockOut,
  recordReturn,
  recordTransfer,
  recordWastage,
  reconcile,
  getReconciliationReport
};
