const costingService = require('../services/costing.service');
const reportService = require('../services/report.service');
const productionService = require('../services/production.service');
const { AppError } = require('../utils/AppError');

/**
 * GET /api/costing/valuation
 * Current stock valuation by default; or historical if ?snapshot=label is passed
 */
async function getValuation(req, res, next) {
  try {
    const { snapshot, category, search } = req.query;
    if (snapshot) {
      const data = await costingService.getValuationSnapshot(snapshot);
      return res.status(200).json({ success: true, data });
    }
    const data = await reportService.getInventoryValuationReport(category, search);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/costing/cogs
 */
async function getCOGS(req, res, next) {
  try {
    const { startDate, endDate, search } = req.query;
    const data = await reportService.getCOGSReport(startDate, endDate, search);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/costing/wastage-value
 */
async function getWastageValue(req, res, next) {
  try {
    const { startDate, endDate, search } = req.query;
    const data = await reportService.getWastageValueReport(startDate, endDate, search);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/costing/batch-cost/:id
 */
async function getBatchCost(req, res, next) {
  try {
    const { id } = req.params;
    const batch = await productionService.getBatchById(id);
    if (!batch) {
      throw new AppError(404, `Batch #${id} not found.`);
    }
    res.status(200).json({ success: true, data: batch });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/costing/batch-costs (Batch Cost List Report)
 */
async function getBatchCosts(req, res, next) {
  try {
    const { startDate, endDate, status } = req.query;
    const data = await reportService.getBatchCostReport(startDate, endDate, status);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/costing/material-wac/:type/:id
 */
async function getMaterialWAC(req, res, next) {
  try {
    const { type, id } = req.params;
    const wac = await costingService.getMaterialWAC(null, type.toUpperCase(), id);
    res.status(200).json({
      success: true,
      data: {
        item_type: type.toUpperCase(),
        item_id: Number(id),
        unit_cost: wac
      }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/costing/material-wac-history/:type/:id
 */
async function getMaterialWACHistory(req, res, next) {
  try {
    const { type, id } = req.params;
    const data = await reportService.getMaterialWACHistory(type.toUpperCase(), id);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/costing/snapshots
 */
async function listSnapshots(req, res, next) {
  try {
    const data = await costingService.listValuationSnapshots();
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/costing/snapshots
 */
async function createSnapshot(req, res, next) {
  try {
    const { snapshot_label } = req.body;
    const data = await costingService.createValuationSnapshot(snapshot_label, req.user.id, req.ip);
    res.status(201).json({ success: true, message: 'Valuation snapshot created successfully', data });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/costing/snapshots/compare
 */
async function compareSnapshots(req, res, next) {
  try {
    const { snapshot1, snapshot2 } = req.query;
    if (!snapshot1 || !snapshot2) {
      throw new AppError(400, 'Both snapshot1 and snapshot2 query parameters are required.');
    }
    const data = await reportService.getValuationSnapshotComparison(snapshot1, snapshot2);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/costing/adjustments
 */
async function listAdjustments(req, res, next) {
  try {
    const data = await costingService.listCostingAdjustments(req.query);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/costing/adjustments
 */
async function createAdjustment(req, res, next) {
  try {
    const data = await costingService.createCostingAdjustment(req.body, req.user.id, req.ip);
    res.status(201).json({ success: true, message: 'Costing adjustment created successfully', data });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/costing/adjustments/:id/approve
 */
async function approveAdjustment(req, res, next) {
  try {
    const data = await costingService.approveCostingAdjustment(req.params.id, req.user.id, req.ip);
    res.status(200).json({ success: true, message: 'Costing adjustment approved successfully', data });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/costing/cost-variance
 */
async function getCostVariance(req, res, next) {
  try {
    const data = await reportService.getMaterialCostVarianceReport();
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getValuation,
  getCOGS,
  getWastageValue,
  getBatchCost,
  getBatchCosts,
  getMaterialWAC,
  getMaterialWACHistory,
  listSnapshots,
  createSnapshot,
  compareSnapshots,
  listAdjustments,
  createAdjustment,
  approveAdjustment,
  getCostVariance
};
