const { query, executeTransaction } = require('../config/db');
const { logAudit } = require('./audit.service');

/**
 * Get list of formulations with product details and latest active version
 */
async function getFormulations(params = {}) {
  const { search, product_id, status } = params;
  let sql = `
    SELECT f.*, p.product_name, p.category as product_category,
           u.name as creator_name,
           (SELECT COUNT(*) FROM formulation_items fi WHERE fi.formulation_id = f.id) as item_count
    FROM formulations f
    JOIN products p ON f.product_id = p.id
    LEFT JOIN users u ON f.created_by = u.id
    WHERE 1=1
  `;
  const sqlParams = [];

  if (product_id) {
    sql += ' AND f.product_id = ?';
    sqlParams.push(product_id);
  }

  if (status) {
    sql += ' AND f.status = ?';
    sqlParams.push(status);
  }

  if (search) {
    sql += ' AND (p.product_name LIKE ? OR f.formulation_code LIKE ?)';
    const term = `%${search.trim()}%`;
    sqlParams.push(term, term);
  }

  sql += ' ORDER BY f.product_id ASC, f.version DESC';
  return await query(sql, sqlParams);
}

/**
 * Get detailed formulation with all raw and packaging material items
 */
async function getFormulationById(id) {
  const [rows] = await query(
    `SELECT f.*, p.product_name, p.category as product_category, u.name as creator_name
     FROM formulations f
     JOIN products p ON f.product_id = p.id
     LEFT JOIN users u ON f.created_by = u.id
     WHERE f.id = ?`,
    [id]
  );
  if (!rows) return null;
  const formulation = rows;

  // Fetch items with material metadata
  const items = await query(
    `SELECT fi.*,
       CASE 
         WHEN fi.material_type = 'RAW_MATERIAL' THEN rm.name
         ELSE pm.name
       END as material_name,
       CASE 
         WHEN fi.material_type = 'RAW_MATERIAL' THEN rm.material_code
         ELSE pm.material_code
       END as material_code,
       CASE 
         WHEN fi.material_type = 'RAW_MATERIAL' THEN rm.current_stock
         ELSE pm.current_stock
       END as current_stock
     FROM formulation_items fi
     LEFT JOIN raw_materials rm ON fi.material_type = 'RAW_MATERIAL' AND fi.material_id = rm.id
     LEFT JOIN packaging_materials pm ON fi.material_type = 'PACKAGING' AND fi.material_id = pm.id
     WHERE fi.formulation_id = ?
     ORDER BY fi.sequence ASC, fi.id ASC`,
    [id]
  );

  formulation.items = items;
  return formulation;
}

/**
 * Get all historical versions of formulation for a specific product
 */
async function getFormulationVersions(productId) {
  return await query(
    `SELECT f.id, f.product_id, f.formulation_code, f.version, f.batch_size, f.unit,
            f.status, f.created_at, u.name as creator_name,
            (SELECT COUNT(*) FROM formulation_items fi WHERE fi.formulation_id = f.id) as item_count
     FROM formulations f
     LEFT JOIN users u ON f.created_by = u.id
     WHERE f.product_id = ?
     ORDER BY f.version DESC`,
    [productId]
  );
}

/**
 * Create a new formulation (Version 1)
 */
async function createFormulation(payload, userId, ipAddress) {
  const { product_id, formulation_code, batch_size = 100, unit = 'kg', instructions, items = [] } = payload;
  if (!product_id) throw new Error('Product ID is required.');
  if (!formulation_code) throw new Error('Formulation Code is required.');

  return await executeTransaction(async (conn) => {
    // Check if formulation code exists
    const [existingCode] = await conn.query('SELECT id FROM formulations WHERE formulation_code = ?', [formulation_code]);
    if (existingCode && existingCode.length > 0) {
      throw new Error(`Formulation code '${formulation_code}' is already in use.`);
    }

    // Determine initial version
    const [existingVersions] = await conn.query(
      'SELECT MAX(version) as max_v FROM formulations WHERE product_id = ?',
      [product_id]
    );
    const version = (existingVersions[0].max_v || 0) + 1;

    const [insert] = await conn.query(
      `INSERT INTO formulations (product_id, formulation_code, version, batch_size, unit, instructions, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE', ?)`,
      [product_id, formulation_code.trim(), version, parseFloat(batch_size) || 100, unit, instructions || null, userId]
    );
    const formulationId = insert.insertId;

    // Insert BOM items
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      await conn.query(
        `INSERT INTO formulation_items (formulation_id, material_type, material_id, quantity, unit, tolerance_percent, sequence, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          formulationId,
          it.material_type || 'RAW_MATERIAL',
          it.material_id,
          parseFloat(it.quantity) || 0,
          it.unit || 'kg',
          parseFloat(it.tolerance_percent) || 0,
          i + 1,
          it.notes || null
        ]
      );
    }

    await logAudit(conn, {
      userId,
      action: 'CREATE_FORMULATION',
      entityType: 'FORMULATION',
      entityId: formulationId,
      newValue: { product_id, formulation_code, version, batch_size, itemsCount: items.length },
      ipAddress
    });

    return formulationId;
  });
}

/**
 * Edit / Version an existing formulation.
 * Creates the next sequential version (e.g. v2, v3) preserving historical versions.
 */
async function updateFormulation(id, payload, userId, ipAddress) {
  const current = await getFormulationById(id);
  if (!current) throw new Error(`Formulation #${id} not found.`);

  const { batch_size, unit, instructions, status, items = [], create_new_version = true } = payload;

  return await executeTransaction(async (conn) => {
    if (create_new_version) {
      // Find highest version for this product
      const [vRows] = await conn.query(
        'SELECT MAX(version) as max_v FROM formulations WHERE product_id = ?',
        [current.product_id]
      );
      const nextVersion = (vRows[0].max_v || current.version) + 1;
      const nextCode = `${current.formulation_code.split('-v')[0]}-v${nextVersion}`;

      // Archive previous version
      await conn.query("UPDATE formulations SET status = 'ARCHIVED' WHERE id = ?", [id]);

      // Insert new version
      const [insert] = await conn.query(
        `INSERT INTO formulations (product_id, formulation_code, version, batch_size, unit, instructions, status, created_by, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?)`,
        [
          current.product_id,
          nextCode,
          nextVersion,
          parseFloat(batch_size) || current.batch_size,
          unit || current.unit,
          instructions !== undefined ? instructions : current.instructions,
          userId,
          userId
        ]
      );
      const newId = insert.insertId;

      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        await conn.query(
          `INSERT INTO formulation_items (formulation_id, material_type, material_id, quantity, unit, tolerance_percent, sequence, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            newId,
            it.material_type || 'RAW_MATERIAL',
            it.material_id,
            parseFloat(it.quantity) || 0,
            it.unit || 'kg',
            parseFloat(it.tolerance_percent) || 0,
            i + 1,
            it.notes || null
          ]
        );
      }

      await logAudit(conn, {
        userId,
        action: 'VERSION_FORMULATION',
        entityType: 'FORMULATION',
        entityId: newId,
        oldValue: { oldFormulationId: id, version: current.version },
        newValue: { newFormulationId: newId, version: nextVersion, code: nextCode },
        ipAddress
      });

      return newId;
    } else {
      // In-place update (e.g. instructions or status toggle)
      await conn.query(
        `UPDATE formulations SET instructions = ?, status = ?, batch_size = ?, unit = ?, updated_by = ? WHERE id = ?`,
        [
          instructions !== undefined ? instructions : current.instructions,
          status || current.status,
          parseFloat(batch_size) || current.batch_size,
          unit || current.unit,
          userId,
          id
        ]
      );

      await logAudit(conn, {
        userId,
        action: 'EDIT_FORMULATION',
        entityType: 'FORMULATION',
        entityId: id,
        oldValue: { instructions: current.instructions, status: current.status },
        newValue: { instructions, status },
        ipAddress
      });

      return id;
    }
  });
}

module.exports = {
  getFormulations,
  getFormulationById,
  getFormulationVersions,
  createFormulation,
  updateFormulation
};
