const { query, executeTransaction } = require('../config/db');
const { logAudit } = require('./audit.service');
const { AppError } = require('../utils/AppError');

/**
 * Get list of dispatch orders with customer, destination, status, and items
 */
async function getDispatchOrders(params = {}) {
  const { status, search } = params;
  let sql = `
    SELECT d.*,
           ur.name as requested_by_name,
           ua.name as approved_by_name,
           ud.name as dispatched_by_name,
           (SELECT COUNT(*) FROM dispatch_order_items doi WHERE doi.dispatch_order_id = d.id) as item_count,
           (SELECT COALESCE(SUM(quantity), 0) FROM dispatch_order_items doi WHERE doi.dispatch_order_id = d.id) as total_units
    FROM dispatch_orders d
    LEFT JOIN users ur ON d.requested_by = ur.id
    LEFT JOIN users ua ON d.approved_by = ua.id
    LEFT JOIN users ud ON d.dispatched_by = ud.id
    WHERE 1=1
  `;
  const sqlParams = [];

  if (status) {
    sql += ' AND d.status = ?';
    sqlParams.push(status);
  }

  if (search) {
    sql += ' AND (d.dispatch_number LIKE ? OR d.customer LIKE ? OR d.destination LIKE ?)';
    const term = `%${search.trim()}%`;
    sqlParams.push(term, term, term);
  }

  sql += ' ORDER BY d.created_at DESC';
  return await query(sql, sqlParams);
}

/**
 * Get detailed dispatch order by ID
 */
async function getDispatchOrderById(id) {
  const [rows] = await query(
    `SELECT d.*,
            ur.name as requested_by_name,
            ua.name as approved_by_name,
            ud.name as dispatched_by_name
     FROM dispatch_orders d
     LEFT JOIN users ur ON d.requested_by = ur.id
     LEFT JOIN users ua ON d.approved_by = ua.id
     LEFT JOIN users ud ON d.dispatched_by = ud.id
     WHERE d.id = ?`,
    [id]
  );
  if (!rows) return null;
  const dispatch = rows;

  const items = await query(
    `SELECT doi.*, p.product_name, p.category, fg.sku, pb.batch_number
     FROM dispatch_order_items doi
     JOIN products p ON doi.product_id = p.id
     LEFT JOIN finished_goods fg ON fg.product_id = p.id
     LEFT JOIN production_batches pb ON doi.batch_id = pb.id
     WHERE doi.dispatch_order_id = ?`,
    [id]
  );

  dispatch.items = items;
  dispatch.total_cogs = Number(items.reduce((sum, item) => sum + (parseFloat(item.cogs_total) || 0), 0).toFixed(4));
  return dispatch;
}

/**
 * Create a new Dispatch Order (Store Manager, Admin)
 */
async function createDispatchOrder(payload, userId, ipAddress) {
  const customer = payload.customer || payload.customer_name;
  const destination = payload.destination || payload.shipping_address;
  const { notes, items = [], status = 'READY' } = payload;
  if (!customer || !customer.trim()) throw new Error('Customer name is required.');
  if (!destination || !destination.trim()) throw new Error('Destination is required.');
  if (!items || items.length === 0) throw new Error('At least one item is required in the dispatch order.');

  const dispatchNumber = payload.dispatch_number || `DSP-${Date.now().toString().slice(-6)}`;

  return await executeTransaction(async (conn) => {
    const [res] = await conn.query(
      `INSERT INTO dispatch_orders (dispatch_number, customer, destination, status, requested_by, notes)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [dispatchNumber, customer.trim(), destination.trim(), status, userId, notes || null]
    );

    const dispatchId = res.insertId;

    for (const it of items) {
      const prodId = it.product_id || it.finished_good_id;
      const qty = parseFloat(it.quantity || it.quantity_ordered);
      if (!qty || qty <= 0) continue;

      await conn.query(
        `INSERT INTO dispatch_order_items (dispatch_order_id, product_id, batch_id, quantity)
         VALUES (?, ?, ?, ?)`,
        [dispatchId, prodId, it.batch_id || null, qty]
      );
    }

    await logAudit(conn, {
      userId,
      action: 'CREATE_DISPATCH_ORDER',
      entityType: 'DISPATCH_ORDER',
      entityId: dispatchId,
      newValue: { dispatchNumber, customer, destination, itemsCount: items.length },
      ipAddress
    });

    return dispatchId;
  });
}

/**
 * Update Dispatch Order details (Store Manager, Admin)
 */
async function updateDispatchOrder(id, payload, userId, ipAddress) {
  const order = await getDispatchOrderById(id);
  if (!order) throw new Error(`Dispatch order #${id} not found.`);
  if (order.status === 'DISPATCHED') throw new Error('Cannot modify an already dispatched order.');

  const { customer, destination, status, notes } = payload;

  return await executeTransaction(async (conn) => {
    await conn.query(
      `UPDATE dispatch_orders 
       SET customer = COALESCE(?, customer),
           destination = COALESCE(?, destination),
           status = COALESCE(?, status),
           notes = COALESCE(?, notes)
       WHERE id = ?`,
      [customer || null, destination || null, status || null, notes || null, id]
    );

    await logAudit(conn, {
      userId,
      action: 'UPDATE_DISPATCH_ORDER',
      entityType: 'DISPATCH_ORDER',
      entityId: id,
      oldValue: { status: order.status },
      newValue: { customer, destination, status, notes },
      ipAddress
    });

    return true;
  });
}

/**
 * Execute Dispatch / Stock OUT (Store Manager, Admin)
 * Validates stock availability, deducts inventory transactionally,
 * prevents negative inventory, logs immutable STOCK_OUT transaction & audit.
 */
async function executeDispatch(id, payload, userId, ipAddress) {
  const { dispatch_date = new Date().toISOString().slice(0, 10), location = 'Main Warehouse' } = payload || {};

  return await executeTransaction(async (conn) => {
    // 1. Lock dispatch_orders row FOR UPDATE and verify status inside transaction
    const [orders] = await conn.query(
      'SELECT id, dispatch_number, customer, destination, status FROM dispatch_orders WHERE id = ? FOR UPDATE',
      [id]
    );
    if (!orders || orders.length === 0) {
      throw new AppError(404, `Dispatch order #${id} not found.`);
    }
    const order = orders[0];
    if (order.status === 'DISPATCHED') {
      throw new AppError(400, `Dispatch order #${order.dispatch_number} has already been dispatched.`);
    }
    if (order.status === 'CANCELLED') {
      throw new AppError(400, `Dispatch order #${order.dispatch_number} is cancelled.`);
    }

    // 2. Fetch order items
    const [items] = await conn.query(
      `SELECT doi.id, doi.product_id, doi.quantity, p.product_name
       FROM dispatch_order_items doi
       LEFT JOIN products p ON doi.product_id = p.id
       WHERE doi.dispatch_order_id = ?`,
      [id]
    );
    if (!items || items.length === 0) {
      throw new AppError(400, `Dispatch order #${order.dispatch_number} has no items.`);
    }

    // 3. Resolve finished goods and inventory rows, sort by inventory id ASC and lock FOR UPDATE
    const preparedItems = [];
    for (const it of items) {
      const requiredQty = parseFloat(it.quantity);
      const [fgRows] = await conn.query(
        'SELECT id, current_stock, unit_cost FROM finished_goods WHERE product_id = ? LIMIT 1',
        [it.product_id]
      );
      if (!fgRows || fgRows.length === 0) {
        throw new AppError(400, `Finished good inventory for product ID ${it.product_id} ('${it.product_name || ''}') not found or has 0 stock.`);
      }
      const fgId = fgRows[0].id;
      const fgWAC = Number(fgRows[0].unit_cost) || 0;
      const cogsTotal = Number((requiredQty * fgWAC).toFixed(4));

      // Ensure inventory row exists
      const [invExisting] = await conn.query(
        'SELECT id FROM inventory WHERE item_type = "FINISHED_GOOD" AND item_id = ? AND location = ?',
        [fgId, location]
      );
      let invId;
      if (invExisting && invExisting.length > 0) {
        invId = invExisting[0].id;
      } else {
        const [invInsert] = await conn.query(
          'INSERT INTO inventory (item_type, item_id, current_stock, reserved_stock, available_stock, location) VALUES ("FINISHED_GOOD", ?, 0, 0, 0, ?)',
          [fgId, location]
        );
        invId = invInsert.insertId;
      }

      preparedItems.push({
        itemRecord: it,
        fgId,
        invId,
        requiredQty,
        fgWAC,
        cogsTotal
      });
    }

    // Sort inventory IDs ascending and lock rows FOR UPDATE
    const invIds = preparedItems.map(p => p.invId).sort((a, b) => a - b);
    const [lockedInvRows] = await conn.query(
      `SELECT id, current_stock, available_stock FROM inventory WHERE id IN (${invIds.map(() => '?').join(',')}) ORDER BY id ASC FOR UPDATE`,
      invIds
    );
    const lockedMap = new Map(lockedInvRows.map(r => [r.id, r]));

    // 4. Verify stock availability for every item
    for (const p of preparedItems) {
      const locked = lockedMap.get(p.invId);
      const available = locked ? parseFloat(locked.available_stock || 0) : 0;
      if (available < p.requiredQty) {
        throw new AppError(
          400,
          `Insufficient stock to dispatch '${p.itemRecord.product_name}'. Requested: ${p.requiredQty}, Available at ${location}: ${available}. Negative inventory is prohibited.`
        );
      }
    }

    // 5. Execute deductions atomically & record COGS
    let orderCogsTotal = 0;
    for (const p of preparedItems) {
      // Deduct from inventory
      await conn.query(
        'UPDATE inventory SET current_stock = current_stock - ?, available_stock = available_stock - ?, last_updated = CURRENT_TIMESTAMP WHERE id = ?',
        [p.requiredQty, p.requiredQty, p.invId]
      );

      // Deduct from finished_goods table
      await conn.query(
        'UPDATE finished_goods SET current_stock = GREATEST(0, current_stock - ?) WHERE id = ?',
        [p.requiredQty, p.fgId]
      );

      // Update dispatch_order_items with unit_cost (FG WAC) and cogs_total
      await conn.query(
        'UPDATE dispatch_order_items SET unit_cost = ?, cogs_total = ? WHERE id = ?',
        [p.fgWAC, p.cogsTotal, p.itemRecord.id]
      );
      orderCogsTotal += p.cogsTotal;

      // Record stock_out record
      const refNumber = `SOUT-${order.dispatch_number}-${p.itemRecord.id}`;
      await conn.query(
        `INSERT INTO stock_out (reference_no, item_type, item_id, quantity, unit, destination, issue_date, notes, created_by)
         VALUES (?, 'FINISHED_GOOD', ?, ?, 'pcs', ?, ?, ?, ?)`,
        [refNumber, p.fgId, p.requiredQty, order.destination, dispatch_date, `Dispatch Order ${order.dispatch_number}`, userId]
      );

      // Record immutable inventory transaction with unit_cost and negative cogsTotal
      const txnNumber = `TXN-DSP-${Date.now().toString().slice(-6)}-${p.itemRecord.id}`;
      await conn.query(
        `INSERT INTO inventory_transactions (
          transaction_number, transaction_type, item_type, item_id, quantity, unit,
          reference_type, reference_id, location_from, location_to, reason, user_id,
          unit_cost, total_cost
        ) VALUES (?, 'STOCK_OUT', 'FINISHED_GOOD', ?, ?, 'pcs', 'DISPATCH_ORDER', ?, ?, ?, ?, ?, ?, ?)`,
        [txnNumber, p.fgId, p.requiredQty, order.dispatch_number, location, order.destination, `Customer Dispatch: ${order.customer}`, userId, p.fgWAC, -p.cogsTotal]
      );
    }

    // 6. Update dispatch order status
    await conn.query(
      `UPDATE dispatch_orders 
       SET status = 'DISPATCHED', dispatched_by = ?, dispatch_date = ? 
       WHERE id = ?`,
      [userId, dispatch_date, id]
    );

    // 7. Audit log
    await logAudit(conn, {
      userId,
      action: 'DISPATCH_STOCK_OUT',
      entityType: 'DISPATCH_ORDER',
      entityId: id,
      newValue: {
        dispatch_number: order.dispatch_number,
        customer: order.customer,
        destination: order.destination,
        itemsCount: preparedItems.length,
        dispatched_by: userId
      },
      ipAddress
    });

    return { success: true, dispatchId: id, status: 'DISPATCHED' };
  });
}

module.exports = {
  getDispatchOrders,
  getDispatchOrderById,
  createDispatchOrder,
  updateDispatchOrder,
  executeDispatch
};
