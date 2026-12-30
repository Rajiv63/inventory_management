const productionService = require('../services/production.service');
const { success, error } = require('../utils/response');

async function getBatches(req, res, next) {
  try {
    const data = await productionService.getBatches(req);
    return success(res, data);
  } catch (err) {
    next(err);
  }
}

async function getBatchById(req, res, next) {
  try {
    const batch = await productionService.getBatchById(req.params.id);
    if (!batch) {
      return error(res, `Batch #${req.params.id} not found`, 404);
    }
    return success(res, batch);
  } catch (err) {
    next(err);
  }
}

async function createBatch(req, res, next) {
  try {
    const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const userId = req.user ? req.user.id : null;
    const batch = await productionService.createBatch(req.body, userId, ipAddress);
    return success(res, batch, 'Production batch created successfully', 201);
  } catch (err) {
    next(err);
  }
}

async function scheduleBatch(req, res, next) {
  try {
    const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const userId = req.user ? req.user.id : null;
    const batch = await productionService.scheduleBatch(req.params.id, req.body, userId, ipAddress);
    return success(res, batch, 'Batch scheduled successfully');
  } catch (err) {
    next(err);
  }
}

async function updateBatch(req, res, next) {
  try {
    const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const userId = req.user ? req.user.id : null;
    const batch = await productionService.updateBatch(req.params.id, req.body, userId, ipAddress);
    return success(res, batch, 'Batch updated successfully');
  } catch (err) {
    next(err);
  }
}

async function consumeMaterial(req, res, next) {
  try {
    const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const userId = req.user ? req.user.id : null;
    const batch = await productionService.consumeMaterial(req.params.id, req.body, userId, ipAddress);
    return success(res, batch, 'Material consumption recorded successfully using FEFO rules');
  } catch (err) {
    next(err);
  }
}

async function returnMaterial(req, res, next) {
  try {
    const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const userId = req.user ? req.user.id : null;
    const batch = await productionService.returnMaterial(req.params.id, req.body, userId, ipAddress);
    return success(res, batch, 'Material return recorded successfully');
  } catch (err) {
    next(err);
  }
}

async function recordWastage(req, res, next) {
  try {
    const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const userId = req.user ? req.user.id : null;
    const result = await productionService.recordWastage(req.params.id, req.body, userId, ipAddress);
    return success(res, result, 'Batch wastage recorded successfully');
  } catch (err) {
    next(err);
  }
}

async function recordQA(req, res, next) {
  try {
    const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const userId = req.user ? req.user.id : null;
    const batch = await productionService.recordQA(req.params.id, req.body, userId, ipAddress);
    return success(res, batch, 'Batch QA inspection recorded successfully');
  } catch (err) {
    next(err);
  }
}

async function overrideQA(req, res, next) {
  try {
    const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const userId = req.user ? req.user.id : null;
    const batch = await productionService.overrideQA(req.params.id, req.body, userId, ipAddress);
    return success(res, batch, 'Batch QA override recorded and verified by Executive Authority');
  } catch (err) {
    next(err);
  }
}

async function releaseBatch(req, res, next) {
  try {
    const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const userId = req.user ? req.user.id : null;
    const batch = await productionService.releaseBatch(req.params.id, req.body, userId, ipAddress);
    return success(res, batch, 'Batch released to Finished Goods inventory');
  } catch (err) {
    next(err);
  }
}

async function completeBatch(req, res, next) {
  try {
    const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const userId = req.user ? req.user.id : null;
    const batch = await productionService.completeBatch(req.params.id, req.body, userId, ipAddress);
    return success(res, batch, 'Production batch successfully completed and released');
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getBatches,
  getBatchById,
  createBatch,
  scheduleBatch,
  updateBatch,
  consumeMaterial,
  returnMaterial,
  recordWastage,
  recordQA,
  overrideQA,
  releaseBatch,
  completeBatch
};
