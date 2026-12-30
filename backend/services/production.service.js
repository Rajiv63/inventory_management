const { query, executeTransaction } = require('../config/db');
const { getPagination, formatPaginatedResponse } = require('../utils/pagination');
const { logAudit } = require('./audit.service');
const { createNotification } = require('./notification.service');
const { syncItemCurrentStock } = require('./inventory.service');
const { AppError } = require('../utils/AppError');
const inventoryMovementService = require('./inventoryMovement.service');
const costingService = require('./costing.service');

function generateBatchNumber(productName = 'AY') {
  const code = productName.replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase() || 'AY';
  const timestamp = Date.now().toString().slice(-4);
  const random = Math.floor(100 + Math.random() * 900);
  return `BATCH-${code}-${timestamp}-${random}`;
}

async function getBatches(req) {
  const { page, limit, offset } = getPagination(req, 15);
  const { status, search, product_id } = req.query;

  let whereClauses = [];
  let params = [];

  if (status && status !== 'all') {
    whereClauses.push('pb.status = ?');
    params.push(status);
  }

  if (product_id) {
    whereClauses.push('pb.product_id = ?');
    params.push(product_id);
  }

  if (search && search.trim()) {
    const term = `%${search.trim()}%`;
    whereClauses.push('(pb.batch_number LIKE ? OR p.product_name LIKE ? OR p.category LIKE ?)');
    params.push(term, term, term);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

  const countSql = `
    SELECT COUNT(*) as total
    FROM production_batches pb
    LEFT JOIN products p ON pb.product_id = p.id
    ${whereSql}
  `;
  const [countRes] = await query(countSql, params);
  const total = countRes ? countRes.total : 0;

  const dataSql = `
    SELECT 
      pb.id,
      pb.batch_number,
      pb.product_id,
      pb.formulation_id,
      pb.formulation_version,
      pb.planned_quantity,
      pb.actual_quantity,
      pb.chemist_id,
      pb.production_date,
      pb.scheduled_date,
      pb.start_date,
      pb.completion_date,
      pb.status,
      pb.yield_percentage,
      pb.total_material_cost,
      pb.total_overhead_cost,
      pb.total_cost,
      pb.cost_per_unit,
      pb.remarks,
      pb.created_at,
      pb.updated_at,
      p.product_name,
      p.category,
      p.production_schedule,
      p.production_status as product_production_status,
      p.labels,
      p.label_status,
      p.packaging,
      p.packaging_status,
      f.formulation_code,
      u.name as chemist_name,
      bqa.status as qa_status,
      bqa.yield_percentage as qa_yield_percentage
    FROM production_batches pb
    LEFT JOIN products p ON pb.product_id = p.id
    LEFT JOIN formulations f ON pb.formulation_id = f.id
    LEFT JOIN users u ON pb.chemist_id = u.id
    LEFT JOIN batch_qa bqa ON bqa.batch_id = pb.id
    ${whereSql}
    ORDER BY pb.created_at DESC
    LIMIT ? OFFSET ?
  `;

  const rows = await query(dataSql, [...params, limit, offset]);
  return formatPaginatedResponse(rows, total, page, limit);
}

async function getBatchById(id) {
  const sql = `
    SELECT 
      pb.*,
      p.product_name,
      p.category,
      p.production_schedule,
      p.production_status as product_production_status,
      p.labels,
      p.label_status,
      p.packaging,
      p.packaging_status,
      f.formulation_code,
      u.name as chemist_name,
      u.email as chemist_email
    FROM production_batches pb
    LEFT JOIN products p ON pb.product_id = p.id
    LEFT JOIN formulations f ON pb.formulation_id = f.id
    LEFT JOIN users u ON pb.chemist_id = u.id
    WHERE pb.id = ?
  `;
  const rows = await query(sql, [id]);
  if (!rows || rows.length === 0) return null;

  const batch = rows[0];

  // Material consumption
  const consumption = await query(`
    SELECT 
      pmc.*,
      CASE 
        WHEN pmc.material_type = 'RAW_MATERIAL' THEN rm.name
        WHEN pmc.material_type = 'PACKAGING' THEN pm.name
      END as material_name,
      CASE 
        WHEN pmc.material_type = 'RAW_MATERIAL' THEN rm.material_code
        WHEN pmc.material_type = 'PACKAGING' THEN pm.material_code
      END as material_code
    FROM production_material_consumption pmc
    LEFT JOIN raw_materials rm ON pmc.material_type = 'RAW_MATERIAL' AND pmc.material_id = rm.id
    LEFT JOIN packaging_materials pm ON pmc.material_type = 'PACKAGING' AND pmc.material_id = pm.id
    WHERE pmc.batch_id = ?
    ORDER BY pmc.recorded_at ASC
  `, [id]);

  // Production returns
  const returns = await query('SELECT * FROM production_returns WHERE batch_id = ?', [id]);

  // Outputs
  const outputs = await query('SELECT * FROM production_outputs WHERE batch_id = ?', [id]);

  // Traceability lots linked
  const traceLots = await query(`
    SELECT tl.*, ml.lot_number, ml.material_type, ml.supplier_id, ml.expiry_date, s.name as supplier_name
    FROM traceability_links tl
    JOIN material_lots ml ON tl.material_lot_id = ml.id
    LEFT JOIN suppliers s ON ml.supplier_id = s.id
    WHERE tl.batch_id = ?
  `, [id]);

  // Batch QA record
  const qaRows = await query(`
    SELECT bqa.*, uq.name as qa_by_name, ua.name as approved_by_name
    FROM batch_qa bqa
    LEFT JOIN users uq ON bqa.qa_by = uq.id
    LEFT JOIN users ua ON bqa.approved_by = ua.id
    WHERE bqa.batch_id = ?
    ORDER BY bqa.created_at DESC LIMIT 1
  `, [id]);

  return {
    ...batch,
    consumptions: consumption,
    returns,
    outputs,
    traceability_lots: traceLots,
    qa: qaRows.length > 0 ? qaRows[0] : null
  };
}

async function createBatch(payload, userId, ipAddress) {
  const {
    product_id,
    formulation_id,
    formulation_version,
    planned_quantity,
    chemist_id,
    production_date = new Date().toISOString().slice(0, 10),
    scheduled_date,
    remarks
  } = payload;

  if (!product_id) throw new Error('Product is required.');
  const plannedQty = parseFloat(planned_quantity);
  if (!plannedQty || plannedQty <= 0) throw new Error('Planned quantity must be greater than zero.');

  // Validate product exists
  const products = await query('SELECT id, product_name, category FROM products WHERE id = ?', [product_id]);
  if (!products || products.length === 0) {
    throw new Error(`Product with ID ${product_id} not found.`);
  }
  const product = products[0];

  // Resolve formulation
  let resolvedFormId = formulation_id || null;
  let resolvedVersion = formulation_version || 1;

  if (!resolvedFormId) {
    const [forms] = await query('SELECT id, version FROM formulations WHERE product_id = ? AND status = "ACTIVE" ORDER BY version DESC LIMIT 1', [product_id]);
    if (forms && forms.length > 0) {
      resolvedFormId = forms[0].id;
      resolvedVersion = forms[0].version;
    }
  }

  const batchNumber = generateBatchNumber(product.product_name);
  const status = scheduled_date ? 'SCHEDULED' : 'PLANNED';

  return await executeTransaction(async (conn) => {
    const insertSql = `
      INSERT INTO production_batches (
        batch_number,
        product_id,
        formulation_id,
        formulation_version,
        planned_quantity,
        chemist_id,
        production_date,
        scheduled_date,
        status,
        remarks
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    const [res] = await conn.query(insertSql, [
      batchNumber,
      product_id,
      resolvedFormId,
      resolvedVersion,
      plannedQty,
      chemist_id || userId,
      production_date,
      scheduled_date || production_date,
      status,
      remarks || null
    ]);

    const newBatchId = res.insertId;

    await createNotification(conn, {
      type: 'PRODUCTION',
      target_role: 'chemist',
      title: `Batch Scheduled: ${batchNumber}`,
      message: `${product.product_name} (${plannedQty} units) scheduled for ${production_date}.`,
      link: `#/production/batches`
    });

    await logAudit(conn, {
      userId,
      action: 'CREATE_BATCH',
      entityType: 'PRODUCTION_BATCH',
      entityId: newBatchId,
      newValue: { batchNumber, product_id, formulation_id: resolvedFormId, version: resolvedVersion, planned_quantity: plannedQty, status },
      ipAddress
    });

    return newBatchId;
  }).then(id => getBatchById(id));
}

async function scheduleBatch(batchId, payload, userId, ipAddress) {
  const batch = await getBatchById(batchId);
  if (!batch) throw new Error(`Batch #${batchId} not found.`);

  const { scheduled_date } = payload || {};

  return await executeTransaction(async (conn) => {
    await conn.query(
      "UPDATE production_batches SET status = 'SCHEDULED', scheduled_date = COALESCE(?, scheduled_date, CURRENT_DATE) WHERE id = ?",
      [scheduled_date || null, batchId]
    );

    await logAudit(conn, {
      userId,
      action: 'SCHEDULE_BATCH',
      entityType: 'PRODUCTION_BATCH',
      entityId: batchId,
      oldValue: { status: batch.status },
      newValue: { status: 'SCHEDULED', scheduled_date },
      ipAddress
    });

    return true;
  }).then(() => getBatchById(batchId));
}

async function updateBatch(id, payload, userId, ipAddress) {
  const current = await getBatchById(id);
  if (!current) throw new Error(`Batch #${id} not found.`);

  const { status, remarks, chemist_id } = payload;

  await executeTransaction(async (conn) => {
    await conn.query(
      `UPDATE production_batches SET
        status = COALESCE(?, status),
        remarks = COALESCE(?, remarks),
        chemist_id = COALESCE(?, chemist_id)
       WHERE id = ?`,
      [status || null, remarks || null, chemist_id || null, id]
    );

    await logAudit(conn, {
      userId,
      action: 'UPDATE_BATCH',
      entityType: 'PRODUCTION_BATCH',
      entityId: id,
      oldValue: { status: current.status },
      newValue: payload,
      ipAddress
    });
  });

  return getBatchById(id);
}

/**
 * Material Consumption Engine (FEFO Prioritized)
 * Automatically orders active material lots by:
 * ORDER BY expiry_date ASC, received_date ASC
 * Deducts quantity, updates lot, logs traceability link, prevents negative stock.
 */
async function consumeMaterial(batchId, payload, userId, ipAddress) {
  const {
    material_type, // 'RAW_MATERIAL' or 'PACKAGING'
    material_id,
    planned_qty,
    actual_qty,
    lot_number,
    unit = 'kg',
    location = 'Main Warehouse'
  } = payload;

  const usedQty = parseFloat(actual_qty || planned_qty || payload.quantity_consumed || payload.quantity);
  if (!usedQty || usedQty <= 0) throw new AppError(400, 'Consumed quantity must be greater than zero.');

  let pendingAlert = null;
  await executeTransaction(async (conn) => {
    // 1. Lock batch row FOR UPDATE
    const [batches] = await conn.query('SELECT id, batch_number, status FROM production_batches WHERE id = ? FOR UPDATE', [batchId]);
    if (!batches || batches.length === 0) throw new AppError(404, `Batch #${batchId} not found.`);
    const batch = batches[0];

    // 2. Apply batch consumption via centralized movement service (handles row locking, negative stock check, FEFO lot allocation and locking, ledger entry, catalog sync)
    const movementRes = await inventoryMovementService.applyBatchConsumption(conn, {
      batchId,
      batchNumber: batch.batch_number,
      material_type,
      material_id,
      quantity: usedQty,
      unit,
      location,
      lot_number,
      userId
    });

    pendingAlert = movementRes.lowStockAlert;

    // 3. Update batch status to IN_PROGRESS if currently PLANNED or SCHEDULED
    if (batch.status === 'PLANNED' || batch.status === 'SCHEDULED') {
      await conn.query("UPDATE production_batches SET status = 'IN_PROGRESS', start_date = COALESCE(start_date, NOW()) WHERE id = ?", [batchId]);
    }

    // 4. Audit log
    await logAudit(conn, {
      userId,
      action: 'CONSUME_MATERIAL_FEFO',
      entityType: 'PRODUCTION_BATCH',
      entityId: batchId,
      newValue: { material_type, material_id, actual_qty: usedQty, deductions: movementRes.deductions },
      ipAddress
    });

    return movementRes;
  });

  // Low stock notification dispatched after commit
  if (pendingAlert) {
    try {
      const title = `Low Stock Alert: ${pendingAlert.name}`;
      const [recent] = await query(
        `SELECT id FROM notifications WHERE title = ? AND created_at >= NOW() - INTERVAL 1 HOUR LIMIT 1`,
        [title]
      );
      if (!recent || recent.length === 0) {
        await createNotification(null, {
          type: 'STOCK',
          target_role: 'store_manager',
          title,
          message: `Current stock (${pendingAlert.currentStock}) has fallen below or equal to threshold (${pendingAlert.minAlert}). Reorder recommended.`,
          link: '#/inventory/current-stock'
        });
      }
    } catch (_) {}
  }

  return getBatchById(batchId);
}

async function returnMaterial(batchId, payload, userId, ipAddress) {
  const batch = await getBatchById(batchId);
  if (!batch) throw new Error(`Batch #${batchId} not found.`);

  const { material_type, material_id, quantity, unit = 'kg', reason, location = 'Main Warehouse' } = payload;
  const qty = parseFloat(quantity);
  if (!qty || qty <= 0) throw new Error('Return quantity must be greater than zero.');

  return await executeTransaction(async (conn) => {
    await conn.query(
      'UPDATE inventory SET current_stock = current_stock + ?, available_stock = available_stock + ? WHERE item_type = ? AND item_id = ? AND location = ?',
      [qty, qty, material_type, material_id, location]
    );

    await conn.query(
      `INSERT INTO production_returns (batch_id, material_type, material_id, quantity, unit, reason)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [batchId, material_type, material_id, qty, unit, reason || 'Unused formulation stock']
    );

    const txnNumber = `TXN-RET-${Date.now().toString().slice(-6)}`;
    await conn.query(
      `INSERT INTO inventory_transactions (
        transaction_number, transaction_type, item_type, item_id, quantity, unit,
        reference_type, reference_id, location_from, location_to, reason, user_id
      ) VALUES (?, 'RETURN', ?, ?, ?, ?, 'BATCH', ?, 'BATCH_MIXING', ?, ?, ?)`,
      [txnNumber, material_type, material_id, qty, unit, batch.batch_number, location, reason || 'Production Return to Stock', userId]
    );

    await syncItemCurrentStock(conn, material_type, material_id);

    await logAudit(conn, {
      userId,
      action: 'PRODUCTION_RETURN',
      entityType: 'PRODUCTION_BATCH',
      entityId: batchId,
      newValue: { material_type, material_id, quantity: qty, reason },
      ipAddress
    });

    return { success: true, batchId, returned_qty: qty };
  });
}

async function recordWastage(batchId, payload, userId, ipAddress) {
  const batch = await getBatchById(batchId);
  if (!batch) throw new Error(`Batch #${batchId} not found.`);

  const { material_type, material_id, quantity, unit = 'kg', reason } = payload;
  const qty = parseFloat(quantity);
  if (!qty || qty <= 0) throw new Error('Wastage quantity must be positive.');

  const wstNumber = `WST-BAT-${Date.now().toString().slice(-6)}`;

  return await executeTransaction(async (conn) => {
    await conn.query(
      `INSERT INTO wastage (wastage_number, item_type, item_id, quantity, unit, reason, approval_status, reported_by)
       VALUES (?, ?, ?, ?, ?, ?, 'APPROVED', ?)`,
      [wstNumber, material_type, material_id, qty, unit, `Batch ${batch.batch_number}: ${reason || 'Spillage during mixing'}`, userId]
    );

    const txnNumber = `TXN-BWST-${Date.now().toString().slice(-6)}`;
    await conn.query(
      `INSERT INTO inventory_transactions (
        transaction_number, transaction_type, item_type, item_id, quantity, unit,
        reference_type, reference_id, location_from, location_to, reason, user_id
      ) VALUES (?, 'WASTAGE', ?, ?, ?, ?, 'BATCH', ?, 'PRODUCTION_LINE', 'SCRAP', ?, ?)`,
      [txnNumber, material_type, material_id, qty, unit, batch.batch_number, reason || 'Batch processing wastage', userId]
    );

    await logAudit(conn, {
      userId,
      action: 'BATCH_WASTAGE',
      entityType: 'PRODUCTION_BATCH',
      entityId: batchId,
      newValue: { wstNumber, material_type, material_id, quantity: qty },
      ipAddress
    });

    return { wastage_number: wstNumber, quantity: qty };
  });
}

/**
 * Record QA Inspection (Chemist, Admin)
 * Computes yield %: (actual / planned) * 100
 */
async function recordQA(batchId, payload, userId, ipAddress) {
  const batch = await getBatchById(batchId);
  if (!batch) throw new Error(`Batch #${batchId} not found.`);

  const {
    actual_quantity,
    rejected_quantity = 0,
    inspection_notes,
    status = 'PASSED'
  } = payload;

  const actualQty = parseFloat(actual_quantity);
  if (isNaN(actualQty) || actualQty < 0) throw new Error('Actual produced quantity is required for QA.');
  const rejectedQty = parseFloat(rejected_quantity) || 0;
  const plannedQty = parseFloat(batch.planned_quantity);
  const yieldPct = plannedQty > 0 ? parseFloat(((actualQty / plannedQty) * 100).toFixed(2)) : 100.00;

  return await executeTransaction(async (conn) => {
    const [existingQA] = await conn.query('SELECT id FROM batch_qa WHERE batch_id = ?', [batchId]);
    if (existingQA && existingQA.length > 0) {
      await conn.query(
        `UPDATE batch_qa 
         SET status = ?, actual_quantity = ?, rejected_quantity = ?, yield_percentage = ?, inspection_notes = ?, qa_by = ? 
         WHERE id = ?`,
        [status, actualQty, rejectedQty, yieldPct, inspection_notes || null, userId, existingQA[0].id]
      );
    } else {
      await conn.query(
        `INSERT INTO batch_qa (batch_id, status, actual_quantity, rejected_quantity, yield_percentage, inspection_notes, qa_by)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [batchId, status, actualQty, rejectedQty, yieldPct, inspection_notes || null, userId]
      );
    }

    const batchStatus = status === 'PASSED' ? 'QA_PASSED' : 'QA_PENDING';
    await conn.query(
      'UPDATE production_batches SET status = ?, actual_quantity = ?, yield_percentage = ? WHERE id = ?',
      [batchStatus, actualQty, yieldPct, batchId]
    );

    // Recalculate batch cost with actual quantity
    await costingService.recalculateBatchCost(conn, batchId);

    await logAudit(conn, {
      userId,
      action: 'RECORD_BATCH_QA',
      entityType: 'PRODUCTION_BATCH',
      entityId: batchId,
      newValue: { status, actual_quantity: actualQty, rejected_quantity: rejectedQty, yield_percentage: yieldPct },
      ipAddress
    });

    return true;
  }).then(() => getBatchById(batchId));
}

/**
 * QA Override (Founder, Admin only)
 * Explicitly records justification, founder timestamp, and audits the override.
 */
async function overrideQA(batchId, payload, userId, ipAddress) {
  const batch = await getBatchById(batchId);
  if (!batch) throw new Error(`Batch #${batchId} not found.`);

  const { override_reason, inspection_notes } = payload;
  if (!override_reason || !override_reason.trim()) {
    throw new Error('Founder QA override justification is required.');
  }

  return await executeTransaction(async (conn) => {
    const [existingQA] = await conn.query('SELECT id FROM batch_qa WHERE batch_id = ?', [batchId]);
    if (existingQA && existingQA.length > 0) {
      await conn.query(
        `UPDATE batch_qa 
         SET status = 'OVERRIDDEN', approved_by = ?, approved_at = NOW(), override_reason = ? 
         WHERE id = ?`,
        [userId, override_reason.trim(), existingQA[0].id]
      );
    } else {
      const plannedQty = parseFloat(batch.planned_quantity);
      await conn.query(
        `INSERT INTO batch_qa (batch_id, status, actual_quantity, rejected_quantity, yield_percentage, inspection_notes, approved_by, approved_at, override_reason)
         VALUES (?, 'OVERRIDDEN', ?, 0, 100.00, ?, ?, NOW(), ?)`,
        [batchId, plannedQty, inspection_notes || 'Overridden by Executive Authority', userId, override_reason.trim()]
      );
    }

    await conn.query("UPDATE production_batches SET status = 'QA_PASSED' WHERE id = ?", [batchId]);

    await logAudit(conn, {
      userId,
      action: 'OVERRIDE_BATCH_QA',
      entityType: 'PRODUCTION_BATCH',
      entityId: batchId,
      newValue: { override_reason: override_reason.trim(), approved_by: userId },
      ipAddress
    });

    return true;
  }).then(() => getBatchById(batchId));
}

/**
 * Release Batch to Finished Goods (Chemist, Admin - only after QA PASSED or OVERRIDDEN)
 */
async function releaseBatch(batchId, payload, userId, ipAddress) {
  const batch = await getBatchById(batchId);
  if (!batch) throw new Error(`Batch #${batchId} not found.`);

  const qaRows = await query('SELECT status, actual_quantity, rejected_quantity FROM batch_qa WHERE batch_id = ?', [batchId]);
  if (!qaRows || qaRows.length === 0 || (qaRows[0].status !== 'PASSED' && qaRows[0].status !== 'OVERRIDDEN')) {
    throw new Error(`Cannot release batch #${batch.batch_number}: QA inspection must be PASSED or OVERRIDDEN before release.`);
  }

  const actualQty = parseFloat(qaRows[0].actual_quantity || batch.actual_quantity || batch.planned_quantity);
  const { location = 'Main Warehouse' } = payload || {};

  return await executeTransaction(async (conn) => {
    // 1. Check or create finished good entry
    let [fgRows] = await conn.query('SELECT id, sku FROM finished_goods WHERE product_id = ? LIMIT 1', [batch.product_id]);
    let fgId = null;

    if (fgRows && fgRows.length > 0) {
      fgId = fgRows[0].id;
      await conn.query('UPDATE finished_goods SET current_stock = current_stock + ? WHERE id = ?', [actualQty, fgId]);
    } else {
      const cleanSku = `FG-${batch.category.replace(/[^A-Za-z0-9]/g, '').slice(0, 4)}-${batch.id}`;
      const [insertFg] = await conn.query(
        'INSERT INTO finished_goods (product_id, sku, batch_number, current_stock, unit, mrp) VALUES (?, ?, ?, ?, "pcs", 999.00)',
        [batch.product_id, cleanSku, batch.batch_number, actualQty]
      );
      fgId = insertFg.insertId;
    }

    // 2. Add produced units to inventory
    const [invRows] = await conn.query(
      'SELECT id, current_stock, available_stock FROM inventory WHERE item_type = "FINISHED_GOOD" AND item_id = ? AND location = ?',
      [fgId, location]
    );

    if (invRows && invRows.length > 0) {
      await conn.query(
        'UPDATE inventory SET current_stock = current_stock + ?, available_stock = available_stock + ?, last_updated = CURRENT_TIMESTAMP WHERE id = ?',
        [actualQty, actualQty, invRows[0].id]
      );
    } else {
      await conn.query(
        'INSERT INTO inventory (item_type, item_id, current_stock, reserved_stock, available_stock, location) VALUES ("FINISHED_GOOD", ?, ?, 0, ?, ?)',
        [fgId, actualQty, actualQty, location]
      );
    }

    // 3. Record production output
    await conn.query(
      `INSERT INTO production_outputs (batch_id, finished_good_id, quantity_produced, rejected_quantity, inspection_notes)
       VALUES (?, ?, ?, ?, ?)`,
      [batchId, fgId, actualQty, parseFloat(qaRows[0].rejected_quantity) || 0, 'QA Release to Stock']
    );

    // 4. Batch Cost Roll-up & FG WAC calculation
    const batchCost = await costingService.recalculateBatchCost(conn, batchId);
    const batchCostPerUnit = batchCost.cost_per_unit;
    const newFgWac = await costingService.applyBatchReleaseCost(conn, fgId, actualQty, batchCostPerUnit);
    const outputTotalCost = Number((actualQty * batchCostPerUnit).toFixed(4));

    // 5. Transaction ledger with unit_cost and total_cost
    const txnNumber = `TXN-OUT-${Date.now().toString().slice(-6)}`;
    await conn.query(
      `INSERT INTO inventory_transactions (
        transaction_number, transaction_type, item_type, item_id, quantity, unit,
        reference_type, reference_id, location_from, location_to, reason, user_id,
        unit_cost, total_cost
      ) VALUES (?, 'PRODUCTION_OUTPUT', 'FINISHED_GOOD', ?, ?, 'pcs', 'BATCH', ?, 'BATCH_MIXING', ?, ?, ?, ?, ?)`,
      [txnNumber, fgId, actualQty, batch.batch_number, location, `Batch QA Release: ${batch.batch_number}`, userId, batchCostPerUnit, outputTotalCost]
    );

    // 6. Update batch status to RELEASED / COMPLETED
    await conn.query(
      "UPDATE production_batches SET status = 'RELEASED', completion_date = NOW() WHERE id = ?",
      [batchId]
    );

    await logAudit(conn, {
      userId,
      action: 'RELEASE_BATCH_FINISHED_GOODS',
      entityType: 'PRODUCTION_BATCH',
      entityId: batchId,
      newValue: { actual_quantity: actualQty, finished_good_id: fgId, location },
      ipAddress
    });

    await logAudit(conn, {
      userId,
      action: 'BATCH_COST_CALCULATED',
      entityType: 'PRODUCTION_BATCH',
      entityId: batchId,
      newValue: {
        batch_id: batchId,
        total_material_cost: batchCost.total_material_cost,
        total_cost: batchCost.total_cost,
        cost_per_unit: batchCostPerUnit,
        new_fg_wac: newFgWac
      },
      ipAddress
    });

    return {
      success: true,
      batchId,
      released_quantity: actualQty,
      cost_per_unit: batchCostPerUnit,
      total_cost: batchCost.total_cost,
      new_fg_wac: newFgWac
    };
  }).then(() => getBatchById(batchId));
}

/**
 * Backward compatible completeBatch: handles both QA pass and release
 */
async function completeBatch(batchId, payload, userId, ipAddress) {
  const actualQty = payload.actual_quantity;
  await recordQA(batchId, { actual_quantity: actualQty, status: 'PASSED', inspection_notes: payload.inspection_notes }, userId, ipAddress);
  return await releaseBatch(batchId, payload, userId, ipAddress);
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
