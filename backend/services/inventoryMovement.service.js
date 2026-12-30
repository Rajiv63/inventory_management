const { AppError } = require('../utils/AppError');
const costingService = require('./costing.service');
const { logAudit } = require('./audit.service');

/**
 * Generates an alphanumeric movement transaction code
 */
function generateTxnNumber(prefix = 'TXN') {
  const timestamp = Date.now().toString().slice(-6);
  const random = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${timestamp}-${random}`;
}

/**
 * Resolves entity table name and column names for item types
 */
function getItemMeta(itemType) {
  if (itemType === 'RAW_MATERIAL') {
    return { table: 'raw_materials', codeCol: 'material_code', nameCol: 'name' };
  } else if (itemType === 'PACKAGING') {
    return { table: 'packaging_materials', codeCol: 'material_code', nameCol: 'name' };
  } else if (itemType === 'FINISHED_GOOD') {
    return { table: 'finished_goods', codeCol: 'sku', nameCol: 'name' };
  }
  throw new AppError(400, `Invalid item type: ${itemType}`);
}

/**
 * Recalculates and updates the master current_stock of an entity
 * Collects low stock alerts to dispatch AFTER transaction commit.
 */
async function syncItemCurrentStock(conn, itemType, itemId) {
  const { table } = getItemMeta(itemType);

  const [sumRes] = await conn.query(
    'SELECT COALESCE(SUM(current_stock), 0) as total_stock FROM inventory WHERE item_type = ? AND item_id = ?',
    [itemType, itemId]
  );
  const totalStock = sumRes && sumRes.length > 0 ? parseFloat(sumRes[0].total_stock) : 0;

  await conn.query(`UPDATE ${table} SET current_stock = ? WHERE id = ?`, [totalStock, itemId]);

  // Check low stock condition
  let lowStockAlert = null;
  const [item] = await conn.query(
    `SELECT id, name, min_stock_alert, current_stock FROM ${table} WHERE id = ?`,
    [itemId]
  );
  if (item && item.length > 0) {
    const minAlert = parseFloat(item[0].min_stock_alert || 0);
    const curr = parseFloat(item[0].current_stock || 0);
    if (curr <= minAlert && minAlert > 0) {
      lowStockAlert = {
        itemType,
        itemId,
        name: item[0].name,
        currentStock: curr,
        minAlert
      };
    }
  }

  return { totalStock, lowStockAlert };
}

/**
 * Ensures an inventory row exists and locks it in consistent order
 */
async function getOrInitInventoryRow(conn, itemType, itemId, location) {
  const [existing] = await conn.query(
    'SELECT id, current_stock, available_stock, reserved_stock, location FROM inventory WHERE item_type = ? AND item_id = ? AND location = ?',
    [itemType, itemId, location]
  );
  if (existing && existing.length > 0) {
    return existing[0];
  }

  await conn.query(
    'INSERT INTO inventory (item_type, item_id, current_stock, reserved_stock, available_stock, location) VALUES (?, ?, 0, 0, 0, ?)',
    [itemType, itemId, location]
  );
  const [created] = await conn.query(
    'SELECT id, current_stock, available_stock, reserved_stock, location FROM inventory WHERE item_type = ? AND item_id = ? AND location = ?',
    [itemType, itemId, location]
  );
  return created[0];
}

/**
 * Lock multiple inventory rows in deterministic ascending ID order
 */
async function lockInventoryRowsByIds(conn, rowIds) {
  if (!rowIds || rowIds.length === 0) return [];
  const uniqueSorted = [...new Set(rowIds)].sort((a, b) => a - b);
  const placeholders = uniqueSorted.map(() => '?').join(',');
  const [locked] = await conn.query(
    `SELECT id, item_type, item_id, current_stock, available_stock, reserved_stock, location FROM inventory WHERE id IN (${placeholders}) ORDER BY id ASC FOR UPDATE`,
    uniqueSorted
  );
  return locked;
}

/**
 * Central Movement Service Implementation with Phase 2B Costing & Valuation
 */
const inventoryMovementService = {
  generateTxnNumber,
  syncItemCurrentStock,

  /**
   * INWARD / STOCK IN
   */
  async applyStockIn(conn, params) {
    const {
      item_type,
      item_id,
      quantity,
      unit = 'kg',
      location = 'Main Warehouse',
      lot_number,
      expiry_date,
      supplier_id,
      received_date = new Date().toISOString().slice(0, 10),
      reference_type = 'STOCK_IN',
      reference_id,
      reason,
      userId,
      unit_price,
      ipAddress = '127.0.0.1'
    } = params;

    const qty = parseFloat(quantity);
    if (!qty || qty <= 0) {
      throw new AppError(400, 'Stock IN quantity must be greater than zero.');
    }

    const row = await getOrInitInventoryRow(conn, item_type, item_id, location);
    const [locked] = await lockInventoryRowsByIds(conn, [row.id]);

    // 0. Costing: Read current master WAC and stock before this stock-in
    const currentWAC = await costingService.getMaterialWAC(conn, item_type, item_id);
    const [sumRes] = await conn.query(
      'SELECT COALESCE(SUM(current_stock), 0) as total_stock FROM inventory WHERE item_type = ? AND item_id = ?',
      [item_type, item_id]
    );
    const existingStock = sumRes && sumRes.length > 0 ? parseFloat(sumRes[0].total_stock) : 0;
    const incomingPrice = (unit_price !== undefined && unit_price !== null) ? Number(unit_price) : 0;

    // Recalculate WAC if incoming price provided
    let effectiveWac = currentWAC;
    if (incomingPrice > 0 || (incomingPrice === 0 && existingStock <= 0)) {
      effectiveWac = costingService.calculateNewWAC(existingStock, currentWAC, qty, incomingPrice);
      const { table } = getItemMeta(item_type);
      await conn.query(`UPDATE ${table} SET unit_cost = ? WHERE id = ?`, [effectiveWac, item_id]);

      if (effectiveWac !== currentWAC) {
        await logAudit(conn, {
          userId,
          action: 'COSTING_WAC_UPDATE',
          entityType: table,
          entityId: item_id,
          oldValue: { unit_cost: currentWAC, stock: existingStock },
          newValue: { unit_cost: effectiveWac, incoming_price: incomingPrice, quantity: qty, stock: existingStock + qty },
          ipAddress
        });
      }
    }

    // 1. Update inventory
    await conn.query(
      'UPDATE inventory SET current_stock = current_stock + ?, available_stock = available_stock + ?, last_updated = CURRENT_TIMESTAMP WHERE id = ?',
      [qty, qty, locked.id]
    );

    // 2. Update or create material lot if provided
    const lotUnitCost = incomingPrice > 0 ? incomingPrice : effectiveWac;
    if (lot_number) {
      const [lotRows] = await conn.query('SELECT id, unit_cost FROM material_lots WHERE lot_number = ? FOR UPDATE', [lot_number]);
      if (lotRows && lotRows.length > 0) {
        // If lot already exists, optionally update unit_cost if incoming price specified
        const updateCost = incomingPrice > 0 ? incomingPrice : Number(lotRows[0].unit_cost);
        await conn.query(
          'UPDATE material_lots SET remaining_quantity = remaining_quantity + ?, expiry_date = COALESCE(?, expiry_date), unit_cost = ? WHERE id = ?',
          [qty, expiry_date || null, updateCost, lotRows[0].id]
        );
      } else {
        await conn.query(
          `INSERT INTO material_lots (lot_number, material_type, material_id, supplier_id, received_date, expiry_date, initial_quantity, remaining_quantity, status, unit_cost)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?)`,
          [lot_number, item_type, item_id, supplier_id || null, received_date, expiry_date || null, qty, qty, lotUnitCost]
        );
      }
    }

    // 3. Insert transaction ledger with unit_cost and total_cost
    const txnUnitCost = incomingPrice > 0 ? incomingPrice : effectiveWac;
    const txnTotalCost = Number((qty * txnUnitCost).toFixed(4));
    const txnNumber = generateTxnNumber('IN');

    await conn.query(
      `INSERT INTO inventory_transactions (
        transaction_number, transaction_type, item_type, item_id, quantity, unit,
        reference_type, reference_id, location_from, location_to, reason, user_id,
        unit_cost, total_cost
      ) VALUES (?, 'STOCK_IN', ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?)`,
      [txnNumber, item_type, item_id, qty, unit, reference_type, reference_id ? String(reference_id) : txnNumber, location, reason || 'Stock Inward', userId, txnUnitCost, txnTotalCost]
    );

    // 4. Synchronize catalog total stock
    const { totalStock, lowStockAlert } = await syncItemCurrentStock(conn, item_type, item_id);

    return {
      txnNumber,
      quantity: qty,
      newLocationStock: parseFloat(locked.current_stock) + qty,
      totalStock,
      lowStockAlert,
      unit_cost: txnUnitCost,
      total_cost: txnTotalCost,
      new_wac: effectiveWac
    };
  },

  /**
   * OUTWARD / STOCK OUT (Dispatch / Issue)
   */
  async applyStockOut(conn, params) {
    let {
      item_type,
      item_id,
      quantity,
      unit = 'kg',
      location = 'Main Warehouse',
      destination = 'General Dispatch',
      reference_type = 'STOCK_OUT',
      reference_id,
      reason,
      userId
    } = params;

    const qty = parseFloat(quantity);
    if (!qty || qty <= 0) {
      throw new AppError(400, 'Stock OUT quantity must be greater than zero.');
    }

    let row = await getOrInitInventoryRow(conn, item_type, item_id, location);
    let [locked] = await lockInventoryRowsByIds(conn, [row.id]);

    let available = parseFloat(locked.available_stock || 0);

    // If requested location doesn't have sufficient stock, check if another location has enough available stock
    if (available < qty) {
      const [altLocs] = await conn.query(
        'SELECT id, location, available_stock, current_stock FROM inventory WHERE item_type = ? AND item_id = ? AND available_stock >= ? ORDER BY available_stock DESC LIMIT 1',
        [item_type, item_id, qty]
      );
      if (altLocs && altLocs.length > 0) {
        location = altLocs[0].location;
        row = altLocs[0];
        [locked] = await lockInventoryRowsByIds(conn, [row.id]);
        available = parseFloat(locked.available_stock || 0);
      }
    }

    if (available < qty) {
      const [allLocs] = await conn.query(
        'SELECT location, available_stock FROM inventory WHERE item_type = ? AND item_id = ? AND available_stock > 0',
        [item_type, item_id]
      );
      const totalAvail = allLocs && allLocs.length > 0 ? allLocs.reduce((sum, r) => sum + parseFloat(r.available_stock || 0), 0) : 0;
      if (totalAvail < qty) {
        throw new AppError(
          400,
          `Insufficient stock at ${location}. Available: ${available}, Requested: ${qty}. Negative inventory is prohibited.`
        );
      } else {
        const breakdown = allLocs.map(l => `${l.location} (${parseFloat(l.available_stock)})`).join(', ');
        throw new AppError(
          400,
          `Insufficient stock at ${location} (available: ${available}, requested: ${qty}). Available stock found at: ${breakdown}. Please select the appropriate storage location.`
        );
      }
    }

    // Costing snapshot: current WAC at debit time
    const currentWAC = await costingService.getMaterialWAC(conn, item_type, item_id);
    const txnTotalCost = -Number((qty * currentWAC).toFixed(4));

    // 1. Deduct from inventory
    await conn.query(
      'UPDATE inventory SET current_stock = current_stock - ?, available_stock = available_stock - ?, last_updated = CURRENT_TIMESTAMP WHERE id = ?',
      [qty, qty, locked.id]
    );

    // 2. Insert transaction ledger with unit_cost and negative total_cost
    const txnNumber = generateTxnNumber('OUT');
    await conn.query(
      `INSERT INTO inventory_transactions (
        transaction_number, transaction_type, item_type, item_id, quantity, unit,
        reference_type, reference_id, location_from, location_to, reason, user_id,
        unit_cost, total_cost
      ) VALUES (?, 'STOCK_OUT', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [txnNumber, item_type, item_id, qty, unit, reference_type, reference_id ? String(reference_id) : txnNumber, location, destination, reason || 'Stock Out Dispatch', userId, currentWAC, txnTotalCost]
    );

    // 3. Synchronize catalog total stock
    const { totalStock, lowStockAlert } = await syncItemCurrentStock(conn, item_type, item_id);

    return {
      txnNumber,
      quantity: qty,
      newLocationStock: parseFloat(locked.current_stock) - qty,
      totalStock,
      lowStockAlert,
      unit_cost: currentWAC,
      total_cost: txnTotalCost
    };
  },

  /**
   * INTER-LOCATION TRANSFER (Cost-Neutral)
   * Locks source & destination rows in deterministic id ASC order
   */
  async applyTransfer(conn, params) {
    const {
      item_type,
      item_id,
      quantity,
      unit = 'kg',
      from_location,
      to_location,
      reference_id,
      reason,
      userId
    } = params;

    const qty = parseFloat(quantity);
    if (!qty || qty <= 0) {
      throw new AppError(400, 'Transfer quantity must be greater than zero.');
    }
    if (from_location === to_location) {
      throw new AppError(400, 'Source and destination locations must be different.');
    }

    const sourceRow = await getOrInitInventoryRow(conn, item_type, item_id, from_location);
    const destRow = await getOrInitInventoryRow(conn, item_type, item_id, to_location);

    // Deterministic locking in id ASC order
    const lockedRows = await lockInventoryRowsByIds(conn, [sourceRow.id, destRow.id]);
    const lockedSource = lockedRows.find(r => r.id === sourceRow.id);
    const lockedDest = lockedRows.find(r => r.id === destRow.id);

    const available = parseFloat(lockedSource.available_stock || 0);
    if (available < qty) {
      throw new AppError(
        400,
        `Insufficient stock at ${from_location}. Available: ${available}, Requested: ${qty}. Negative inventory is prohibited.`
      );
    }

    // Current WAC snapshot
    const currentWAC = await costingService.getMaterialWAC(conn, item_type, item_id);

    // 1. Deduct source
    await conn.query(
      'UPDATE inventory SET current_stock = current_stock - ?, available_stock = available_stock - ?, last_updated = CURRENT_TIMESTAMP WHERE id = ?',
      [qty, qty, lockedSource.id]
    );

    // 2. Credit destination
    await conn.query(
      'UPDATE inventory SET current_stock = current_stock + ?, available_stock = available_stock + ?, last_updated = CURRENT_TIMESTAMP WHERE id = ?',
      [qty, qty, lockedDest.id]
    );

    // 3. Ledger record (Cost neutral: total_cost = 0)
    const txnNumber = generateTxnNumber('TRF');
    await conn.query(
      `INSERT INTO inventory_transactions (
        transaction_number, transaction_type, item_type, item_id, quantity, unit,
        reference_type, reference_id, location_from, location_to, reason, user_id,
        unit_cost, total_cost
      ) VALUES (?, 'TRANSFER', ?, ?, ?, ?, 'TRANSFER', ?, ?, ?, ?, ?, ?, 0.0000)`,
      [txnNumber, item_type, item_id, qty, unit, reference_id ? String(reference_id) : txnNumber, from_location, to_location, reason || 'Inter-bay Transfer', userId, currentWAC]
    );

    const { totalStock, lowStockAlert } = await syncItemCurrentStock(conn, item_type, item_id);

    return {
      txnNumber,
      quantity: qty,
      from_location,
      to_location,
      totalStock,
      lowStockAlert,
      unit_cost: currentWAC,
      total_cost: 0
    };
  },

  /**
   * WASTAGE / SCRAP
   */
  async applyWastage(conn, params) {
    let {
      item_type,
      item_id,
      quantity,
      unit = 'kg',
      location = 'Main Warehouse',
      reference_id,
      reason,
      userId
    } = params;

    const qty = parseFloat(quantity);
    if (!qty || qty <= 0) {
      throw new AppError(400, 'Wastage quantity must be greater than zero.');
    }

    let row = await getOrInitInventoryRow(conn, item_type, item_id, location);
    let [locked] = await lockInventoryRowsByIds(conn, [row.id]);

    let currentStock = parseFloat(locked.current_stock || 0);
    if (currentStock < qty) {
      const [altLocs] = await conn.query(
        'SELECT id, location, current_stock, available_stock FROM inventory WHERE item_type = ? AND item_id = ? AND current_stock >= ? ORDER BY current_stock DESC LIMIT 1',
        [item_type, item_id, qty]
      );
      if (altLocs && altLocs.length > 0) {
        location = altLocs[0].location;
        row = altLocs[0];
        [locked] = await lockInventoryRowsByIds(conn, [row.id]);
        currentStock = parseFloat(locked.current_stock || 0);
      }
    }

    if (currentStock < qty) {
      throw new AppError(
        400,
        `Cannot write off wastage exceeding current stock at ${location}. Available: ${currentStock}, Requested: ${qty}.`
      );
    }

    // Cost capture: current WAC at time of wastage
    const currentWAC = await costingService.getMaterialWAC(conn, item_type, item_id);
    const writeOffValue = Number((qty * currentWAC).toFixed(4));
    const txnTotalCost = -writeOffValue;

    // 1. Deduct from inventory
    await conn.query(
      'UPDATE inventory SET current_stock = current_stock - ?, available_stock = available_stock - ?, last_updated = CURRENT_TIMESTAMP WHERE id = ?',
      [qty, qty, locked.id]
    );

    // 2. Update wastage record if reference_id matches
    if (reference_id) {
      const isNum = typeof reference_id === 'number' || /^\d+$/.test(String(reference_id));
      if (isNum) {
        await conn.query(
          'UPDATE wastage SET unit_cost = ?, write_off_value = ? WHERE id = ?',
          [currentWAC, writeOffValue, reference_id]
        );
      } else {
        await conn.query(
          'UPDATE wastage SET unit_cost = ?, write_off_value = ? WHERE wastage_number = ?',
          [currentWAC, writeOffValue, reference_id]
        );
      }
    }

    // 3. Ledger record
    const txnNumber = generateTxnNumber('WST');
    await conn.query(
      `INSERT INTO inventory_transactions (
        transaction_number, transaction_type, item_type, item_id, quantity, unit,
        reference_type, reference_id, location_from, location_to, reason, user_id,
        unit_cost, total_cost
      ) VALUES (?, 'WASTAGE', ?, ?, ?, ?, 'WASTAGE', ?, ?, 'SCRAP_BAY', ?, ?, ?, ?)`,
      [txnNumber, item_type, item_id, qty, unit, reference_id ? String(reference_id) : txnNumber, location, reason || 'Defect / Expiry / Spillage', userId, currentWAC, txnTotalCost]
    );

    const { totalStock, lowStockAlert } = await syncItemCurrentStock(conn, item_type, item_id);

    return {
      txnNumber,
      quantity: qty,
      totalStock,
      lowStockAlert,
      unit_cost: currentWAC,
      write_off_value: writeOffValue
    };
  },

  /**
   * RETURNS (To Supplier / From Production / Customer Return)
   */
  async applyReturn(conn, params) {
    const {
      return_type = 'FROM_PRODUCTION',
      item_type,
      item_id,
      quantity,
      unit = 'kg',
      location = 'Main Warehouse',
      reference_id,
      reason,
      lot_number,
      userId
    } = params;

    const qty = parseFloat(quantity);
    if (!qty || qty <= 0) {
      throw new AppError(400, 'Return quantity must be greater than zero.');
    }

    const isAddingStock = return_type !== 'TO_SUPPLIER';
    const delta = isAddingStock ? qty : -qty;

    const row = await getOrInitInventoryRow(conn, item_type, item_id, location);
    const [locked] = await lockInventoryRowsByIds(conn, [row.id]);

    if (!isAddingStock) {
      const currentStock = parseFloat(locked.current_stock || 0);
      if (currentStock < qty) {
        throw new AppError(
          400,
          `Insufficient stock for supplier return. Available at ${location}: ${currentStock}, Requested: ${qty}.`
        );
      }
    }

    // Costing:
    // FROM_PRODUCTION: use original lot cost if available, else current WAC
    // TO_SUPPLIER: current WAC, negative impact
    // CUSTOMER_RETURN: current FG WAC, positive impact
    const currentWAC = await costingService.getMaterialWAC(conn, item_type, item_id);
    let returnUnitCost = currentWAC;

    if (return_type === 'FROM_PRODUCTION' && lot_number) {
      const lotCost = await costingService.getLotCost(conn, lot_number);
      if (lotCost > 0) {
        returnUnitCost = lotCost;
      }
    }

    const itemTotalCost = Number((qty * returnUnitCost).toFixed(4));
    const costImpact = isAddingStock ? itemTotalCost : -itemTotalCost;

    // Recalculate WAC if unused materials returned from production at known lot cost
    if (return_type === 'FROM_PRODUCTION' && returnUnitCost > 0) {
      const [sumRes] = await conn.query(
        'SELECT COALESCE(SUM(current_stock), 0) as total_stock FROM inventory WHERE item_type = ? AND item_id = ?',
        [item_type, item_id]
      );
      const existingStock = sumRes && sumRes.length > 0 ? parseFloat(sumRes[0].total_stock) : 0;
      const newWac = costingService.calculateNewWAC(existingStock, currentWAC, qty, returnUnitCost);
      const { table } = getItemMeta(item_type);
      await conn.query(`UPDATE ${table} SET unit_cost = ? WHERE id = ?`, [newWac, item_id]);
    }

    // 1. Update inventory
    await conn.query(
      'UPDATE inventory SET current_stock = current_stock + ?, available_stock = available_stock + ?, last_updated = CURRENT_TIMESTAMP WHERE id = ?',
      [delta, delta, locked.id]
    );

    // 2. If lot_number provided for return from production, replenish lot
    if (return_type === 'FROM_PRODUCTION' && lot_number) {
      await conn.query(
        'UPDATE material_lots SET remaining_quantity = remaining_quantity + ? WHERE lot_number = ?',
        [qty, lot_number]
      );
    }

    // 3. Update returns record if reference_id provided
    if (reference_id) {
      const isNum = typeof reference_id === 'number' || /^\d+$/.test(String(reference_id));
      if (isNum) {
        await conn.query(
          'UPDATE returns SET unit_cost = ?, cost_impact = ? WHERE id = ?',
          [returnUnitCost, costImpact, reference_id]
        );
      } else {
        await conn.query(
          'UPDATE returns SET unit_cost = ?, cost_impact = ? WHERE return_number = ?',
          [returnUnitCost, costImpact, reference_id]
        );
      }
    }

    // 4. Ledger record
    const txnNumber = generateTxnNumber('RET');
    await conn.query(
      `INSERT INTO inventory_transactions (
        transaction_number, transaction_type, item_type, item_id, quantity, unit,
        reference_type, reference_id, location_from, location_to, reason, user_id,
        unit_cost, total_cost
      ) VALUES (?, 'RETURN', ?, ?, ?, ?, 'RETURN', ?, ?, ?, ?, ?, ?, ?)`,
      [txnNumber, item_type, item_id, qty, unit, reference_id ? String(reference_id) : txnNumber, isAddingStock ? 'Production / Customer' : location, isAddingStock ? location : 'Supplier', reason || 'Material Return', userId, returnUnitCost, costImpact]
    );

    const { totalStock, lowStockAlert } = await syncItemCurrentStock(conn, item_type, item_id);

    return {
      txnNumber,
      quantity: qty,
      delta,
      totalStock,
      lowStockAlert,
      unit_cost: returnUnitCost,
      cost_impact: costImpact
    };
  },

  /**
   * PRODUCTION BATCH MATERIAL CONSUMPTION (FEFO Hardened + Lot Cost Capture)
   * Deducts raw/packaging material with row-level locks on inventory and candidate lots.
   */
  async applyBatchConsumption(conn, params) {
    const {
      batchId,
      batchNumber,
      material_type,
      material_id,
      quantity,
      unit = 'kg',
      location = 'Main Warehouse',
      lot_number,
      userId
    } = params;

    const usedQty = parseFloat(quantity);
    if (!usedQty || usedQty <= 0) {
      throw new AppError(400, 'Consumed quantity must be greater than zero.');
    }

    // 1. Lock warehouse inventory row
    const row = await getOrInitInventoryRow(conn, material_type, material_id, location);
    const [lockedInv] = await lockInventoryRowsByIds(conn, [row.id]);

    const availableInv = parseFloat(lockedInv.available_stock || 0);
    if (availableInv < usedQty) {
      throw new AppError(
        400,
        `Insufficient material in ${location}. Available: ${availableInv}, Required: ${usedQty}. Negative stock is prohibited.`
      );
    }

    // 2. FEFO Lot Selection & Allocation under row locks
    let remainingToConsume = usedQty;
    const lotDeductions = [];

    // Fallback material WAC in case lot has 0 unit_cost
    const masterWAC = await costingService.getMaterialWAC(conn, material_type, material_id);

    if (lot_number) {
      // Chemist explicitly selected a specific lot
      const [lots] = await conn.query(
        'SELECT id, lot_number, remaining_quantity, expiry_date, status, unit_cost FROM material_lots WHERE lot_number = ? FOR UPDATE',
        [lot_number]
      );
      if (!lots || lots.length === 0) {
        throw new AppError(404, `Material lot '${lot_number}' not found.`);
      }
      const lot = lots[0];
      if (lot.status !== 'ACTIVE') {
        throw new AppError(400, `Material lot '${lot_number}' is not active (status: ${lot.status}).`);
      }
      if (lot.expiry_date && new Date(lot.expiry_date) < new Date(new Date().toISOString().slice(0, 10))) {
        throw new AppError(400, `Material lot '${lot_number}' has expired on ${lot.expiry_date}. Consumption of expired lots is prohibited.`);
      }
      const lotAvail = parseFloat(lot.remaining_quantity);
      if (lotAvail < usedQty) {
        throw new AppError(400, `Lot '${lot_number}' has only ${lotAvail} remaining, but ${usedQty} is required.`);
      }
      const costPerUnit = Number(lot.unit_cost) > 0 ? Number(lot.unit_cost) : masterWAC;
      const totalItemCost = Number((usedQty * costPerUnit).toFixed(4));
      lotDeductions.push({
        lotId: lot.id,
        lotNumber: lot.lot_number,
        qty: usedQty,
        unit_cost: costPerUnit,
        total_cost: totalItemCost
      });
    } else {
      // Automatic FEFO Prioritization:
      const [fefoCandidates] = await conn.query(
        `SELECT id, lot_number, remaining_quantity, expiry_date, received_date, unit_cost
         FROM material_lots
         WHERE material_type = ?
           AND material_id = ?
           AND status = 'ACTIVE'
           AND remaining_quantity > 0
           AND (expiry_date IS NULL OR expiry_date >= CURRENT_DATE)
         ORDER BY 
           CASE WHEN expiry_date IS NULL THEN 1 ELSE 0 END,
           expiry_date ASC,
           received_date ASC`,
        [material_type, material_id]
      );

      if (!fefoCandidates || fefoCandidates.length === 0) {
        throw new AppError(400, `No active unexpired material lots found for item ID ${material_id}.`);
      }

      // Lock candidate lot rows in deterministic id ASC order
      const candidateIds = fefoCandidates.map(c => c.id).sort((a, b) => a - b);
      const [lockedLots] = await conn.query(
        `SELECT id, lot_number, remaining_quantity, expiry_date, received_date, unit_cost
         FROM material_lots
         WHERE id IN (${candidateIds.map(() => '?').join(',')})
         ORDER BY id ASC FOR UPDATE`,
        candidateIds
      );

      // Re-order locked lots by FEFO ordering
      const lockedLotsMap = new Map(lockedLots.map(l => [l.id, l]));
      const orderedLots = fefoCandidates
        .map(c => lockedLotsMap.get(c.id))
        .filter(Boolean);

      for (const lot of orderedLots) {
        if (remainingToConsume <= 0) break;
        const lotAvail = parseFloat(lot.remaining_quantity);
        if (lotAvail <= 0) continue;
        const take = Math.min(lotAvail, remainingToConsume);
        const costPerUnit = Number(lot.unit_cost) > 0 ? Number(lot.unit_cost) : masterWAC;
        const totalItemCost = Number((take * costPerUnit).toFixed(4));
        lotDeductions.push({
          lotId: lot.id,
          lotNumber: lot.lot_number,
          qty: take,
          unit_cost: costPerUnit,
          total_cost: totalItemCost
        });
        remainingToConsume -= take;
      }

      if (remainingToConsume > 0) {
        throw new AppError(
          400,
          `Insufficient unexpired active lots under FEFO rules. Allocated: ${usedQty - remainingToConsume}, Required: ${usedQty}.`
        );
      }
    }

    // 3. Deduct from inventory
    await conn.query(
      'UPDATE inventory SET current_stock = current_stock - ?, available_stock = available_stock - ?, last_updated = CURRENT_TIMESTAMP WHERE id = ?',
      [usedQty, usedQty, lockedInv.id]
    );

    // 4. Deduct lot quantities, create traceability links and consumption records with unit_cost and total_cost
    let totalConsumptionCost = 0;
    for (const d of lotDeductions) {
      await conn.query(
        'UPDATE material_lots SET remaining_quantity = remaining_quantity - ? WHERE id = ?',
        [d.qty, d.lotId]
      );

      await conn.query(
        'INSERT INTO traceability_links (batch_id, material_lot_id, quantity_used) VALUES (?, ?, ?)',
        [batchId, d.lotId, d.qty]
      );

      await conn.query(
        `INSERT INTO production_material_consumption (
          batch_id, material_type, material_id, planned_qty, actual_qty, lot_number, unit,
          unit_cost, total_cost
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [batchId, material_type, material_id, d.qty, d.qty, d.lotNumber, unit, d.unit_cost, d.total_cost]
      );

      totalConsumptionCost += d.total_cost;
    }

    totalConsumptionCost = Number(totalConsumptionCost.toFixed(4));
    const avgConsumptionUnitCost = usedQty > 0 ? Number((totalConsumptionCost / usedQty).toFixed(4)) : 0;

    // 5. Transaction ledger
    const txnNumber = generateTxnNumber('CON');
    await conn.query(
      `INSERT INTO inventory_transactions (
        transaction_number, transaction_type, item_type, item_id, quantity, unit,
        reference_type, reference_id, location_from, location_to, reason, user_id,
        unit_cost, total_cost
      ) VALUES (?, 'PRODUCTION_CONSUMPTION', ?, ?, ?, ?, 'BATCH', ?, ?, 'BATCH_MIXING', ?, ?, ?, ?)`,
      [txnNumber, material_type, material_id, usedQty, unit, batchNumber, location, `Batch FEFO consumption for ${batchNumber}`, userId, avgConsumptionUnitCost, -totalConsumptionCost]
    );

    // 6. Automatically recalculate batch material and total costs in production_batches
    await costingService.recalculateBatchCost(conn, batchId);

    // 7. Synchronize catalog total stock
    const { totalStock, lowStockAlert } = await syncItemCurrentStock(conn, material_type, material_id);

    return {
      txnNumber,
      quantity: usedQty,
      deductions: lotDeductions,
      totalStock,
      lowStockAlert,
      unit_cost: avgConsumptionUnitCost,
      total_cost: totalConsumptionCost
    };
  }
};

module.exports = inventoryMovementService;
