const dispatchService = require('../services/dispatch.service');
const { success, error } = require('../utils/response');

async function getDispatchOrders(req, res, next) {
  try {
    const data = await dispatchService.getDispatchOrders(req.query);
    return success(res, data);
  } catch (err) {
    next(err);
  }
}

async function getDispatchOrderById(req, res, next) {
  try {
    const data = await dispatchService.getDispatchOrderById(req.params.id);
    if (!data) return error(res, `Dispatch order #${req.params.id} not found`, 404);
    return success(res, data);
  } catch (err) {
    next(err);
  }
}

async function createDispatchOrder(req, res, next) {
  try {
    const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const userId = req.user ? req.user.id : null;
    const newId = await dispatchService.createDispatchOrder(req.body, userId, ipAddress);
    const created = await dispatchService.getDispatchOrderById(newId);
    return success(res, created, 'Dispatch order created successfully', 201);
  } catch (err) {
    next(err);
  }
}

async function updateDispatchOrder(req, res, next) {
  try {
    const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const userId = req.user ? req.user.id : null;
    await dispatchService.updateDispatchOrder(req.params.id, req.body, userId, ipAddress);
    const updated = await dispatchService.getDispatchOrderById(req.params.id);
    return success(res, updated, 'Dispatch order updated');
  } catch (err) {
    next(err);
  }
}

async function executeDispatch(req, res, next) {
  try {
    const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const userId = req.user ? req.user.id : null;
    const result = await dispatchService.executeDispatch(req.params.id, req.body, userId, ipAddress);
    const dispatched = await dispatchService.getDispatchOrderById(req.params.id);
    return success(res, dispatched, 'Stock dispatched successfully and inventory deducted');
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getDispatchOrders,
  getDispatchOrderById,
  createDispatchOrder,
  updateDispatchOrder,
  executeDispatch
};
