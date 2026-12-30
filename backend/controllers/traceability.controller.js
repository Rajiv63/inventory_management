const traceabilityService = require('../services/traceability.service');
const { success, error } = require('../utils/response');

async function search(req, res, next) {
  try {
    const q = req.query.q || '';
    const results = await traceabilityService.searchTraceability(q);
    return success(res, results);
  } catch (err) {
    next(err);
  }
}

async function getByBatch(req, res, next) {
  try {
    const data = await traceabilityService.getReverseTraceability(req.params.batchNumber);
    if (!data) return error(res, `Batch ${req.params.batchNumber} not found`, 404);
    return success(res, data);
  } catch (err) {
    next(err);
  }
}

async function getByMaterialLot(req, res, next) {
  try {
    const data = await traceabilityService.getForwardTraceability(req.params.lotNumber);
    if (!data) return error(res, `Material lot ${req.params.lotNumber} not found`, 404);
    return success(res, data);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  search,
  getByBatch,
  getByMaterialLot
};
