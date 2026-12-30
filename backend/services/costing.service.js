const { query, pool } = require('../config/db');
const { AppError } = require('../utils/AppError');
const { logAudit } = require('./audit.service');

/**
 * Weighted Average Cost (WAC) Calculator
 *
 * Formula:
 *   new_wac = (existing_stock * old_wac + received_qty * purchase_price)
 *             / (existing_stock + received_qty)
 *
 * Edge cases:
 * - If received_qty <= 0: return old_wac
 * - If existing_stock <= 0: return purchase_price
 * - If purchase_price <= 0 and existing_stock > 0: return old_wac (preserves existing cost from zero-price corruption)
 * - Safe from division by zero
 * - Rounded to 4 decimal places
 */
function calculateNewWAC(existingStock, currentWAC, incomingQty, incomingPrice) {
  const stock = Number(existingStock) || 0;
  const oldWac = Number(currentWAC) || 0;
  const inQty = Number(incomingQty) || 0;
  const inPrice = Number(incomingPrice) || 0;

  if (inQty <= 0) {
    return Number(oldWac.toFixed(4));
  }

  // Guard: incoming price is 0, but item already has stock and a positive WAC.
  // Don't dilute positive stock valuation to zero for zero-price / sample inward.
  if (inPrice <= 0 && stock > 0 && oldWac > 0) {
    return Number(oldWac.toFixed(4));
  }

  if (stock <= 0) {
    return Number(inPrice.toFixed(4));
  }

  const denominator = stock + inQty;
  if (denominator <= 0) {
    return Number((inPrice || oldWac).toFixed(4));
  }

  const newWac = ((stock * oldWac) + (inQty * inPrice)) / denominator;
  return Number(newWac.toFixed(4));
}

async function dbQuery(conn, sql, params = []) {
  if (conn) {
    const [rows] = await conn.query(sql, params);
    return rows;
  }
  return await query(sql, params);
}

/**
 * Get current WAC for an item type
 */
async function getMaterialWAC(conn, itemType, itemId) {
  let sql;
  if (itemType === 'RAW_MATERIAL') {
    sql = 'SELECT unit_cost FROM raw_materials WHERE id = ?';
  } else if (itemType === 'PACKAGING') {
    sql = 'SELECT unit_cost FROM packaging_materials WHERE id = ?';
  } else if (itemType === 'FINISHED_GOOD') {
    sql = 'SELECT unit_cost FROM finished_goods WHERE id = ?';
  } else {
    throw new AppError(400, `Unsupported item type for WAC lookup: ${itemType}`);
  }

  const rows = await dbQuery(conn, sql, [itemId]);
  if (!rows || rows.length === 0) return 0;
  return Number(rows[0].unit_cost) || 0;
}

/**
 * Get lot purchase cost
 */
async function getLotCost(conn, lotNumber) {
  const rows = await dbQuery(conn, 'SELECT unit_cost FROM material_lots WHERE lot_number = ?', [lotNumber]);
  if (!rows || rows.length === 0) return 0;
  return Number(rows[0].unit_cost) || 0;
}

/**
 * Recalculate and update production batch total material cost, total cost, and cost per unit
 */
async function recalculateBatchCost(conn, batchId) {
  const sumRes = await dbQuery(
    conn,
    'SELECT COALESCE(SUM(total_cost), 0) AS total_material_cost FROM production_material_consumption WHERE batch_id = ?',
    [batchId]
  );
  const totalMaterialCost = sumRes && sumRes.length > 0 ? Number(sumRes[0].total_material_cost) : 0;

  const batchRows = await dbQuery(
    conn,
    'SELECT id, planned_quantity, actual_quantity, total_overhead_cost FROM production_batches WHERE id = ?',
    [batchId]
  );
  if (!batchRows || batchRows.length === 0) {
    throw new AppError(404, `Production batch ${batchId} not found`);
  }

  const batch = batchRows[0];
  const overheadCost = Number(batch.total_overhead_cost) || 0;
  const totalCost = Number((totalMaterialCost + overheadCost).toFixed(4));

  const actualQty = Number(batch.actual_quantity) || 0;
  const plannedQty = Number(batch.planned_quantity) || 0;
  const divisor = actualQty > 0 ? actualQty : (plannedQty > 0 ? plannedQty : 0);
  const costPerUnit = divisor > 0 ? Number((totalCost / divisor).toFixed(4)) : 0;

  await dbQuery(
    conn,
    `UPDATE production_batches
     SET total_material_cost = ?, total_cost = ?, cost_per_unit = ?
     WHERE id = ?`,
    [totalMaterialCost, totalCost, costPerUnit, batchId]
  );

  return {
    batchId,
    total_material_cost: totalMaterialCost,
    total_overhead_cost: overheadCost,
    total_cost: totalCost,
    cost_per_unit: costPerUnit
  };
}

/**
 * Update finished good WAC upon production batch release
 */
async function applyBatchReleaseCost(conn, fgId, releasedQty, batchCostPerUnit) {
  const fgRows = await dbQuery(
    conn,
    'SELECT id, current_stock, unit_cost FROM finished_goods WHERE id = ? FOR UPDATE',
    [fgId]
  );
  if (!fgRows || fgRows.length === 0) {
    throw new AppError(404, `Finished good ${fgId} not found`);
  }

  const fg = fgRows[0];
  const currentStock = Number(fg.current_stock) || 0;
  const currentWac = Number(fg.unit_cost) || 0;
  const unitCostIn = Number(batchCostPerUnit) || 0;
  const qtyIn = Number(releasedQty) || 0;

  // Since finished_goods.current_stock was already incremented by releasedQty in releaseBatch,
  // existing stock prior to release is Math.max(0, currentStock - qtyIn)
  const existingStock = Math.max(0, currentStock - qtyIn);

  let newWac = currentWac;
  if (unitCostIn > 0 || existingStock <= 0) {
    newWac = calculateNewWAC(existingStock, currentWac, qtyIn, unitCostIn);
  }

  await dbQuery(conn, 'UPDATE finished_goods SET unit_cost = ? WHERE id = ?', [newWac, fgId]);
  return newWac;
}

/**
 * Create a new costing adjustment (admin only)
 */
async function createCostingAdjustment(payload, userId, ipAddress = '127.0.0.1') {
  const {
    adjustment_type = 'UNIT_COST_CORRECTION',
    entity_type,
    entity_id,
    new_unit_cost,
    reason
  } = payload;

  if (!entity_type || !entity_id || new_unit_cost === undefined || !reason) {
    throw new AppError(400, 'entity_type, entity_id, new_unit_cost, and reason are required for costing adjustment.');
  }

  const newUnitCost = Number(new_unit_cost);
  if (isNaN(newUnitCost) || newUnitCost < 0) {
    throw new AppError(400, 'new_unit_cost must be a non-negative number.');
  }

  let oldUnitCost = 0;
  let affectedQty = 0;

  if (entity_type === 'RAW_MATERIAL') {
    const rows = await query('SELECT unit_cost, current_stock FROM raw_materials WHERE id = ?', [entity_id]);
    if (!rows || rows.length === 0) throw new AppError(404, `Raw material ${entity_id} not found.`);
    oldUnitCost = Number(rows[0].unit_cost) || 0;
    affectedQty = Number(rows[0].current_stock) || 0;
  } else if (entity_type === 'PACKAGING') {
    const rows = await query('SELECT unit_cost, current_stock FROM packaging_materials WHERE id = ?', [entity_id]);
    if (!rows || rows.length === 0) throw new AppError(404, `Packaging material ${entity_id} not found.`);
    oldUnitCost = Number(rows[0].unit_cost) || 0;
    affectedQty = Number(rows[0].current_stock) || 0;
  } else if (entity_type === 'FINISHED_GOOD') {
    const rows = await query('SELECT unit_cost, current_stock FROM finished_goods WHERE id = ?', [entity_id]);
    if (!rows || rows.length === 0) throw new AppError(404, `Finished good ${entity_id} not found.`);
    oldUnitCost = Number(rows[0].unit_cost) || 0;
    affectedQty = Number(rows[0].current_stock) || 0;
  } else if (entity_type === 'PRODUCTION_BATCH') {
    const rows = await query('SELECT cost_per_unit, actual_quantity, planned_quantity FROM production_batches WHERE id = ?', [entity_id]);
    if (!rows || rows.length === 0) throw new AppError(404, `Production batch ${entity_id} not found.`);
    oldUnitCost = Number(rows[0].cost_per_unit) || 0;
    affectedQty = Number(rows[0].actual_quantity || rows[0].planned_quantity) || 0;
  } else {
    throw new AppError(400, `Invalid entity_type: ${entity_type}`);
  }

  const costImpact = Number(((newUnitCost - oldUnitCost) * affectedQty).toFixed(4));
  const adjustmentNumber = `ADJ-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;

  const insertRes = await query(
    `INSERT INTO costing_adjustments (
      adjustment_number, adjustment_type, entity_type, entity_id,
      old_unit_cost, new_unit_cost, affected_quantity, cost_impact,
      reason, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      adjustmentNumber, adjustment_type, entity_type, entity_id,
      oldUnitCost, newUnitCost, affectedQty, costImpact,
      reason, userId
    ]
  );

  await logAudit(null, {
    userId,
    action: 'COSTING_ADJUSTMENT_CREATED',
    entityType: 'costing_adjustments',
    entityId: insertRes.insertId,
    oldValue: { old_unit_cost: oldUnitCost },
    newValue: {
      adjustment_number: adjustmentNumber,
      new_unit_cost: newUnitCost,
      affected_quantity: affectedQty,
      cost_impact: costImpact,
      reason
    },
    ipAddress
  });

  const createdRows = await query('SELECT * FROM costing_adjustments WHERE id = ?', [insertRes.insertId]);
  return createdRows[0];
}

/**
 * Founder approval workflow for costing adjustments
 */
async function approveCostingAdjustment(adjustmentId, approverId, ipAddress = '127.0.0.1') {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [adjRows] = await conn.query('SELECT * FROM costing_adjustments WHERE id = ? FOR UPDATE', [adjustmentId]);
    if (!adjRows || adjRows.length === 0) {
      throw new AppError(404, `Costing adjustment ${adjustmentId} not found.`);
    }

    const adj = adjRows[0];
    if (adj.approved_by) {
      throw new AppError(400, `Costing adjustment ${adj.adjustment_number} has already been approved.`);
    }

    // Apply the cost adjustment to the entity master table
    if (adj.entity_type === 'RAW_MATERIAL') {
      await conn.query('UPDATE raw_materials SET unit_cost = ? WHERE id = ?', [adj.new_unit_cost, adj.entity_id]);
    } else if (adj.entity_type === 'PACKAGING') {
      await conn.query('UPDATE packaging_materials SET unit_cost = ? WHERE id = ?', [adj.new_unit_cost, adj.entity_id]);
    } else if (adj.entity_type === 'FINISHED_GOOD') {
      await conn.query('UPDATE finished_goods SET unit_cost = ? WHERE id = ?', [adj.new_unit_cost, adj.entity_id]);
    } else if (adj.entity_type === 'PRODUCTION_BATCH') {
      await conn.query('UPDATE production_batches SET cost_per_unit = ? WHERE id = ?', [adj.new_unit_cost, adj.entity_id]);
    }

    await conn.query(
      'UPDATE costing_adjustments SET approved_by = ?, approved_at = NOW() WHERE id = ?',
      [approverId, adjustmentId]
    );

    await logAudit(conn, {
      userId: approverId,
      action: 'COSTING_ADJUSTMENT_APPROVED',
      entityType: 'costing_adjustments',
      entityId: adjustmentId,
      oldValue: { approved_by: null, approved_at: null },
      newValue: { approved_by: approverId, approved_at: new Date().toISOString() },
      ipAddress
    });

    await conn.commit();

    const updatedRows = await query('SELECT * FROM costing_adjustments WHERE id = ?', [adjustmentId]);
    return updatedRows[0];
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

/**
 * List costing adjustments
 */
async function listCostingAdjustments(filters = {}) {
  let sql = `
    SELECT 
      ca.*,
      u1.name AS creator_name,
      u1.email AS creator_email,
      u2.name AS approver_name,
      u2.email AS approver_email
    FROM costing_adjustments ca
    LEFT JOIN users u1 ON ca.created_by = u1.id
    LEFT JOIN users u2 ON ca.approved_by = u2.id
  `;
  const where = [];
  const params = [];

  if (filters.entity_type) {
    where.push('ca.entity_type = ?');
    params.push(filters.entity_type);
  }
  if (filters.adjustment_type) {
    where.push('ca.adjustment_type = ?');
    params.push(filters.adjustment_type);
  }
  if (filters.approved !== undefined) {
    if (filters.approved === 'true' || filters.approved === true) {
      where.push('ca.approved_by IS NOT NULL');
    } else if (filters.approved === 'false' || filters.approved === false) {
      where.push('ca.approved_by IS NULL');
    }
  }

  if (where.length > 0) {
    sql += ' WHERE ' + where.join(' AND ');
  }

  sql += ' ORDER BY ca.created_at DESC';

  const rows = await query(sql, params);
  return rows;
}

/**
 * Create point-in-time inventory valuation snapshot
 */
async function createValuationSnapshot(snapshotLabel, userId, ipAddress = '127.0.0.1') {
  if (!snapshotLabel || !snapshotLabel.trim()) {
    throw new AppError(400, 'snapshot_label is required.');
  }

  const label = snapshotLabel.trim();
  const snapshotDate = new Date().toISOString().slice(0, 10);

  const itemsSql = `
    SELECT 
      'RAW_MATERIAL' AS item_type,
      id AS item_id,
      material_code AS item_code,
      name AS item_name,
      current_stock AS quantity,
      unit_cost,
      ROUND(current_stock * unit_cost, 4) AS total_value
    FROM raw_materials
    WHERE current_stock > 0
    UNION ALL
    SELECT 
      'PACKAGING' AS item_type,
      id AS item_id,
      material_code AS item_code,
      name AS item_name,
      current_stock AS quantity,
      unit_cost,
      ROUND(current_stock * unit_cost, 4) AS total_value
    FROM packaging_materials
    WHERE current_stock > 0
    UNION ALL
    SELECT 
      'FINISHED_GOOD' AS item_type,
      fg.id AS item_id,
      fg.sku AS item_code,
      COALESCE(p.product_name, fg.sku) AS item_name,
      fg.current_stock AS quantity,
      fg.unit_cost,
      ROUND(fg.current_stock * fg.unit_cost, 4) AS total_value
    FROM finished_goods fg
    LEFT JOIN products p ON fg.product_id = p.id
    WHERE fg.current_stock > 0
  `;

  const items = await query(itemsSql);

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    let totalVal = 0;
    for (const item of items) {
      const val = Number(item.total_value) || 0;
      totalVal += val;
      await conn.query(
        `INSERT INTO inventory_valuation_snapshots (
          snapshot_label, item_type, item_id, item_code, item_name,
          quantity, unit_cost, total_value, snapshot_date, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          label, item.item_type, item.item_id, item.item_code, item.item_name,
          item.quantity, item.unit_cost, val, snapshotDate, userId
        ]
      );
    }

    totalVal = Number(totalVal.toFixed(4));

    await logAudit(conn, {
      userId,
      action: 'VALUATION_SNAPSHOT_CREATED',
      entityType: 'inventory_valuation_snapshots',
      entityId: label,
      oldValue: null,
      newValue: {
        snapshot_label: label,
        snapshot_date: snapshotDate,
        items_count: items.length,
        total_value: totalVal
      },
      ipAddress
    });

    await conn.commit();

    return {
      snapshot_label: label,
      snapshot_date: snapshotDate,
      items_count: items.length,
      total_value: totalVal
    };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

/**
 * List unique valuation snapshots
 */
async function listValuationSnapshots() {
  const sql = `
    SELECT 
      ivs.snapshot_label,
      ivs.snapshot_date,
      COUNT(*) AS items_count,
      SUM(ivs.total_value) AS total_value,
      MIN(ivs.created_at) AS created_at,
      ivs.created_by,
      u.name AS created_by_name
    FROM inventory_valuation_snapshots ivs
    LEFT JOIN users u ON ivs.created_by = u.id
    GROUP BY ivs.snapshot_label, ivs.snapshot_date, ivs.created_by, u.name
    ORDER BY MIN(ivs.created_at) DESC
  `;
  const rows = await query(sql);
  return rows;
}

/**
 * Get itemized details of a valuation snapshot
 */
async function getValuationSnapshot(label) {
  const sql = `
    SELECT *
    FROM inventory_valuation_snapshots
    WHERE snapshot_label = ?
    ORDER BY item_type, item_name
  `;
  const rows = await query(sql, [label]);
  if (!rows || rows.length === 0) {
    throw new AppError(404, `Snapshot '${label}' not found.`);
  }

  const totalValue = rows.reduce((acc, r) => acc + Number(r.total_value), 0);
  return {
    snapshot_label: label,
    snapshot_date: rows[0].snapshot_date,
    total_value: Number(totalValue.toFixed(4)),
    items_count: rows.length,
    items: rows
  };
}

module.exports = {
  calculateNewWAC,
  getMaterialWAC,
  getLotCost,
  recalculateBatchCost,
  applyBatchReleaseCost,
  createCostingAdjustment,
  approveCostingAdjustment,
  listCostingAdjustments,
  createValuationSnapshot,
  listValuationSnapshots,
  getValuationSnapshot
};
