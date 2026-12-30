const { query, executeTransaction } = require('../config/db');
const { logAudit } = require('./audit.service');
const { syncItemCurrentStock } = require('./inventory.service');
const { AppError } = require('../utils/AppError');
const costingService = require('./costing.service');

async function getSuppliers() {
  return await query('SELECT * FROM suppliers ORDER BY name ASC');
}

async function getSupplierById(id) {
  const suppliers = await query('SELECT * FROM suppliers WHERE id = ?', [id]);
  if (!suppliers || suppliers.length === 0) return null;
  const supplier = suppliers[0];

  const pos = await query('SELECT * FROM purchase_orders WHERE supplier_id = ? ORDER BY order_date DESC LIMIT 10', [id]);
  const lots = await query('SELECT * FROM material_lots WHERE supplier_id = ? ORDER BY received_date DESC LIMIT 10', [id]);

  return {
    ...supplier,
    purchase_orders: pos,
    material_lots: lots
  };
}

async function createSupplier(payload, userId, ipAddress) {
  const { name, contact_person, email, phone, address, categories_supplied } = payload;
  if (!name || !name.trim()) throw new Error('Supplier name is required.');

  const result = await executeTransaction(async (conn) => {
    const [res] = await conn.query(
      `INSERT INTO suppliers (name, contact_person, email, phone, address, categories_supplied, status, rating)
       VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE', 5.0)`,
      [name.trim(), contact_person || null, email || null, phone || null, address || null, categories_supplied || null]
    );

    const newId = res.insertId;

    await logAudit(conn, {
      userId,
      action: 'CREATE_SUPPLIER',
      entityType: 'SUPPLIER',
      entityId: newId,
      newValue: { name, contact_person, email },
      ipAddress
    });

    return newId;
  });

  return getSupplierById(result);
}

/**
 * Get all purchase orders with supplier and approval/rejection details
 */
async function getPurchaseOrders(params = {}) {
  const { status, supplier_id } = params;
  let sql = `
    SELECT po.*, s.name as supplier_name, 
           uc.name as created_by_name,
           ua.name as approved_by_name,
           ur.name as rejected_by_name,
           (SELECT COUNT(*) FROM purchase_order_items poi WHERE poi.po_id = po.id) as item_count
    FROM purchase_orders po
    JOIN suppliers s ON po.supplier_id = s.id
    LEFT JOIN users uc ON po.created_by = uc.id
    LEFT JOIN users ua ON po.approved_by = ua.id
    LEFT JOIN users ur ON po.rejected_by = ur.id
    WHERE 1=1
  `;
  const sqlParams = [];

  if (status) {
    sql += ' AND po.status = ?';
    sqlParams.push(status);
  }

  if (supplier_id) {
    sql += ' AND po.supplier_id = ?';
    sqlParams.push(supplier_id);
  }

  sql += ' ORDER BY po.created_at DESC';
  return await query(sql, sqlParams);
}

/**
 * Get single PO by ID with full item details
 */
async function getPurchaseOrderById(id) {
  const [rows] = await query(
    `SELECT po.*, s.name as supplier_name,
            uc.name as created_by_name,
            ua.name as approved_by_name,
            ur.name as rejected_by_name
     FROM purchase_orders po
     JOIN suppliers s ON po.supplier_id = s.id
     LEFT JOIN users uc ON po.created_by = uc.id
     LEFT JOIN users ua ON po.approved_by = ua.id
     LEFT JOIN users ur ON po.rejected_by = ur.id
     WHERE po.id = ?`,
    [id]
  );
  if (!rows) return null;
  const po = rows;

  const items = await query(
    `SELECT poi.*,
       CASE 
         WHEN poi.item_type = 'RAW_MATERIAL' THEN rm.name
         WHEN poi.item_type = 'PACKAGING' THEN pm.name
         ELSE 'Item'
       END as item_name,
       CASE 
         WHEN poi.item_type = 'RAW_MATERIAL' THEN rm.material_code
         WHEN poi.item_type = 'PACKAGING' THEN pm.material_code
         ELSE 'CODE'
       END as item_code,
       CASE 
         WHEN poi.item_type = 'RAW_MATERIAL' THEN rm.unit
         WHEN poi.item_type = 'PACKAGING' THEN pm.unit
         ELSE 'pcs'
       END as unit
     FROM purchase_order_items poi
     LEFT JOIN raw_materials rm ON poi.item_type = 'RAW_MATERIAL' AND poi.item_id = rm.id
     LEFT JOIN packaging_materials pm ON poi.item_type = 'PACKAGING' AND poi.item_id = pm.id
     WHERE poi.po_id = ?`,
    [id]
  );

  po.items = items;
  return po;
}

/**
 * Create Purchase Order (Store Manager, Admin)
 * Starts in DRAFT or PENDING_APPROVAL
 */
async function createPurchaseOrder(payload, userId, ipAddress) {
  const { supplier_id, order_date, expected_date, notes, items = [], status = 'PENDING_APPROVAL' } = payload;
  if (!supplier_id) throw new Error('Supplier is required.');
  if (!items || items.length === 0) throw new Error('At least one item is required in the Purchase Order.');

  const poNumber = payload.po_number || `PO-${Date.now().toString().slice(-6)}`;

  return await executeTransaction(async (conn) => {
    let totalAmount = 0;
    for (const it of items) {
      totalAmount += (parseFloat(it.quantity) || 0) * (parseFloat(it.unit_price) || 0);
    }

    const [res] = await conn.query(
      `INSERT INTO purchase_orders (po_number, supplier_id, order_date, expected_date, status, total_amount, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [poNumber, supplier_id, order_date || new Date().toISOString().slice(0, 10), expected_date || null, status, totalAmount, notes || null, userId]
    );

    const poId = res.insertId;

    for (const it of items) {
      await conn.query(
        `INSERT INTO purchase_order_items (po_id, item_type, item_id, quantity, unit_price, received_quantity)
         VALUES (?, ?, ?, ?, ?, 0.000)`,
        [poId, it.item_type || 'RAW_MATERIAL', it.item_id, parseFloat(it.quantity) || 0, parseFloat(it.unit_price) || 0]
      );
    }

    await logAudit(conn, {
      userId,
      action: 'CREATE_PURCHASE_ORDER',
      entityType: 'PURCHASE_ORDER',
      entityId: poId,
      newValue: { poNumber, supplier_id, totalAmount, status, itemCount: items.length },
      ipAddress
    });

    return poId;
  });
}

/**
 * Submit Draft PO for approval (Store Manager, Admin)
 */
async function submitPurchaseOrder(id, userId, ipAddress) {
  const po = await getPurchaseOrderById(id);
  if (!po) throw new Error(`PO #${id} not found.`);
  if (po.status !== 'DRAFT') throw new Error(`PO #${po.po_number} is already in ${po.status} status.`);

  return await executeTransaction(async (conn) => {
    await conn.query("UPDATE purchase_orders SET status = 'PENDING_APPROVAL' WHERE id = ?", [id]);

    await logAudit(conn, {
      userId,
      action: 'SUBMIT_PURCHASE_ORDER',
      entityType: 'PURCHASE_ORDER',
      entityId: id,
      oldValue: { status: po.status },
      newValue: { status: 'PENDING_APPROVAL' },
      ipAddress
    });

    return true;
  });
}

/**
 * Approve Purchase Order (Founder, Admin)
 */
async function approvePurchaseOrder(id, userId, ipAddress) {
  const po = await getPurchaseOrderById(id);
  if (!po) {
    const err = new Error(`PO #${id} not found.`);
    err.statusCode = 404;
    throw err;
  }
  if (po.status !== 'PENDING_APPROVAL' && po.status !== 'DRAFT') {
    const err = new Error(`PO #${po.po_number} cannot be approved from status '${po.status}'.`);
    err.statusCode = 400;
    throw err;
  }

  return await executeTransaction(async (conn) => {
    await conn.query(
      `UPDATE purchase_orders 
       SET status = 'APPROVED', approved_by = ?, approved_at = NOW(), rejected_by = NULL, rejected_at = NULL, rejection_reason = NULL 
       WHERE id = ?`,
      [userId, id]
    );

    await logAudit(conn, {
      userId,
      action: 'APPROVE_PURCHASE_ORDER',
      entityType: 'PURCHASE_ORDER',
      entityId: id,
      oldValue: { status: po.status },
      newValue: { status: 'APPROVED', approved_by: userId },
      ipAddress
    });

    return true;
  });
}

/**
 * Reject Purchase Order (Founder, Admin)
 */
async function rejectPurchaseOrder(id, rejection_reason, userId, ipAddress) {
  const po = await getPurchaseOrderById(id);
  if (!po) {
    const err = new Error(`PO #${id} not found.`);
    err.statusCode = 404;
    throw err;
  }
  if (!rejection_reason || !rejection_reason.trim()) {
    const err = new Error('Rejection reason is required.');
    err.statusCode = 400;
    throw err;
  }

  return await executeTransaction(async (conn) => {
    await conn.query(
      `UPDATE purchase_orders 
       SET status = 'REJECTED', rejected_by = ?, rejected_at = NOW(), rejection_reason = ? 
       WHERE id = ?`,
      [userId, rejection_reason.trim(), id]
    );

    await logAudit(conn, {
      userId,
      action: 'REJECT_PURCHASE_ORDER',
      entityType: 'PURCHASE_ORDER',
      entityId: id,
      oldValue: { status: po.status },
      newValue: { status: 'REJECTED', rejected_by: userId, reason: rejection_reason.trim() },
      ipAddress
    });

    return true;
  });
}

/**
 * Mark Approved Purchase Order as ORDERED (Store Manager, Admin)
 * Validates status is APPROVED; rejects transitions from DRAFT, PENDING_APPROVAL, REJECTED, RECEIVED.
 */
async function orderPurchaseOrder(id, userId, ipAddress) {
  const po = await getPurchaseOrderById(id);
  if (!po) {
    throw new AppError(404, `PO #${id} not found.`);
  }
  if (po.status !== 'APPROVED') {
    throw new AppError(400, `PO #${po.po_number} cannot be marked as ORDERED from status '${po.status}'. PO must be in 'APPROVED' status.`);
  }

  return await executeTransaction(async (conn) => {
    await conn.query("UPDATE purchase_orders SET status = 'ORDERED' WHERE id = ?", [id]);

    await logAudit(conn, {
      userId,
      action: 'ORDER_PURCHASE_ORDER',
      entityType: 'PURCHASE_ORDER',
      entityId: id,
      oldValue: { status: po.status },
      newValue: { status: 'ORDERED' },
      ipAddress
    });

    return {
      id: po.id,
      po_number: po.po_number,
      status: 'ORDERED',
      ordered_at: new Date().toISOString()
    };
  });
}

/**
 * Inward / Receive Purchase Order (Store Manager, Admin)
 * Transactional:
 * 1. Creates stock_in record
 * 2. Creates/updates material_lots WITH expiry_date
 * 3. Updates inventory position
 * 4. Logs inventory_transaction (STOCK_IN)
 * 5. Updates PO items received quantity
 * 6. Updates PO status to PARTIALLY_RECEIVED or RECEIVED
 * 7. Records audit log
 */
async function inwardPurchaseOrder(id, payload, userId, ipAddress) {
  const po = await getPurchaseOrderById(id);
  if (!po) {
    throw new AppError(404, `PO #${id} not found.`);
  }

  if (po.status !== 'APPROVED' && po.status !== 'ORDERED' && po.status !== 'PARTIALLY_RECEIVED') {
    throw new AppError(400, `Cannot inward items for PO in '${po.status}' status. PO must be APPROVED or ORDERED.`);
  }

  const itemsList = payload.items || payload.received_items || [];
  const { received_date = new Date().toISOString().slice(0, 10), location = 'Main Warehouse' } = payload;
  if (!itemsList || itemsList.length === 0) {
    throw new AppError(400, 'At least one item with quantity must be provided for inwarding.');
  }

  return await executeTransaction(async (conn) => {
    const [poLocked] = await conn.query('SELECT * FROM purchase_orders WHERE id = ? FOR UPDATE', [id]);
    if (!poLocked || poLocked.length === 0) {
      throw new AppError(404, `PO #${id} not found.`);
    }
    const currentPo = poLocked[0];
    if (currentPo.status !== 'APPROVED' && currentPo.status !== 'ORDERED' && currentPo.status !== 'PARTIALLY_RECEIVED') {
      throw new AppError(400, `Cannot inward items for PO in '${currentPo.status}' status. PO must be APPROVED or ORDERED.`);
    }

    for (const it of itemsList) {
      const { po_item_id, item_type, item_id, lot_number, expiry_date, unit = 'kg' } = it;
      const inwardQty = parseFloat(it.quantity || it.quantity_received);
      if (!inwardQty || inwardQty <= 0) continue;

      const generatedLot = lot_number ? lot_number.trim().toUpperCase() : `LOT-${item_type.slice(0,3)}-${Date.now().toString().slice(-6)}`;
      const refNumber = `SIN-PO-${Date.now().toString().slice(-6)}`;
      const txnNumber = `TXN-IN-${Date.now().toString().slice(-6)}`;

      // Fetch unit_price from purchase_order_items for this item
      let poItemUnitPrice = 0;
      if (po_item_id) {
        const [poiRows] = await conn.query('SELECT unit_price FROM purchase_order_items WHERE id = ?', [po_item_id]);
        if (poiRows && poiRows.length > 0) poItemUnitPrice = Number(poiRows[0].unit_price) || 0;
      } else {
        const [poiRows] = await conn.query('SELECT unit_price FROM purchase_order_items WHERE po_id = ? AND item_type = ? AND item_id = ? LIMIT 1', [id, item_type, item_id]);
        if (poiRows && poiRows.length > 0) poItemUnitPrice = Number(poiRows[0].unit_price) || 0;
      }

      // Read current WAC and total stock for WAC recalculation
      const currentWAC = await costingService.getMaterialWAC(conn, item_type, item_id);
      const [sumRes] = await conn.query(
        'SELECT COALESCE(SUM(current_stock), 0) as total_stock FROM inventory WHERE item_type = ? AND item_id = ?',
        [item_type, item_id]
      );
      const existingStock = sumRes && sumRes.length > 0 ? parseFloat(sumRes[0].total_stock) : 0;
      const effectiveLotCost = poItemUnitPrice > 0 ? poItemUnitPrice : currentWAC;

      // 1. Record stock_in with unit_price
      await conn.query(
        `INSERT INTO stock_in (reference_no, po_id, supplier_id, item_type, item_id, quantity, unit, lot_number, location, received_date, notes, created_by, unit_price)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [refNumber, id, po.supplier_id, item_type, item_id, inwardQty, unit, generatedLot, location, received_date, `PO #${po.po_number} Receipt`, userId, poItemUnitPrice]
      );

      // 2. Insert or update material_lots with EXPIRY_DATE and unit_cost
      const [existingLot] = await conn.query('SELECT id FROM material_lots WHERE lot_number = ?', [generatedLot]);
      if (existingLot && existingLot.length > 0) {
        await conn.query(
          'UPDATE material_lots SET remaining_quantity = remaining_quantity + ?, expiry_date = COALESCE(?, expiry_date), unit_cost = ? WHERE id = ?',
          [inwardQty, expiry_date || null, effectiveLotCost, existingLot[0].id]
        );
      } else {
        await conn.query(
          `INSERT INTO material_lots (lot_number, material_type, material_id, supplier_id, received_date, expiry_date, initial_quantity, remaining_quantity, status, unit_cost)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?)`,
          [generatedLot, item_type, item_id, po.supplier_id, received_date, expiry_date || null, inwardQty, inwardQty, effectiveLotCost]
        );
      }

      // 3. Update inventory position
      const [invRows] = await conn.query(
        'SELECT id FROM inventory WHERE item_type = ? AND item_id = ? AND location = ?',
        [item_type, item_id, location]
      );
      if (invRows && invRows.length > 0) {
        await conn.query(
          'UPDATE inventory SET current_stock = current_stock + ?, available_stock = available_stock + ?, last_updated = CURRENT_TIMESTAMP WHERE id = ?',
          [inwardQty, inwardQty, invRows[0].id]
        );
      } else {
        await conn.query(
          'INSERT INTO inventory (item_type, item_id, current_stock, reserved_stock, available_stock, location) VALUES (?, ?, ?, 0, ?, ?)',
          [item_type, item_id, inwardQty, inwardQty, location]
        );
      }

      // 4. Record immutable inventory transaction with unit_cost and total_cost
      const txnTotalCost = Number((inwardQty * effectiveLotCost).toFixed(4));
      await conn.query(
        `INSERT INTO inventory_transactions (
          transaction_number, transaction_type, item_type, item_id, quantity, unit,
          reference_type, reference_id, location_from, location_to, reason, user_id,
          unit_cost, total_cost
        ) VALUES (?, 'STOCK_IN', ?, ?, ?, ?, 'PURCHASE_ORDER', ?, ?, ?, ?, ?, ?, ?)`,
        [txnNumber, item_type, item_id, inwardQty, unit, po.po_number, po.supplier_name, location, `PO Inward: ${po.po_number} Lot ${generatedLot}`, userId, effectiveLotCost, txnTotalCost]
      );

      // 5. Update PO Item received_quantity
      if (po_item_id) {
        await conn.query(
          'UPDATE purchase_order_items SET received_quantity = received_quantity + ? WHERE id = ?',
          [inwardQty, po_item_id]
        );
      } else {
        await conn.query(
          'UPDATE purchase_order_items SET received_quantity = received_quantity + ? WHERE po_id = ? AND item_type = ? AND item_id = ? LIMIT 1',
          [inwardQty, id, item_type, item_id]
        );
      }

      // 6. Recalculate WAC and synchronize stock on material entity
      if (poItemUnitPrice > 0 || (poItemUnitPrice === 0 && existingStock <= 0)) {
        const newWac = costingService.calculateNewWAC(existingStock, currentWAC, inwardQty, poItemUnitPrice);
        const table = item_type === 'RAW_MATERIAL' ? 'raw_materials' : (item_type === 'PACKAGING' ? 'packaging_materials' : 'finished_goods');
        await conn.query(`UPDATE ${table} SET unit_cost = ? WHERE id = ?`, [newWac, item_id]);

        if (newWac !== currentWAC) {
          await logAudit(conn, {
            userId,
            action: 'COSTING_WAC_UPDATE',
            entityType: table,
            entityId: item_id,
            oldValue: { unit_cost: currentWAC, stock: existingStock },
            newValue: { unit_cost: newWac, incoming_price: poItemUnitPrice, quantity: inwardQty, stock: existingStock + inwardQty },
            ipAddress
          });
        }
      }

      await syncItemCurrentStock(conn, item_type, item_id);
    }

    // 7. Check overall PO received status
    const [poItems] = await conn.query(
      'SELECT SUM(quantity) as total_ordered, SUM(received_quantity) as total_received FROM purchase_order_items WHERE po_id = ?',
      [id]
    );
    const totalOrdered = parseFloat(poItems[0].total_ordered || 0);
    const totalReceived = parseFloat(poItems[0].total_received || 0);

    const newStatus = totalReceived >= totalOrdered ? 'RECEIVED' : 'PARTIALLY_RECEIVED';
    await conn.query('UPDATE purchase_orders SET status = ? WHERE id = ?', [newStatus, id]);

    // 8. Audit log
    await logAudit(conn, {
      userId,
      action: 'INWARD_PURCHASE_ORDER',
      entityType: 'PURCHASE_ORDER',
      entityId: id,
      newValue: { poNumber: po.po_number, itemsInwarded: itemsList.length, status: newStatus },
      ipAddress
    });

    return { success: true, poId: id, status: newStatus };
  });
}

module.exports = {
  getSuppliers,
  getSupplierById,
  createSupplier,
  getPurchaseOrders,
  getPurchaseOrderById,
  createPurchaseOrder,
  submitPurchaseOrder,
  approvePurchaseOrder,
  rejectPurchaseOrder,
  orderPurchaseOrder,
  inwardPurchaseOrder
};
