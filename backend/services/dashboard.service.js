const { query } = require('../config/db');

async function getDashboardSummary(userRole = 'admin') {
  // 1. Total Products
  const [productsCount] = await query('SELECT COUNT(*) as total FROM products WHERE is_active = TRUE;');
  const totalProducts = productsCount ? productsCount.total : 0;

  // 2. Production Ready Products
  const [prodReady] = await query(`
    SELECT COUNT(*) as total FROM products 
    WHERE is_active = TRUE AND (
      LOWER(production_status) LIKE '%ready%' OR 
      LOWER(production_schedule) LIKE '%ready%'
    );
  `);
  const totalProdReady = prodReady ? prodReady.total : 0;

  // 3. Pending Labels count
  const [pendingLabels] = await query(`
    SELECT COUNT(*) as total FROM products 
    WHERE is_active = TRUE AND (
      label_status IS NULL OR 
      LOWER(label_status) NOT LIKE '%ready%'
    );
  `);
  const totalPendingLabels = pendingLabels ? pendingLabels.total : 0;

  // 4. Pending Packaging count
  const [pendingPkg] = await query(`
    SELECT COUNT(*) as total FROM products 
    WHERE is_active = TRUE AND (
      packaging_status IS NULL OR 
      packaging_status = '' OR 
      LOWER(packaging_status) NOT LIKE '%ready%'
    );
  `);
  const totalPendingPkg = pendingPkg ? pendingPkg.total : 0;

  // 5. Total Inventory Units
  const [invSummary] = await query('SELECT COALESCE(SUM(current_stock), 0) as total_units FROM inventory;');
  const totalInventoryUnits = invSummary ? parseFloat(invSummary.total_units) : 0;

  // 6. Low stock & critical stock
  const [rawStockAlerts] = await query(`
    SELECT 
      SUM(CASE WHEN current_stock <= (min_stock_alert * 0.5) THEN 1 ELSE 0 END) as critical,
      SUM(CASE WHEN current_stock <= min_stock_alert AND current_stock > (min_stock_alert * 0.5) THEN 1 ELSE 0 END) as low
    FROM raw_materials;
  `);
  const [pkgStockAlerts] = await query(`
    SELECT 
      SUM(CASE WHEN current_stock <= (min_stock_alert * 0.5) THEN 1 ELSE 0 END) as critical,
      SUM(CASE WHEN current_stock <= min_stock_alert AND current_stock > (min_stock_alert * 0.5) THEN 1 ELSE 0 END) as low
    FROM packaging_materials;
  `);

  const criticalStockCount =
    (rawStockAlerts ? parseInt(rawStockAlerts.critical, 10) || 0 : 0) +
    (pkgStockAlerts ? parseInt(pkgStockAlerts.critical, 10) || 0 : 0);

  const lowStockCount =
    (rawStockAlerts ? parseInt(rawStockAlerts.low, 10) || 0 : 0) +
    (pkgStockAlerts ? parseInt(pkgStockAlerts.low, 10) || 0 : 0);

  // 7. Active vs Completed Batches
  const [batchStats] = await query(`
    SELECT 
      SUM(CASE WHEN status IN ('PLANNED', 'SCHEDULED', 'IN_PROGRESS', 'QA_PENDING') THEN 1 ELSE 0 END) as active_batches,
      SUM(CASE WHEN status IN ('COMPLETED', 'RELEASED') THEN 1 ELSE 0 END) as completed_batches,
      SUM(CASE WHEN status = 'QA_PENDING' THEN 1 ELSE 0 END) as qa_pending_batches,
      AVG(COALESCE(yield_percentage, 100)) as avg_yield
    FROM production_batches;
  `);

  // 8. Total Wastage
  const [wstSummary] = await query('SELECT COUNT(*) as count, COALESCE(SUM(quantity), 0) as total_qty FROM wastage;');

  // 9. Categories breakdown for chart
  const categoriesBreakdown = await query(`
    SELECT category, COUNT(*) as count 
    FROM products 
    WHERE is_active = TRUE 
    GROUP BY category 
    ORDER BY count DESC 
    LIMIT 6;
  `);

  // 10. Actual stock by category for donut chart
  const [rawStockSum] = await query('SELECT COALESCE(SUM(current_stock), 0) as total, COALESCE(SUM(current_stock * unit_cost), 0) as val FROM raw_materials;');
  const [pkgStockSum] = await query('SELECT COALESCE(SUM(current_stock), 0) as total, COALESCE(SUM(current_stock * unit_cost), 0) as val FROM packaging_materials;');
  const [fgStockSum] = await query('SELECT COALESCE(SUM(current_stock), 0) as total, COALESCE(SUM(current_stock * mrp), 0) as val FROM finished_goods;');

  const totalInventoryValue = (parseFloat(rawStockSum.val) || 0) + (parseFloat(pkgStockSum.val) || 0) + (parseFloat(fgStockSum.val) || 0);

  // 11. Expiring Lots (within 60 days)
  const expiringLots = await query(`
    SELECT ml.*, 
           CASE WHEN ml.material_type = 'RAW_MATERIAL' THEN rm.name ELSE pm.name END as material_name,
           DATEDIFF(ml.expiry_date, CURRENT_DATE) as days_to_expiry
    FROM material_lots ml
    LEFT JOIN raw_materials rm ON ml.material_type = 'RAW_MATERIAL' AND ml.material_id = rm.id
    LEFT JOIN packaging_materials pm ON ml.material_type = 'PACKAGING' AND ml.material_id = pm.id
    WHERE ml.status = 'ACTIVE' 
      AND ml.expiry_date IS NOT NULL 
      AND ml.expiry_date <= DATE_ADD(CURRENT_DATE, INTERVAL 60 DAY)
    ORDER BY ml.expiry_date ASC
    LIMIT 10;
  `);

  // 12. Pending POs & Approvals
  const pendingPOs = await query(`
    SELECT po.*, s.name as supplier_name, u.name as created_by_name
    FROM purchase_orders po
    JOIN suppliers s ON po.supplier_id = s.id
    LEFT JOIN users u ON po.created_by = u.id
    WHERE po.status IN ('PENDING_APPROVAL', 'ORDERED')
    ORDER BY po.created_at DESC
    LIMIT 8;
  `);

  // 13. Dispatches count
  const [dispatchStats] = await query(`
    SELECT 
      COUNT(*) as total,
      SUM(CASE WHEN status = 'DISPATCHED' THEN 1 ELSE 0 END) as dispatched_count,
      SUM(CASE WHEN status = 'READY' THEN 1 ELSE 0 END) as ready_count
    FROM dispatch_orders;
  `);

  // 14. Formulations count
  const [formulationStats] = await query(`
    SELECT COUNT(*) as total FROM formulations WHERE status = 'ACTIVE';
  `);

  // 15. Recent Transactions
  const recentTransactions = await query(`
    SELECT 
      it.transaction_number,
      it.transaction_type,
      it.quantity,
      it.unit,
      it.reason,
      it.created_at,
      CASE 
        WHEN it.item_type = 'RAW_MATERIAL' THEN rm.name
        WHEN it.item_type = 'PACKAGING' THEN pm.name
        WHEN it.item_type = 'FINISHED_GOOD' THEN COALESCE(p.product_name, fg.sku)
      END as item_name
    FROM inventory_transactions it
    LEFT JOIN raw_materials rm ON it.item_type = 'RAW_MATERIAL' AND it.item_id = rm.id
    LEFT JOIN packaging_materials pm ON it.item_type = 'PACKAGING' AND it.item_id = pm.id
    LEFT JOIN finished_goods fg ON it.item_type = 'FINISHED_GOOD' AND it.item_id = fg.id
    LEFT JOIN products p ON fg.product_id = p.id
    ORDER BY it.created_at DESC
    LIMIT 6;
  `);

  // 16. Recent Audit Activity
  const recentAudit = await query(`
    SELECT a.*, u.name as user_name
    FROM audit_logs a
    LEFT JOIN users u ON a.user_id = u.id
    ORDER BY a.created_at DESC
    LIMIT 6;
  `);

  // 17. Role-Specific Custom Payloads
  let roleDashboard = {};

  if (userRole === 'admin') {
    roleDashboard = {
      total_products: totalProducts,
      raw_materials_count: await query('SELECT COUNT(*) as total FROM raw_materials').then(r => r[0].total),
      inventory_value: totalInventoryValue,
      pending_pos_count: pendingPOs.length,
      production_batches_count: (batchStats ? parseInt(batchStats.active_batches, 10) || 0 : 0) + (batchStats ? parseInt(batchStats.completed_batches, 10) || 0 : 0),
      qa_pending_count: batchStats ? parseInt(batchStats.qa_pending_batches, 10) || 0 : 0,
      low_stock_items: lowStockCount,
      expiring_lots_count: expiringLots.length,
      dispatches_count: dispatchStats ? parseInt(dispatchStats.total, 10) || 0 : 0,
      audit_activity: recentAudit,
      pending_pos: pendingPOs,
      expiring_lots: expiringLots
    };
  } else if (userRole === 'chemist') {
    const scheduledBatches = await query(`
      SELECT pb.*, p.product_name, f.formulation_code
      FROM production_batches pb
      JOIN products p ON pb.product_id = p.id
      LEFT JOIN formulations f ON pb.formulation_id = f.id
      WHERE pb.status IN ('PLANNED', 'SCHEDULED')
      ORDER BY pb.scheduled_date ASC LIMIT 6
    `);

    const activeBatches = await query(`
      SELECT pb.*, p.product_name, f.formulation_code
      FROM production_batches pb
      JOIN products p ON pb.product_id = p.id
      LEFT JOIN formulations f ON pb.formulation_id = f.id
      WHERE pb.status = 'IN_PROGRESS'
      ORDER BY pb.start_date DESC LIMIT 6
    `);

    const recentConsumption = await query(`
      SELECT pmc.*, rm.name as material_name, pb.batch_number
      FROM production_material_consumption pmc
      LEFT JOIN raw_materials rm ON pmc.material_type = 'RAW_MATERIAL' AND pmc.material_id = rm.id
      JOIN production_batches pb ON pmc.batch_id = pb.id
      ORDER BY pmc.recorded_at DESC LIMIT 6
    `);

    roleDashboard = {
      total_formulations: formulationStats.total,
      scheduled_batches: scheduledBatches,
      active_batches: activeBatches,
      material_availability: {
        raw_materials_count: await query('SELECT COUNT(*) as count FROM raw_materials WHERE current_stock > min_stock_alert').then(r => r[0].count),
        low_materials_count: lowStockCount
      },
      pending_qa_count: batchStats ? parseInt(batchStats.qa_pending_batches, 10) || 0 : 0,
      average_yield: batchStats ? parseFloat((parseFloat(batchStats.avg_yield) || 100).toFixed(1)) : 100.0,
      recent_consumption: recentConsumption
    };
  } else if (userRole === 'store_manager') {
    const recentMovements = await query(`
      SELECT it.*, u.name as user_name
      FROM inventory_transactions it
      LEFT JOIN users u ON it.user_id = u.id
      WHERE DATE(it.created_at) = CURRENT_DATE
      ORDER BY it.created_at DESC LIMIT 6
    `);

    const upcomingSchedule = await query(`
      SELECT pb.batch_number, pb.scheduled_date, p.product_name, pb.planned_quantity
      FROM production_batches pb
      JOIN products p ON pb.product_id = p.id
      WHERE pb.status IN ('PLANNED', 'SCHEDULED')
      ORDER BY pb.scheduled_date ASC LIMIT 6
    `);

    const dispatchOrdersList = await query(`
      SELECT d.*, (SELECT COUNT(*) FROM dispatch_order_items doi WHERE doi.dispatch_order_id = d.id) as item_count
      FROM dispatch_orders d
      WHERE d.status IN ('READY', 'APPROVED')
      ORDER BY d.created_at DESC LIMIT 6
    `);

    roleDashboard = {
      pending_pos_count: pendingPOs.length,
      pending_pos: pendingPOs,
      material_inward_today: await query("SELECT COUNT(*) as c, COALESCE(SUM(quantity), 0) as q FROM stock_in WHERE DATE(received_date) = CURRENT_DATE").then(r => r[0]),
      current_stock_units: totalInventoryUnits,
      expiring_lots: expiringLots,
      stock_movements_today: recentMovements,
      dispatch_orders: dispatchOrdersList,
      production_schedule: upcomingSchedule
    };
  } else if (userRole === 'founder') {
    const qaOverview = await query(`
      SELECT 
        SUM(CASE WHEN status = 'PASSED' THEN 1 ELSE 0 END) as passed,
        SUM(CASE WHEN status = 'OVERRIDDEN' THEN 1 ELSE 0 END) as overridden,
        SUM(CASE WHEN status = 'FAILED' THEN 1 ELSE 0 END) as failed
      FROM batch_qa;
    `);

    const pendingFounderPOs = await query(`
      SELECT po.*, s.name as supplier_name, u.name as created_by_name
      FROM purchase_orders po
      JOIN suppliers s ON po.supplier_id = s.id
      LEFT JOIN users u ON po.created_by = u.id
      WHERE po.status = 'PENDING_APPROVAL'
      ORDER BY po.created_at DESC
    `);

    roleDashboard = {
      inventory_valuation: {
        total_value: totalInventoryValue,
        raw_material_value: parseFloat(rawStockSum.val) || 0,
        packaging_value: parseFloat(pkgStockSum.val) || 0,
        finished_goods_value: parseFloat(fgStockSum.val) || 0
      },
      production_summary: {
        active: batchStats ? parseInt(batchStats.active_batches, 10) || 0 : 0,
        completed: batchStats ? parseInt(batchStats.completed_batches, 10) || 0 : 0,
        average_yield: batchStats ? parseFloat((parseFloat(batchStats.avg_yield) || 100).toFixed(1)) : 100.0
      },
      purchase_summary: {
        pending_approvals: pendingFounderPOs.length,
        pending_list: pendingFounderPOs,
        total_ordered_value: await query("SELECT COALESCE(SUM(total_amount), 0) as val FROM purchase_orders WHERE status IN ('APPROVED', 'ORDERED', 'RECEIVED')").then(r => parseFloat(r[0].val))
      },
      dispatch_summary: {
        dispatched_orders: dispatchStats ? parseInt(dispatchStats.dispatched_count, 10) || 0 : 0,
        ready_orders: dispatchStats ? parseInt(dispatchStats.ready_count, 10) || 0 : 0
      },
      qa_summary: qaOverview[0] || { passed: 0, overridden: 0, failed: 0 },
      expiring_stock: expiringLots,
      important_alerts: [
        pendingFounderPOs.length > 0 ? `${pendingFounderPOs.length} Purchase Orders awaiting executive approval.` : null,
        expiringLots.length > 0 ? `${expiringLots.length} material lots expiring within 60 days.` : null,
        lowStockCount > 0 ? `${lowStockCount} raw/packaging items under reorder point.` : null
      ].filter(Boolean)
    };
  }

  return {
    kpis: {
      total_products: totalProducts,
      production_ready: totalProdReady,
      pending_labels: totalPendingLabels,
      pending_packaging: totalPendingPkg,
      total_inventory_units: totalInventoryUnits,
      inventory_value: totalInventoryValue,
      critical_stock_items: criticalStockCount,
      low_stock_items: lowStockCount,
      active_batches: batchStats ? parseInt(batchStats.active_batches, 10) || 0 : 0,
      completed_batches: batchStats ? parseInt(batchStats.completed_batches, 10) || 0 : 0,
      wastage_incidents: wstSummary ? wstSummary.count : 0,
      formulations_count: formulationStats.total
    },
    charts: {
      categories_distribution: categoriesBreakdown,
      stock_by_material_type: [
        { name: 'Raw Materials', value: parseFloat(rawStockSum.total) },
        { name: 'Packaging Materials', value: parseFloat(pkgStockSum.total) },
        { name: 'Finished Goods', value: parseFloat(fgStockSum.total) }
      ]
    },
    recent_activity: {
      transactions: recentTransactions,
      recent_audit: recentAudit
    },
    role_dashboard: roleDashboard
  };
}

module.exports = {
  getDashboardSummary
};
