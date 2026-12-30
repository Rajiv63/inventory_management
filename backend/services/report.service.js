const { query } = require('../config/db');

async function generateReport(type, filters = {}) {
  const { startDate, endDate, category, status, search } = filters;

  switch (type) {
    case 'inventory-valuation':
    case 'valuation':
    case 'inventory':
      return await getInventoryValuationReport(category, search);

    case 'stock-movement':
      return await getStockMovementReport(startDate, endDate, search);

    case 'production-yield':
    case 'production':
      return await getProductionReport(startDate, endDate, status);

    case 'wastage-scrap':
    case 'wastage':
      return await getWastageReport(startDate, endDate, search);

    case 'reconciliation':
      return await getReconciliationReport(startDate, endDate);

    case 'supplier-performance':
    case 'suppliers':
      return await getSupplierReport();

    case 'product-readiness':
    case 'product-status':
      return await getProductStatusReport(category, status, search);

    case 'expiry-aging':
      return await getExpiryAgingReport();

    case 'stock-levels':
      return await getStockLevelsReport();

    case 'consumption':
      return await getMaterialConsumptionReport(startDate, endDate, search);

    case 'purchases':
      return await getPurchaseReport(startDate, endDate, status);

    case 'cogs':
      return await getCOGSReport(startDate, endDate, search);

    case 'batch-cost':
      return await getBatchCostReport(startDate, endDate, status);

    case 'wastage-value':
      return await getWastageValueReport(startDate, endDate, search);

    case 'material-wac-history':
      return await getMaterialWACHistory(filters.item_type, filters.item_id);

    case 'snapshot-comparison':
      return await getValuationSnapshotComparison(filters.snapshot1, filters.snapshot2);

    case 'cost-variance':
      return await getMaterialCostVarianceReport();

    default:
      throw new Error(`Unsupported report type: ${type}`);
  }
}

async function getInventoryValuationReport(category, search) {
  let whereRaw = [];
  let wherePkg = [];
  let whereFg = [];
  let paramsRaw = [];
  let paramsPkg = [];
  let paramsFg = [];

  if (category && category !== 'all') {
    whereRaw.push('category = ?');
    paramsRaw.push(category);
    wherePkg.push('type = ?');
    paramsPkg.push(category);
    whereFg.push('p.category = ?');
    paramsFg.push(category);
  }

  if (search && search.trim()) {
    const term = `%${search.trim()}%`;
    whereRaw.push('(name LIKE ? OR material_code LIKE ?)');
    paramsRaw.push(term, term);
    wherePkg.push('(name LIKE ? OR material_code LIKE ?)');
    paramsPkg.push(term, term);
    whereFg.push('(p.product_name LIKE ? OR fg.sku LIKE ?)');
    paramsFg.push(term, term);
  }

  const rawWhere = whereRaw.length > 0 ? `WHERE ${whereRaw.join(' AND ')}` : '';
  const pkgWhere = wherePkg.length > 0 ? `WHERE ${wherePkg.join(' AND ')}` : '';
  const fgWhere = whereFg.length > 0 ? `WHERE ${whereFg.join(' AND ')}` : '';

  const sql = `
    SELECT * FROM (
      SELECT 
        'RAW_MATERIAL' as item_type,
        material_code as code,
        name as item_name,
        category,
        current_stock,
        unit,
        unit_cost as unit_rate,
        ROUND(current_stock * unit_cost, 4) as total_valuation,
        NULL as mrp,
        NULL as mrp_value,
        NULL as margin
      FROM raw_materials
      ${rawWhere}
      UNION ALL
      SELECT 
        'PACKAGING' as item_type,
        material_code as code,
        name as item_name,
        type as category,
        current_stock,
        unit,
        unit_cost as unit_rate,
        ROUND(current_stock * unit_cost, 4) as total_valuation,
        NULL as mrp,
        NULL as mrp_value,
        NULL as margin
      FROM packaging_materials
      ${pkgWhere}
      UNION ALL
      SELECT 
        'FINISHED_GOOD' as item_type,
        fg.sku as code,
        p.product_name as item_name,
        p.category,
        fg.current_stock,
        fg.unit,
        fg.unit_cost as unit_rate,
        ROUND(fg.current_stock * fg.unit_cost, 4) as total_valuation,
        fg.mrp as mrp,
        ROUND(fg.current_stock * fg.mrp, 2) as mrp_value,
        ROUND(fg.mrp - fg.unit_cost, 2) as margin
      FROM finished_goods fg
      JOIN products p ON fg.product_id = p.id
      ${fgWhere}
    ) combined
    ORDER BY total_valuation DESC, item_name ASC;
  `;

  const rows = await query(sql, [...paramsRaw, ...paramsPkg, ...paramsFg]);
  const total = Number(rows.reduce((sum, r) => sum + (parseFloat(r.total_valuation) || 0), 0).toFixed(4));
  const totalMrp = Number(rows.reduce((sum, r) => sum + (parseFloat(r.mrp_value) || 0), 0).toFixed(2));

  return {
    rows,
    total_valuation: total,
    total_mrp_value: totalMrp
  };
}

async function getStockMovementReport(startDate, endDate, search) {
  let where = [];
  let params = [];
  if (startDate) {
    where.push('it.created_at >= ?');
    params.push(startDate);
  }
  if (endDate) {
    where.push('it.created_at <= ?');
    params.push(`${endDate} 23:59:59`);
  }
  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

  const sql = `
    SELECT 
      it.transaction_number,
      it.transaction_type,
      it.quantity,
      it.unit,
      it.location_from,
      it.location_to,
      it.reason,
      DATE_FORMAT(it.created_at, '%Y-%m-%d %H:%i') as created_at,
      u.name as performed_by,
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
    ORDER BY it.created_at DESC;
  `;
  const rows = await query(sql, params);
  return { rows };
}

async function getMaterialConsumptionReport(startDate, endDate) {
  let where = [];
  let params = [];
  if (startDate) {
    where.push('pmc.recorded_at >= ?');
    params.push(startDate);
  }
  if (endDate) {
    where.push('pmc.recorded_at <= ?');
    params.push(`${endDate} 23:59:59`);
  }
  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

  const sql = `
    SELECT 
      pb.batch_number,
      p.product_name,
      pmc.material_type,
      pmc.planned_qty,
      pmc.actual_qty,
      pmc.lot_number,
      pmc.unit,
      DATE_FORMAT(pmc.recorded_at, '%Y-%m-%d %H:%i') as recorded_at,
      CASE 
        WHEN pmc.material_type = 'RAW_MATERIAL' THEN rm.name
        WHEN pmc.material_type = 'PACKAGING' THEN pm.name
      END as material_name
    FROM production_material_consumption pmc
    JOIN production_batches pb ON pmc.batch_id = pb.id
    JOIN products p ON pb.product_id = p.id
    LEFT JOIN raw_materials rm ON pmc.material_type = 'RAW_MATERIAL' AND pmc.material_id = rm.id
    LEFT JOIN packaging_materials pm ON pmc.material_type = 'PACKAGING' AND pmc.material_id = pm.id
    ${whereSql}
    ORDER BY pmc.recorded_at DESC;
  `;
  const rows = await query(sql, params);
  return { rows };
}

async function getProductionReport(startDate, endDate, status) {
  let where = [];
  let params = [];
  if (startDate) {
    where.push('pb.production_date >= ?');
    params.push(startDate);
  }
  if (endDate) {
    where.push('pb.production_date <= ?');
    params.push(endDate);
  }
  if (status && status !== 'all') {
    where.push('pb.status = ?');
    params.push(status);
  }
  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

  const sql = `
    SELECT 
      pb.batch_number,
      p.product_name,
      p.category,
      pb.planned_quantity,
      pb.actual_quantity,
      pb.yield_percentage,
      pb.status,
      DATE_FORMAT(pb.production_date, '%Y-%m-%d') as production_date,
      u.name as chemist_name
    FROM production_batches pb
    JOIN products p ON pb.product_id = p.id
    LEFT JOIN users u ON pb.chemist_id = u.id
    ${whereSql}
    ORDER BY pb.production_date DESC;
  `;
  const rows = await query(sql, params);
  return { rows };
}

async function getWastageReport(startDate, endDate) {
  let where = [];
  let params = [];
  if (startDate) {
    where.push('w.created_at >= ?');
    params.push(startDate);
  }
  if (endDate) {
    where.push('w.created_at <= ?');
    params.push(`${endDate} 23:59:59`);
  }
  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

  const sql = `
    SELECT 
      w.wastage_number,
      w.item_type,
      w.quantity,
      w.unit,
      w.reason,
      w.approval_status,
      DATE_FORMAT(w.created_at, '%Y-%m-%d %H:%i') as created_at,
      u.name as reported_by,
      CASE 
        WHEN w.item_type = 'RAW_MATERIAL' THEN rm.name
        WHEN w.item_type = 'PACKAGING' THEN pm.name
        WHEN w.item_type = 'FINISHED_GOOD' THEN COALESCE(p.product_name, fg.sku)
      END as item_name
    FROM wastage w
    LEFT JOIN users u ON w.reported_by = u.id
    LEFT JOIN raw_materials rm ON w.item_type = 'RAW_MATERIAL' AND w.item_id = rm.id
    LEFT JOIN packaging_materials pm ON w.item_type = 'PACKAGING' AND w.item_id = pm.id
    LEFT JOIN finished_goods fg ON w.item_type = 'FINISHED_GOOD' AND w.item_id = fg.id
    LEFT JOIN products p ON fg.product_id = p.id
    ${whereSql}
    ORDER BY w.created_at DESC;
  `;
  const rows = await query(sql, params);
  return { rows };
}

async function getPurchaseReport(startDate, endDate, status) {
  let where = [];
  let params = [];
  if (startDate) {
    where.push('po.order_date >= ?');
    params.push(startDate);
  }
  if (endDate) {
    where.push('po.order_date <= ?');
    params.push(endDate);
  }
  if (status && status !== 'all') {
    where.push('po.status = ?');
    params.push(status);
  }
  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

  const sql = `
    SELECT 
      po.po_number,
      s.name as supplier_name,
      DATE_FORMAT(po.order_date, '%Y-%m-%d') as order_date,
      DATE_FORMAT(po.expected_date, '%Y-%m-%d') as expected_date,
      po.status,
      po.total_amount,
      u.name as created_by
    FROM purchase_orders po
    JOIN suppliers s ON po.supplier_id = s.id
    LEFT JOIN users u ON po.created_by = u.id
    ${whereSql}
    ORDER BY po.order_date DESC;
  `;
  const rows = await query(sql, params);
  return { rows };
}

async function getSupplierReport() {
  const sql = `
    SELECT 
      s.name as supplier_name,
      s.contact_person,
      s.email,
      s.phone,
      s.categories_supplied,
      s.status,
      s.rating,
      (SELECT COUNT(*) FROM purchase_orders po WHERE po.supplier_id = s.id) as total_pos,
      (SELECT COUNT(*) FROM material_lots ml WHERE ml.supplier_id = s.id) as active_lots
    FROM suppliers s
    ORDER BY s.rating DESC, s.name ASC;
  `;
  const rows = await query(sql);
  return { rows };
}

async function getReconciliationReport(startDate, endDate) {
  let where = ["it.transaction_type = 'RECONCILIATION'"];
  let params = [];
  if (startDate) {
    where.push('it.created_at >= ?');
    params.push(startDate);
  }
  if (endDate) {
    where.push('it.created_at <= ?');
    params.push(`${endDate} 23:59:59`);
  }
  const whereSql = `WHERE ${where.join(' AND ')}`;

  const sql = `
    SELECT 
      it.transaction_number,
      it.quantity as variance,
      it.unit,
      it.location_from as location,
      it.reason,
      DATE_FORMAT(it.created_at, '%Y-%m-%d %H:%i') as created_at,
      u.name as auditor,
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
    ORDER BY it.created_at DESC;
  `;
  const rows = await query(sql, params);
  return { rows };
}

async function getProductStatusReport(category, status, search) {
  let where = ['is_active = TRUE'];
  let params = [];
  if (category && category !== 'all') {
    where.push('category = ?');
    params.push(category);
  }
  if (status && status !== 'all') {
    where.push('(production_status = ? OR label_status = ? OR packaging_status = ?)');
    params.push(status, status, status);
  }
  if (search && search.trim()) {
    where.push('(product_name LIKE ? OR category LIKE ?)');
    const term = `%${search.trim()}%`;
    params.push(term, term);
  }
  const whereSql = `WHERE ${where.join(' AND ')}`;

  const sql = `
    SELECT 
      product_name,
      category,
      production_schedule,
      production_status,
      labels,
      label_status,
      packaging,
      packaging_status,
      DATE_FORMAT(created_at, '%Y-%m-%d') as created_at
    FROM products
    ${whereSql}
    ORDER BY id ASC;
  `;
  const rows = await query(sql, params);
  return { rows };
}

async function getExpiryAgingReport() {
  const sql = `
    SELECT 
      ml.lot_number,
      ml.material_type,
      COALESCE(rm.name, pm.name, 'Unknown Material') as material_name,
      ml.remaining_quantity,
      DATE_FORMAT(ml.expiry_date, '%Y-%m-%d') as expiry_date,
      DATEDIFF(ml.expiry_date, CURRENT_DATE) as days_to_expiry,
      CASE 
        WHEN ml.expiry_date < CURRENT_DATE THEN 'EXPIRED'
        WHEN DATEDIFF(ml.expiry_date, CURRENT_DATE) <= 30 THEN 'CRITICAL (<=30d)'
        WHEN DATEDIFF(ml.expiry_date, CURRENT_DATE) <= 60 THEN 'WARNING (<=60d)'
        ELSE 'MONITOR (<=90d)'
      END as expiry_risk_level,
      ml.status
    FROM material_lots ml
    LEFT JOIN raw_materials rm ON ml.material_type = 'RAW_MATERIAL' AND ml.material_id = rm.id
    LEFT JOIN packaging_materials pm ON ml.material_type = 'PACKAGING' AND ml.material_id = pm.id
    WHERE ml.expiry_date IS NOT NULL 
      AND ml.expiry_date <= DATE_ADD(CURRENT_DATE, INTERVAL 90 DAY)
    ORDER BY ml.expiry_date ASC;
  `;
  const rows = await query(sql);
  return { rows };
}

async function getStockLevelsReport() {
  const sql = `
    SELECT * FROM (
      SELECT 
        'RAW_MATERIAL' as item_type,
        material_code as code,
        name as item_name,
        category,
        current_stock,
        min_stock_alert,
        unit,
        ROUND(GREATEST(0, min_stock_alert - current_stock), 3) as shortage_qty,
        CASE 
          WHEN current_stock <= 0 THEN 'OUT_OF_STOCK'
          WHEN current_stock <= min_stock_alert THEN 'LOW_STOCK'
          ELSE 'SUFFICIENT'
        END as stock_status
      FROM raw_materials
      WHERE current_stock <= min_stock_alert
      UNION ALL
      SELECT 
        'PACKAGING' as item_type,
        material_code as code,
        name as item_name,
        type as category,
        current_stock,
        min_stock_alert,
        unit,
        ROUND(GREATEST(0, min_stock_alert - current_stock), 3) as shortage_qty,
        CASE 
          WHEN current_stock <= 0 THEN 'OUT_OF_STOCK'
          WHEN current_stock <= min_stock_alert THEN 'LOW_STOCK'
          ELSE 'SUFFICIENT'
        END as stock_status
      FROM packaging_materials
      WHERE current_stock <= min_stock_alert
    ) low_items
    ORDER BY shortage_qty DESC, current_stock ASC;
  `;
  const rows = await query(sql);
  return { rows };
}

async function getCOGSReport(startDate, endDate, search) {
  let where = ["do.status = 'DISPATCHED'"];
  let params = [];

  if (startDate) {
    where.push('do.dispatch_date >= ?');
    params.push(startDate);
  }
  if (endDate) {
    where.push('do.dispatch_date <= ?');
    params.push(endDate);
  }
  if (search && search.trim()) {
    const term = `%${search.trim()}%`;
    where.push('(do.dispatch_number LIKE ? OR do.customer LIKE ? OR p.product_name LIKE ?)');
    params.push(term, term, term);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const sql = `
    SELECT 
      doi.id,
      do.id AS dispatch_id,
      do.dispatch_number,
      do.customer,
      do.destination,
      do.dispatch_date,
      doi.product_id,
      p.product_name,
      p.category,
      doi.quantity,
      doi.unit_cost,
      doi.cogs_total
    FROM dispatch_order_items doi
    JOIN dispatch_orders do ON doi.dispatch_order_id = do.id
    JOIN products p ON doi.product_id = p.id
    ${whereSql}
    ORDER BY do.dispatch_date DESC, do.id DESC
  `;

  const rows = await query(sql, params);
  const totalCOGS = Number(rows.reduce((sum, r) => sum + (parseFloat(r.cogs_total) || 0), 0).toFixed(4));
  const totalQty = Number(rows.reduce((sum, r) => sum + (parseFloat(r.quantity) || 0), 0).toFixed(3));

  return {
    rows,
    total_cogs: totalCOGS,
    total_quantity: totalQty,
    count: rows.length
  };
}

async function getBatchCostReport(startDate, endDate, status) {
  let where = ['1=1'];
  let params = [];

  if (startDate) {
    where.push('pb.production_date >= ?');
    params.push(startDate);
  }
  if (endDate) {
    where.push('pb.production_date <= ?');
    params.push(endDate);
  }
  if (status && status !== 'all') {
    where.push('pb.status = ?');
    params.push(status);
  }

  const whereSql = `WHERE ${where.join(' AND ')}`;
  const sql = `
    SELECT 
      pb.id,
      pb.batch_number,
      pb.product_id,
      p.product_name,
      p.category,
      pb.planned_quantity,
      pb.actual_quantity,
      pb.status,
      pb.production_date,
      pb.total_material_cost,
      pb.total_overhead_cost,
      pb.total_cost,
      pb.cost_per_unit,
      pb.created_at
    FROM production_batches pb
    JOIN products p ON pb.product_id = p.id
    ${whereSql}
    ORDER BY pb.created_at DESC
  `;

  const rows = await query(sql, params);
  const totalBatchCost = Number(rows.reduce((sum, r) => sum + (parseFloat(r.total_cost) || 0), 0).toFixed(4));
  const totalMaterialCost = Number(rows.reduce((sum, r) => sum + (parseFloat(r.total_material_cost) || 0), 0).toFixed(4));

  return {
    rows,
    total_batch_cost: totalBatchCost,
    total_material_cost: totalMaterialCost,
    count: rows.length
  };
}

async function getWastageValueReport(startDate, endDate, search) {
  let where = ['1=1'];
  let params = [];

  if (startDate) {
    where.push('w.created_at >= ?');
    params.push(startDate);
  }
  if (endDate) {
    where.push('w.created_at <= ?');
    params.push(`${endDate} 23:59:59`);
  }
  if (search && search.trim()) {
    const term = `%${search.trim()}%`;
    where.push('(w.wastage_number LIKE ? OR w.reason LIKE ?)');
    params.push(term, term);
  }

  const whereSql = `WHERE ${where.join(' AND ')}`;
  const sql = `
    SELECT 
      w.id,
      w.wastage_number,
      w.item_type,
      w.item_id,
      CASE 
        WHEN w.item_type = 'RAW_MATERIAL' THEN rm.name
        WHEN w.item_type = 'PACKAGING' THEN pm.name
        WHEN w.item_type = 'FINISHED_GOOD' THEN COALESCE(p.product_name, fg.sku)
      END AS item_name,
      CASE 
        WHEN w.item_type = 'RAW_MATERIAL' THEN rm.material_code
        WHEN w.item_type = 'PACKAGING' THEN pm.material_code
        WHEN w.item_type = 'FINISHED_GOOD' THEN fg.sku
      END AS item_code,
      w.quantity,
      w.unit,
      w.unit_cost,
      w.write_off_value,
      w.reason,
      w.approval_status,
      w.created_at
    FROM wastage w
    LEFT JOIN raw_materials rm ON w.item_type = 'RAW_MATERIAL' AND w.item_id = rm.id
    LEFT JOIN packaging_materials pm ON w.item_type = 'PACKAGING' AND w.item_id = pm.id
    LEFT JOIN finished_goods fg ON w.item_type = 'FINISHED_GOOD' AND w.item_id = fg.id
    LEFT JOIN products p ON fg.product_id = p.id
    ${whereSql}
    ORDER BY w.created_at DESC
  `;

  const rows = await query(sql, params);
  const totalWriteOff = Number(rows.reduce((sum, r) => sum + (parseFloat(r.write_off_value) || 0), 0).toFixed(4));
  return {
    rows,
    total_write_off_value: totalWriteOff,
    count: rows.length
  };
}

async function getMaterialWACHistory(itemType, itemId) {
  const sql = `
    SELECT 
      it.id,
      it.transaction_number,
      it.transaction_type,
      it.item_type,
      it.item_id,
      it.quantity,
      it.unit,
      it.unit_cost,
      it.total_cost,
      it.reference_type,
      it.reference_id,
      it.location_from,
      it.location_to,
      it.reason,
      it.created_at
    FROM inventory_transactions it
    WHERE it.item_type = ? AND it.item_id = ?
    ORDER BY it.created_at DESC
  `;
  const rows = await query(sql, [itemType, itemId]);
  return { rows };
}

async function getValuationSnapshotComparison(snapshotLabel1, snapshotLabel2) {
  const sql = `
    SELECT *
    FROM inventory_valuation_snapshots
    WHERE snapshot_label IN (?, ?)
    ORDER BY snapshot_label, item_type, item_name
  `;
  const rows = await query(sql, [snapshotLabel1, snapshotLabel2]);
  const s1Rows = rows.filter(r => r.snapshot_label === snapshotLabel1);
  const s2Rows = rows.filter(r => r.snapshot_label === snapshotLabel2);
  const s1Total = s1Rows.reduce((sum, r) => sum + parseFloat(r.total_value), 0);
  const s2Total = s2Rows.reduce((sum, r) => sum + parseFloat(r.total_value), 0);

  return {
    snapshot1: {
      label: snapshotLabel1,
      total_value: Number(s1Total.toFixed(4)),
      items_count: s1Rows.length,
      items: s1Rows
    },
    snapshot2: {
      label: snapshotLabel2,
      total_value: Number(s2Total.toFixed(4)),
      items_count: s2Rows.length,
      items: s2Rows
    },
    variance: Number((s2Total - s1Total).toFixed(4))
  };
}

async function getMaterialCostVarianceReport() {
  const sql = `
    SELECT 
      rm.id,
      'RAW_MATERIAL' AS item_type,
      rm.material_code,
      rm.name,
      rm.category,
      rm.current_stock,
      rm.unit_cost AS current_wac,
      ROUND(rm.current_stock * rm.unit_cost, 4) AS inventory_value,
      (
        SELECT poi.unit_price 
        FROM purchase_order_items poi 
        JOIN purchase_orders po ON poi.po_id = po.id
        WHERE poi.item_type = 'RAW_MATERIAL' AND poi.item_id = rm.id AND po.status IN ('ORDERED','PARTIALLY_RECEIVED','RECEIVED')
        ORDER BY po.order_date DESC, poi.id DESC LIMIT 1
      ) AS last_po_price,
      (
        SELECT po.po_number 
        FROM purchase_order_items poi 
        JOIN purchase_orders po ON poi.po_id = po.id
        WHERE poi.item_type = 'RAW_MATERIAL' AND poi.item_id = rm.id AND po.status IN ('ORDERED','PARTIALLY_RECEIVED','RECEIVED')
        ORDER BY po.order_date DESC, poi.id DESC LIMIT 1
      ) AS last_po_number
    FROM raw_materials rm
    ORDER BY rm.name ASC
  `;

  const rows = await query(sql);
  const enriched = rows.map(r => {
    const wac = parseFloat(r.current_wac) || 0;
    const poPrice = r.last_po_price !== null ? parseFloat(r.last_po_price) : null;
    const variance = poPrice !== null ? Number((poPrice - wac).toFixed(4)) : null;
    const variancePercent = (poPrice !== null && wac > 0) ? Number((((poPrice - wac) / wac) * 100).toFixed(2)) : null;
    return {
      ...r,
      variance,
      variance_percent: variancePercent
    };
  });

  return { rows: enriched };
}

module.exports = {
  generateReport,
  getInventoryValuationReport,
  getCOGSReport,
  getBatchCostReport,
  getWastageValueReport,
  getMaterialWACHistory,
  getValuationSnapshotComparison,
  getMaterialCostVarianceReport
};
