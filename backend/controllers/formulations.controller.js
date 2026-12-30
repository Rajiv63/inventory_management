const formulationService = require('../services/formulation.service');
const { success, error } = require('../utils/response');

async function getFormulations(req, res, next) {
  try {
    const data = await formulationService.getFormulations(req.query);
    return success(res, data);
  } catch (err) {
    next(err);
  }
}

async function getFormulationById(req, res, next) {
  try {
    const data = await formulationService.getFormulationById(req.params.id);
    if (!data) return error(res, `Formulation #${req.params.id} not found`, 404);
    return success(res, data);
  } catch (err) {
    next(err);
  }
}

async function getFormulationVersions(req, res, next) {
  try {
    const data = await formulationService.getFormulationVersions(req.params.productId);
    return success(res, data);
  } catch (err) {
    next(err);
  }
}

async function createFormulation(req, res, next) {
  try {
    const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const userId = req.user ? req.user.id : null;
    const newId = await formulationService.createFormulation(req.body, userId, ipAddress);
    const created = await formulationService.getFormulationById(newId);
    return success(res, created, 'Formulation created successfully', 201);
  } catch (err) {
    next(err);
  }
}

async function updateFormulation(req, res, next) {
  try {
    const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const userId = req.user ? req.user.id : null;
    const resultId = await formulationService.updateFormulation(req.params.id, req.body, userId, ipAddress);
    const updated = await formulationService.getFormulationById(resultId);
    return success(res, updated, 'Formulation updated / versioned successfully');
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getFormulations,
  getFormulationById,
  getFormulationVersions,
  createFormulation,
  updateFormulation
};
