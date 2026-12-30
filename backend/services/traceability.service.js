const { query } = require('../config/db');

async function searchTraceability(searchTerm) {
  if (!searchTerm || !searchTerm.trim()) {
    return {
      batches: [],
      lots: [],
      products: [],
      suppliers: []
    };
  }

  const term = `%${searchTerm.trim()}%`;

  const batches = await query(`
    SELECT pb.id, pb.batch_number, pb.status, pb.production_date, pb.planned_quantity, pb.actual_quantity, p.product_name, p.category
    FROM production_batches pb
    JOIN products p ON pb.product_id = p.id
    WHERE pb.batch_number LIKE ? OR p.product_name LIKE ?
    LIMIT 10
  `, [term, term]);

  const lots = await query(`
    SELECT ml.id, ml.lot_number, ml.material_type, ml.remaining_quantity, ml.status, ml.expiry_date, s.name as supplier_name,
      CASE 
        WHEN ml.material_type = 'RAW_MATERIAL' THEN rm.name
        WHEN ml.material_type = 'PACKAGING' THEN pm.name
      END as material_name
    FROM material_lots ml
    LEFT JOIN suppliers s ON ml.supplier_id = s.id
    LEFT JOIN raw_materials rm ON ml.material_type = 'RAW_MATERIAL' AND ml.material_id = rm.id
    LEFT JOIN packaging_materials pm ON ml.material_type = 'PACKAGING' AND ml.material_id = pm.id
    WHERE ml.lot_number LIKE ? OR rm.name LIKE ? OR pm.name LIKE ?
    LIMIT 10
  `, [term, term, term]);

  const suppliers = await query(`
    SELECT id, name, contact_person, categories_supplied, status
    FROM suppliers
    WHERE name LIKE ? OR contact_person LIKE ?
    LIMIT 10
  `, [term, term]);

  return {
    batches,
    lots,
    suppliers
  };
}

/**
 * REVERSE TRACEABILITY:
 * Finished Product / Batch Number -> Production Batch -> Consumed Material Lots -> Suppliers
 */
async function getReverseTraceability(batchNumber) {
  const batches = await query(`
    SELECT 
      pb.*,
      p.product_name,
      p.category,
      p.packaging,
      p.labels,
      p.production_schedule,
      u.name as chemist_name
    FROM production_batches pb
    JOIN products p ON pb.product_id = p.id
    LEFT JOIN users u ON pb.chemist_id = u.id
    WHERE pb.batch_number = ?
  `, [batchNumber]);

  if (!batches || batches.length === 0) return null;
  const batch = batches[0];

  // Material lots used in this batch
  const lotsUsed = await query(`
    SELECT 
      tl.quantity_used,
      tl.recorded_at,
      ml.lot_number,
      ml.material_type,
      ml.received_date,
      ml.expiry_date,
      s.name as supplier_name,
      s.contact_person as supplier_contact,
      s.email as supplier_email,
      CASE 
        WHEN ml.material_type = 'RAW_MATERIAL' THEN rm.name
        WHEN ml.material_type = 'PACKAGING' THEN pm.name
      END as material_name,
      CASE 
        WHEN ml.material_type = 'RAW_MATERIAL' THEN rm.material_code
        WHEN ml.material_type = 'PACKAGING' THEN pm.material_code
      END as material_code
    FROM traceability_links tl
    JOIN material_lots ml ON tl.material_lot_id = ml.id
    LEFT JOIN suppliers s ON ml.supplier_id = s.id
    LEFT JOIN raw_materials rm ON ml.material_type = 'RAW_MATERIAL' AND ml.material_id = rm.id
    LEFT JOIN packaging_materials pm ON ml.material_type = 'PACKAGING' AND ml.material_id = pm.id
    WHERE tl.batch_id = ?
  `, [batch.id]);

  // Finished outputs and inventory position
  const outputs = await query(`
    SELECT po.*, fg.sku, fg.current_stock as warehouse_stock, i.location
    FROM production_outputs po
    LEFT JOIN finished_goods fg ON po.finished_good_id = fg.id
    LEFT JOIN inventory i ON i.item_type = 'FINISHED_GOOD' AND i.item_id = fg.id
    WHERE po.batch_id = ?
  `, [batch.id]);

  return {
    direction: 'REVERSE',
    root: {
      type: 'BATCH',
      batch_number: batch.batch_number,
      product_name: batch.product_name,
      category: batch.category,
      status: batch.status,
      planned_quantity: batch.planned_quantity,
      actual_quantity: batch.actual_quantity,
      yield_percentage: batch.yield_percentage,
      chemist: batch.chemist_name,
      production_date: batch.production_date
    },
    ingredients_and_lots: lotsUsed,
    outputs
  };
}

/**
 * FORWARD TRACEABILITY:
 * Material Lot Number -> Batches where consumed -> Finished Goods produced -> Current Warehouse inventory
 */
async function getForwardTraceability(lotNumber) {
  const lots = await query(`
    SELECT 
      ml.*,
      s.name as supplier_name,
      s.contact_person,
      s.email,
      CASE 
        WHEN ml.material_type = 'RAW_MATERIAL' THEN rm.name
        WHEN ml.material_type = 'PACKAGING' THEN pm.name
      END as material_name,
      CASE 
        WHEN ml.material_type = 'RAW_MATERIAL' THEN rm.material_code
        WHEN ml.material_type = 'PACKAGING' THEN pm.material_code
      END as material_code,
      CASE 
        WHEN ml.material_type = 'RAW_MATERIAL' THEN rm.unit
        WHEN ml.material_type = 'PACKAGING' THEN pm.unit
      END as unit
    FROM material_lots ml
    LEFT JOIN suppliers s ON ml.supplier_id = s.id
    LEFT JOIN raw_materials rm ON ml.material_type = 'RAW_MATERIAL' AND ml.material_id = rm.id
    LEFT JOIN packaging_materials pm ON ml.material_type = 'PACKAGING' AND ml.material_id = pm.id
    WHERE ml.lot_number = ?
  `, [lotNumber]);

  if (!lots || lots.length === 0) return null;
  const lot = lots[0];

  // Find all batches that used this lot
  const batches = await query(`
    SELECT 
      tl.quantity_used,
      tl.recorded_at as consumption_time,
      pb.id as batch_id,
      pb.batch_number,
      pb.status as batch_status,
      pb.actual_quantity,
      pb.yield_percentage,
      p.product_name,
      p.category,
      p.packaging,
      p.labels
    FROM traceability_links tl
    JOIN production_batches pb ON tl.batch_id = pb.id
    JOIN products p ON pb.product_id = p.id
    WHERE tl.material_lot_id = ?
  `, [lot.id]);

  // For each batch, get inventory positioning
  const batchesWithStock = await Promise.all(
    batches.map(async (b) => {
      const inv = await query(`
        SELECT i.current_stock, i.location, fg.sku
        FROM production_outputs po
        JOIN finished_goods fg ON po.finished_good_id = fg.id
        LEFT JOIN inventory i ON i.item_type = 'FINISHED_GOOD' AND i.item_id = fg.id
        WHERE po.batch_id = ?
      `, [b.batch_id]);
      return {
        ...b,
        inventory_distribution: inv
      };
    })
  );

  return {
    direction: 'FORWARD',
    root: {
      type: 'LOT',
      lot_number: lot.lot_number,
      material_name: lot.material_name,
      material_code: lot.material_code,
      material_type: lot.material_type,
      initial_quantity: lot.initial_quantity,
      remaining_quantity: lot.remaining_quantity,
      unit: lot.unit,
      received_date: lot.received_date,
      expiry_date: lot.expiry_date,
      supplier_name: lot.supplier_name
    },
    downstream_batches: batchesWithStock
  };
}

module.exports = {
  searchTraceability,
  getReverseTraceability,
  getForwardTraceability
};
