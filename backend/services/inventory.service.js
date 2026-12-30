const { query, executeTransaction } = require('../config/db');
const { getPagination, formatPaginatedResponse } = require('../utils/pagination');
const { logAudit } = require('./audit.service');
const { createNotification } = require('./notification.service');
const { AppError } = require('../utils/AppError');
const inventoryMovementService = require('./inventoryMovement.service');
const costingService = require('./costing.service');

/**
 * Dispatches low stock notification debounced and outside transaction lock
 */
async function sendLowStockNotificationIfNeeded(alert) {
  if (!alert) return;
  try {
    const title = `Low Stock Alert: ${alert.name}`;
    const [recent] = await query(
      `SELECT id FROM notifications WHERE title = ? AND created_at >= NOW() - INTERVAL 1 HOUR LIMIT 1`,
      [title]
    );
    if (!recent || recent.length === 0) {
      await createNotification(null, {
        type: 'STOCK',
        target_role: 'store_manager',
        title,
        message: `Current stock (${alert.currentStock}) has fallen below or equal to threshold (${alert.minAlert}). Reorder recommended.`,
        link: '#/inventory/current-stock'
      });
    }
  } catch (err) {
    console.error('Failed to dispatch low stock alert:', err.message);
  }
}

/**
 * Generates an alphanumeric movement transaction code
 */
function generateTxnNumber(prefix = 'TXN') {
  const timestamp = Date.now().toString().slice(-6);
  const random = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${timestamp}-${random}`;
}

/**
 * Helper to get item details (name, code, min_alert, current_stock)
 */
async function getItemDetails(connOrPool, itemType, itemId) {
  let table = '';
  let codeCol = '';
  if (itemType === 'RAW_MATERIAL') {
    table = 'raw_materials';
    codeCol = 'material_code';
  } else if (itemType === 'PACKAGING') {
    table = 'packaging_materials';
    codeCol = 'material_code';
  } else if (itemType === 'FINISHED_GOOD') {
    table = 'finished_goods';
    codeCol = 'sku';
  } else {
    throw new Error(`Invalid item type: ${itemType}`);
  }

  const [rows] = await connOrPool.query(
    `SELECT id, name, ${codeCol} as code, unit, current_stock, min_stock_alert FROM ${table} WHERE id = ?`,
    [itemId]
  );
  return rows && rows.length > 0 ? rows[0] : null;
}

/**
 * Recalculates and updates the current stock of an item
 */
async function syncItemCurrentStock(conn, itemType, itemId) {
  let table = '';
  if (itemType === 'RAW_MATERIAL') table = 'raw_materials';
  else if (itemType === 'PACKAGING') table = 'packaging_materials';
  else if (itemType === 'FINISHED_GOOD') table = 'finished_goods';

  // Total stock across all locations from inventory table
  const [sumRes] = await conn.query(
    'SELECT COALESCE(SUM(current_stock), 0) as total_stock FROM inventory WHERE item_type = ? AND item_id = ?',
    [itemType, itemId]
  );
  const totalStock = sumRes && sumRes.length > 0 ? parseFloat(sumRes[0].total_stock) : 0;

  await conn.query(`UPDATE ${table} SET current_stock = ? WHERE id = ?`, [totalStock, itemId]);

  // Check low stock alert
  const [item] = await conn.query(`SELECT name, min_stock_alert, current_stock FROM ${table} WHERE id = ?`, [itemId]);
  if (item && item.length > 0) {
    const minAlert = parseFloat(item[0].min_stock_alert || 0);
    const curr = parseFloat(item[0].current_stock || 0);
    if (curr <= minAlert && minAlert > 0) {
      await createNotification(conn, {
        type: 'STOCK',
        target_role: 'store_manager',
        title: `Low Stock Alert: ${item[0].name}`,
        message: `Current stock (${curr}) has fallen below or equal to threshold (${minAlert}). Reorder recommended.`,
        link: '#/inventory/current-stock'
      });
    }
  }

  return totalStock;
}

/**
 * Returns inventory list with calculated stock, category, item details
 */
async function getInventoryList(req) {
  const { page, limit, offset } = getPagination(req, 20);
  const { search, item_type, location, status } = req.query;

  let whereClauses = [];
  let params = [];

  if (item_type && item_type !== 'all') {
    whereClauses.push('i.item_type = ?');
    params.push(item_type);
  }

  if (location && location !== 'all') {
    whereClauses.push('i.location = ?');
    params.push(location);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

  // Union view across item types
  const countSql = `SELECT COUNT(*) as total FROM inventory i ${whereSql}`;
  const [countRes] = await query(countSql, params);
  const total = countRes ? countRes.total : 0;

  const dataSql = `
    SELECT 
      i.id,
      i.item_type,
      i.item_id,
      i.current_stock,
      i.reserved_stock,
      i.available_stock,
      i.location,
      i.last_updated,
      CASE 
        WHEN i.item_type = 'RAW_MATERIAL' THEN rm.name
        WHEN i.item_type = 'PACKAGING' THEN pm.name
        WHEN i.item_type = 'FINISHED_GOOD' THEN COALESCE(p.product_name, fg.sku)
      END as item_name,
      CASE 
        WHEN i.item_type = 'RAW_MATERIAL' THEN rm.material_code
        WHEN i.item_type = 'PACKAGING' THEN pm.material_code
        WHEN i.item_type = 'FINISHED_GOOD' THEN fg.sku
      END as item_code,
      CASE 
        WHEN i.item_type = 'RAW_MATERIAL' THEN rm.category
        WHEN i.item_type = 'PACKAGING' THEN pm.type
        WHEN i.item_type = 'FINISHED_GOOD' THEN p.category
      END as category,
      CASE 
        WHEN i.item_type = 'RAW_MATERIAL' THEN rm.unit
        WHEN i.item_type = 'PACKAGING' THEN pm.unit
        WHEN i.item_type = 'FINISHED_GOOD' THEN fg.unit
      END as unit,
      CASE 
        WHEN i.item_type = 'RAW_MATERIAL' THEN rm.min_stock_alert
        WHEN i.item_type = 'PACKAGING' THEN pm.min_stock_alert
        WHEN i.item_type = 'FINISHED_GOOD' THEN 20.0
      END as min_stock_alert,
      CASE 
        WHEN i.item_type = 'RAW_MATERIAL' THEN rm.unit_cost
        WHEN i.item_type = 'PACKAGING' THEN pm.unit_cost
        WHEN i.item_type = 'FINISHED_GOOD' THEN fg.unit_cost
      END as unit_cost,
      CASE 
        WHEN i.item_type = 'FINISHED_GOOD' THEN fg.mrp
        ELSE NULL
      END as mrp
    FROM inventory i
    LEFT JOIN raw_materials rm ON i.item_type = 'RAW_MATERIAL' AND i.item_id = rm.id
    LEFT JOIN packaging_materials pm ON i.item_type = 'PACKAGING' AND i.item_id = pm.id
    LEFT JOIN finished_goods fg ON i.item_type = 'FINISHED_GOOD' AND i.item_id = fg.id
    LEFT JOIN products p ON fg.product_id = p.id
    ${whereSql}
    ORDER BY i.last_updated DESC
    LIMIT ? OFFSET ?
  `;

  let rows = await query(dataSql, [...params, limit, offset]);

  // If search filter provided, filter in memory or refine query
  if (search && search.trim()) {
    const s = search.trim().toLowerCase();
    rows = rows.filter(
      r => (r.item_name && r.item_name.toLowerCase().includes(s)) ||
           (r.item_code && r.item_code.toLowerCase().includes(s)) ||
           (r.category && r.category.toLowerCase().includes(s))
    );
  }

  // Add calculated status
  const formatted = rows.map(r => {
    const curr = parseFloat(r.current_stock || 0);
    const minAlert = parseFloat(r.min_stock_alert || 0);
    let stock_status = 'NORMAL';
    if (curr <= 0) {
      stock_status = 'OUT_OF_STOCK';
    } else if (curr <= minAlert * 0.5) {
      stock_status = 'CRITICAL';
    } else if (curr <= minAlert) {
      stock_status = 'LOW_STOCK';
    }
    return {
      ...r,
      stock_status
    };
  });

  return formatPaginatedResponse(formatted, total, page, limit);
}

/**
 * Returns executive inventory summary metrics
 */
async function getInventorySummary() {
  const [totalItemsRes] = await query('SELECT COUNT(*) as total_items, COALESCE(SUM(current_stock), 0) as total_units FROM inventory;');
  const [rawCountRes] = await query('SELECT COUNT(*) as count, COALESCE(SUM(current_stock), 0) as total FROM raw_materials;');
  const [pkgCountRes] = await query('SELECT COUNT(*) as count, COALESCE(SUM(current_stock), 0) as total FROM packaging_materials;');
  const [fgCountRes] = await query('SELECT COUNT(*) as count, COALESCE(SUM(current_stock), 0) as total FROM finished_goods;');

  // Calculate low stock and critical stock counts
  const [rawAlerts] = await query('SELECT COUNT(*) as count FROM raw_materials WHERE current_stock <= min_stock_alert;');
  const [pkgAlerts] = await query('SELECT COUNT(*) as count FROM packaging_materials WHERE current_stock <= min_stock_alert;');

  const lowStockCount = (rawAlerts ? parseInt(rawAlerts.count, 10) || 0 : 0) + (pkgAlerts ? parseInt(pkgAlerts.count, 10) || 0 : 0);

  // Calculate total inventory valuation across all 3 inventory categories using WAC
  const [valRmRes] = await query('SELECT COALESCE(SUM(current_stock * unit_cost), 0) AS val FROM raw_materials WHERE current_stock > 0;');
  const [valPmRes] = await query('SELECT COALESCE(SUM(current_stock * unit_cost), 0) AS val FROM packaging_materials WHERE current_stock > 0;');
  const [valFgRes] = await query('SELECT COALESCE(SUM(current_stock * unit_cost), 0) AS val FROM finished_goods WHERE current_stock > 0;');
  const totalInventoryValue = Number((
    parseFloat(valRmRes[0]?.val || 0) +
    parseFloat(valPmRes[0]?.val || 0) +
    parseFloat(valFgRes[0]?.val || 0)
  ).toFixed(4));

  return {
    total_items: totalItemsRes ? totalItemsRes.total_items : 0,
    total_units: totalItemsRes ? parseFloat(totalItemsRes.total_units) : 0,
    total_inventory_value: totalInventoryValue,
    raw_materials: {
      count: rawCountRes ? rawCountRes.count : 0,
      total_units: rawCountRes ? parseFloat(rawCountRes.total) : 0,
      total_value: parseFloat(valRmRes[0]?.val || 0)
    },
    packaging_materials: {
      count: pkgCountRes ? pkgCountRes.count : 0,
      total_units: pkgCountRes ? parseFloat(pkgCountRes.total) : 0,
      total_value: parseFloat(valPmRes[0]?.val || 0)
    },
    finished_goods: {
      count: fgCountRes ? fgCountRes.count : 0,
      total_units: fgCountRes ? parseFloat(fgCountRes.total) : 0,
      total_value: parseFloat(valFgRes[0]?.val || 0)
    },
    low_stock_items: lowStockCount
  };
}

/**
 * STOCK IN (Inward Receipt)
 */
async function stockIn(payload, userId, ipAddress) {
  const {
    po_id,
    supplier_id,
    item_type,
    item_id,
    quantity,
    unit = 'kg',
    lot_number,
    expiry_date,
    location = payload.storage_location || 'Main Warehouse',
    received_date = new Date().toISOString().slice(0, 10),
    unit_price,
    notes
  } = payload;

  const qty = parseFloat(quantity);
  if (!qty || qty <= 0) {
    throw new AppError(400, 'Stock IN quantity must be greater than zero.');
  }

  const unitPrice = (unit_price !== undefined && unit_price !== null) ? Number(unit_price) : 0;
  const refNumber = `REC-${Date.now().toString().slice(-6)}`;

  let pendingAlert = null;
  const result = await executeTransaction(async (conn) => {
    // 1. Insert into stock_in table with unit_price
    const [sinRes] = await conn.query(
      `INSERT INTO stock_in (reference_no, po_id, supplier_id, item_type, item_id, quantity, unit, lot_number, location, received_date, notes, created_by, unit_price)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [refNumber, po_id || null, supplier_id || null, item_type, item_id, qty, unit, lot_number || null, location, received_date, notes || null, userId, unitPrice]
    );

    // 2. Apply movement using centralized service with unit_price
    const movementRes = await inventoryMovementService.applyStockIn(conn, {
      item_type,
      item_id,
      quantity: qty,
      unit,
      location,
      lot_number,
      expiry_date,
      supplier_id,
      received_date,
      reference_type: 'STOCK_IN',
      reference_id: sinRes.insertId,
      reason: notes || 'Standard Stock Inward',
      unit_price: unitPrice,
      userId,
      ipAddress
    });

    pendingAlert = movementRes.lowStockAlert;

    // 3. Record Audit Log
    await logAudit(conn, {
      userId,
      action: 'STOCK_IN',
      entityType: item_type,
      entityId: item_id,
      newValue: {
        txnNumber: movementRes.txnNumber,
        refNumber,
        quantity: qty,
        unit,
        location,
        lot_number,
        expiry_date: expiry_date || null,
        unit_price: unitPrice,
        new_wac: movementRes.new_wac
      },
      ipAddress
    });

    return {
      reference_no: refNumber,
      transaction_number: movementRes.txnNumber,
      item_type,
      item_id,
      quantity: qty,
      location,
      unit_price: unitPrice,
      unit_cost: movementRes.unit_cost,
      total_cost: movementRes.total_cost,
      new_wac: movementRes.new_wac
    };
  });

  if (pendingAlert) {
    await sendLowStockNotificationIfNeeded(pendingAlert);
  }

  return result;
}

/**
 * STOCK OUT (Dispatch / Issue)
 */
async function stockOut(payload, userId, ipAddress) {
  const {
    item_type,
    item_id,
    quantity,
    unit = 'kg',
    location = payload.storage_location || 'Main Warehouse',
    destination = 'General Dispatch',
    issue_date = new Date().toISOString().slice(0, 10),
    notes
  } = payload;

  const qty = parseFloat(quantity);
  if (!qty || qty <= 0) {
    throw new AppError(400, 'Stock OUT quantity must be greater than zero.');
  }

  const refNumber = `DSP-${Date.now().toString().slice(-6)}`;

  let pendingAlert = null;
  const result = await executeTransaction(async (conn) => {
    // 1. Insert into stock_out table
    const [soutRes] = await conn.query(
      `INSERT INTO stock_out (reference_no, item_type, item_id, quantity, unit, destination, issue_date, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [refNumber, item_type, item_id, qty, unit, destination, issue_date, notes || null, userId]
    );

    // 2. Apply movement (with row locking, negative stock check, and ledger entry)
    const movementRes = await inventoryMovementService.applyStockOut(conn, {
      item_type,
      item_id,
      quantity: qty,
      unit,
      location,
      destination,
      reference_type: 'STOCK_OUT',
      reference_id: soutRes.insertId,
      reason: notes || 'Stock Out Dispatch',
      userId
    });

    pendingAlert = movementRes.lowStockAlert;

    // 3. Audit log
    await logAudit(conn, {
      userId,
      action: 'STOCK_OUT',
      entityType: item_type,
      entityId: item_id,
      newValue: { txnNumber: movementRes.txnNumber, refNumber, quantity: qty, destination },
      ipAddress
    });

    return {
      reference_no: refNumber,
      transaction_number: movementRes.txnNumber,
      item_type,
      item_id,
      quantity: qty
    };
  });

  if (pendingAlert) {
    await sendLowStockNotificationIfNeeded(pendingAlert);
  }

  return result;
}

/**
 * RETURNS (Production Return / Supplier Return / Customer Return)
 */
async function recordReturn(payload, userId, ipAddress) {
  const {
    return_type = 'FROM_PRODUCTION',
    item_type,
    item_id,
    quantity,
    unit = 'kg',
    location = payload.storage_location || 'Main Warehouse',
    lot_number,
    reference_id,
    reason
  } = payload;

  const qty = parseFloat(quantity);
  if (!qty || qty <= 0) throw new AppError(400, 'Return quantity must be greater than zero.');

  const retNumber = `RET-${Date.now().toString().slice(-6)}`;

  let pendingAlert = null;
  const result = await executeTransaction(async (conn) => {
    // 1. Insert into returns table
    await conn.query(
      `INSERT INTO returns (return_number, return_type, item_type, item_id, quantity, unit, reference_id, reason, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [retNumber, return_type, item_type, item_id, qty, unit, reference_id || null, reason || 'Material Return', userId]
    );

    // 2. Apply movement (with row locking, negative stock check, ledger entry)
    const movementRes = await inventoryMovementService.applyReturn(conn, {
      return_type,
      item_type,
      item_id,
      quantity: qty,
      unit,
      location,
      lot_number,
      reference_id: retNumber,
      reason: reason || 'Material Return',
      userId
    });

    pendingAlert = movementRes.lowStockAlert;

    await logAudit(conn, {
      userId,
      action: 'RECORD_RETURN',
      entityType: item_type,
      entityId: item_id,
      newValue: { retNumber, return_type, quantity: qty, reason },
      ipAddress
    });

    return { return_number: retNumber, transaction_number: movementRes.txnNumber, quantity: qty };
  });

  if (pendingAlert) {
    await sendLowStockNotificationIfNeeded(pendingAlert);
  }

  return result;
}

/**
 * INTER-STORE TRANSFERS
 * Uses deterministic row locking in id ASC order
 */
async function recordTransfer(payload, userId, ipAddress) {
  const {
    from_location,
    to_location,
    item_type,
    item_id,
    quantity,
    unit = 'kg',
    reason
  } = payload;

  const qty = parseFloat(quantity);
  if (!qty || qty <= 0) throw new AppError(400, 'Transfer quantity must be greater than zero.');
  if (from_location === to_location) throw new AppError(400, 'Source and destination locations must be different.');

  const trfNumber = `TRF-${Date.now().toString().slice(-6)}`;

  let pendingAlert = null;
  const result = await executeTransaction(async (conn) => {
    // 1. Record transfer header
    await conn.query(
      `INSERT INTO transfers (transfer_number, from_location, to_location, item_type, item_id, quantity, unit, reason, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'COMPLETED', ?)`,
      [trfNumber, from_location, to_location, item_type, item_id, qty, unit, reason || 'Inter-bay Transfer', userId]
    );

    // 2. Apply movement (locks source & dest in id ASC order, verifies stock, updates both, writes ledger)
    const movementRes = await inventoryMovementService.applyTransfer(conn, {
      item_type,
      item_id,
      quantity: qty,
      unit,
      from_location,
      to_location,
      reference_id: trfNumber,
      reason: reason || 'Inter-bay Transfer',
      userId
    });

    pendingAlert = movementRes.lowStockAlert;

    await logAudit(conn, {
      userId,
      action: 'STOCK_TRANSFER',
      entityType: item_type,
      entityId: item_id,
      newValue: { trfNumber, from_location, to_location, quantity: qty },
      ipAddress
    });

    return {
      transfer_number: trfNumber,
      transaction_number: movementRes.txnNumber,
      from_location,
      to_location,
      quantity: qty
    };
  });

  if (pendingAlert) {
    await sendLowStockNotificationIfNeeded(pendingAlert);
  }

  return result;
}

/**
 * WASTAGE RECORDING
 */
async function recordWastage(payload, userId, ipAddress) {
  const {
    item_type,
    item_id,
    quantity,
    unit = 'kg',
    location = payload.storage_location || 'Main Warehouse',
    reason
  } = payload;

  const qty = parseFloat(quantity);
  if (!qty || qty <= 0) throw new AppError(400, 'Wastage quantity must be greater than zero.');

  const wstNumber = `WST-${Date.now().toString().slice(-6)}`;

  let pendingAlert = null;
  const result = await executeTransaction(async (conn) => {
    // 1. Insert into wastage table
    await conn.query(
      `INSERT INTO wastage (wastage_number, item_type, item_id, quantity, unit, reason, approval_status, reported_by, approved_by)
       VALUES (?, ?, ?, ?, ?, ?, 'APPROVED', ?, ?)`,
      [wstNumber, item_type, item_id, qty, unit, reason || 'Defect / Expiry / Spillage', userId, userId]
    );

    // 2. Apply movement (locks inventory row FOR UPDATE, checks stock, deducts, creates ledger entry)
    const movementRes = await inventoryMovementService.applyWastage(conn, {
      item_type,
      item_id,
      quantity: qty,
      unit,
      location,
      reference_id: wstNumber,
      reason: reason || 'Defect / Expiry / Spillage',
      userId
    });

    pendingAlert = movementRes.lowStockAlert;

    await logAudit(conn, {
      userId,
      action: 'RECORD_WASTAGE',
      entityType: item_type,
      entityId: item_id,
      newValue: { wstNumber, quantity: qty, reason },
      ipAddress
    });

    return { wastage_number: wstNumber, transaction_number: movementRes.txnNumber, quantity: qty };
  });

  // Notification sent outside transaction lock
  try {
    await createNotification(null, {
      type: 'WASTAGE',
      target_role: 'store_manager',
      title: `Material Wastage Recorded (${wstNumber})`,
      message: `${qty} ${unit} written off at ${location}. Reason: ${reason}`,
      link: '#/inventory/wastage'
    });
  } catch (_) {}

  if (pendingAlert) {
    await sendLowStockNotificationIfNeeded(pendingAlert);
  }

  return result;
}

/**
 * STOCK RECONCILIATION (PHYSICAL AUDIT ADJUSTMENT)
 */
async function recordReconciliation(payload, userId, ipAddress) {
  const {
    item_type,
    item_id,
    physical_count,
    location = 'Main Warehouse',
    unit = 'kg',
    reason
  } = payload;

  const physical = parseFloat(physical_count);
  if (isNaN(physical) || physical < 0) {
    throw new AppError(400, 'Physical count must be a non-negative number.');
  }

  const txnNumber = generateTxnNumber('REC');

  return await executeTransaction(async (conn) => {
    const [invRows] = await conn.query(
      'SELECT id, current_stock FROM inventory WHERE item_type = ? AND item_id = ? AND location = ? FOR UPDATE',
      [item_type, item_id, location]
    );

    const systemStock = invRows && invRows.length > 0 ? parseFloat(invRows[0].current_stock) : 0;
    const variance = physical - systemStock;

    if (invRows && invRows.length > 0) {
      await conn.query(
        'UPDATE inventory SET current_stock = ?, available_stock = ?, last_updated = CURRENT_TIMESTAMP WHERE id = ?',
        [physical, physical, invRows[0].id]
      );
    } else {
      await conn.query(
        'INSERT INTO inventory (item_type, item_id, current_stock, reserved_stock, available_stock, location) VALUES (?, ?, ?, 0, ?, ?)',
        [item_type, item_id, physical, physical, location]
      );
    }

    // Cost adjustment for discrepancy
    const currentWAC = await costingService.getMaterialWAC(conn, item_type, item_id);
    const costAdjustment = Number((variance * currentWAC).toFixed(4));

    // Ledger entry with cost
    await conn.query(
      `INSERT INTO inventory_transactions (
        transaction_number, transaction_type, item_type, item_id, quantity, unit,
        reference_type, reference_id, location_from, location_to, reason, user_id,
        unit_cost, total_cost
      ) VALUES (?, 'RECONCILIATION', ?, ?, ?, ?, 'RECONCILIATION', 'AUDIT_COUNT', ?, ?, ?, ?, ?, ?)`,
      [txnNumber, item_type, item_id, variance, unit, location, location, reason || `Physical audit: ${systemStock} -> ${physical}`, userId, currentWAC, costAdjustment]
    );

    await inventoryMovementService.syncItemCurrentStock(conn, item_type, item_id);

    await logAudit(conn, {
      userId,
      action: 'STOCK_RECONCILIATION',
      entityType: item_type,
      entityId: item_id,
      oldValue: { system_stock: systemStock },
      newValue: { physical_count: physical, variance, cost_adjustment: costAdjustment, reason },
      ipAddress
    });

    return {
      transaction_number: txnNumber,
      system_stock: systemStock,
      physical_count: physical,
      variance,
      unit_cost: currentWAC,
      cost_adjustment: costAdjustment
    };
  });
}

/**
 * INVENTORY RECONCILIATION REPORT (READ-ONLY)
 * Compares current inventory quantity against ledger calculations.
 * Reports MATCH, MISMATCH, and NO_BASELINE without modifying stock.
 */
async function getReconciliationReport(filters = {}) {
  const { item_type, location } = filters;

  let whereClauses = [];
  let params = [];

  if (item_type && item_type !== 'all') {
    whereClauses.push('i.item_type = ?');
    params.push(item_type);
  }
  if (location && location !== 'all') {
    whereClauses.push('i.location = ?');
    params.push(location);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

  const invSql = `
    SELECT 
      i.id as inventory_id,
      i.item_type,
      i.item_id,
      i.location,
      i.current_stock,
      i.available_stock,
      CASE 
        WHEN i.item_type = 'RAW_MATERIAL' THEN rm.name
        WHEN i.item_type = 'PACKAGING' THEN pm.name
        WHEN i.item_type = 'FINISHED_GOOD' THEN COALESCE(p.product_name, fg.sku)
      END as item_name,
      CASE 
        WHEN i.item_type = 'RAW_MATERIAL' THEN rm.material_code
        WHEN i.item_type = 'PACKAGING' THEN pm.material_code
        WHEN i.item_type = 'FINISHED_GOOD' THEN fg.sku
      END as item_code,
      CASE 
        WHEN i.item_type = 'RAW_MATERIAL' THEN rm.unit
        WHEN i.item_type = 'PACKAGING' THEN pm.unit
        WHEN i.item_type = 'FINISHED_GOOD' THEN fg.unit
      END as unit
    FROM inventory i
    LEFT JOIN raw_materials rm ON i.item_type = 'RAW_MATERIAL' AND i.item_id = rm.id
    LEFT JOIN packaging_materials pm ON i.item_type = 'PACKAGING' AND i.item_id = pm.id
    LEFT JOIN finished_goods fg ON i.item_type = 'FINISHED_GOOD' AND i.item_id = fg.id
    LEFT JOIN products p ON fg.product_id = p.id
    ${whereSql}
    ORDER BY i.item_type, i.item_id, i.location
  `;

  const inventoryRows = await query(invSql, params);

  const items = [];
  let matchingCount = 0;
  let mismatchCount = 0;
  let noBaselineCount = 0;

  for (const row of inventoryRows) {
    const currentStock = parseFloat(row.current_stock || 0);

    const [txSummary] = await query(
      `SELECT 
        COUNT(id) as total_txns,
        COALESCE(SUM(CASE 
          WHEN transaction_type IN ('STOCK_IN', 'PRODUCTION_OUTPUT') AND (location_to = ? OR location_to IS NULL) THEN quantity
          WHEN transaction_type = 'TRANSFER' AND location_to = ? THEN quantity
          WHEN transaction_type = 'RETURN' AND location_to = ? THEN quantity
          WHEN transaction_type IN ('STOCK_OUT', 'PRODUCTION_CONSUMPTION', 'WASTAGE') AND (location_from = ? OR location_from IS NULL) THEN -quantity
          WHEN transaction_type = 'TRANSFER' AND location_from = ? THEN -quantity
          WHEN transaction_type = 'RETURN' AND location_from = ? THEN -quantity
          WHEN transaction_type = 'RECONCILIATION' AND (location_to = ? OR location_from = ?) THEN quantity
          ELSE 0
        END), 0) as calculated_stock
      FROM inventory_transactions
      WHERE item_type = ? AND item_id = ?
        AND (location_to = ? OR location_from = ? OR location_to IS NULL OR location_from IS NULL)`,
      [
        row.location, row.location, row.location,
        row.location, row.location, row.location,
        row.location, row.location,
        row.item_type, row.item_id,
        row.location, row.location
      ]
    );

    const totalTxns = txSummary ? parseInt(txSummary.total_txns, 10) : 0;
    const calculatedStock = txSummary ? parseFloat(txSummary.calculated_stock) : 0;
    const difference = parseFloat((currentStock - calculatedStock).toFixed(3));

    let status;
    if (totalTxns === 0) {
      status = 'NO_BASELINE';
      noBaselineCount++;
    } else if (Math.abs(difference) < 0.001) {
      status = 'MATCH';
      matchingCount++;
    } else {
      status = 'MISMATCH';
      mismatchCount++;
    }

    items.push({
      inventory_id: row.inventory_id,
      item_type: row.item_type,
      item_id: row.item_id,
      item_name: row.item_name || 'Item',
      item_code: row.item_code || '',
      location: row.location,
      unit: row.unit || 'units',
      current_stock: currentStock,
      calculated_ledger_stock: calculatedStock,
      difference,
      status,
      transaction_count: totalTxns
    });
  }

  return {
    summary: {
      total_items: items.length,
      matching_items: matchingCount,
      mismatch_items: mismatchCount,
      no_baseline_items: noBaselineCount,
      generated_at: new Date().toISOString()
    },
    items
  };
}

/**
 * Returns transaction ledger history
 */
async function getInventoryTransactions(req) {
  const { page, limit, offset } = getPagination(req, 25);
  const { type, search } = req.query;

  let whereClauses = [];
  let params = [];

  if (type && type !== 'all') {
    whereClauses.push('it.transaction_type = ?');
    params.push(type);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

  const countSql = `SELECT COUNT(*) as total FROM inventory_transactions it ${whereSql}`;
  const [countRes] = await query(countSql, params);
  const total = countRes ? countRes.total : 0;

  const dataSql = `
    SELECT 
      it.id,
      it.transaction_number,
      it.transaction_type,
      it.item_type,
      it.item_id,
      it.quantity,
      it.unit,
      it.reference_type,
      it.reference_id,
      it.location_from,
      it.location_to,
      it.reason,
      it.created_at,
      u.name as user_name,
      CASE 
        WHEN it.item_type = 'RAW_MATERIAL' THEN rm.name
        WHEN it.item_type = 'PACKAGING' THEN pm.name
        WHEN it.item_type = 'FINISHED_GOOD' THEN COALESCE(p.product_name, fg.sku)
      END as item_name
    FROM inventory_transactions it
    LEFT JOIN users u ON it.user_id = u.id
    LEFT JOIN raw_materials rm ON it.item_type = 'RAW_MATERIAL' AND it.item_id = rm.id
    LEFT JOIN packaging_materials pm ON it.item_type = 'PACKAGING' AND it.item_id = pm.id
    LEFT JOIN finished_goods fg ON it.item_type = 'FINISHED_GOOD' AND it.item_id = fg.id
    LEFT JOIN products p ON fg.product_id = p.id
    ${whereSql}
    ORDER BY it.created_at DESC
    LIMIT ? OFFSET ?
  `;

  const rows = await query(dataSql, [...params, limit, offset]);
  return formatPaginatedResponse(rows, total, page, limit);
}

/**
 * Get all material lots with supplier, remaining quantity and expiry calculations
 */
async function getMaterialLots(params = {}) {
  const { material_type, material_id, status, search } = params;
  let sql = `
    SELECT ml.*, s.name as supplier_name,
           CASE 
             WHEN ml.material_type = 'RAW_MATERIAL' THEN rm.name
             WHEN ml.material_type = 'PACKAGING' THEN pm.name
             ELSE 'Material'
           END as material_name,
           CASE 
             WHEN ml.material_type = 'RAW_MATERIAL' THEN rm.material_code
             WHEN ml.material_type = 'PACKAGING' THEN pm.material_code
             ELSE 'CODE'
           END as material_code,
           DATEDIFF(ml.expiry_date, CURRENT_DATE) as days_to_expiry
    FROM material_lots ml
    LEFT JOIN suppliers s ON ml.supplier_id = s.id
    LEFT JOIN raw_materials rm ON ml.material_type = 'RAW_MATERIAL' AND ml.material_id = rm.id
    LEFT JOIN packaging_materials pm ON ml.material_type = 'PACKAGING' AND ml.material_id = pm.id
    WHERE 1=1
  `;
  const sqlParams = [];

  if (material_type) {
    sql += ' AND ml.material_type = ?';
    sqlParams.push(material_type);
  }

  if (material_id) {
    sql += ' AND ml.material_id = ?';
    sqlParams.push(material_id);
  }

  if (status) {
    sql += ' AND ml.status = ?';
    sqlParams.push(status);
  }

  if (search) {
    sql += ' AND (ml.lot_number LIKE ? OR s.name LIKE ?)';
    const term = `%${search.trim()}%`;
    sqlParams.push(term, term);
  }

  sql += ` ORDER BY 
    CASE WHEN ml.expiry_date IS NULL THEN 1 ELSE 0 END,
    ml.expiry_date ASC,
    ml.received_date ASC`;

  return await query(sql, sqlParams);
}

/**
 * FEFO (First Expiry, First Out) Lot Recommendation & Allocation
 * Prioritizes: ORDER BY expiry_date ASC, received_date ASC
 * Filter: status = 'ACTIVE', remaining_quantity > 0, expiry_date >= CURRENT_DATE (or null)
 */
async function getFEFOLots(materialType, materialId, requestedQty = null) {
  const sql = `
    SELECT ml.*, s.name as supplier_name,
           DATEDIFF(ml.expiry_date, CURRENT_DATE) as days_to_expiry
    FROM material_lots ml
    LEFT JOIN suppliers s ON ml.supplier_id = s.id
    WHERE ml.material_type = ?
      AND ml.material_id = ?
      AND ml.status = 'ACTIVE'
      AND ml.remaining_quantity > 0
      AND (ml.expiry_date IS NULL OR ml.expiry_date >= CURRENT_DATE)
    ORDER BY 
      CASE WHEN ml.expiry_date IS NULL THEN 1 ELSE 0 END,
      ml.expiry_date ASC,
      ml.received_date ASC
  `;
  const lots = await query(sql, [materialType, materialId]);

  if (!requestedQty || parseFloat(requestedQty) <= 0) {
    return lots;
  }

  const reqQty = parseFloat(requestedQty);
  let remainingNeeded = reqQty;
  const allocations = [];

  for (const lot of lots) {
    if (remainingNeeded <= 0) break;
    const lotAvail = parseFloat(lot.remaining_quantity);
    const take = Math.min(lotAvail, remainingNeeded);
    allocations.push({
      lot_id: lot.id,
      lot_number: lot.lot_number,
      expiry_date: lot.expiry_date,
      received_date: lot.received_date,
      available_quantity: lotAvail,
      allocated_quantity: take
    });
    remainingNeeded -= take;
  }

  return {
    requested_quantity: reqQty,
    fulfilled_quantity: parseFloat((reqQty - remainingNeeded).toFixed(3)),
    is_fully_fulfillable: remainingNeeded <= 0,
    shortfall: Math.max(0, parseFloat(remainingNeeded.toFixed(3))),
    lots: allocations
  };
}

module.exports = {
  getInventoryList,
  getInventorySummary,
  stockIn,
  stockOut,
  recordReturn,
  recordTransfer,
  recordWastage,
  recordReconciliation,
  getInventoryTransactions,
  syncItemCurrentStock,
  getMaterialLots,
  getFEFOLots,
  getReconciliationReport
};
