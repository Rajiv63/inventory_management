const { query } = require('../config/db');

async function globalSearch(keyword) {
  if (!keyword || !keyword.trim()) {
    return {
      products: [],
      batches: [],
      raw_materials: [],
      packaging: [],
      suppliers: []
    };
  }

  const term = `%${keyword.trim()}%`;

  const products = await query(`
    SELECT id, product_name, category, production_schedule, labels, label_status, packaging, packaging_status
    FROM products
    WHERE is_active = TRUE AND (product_name LIKE ? OR category LIKE ?)
    LIMIT 8
  `, [term, term]);

  const batches = await query(`
    SELECT pb.id, pb.batch_number, pb.status, pb.production_date, p.product_name
    FROM production_batches pb
    JOIN products p ON pb.product_id = p.id
    WHERE pb.batch_number LIKE ? OR p.product_name LIKE ?
    LIMIT 6
  `, [term, term]);

  const rawMaterials = await query(`
    SELECT id, material_code, name, category, current_stock, unit
    FROM raw_materials
    WHERE name LIKE ? OR material_code LIKE ? OR category LIKE ?
    LIMIT 6
  `, [term, term, term]);

  const packaging = await query(`
    SELECT id, material_code, name, type, current_stock, unit
    FROM packaging_materials
    WHERE name LIKE ? OR material_code LIKE ? OR type LIKE ?
    LIMIT 6
  `, [term, term, term]);

  const suppliers = await query(`
    SELECT id, name, contact_person, categories_supplied, status
    FROM suppliers
    WHERE name LIKE ? OR contact_person LIKE ?
    LIMIT 5
  `, [term, term]);

  return {
    products,
    batches,
    raw_materials: rawMaterials,
    packaging,
    suppliers
  };
}

module.exports = {
  globalSearch
};
