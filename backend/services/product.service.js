const { query, executeTransaction } = require('../config/db');
const { getPagination, formatPaginatedResponse } = require('../utils/pagination');
const { logAudit } = require('./audit.service');

const CATEGORY_PREFIX_MAP = {
  'SHAMPOO': 'SHAM',
  'CONDITIONER': 'COND',
  'FACE WASH': 'FWSH',
  'HAIR OIL': 'HOIL',
  'HAIR SERUM': 'HSER',
  'FACE SERUM': 'FSER',
  'FACE PACK': 'FPAC',
  'FACE SCRUB': 'FSCR',
  'CREAM': 'CRM',
  'FACE CREAM/MOISTURISER BOTH': 'FCRM',
  'COSMETIC COLOUR': 'COL',
  'GEL': 'GEL',
  'MOISTURIER': 'MST',
  'BODY LOTION': 'BLOT',
  'BODY BUTTER': 'BBUT',
  'BODY OIL': 'BOIL',
  'BODY WASH': 'BWSH',
  'BODY SCRUB': 'BSCR',
  'GENERAL': 'GEN'
};

function getCategoryPrefix(category) {
  if (!category) return 'GEN';
  const clean = category.trim().toUpperCase();
  if (CATEGORY_PREFIX_MAP[clean]) return CATEGORY_PREFIX_MAP[clean];
  const alpha = clean.replace(/[^A-Z0-9]/g, '');
  return alpha.slice(0, 4) || 'GEN';
}

/**
 * Deterministically generates the next product code for a given category.
 * Follows the pattern: PRD-{CATEGORY_SHORT_CODE}-{SEQ_3_DIGITS}
 */
async function generateNextProductCode(connOrPool, category) {
  const prefix = getCategoryPrefix(category);
  const pattern = `PRD-${prefix}-%`;
  const executor = connOrPool || { query };

  const [rows] = await executor.query(
    'SELECT product_code FROM products WHERE product_code LIKE ? ORDER BY id DESC',
    [pattern]
  );

  let maxNum = 0;
  for (const r of rows) {
    if (!r.product_code) continue;
    const parts = r.product_code.split('-');
    const lastPart = parts[parts.length - 1];
    const num = parseInt(lastPart, 10);
    if (!isNaN(num) && num > maxNum) {
      maxNum = num;
    }
  }

  let nextNum = maxNum + 1;
  let candidate = `PRD-${prefix}-${String(nextNum).padStart(3, '0')}`;

  // Collision prevention loop
  while (true) {
    const [existing] = await executor.query(
      'SELECT id FROM products WHERE product_code = ?',
      [candidate]
    );
    if (!existing || existing.length === 0) {
      break;
    }
    nextNum++;
    candidate = `PRD-${prefix}-${String(nextNum).padStart(3, '0')}`;
  }

  return candidate;
}

async function getProducts(req) {
  const { page, limit, offset } = getPagination(req, 12);
  const {
    search,
    product_code,
    product_name,
    category,
    production_status,
    label_status,
    packaging_status,
    is_active
  } = req.query;

  let whereClauses = [];
  let params = [];

  if (is_active !== undefined && is_active !== '' && is_active !== 'all') {
    whereClauses.push('is_active = ?');
    params.push(is_active === 'true' || is_active === '1' || is_active === 1 ? 1 : 0);
  }

  if (category && category !== 'all') {
    whereClauses.push('category = ?');
    params.push(category);
  }

  if (production_status && production_status !== 'all') {
    whereClauses.push('production_status = ?');
    params.push(production_status);
  }

  if (label_status && label_status !== 'all') {
    whereClauses.push('label_status = ?');
    params.push(label_status);
  }

  if (packaging_status && packaging_status !== 'all') {
    whereClauses.push('packaging_status = ?');
    params.push(packaging_status);
  }

  if (product_code && product_code.trim()) {
    whereClauses.push('product_code LIKE ?');
    params.push(`%${product_code.trim()}%`);
  }

  if (product_name && product_name.trim()) {
    whereClauses.push('product_name LIKE ?');
    params.push(`%${product_name.trim()}%`);
  }

  if (search && search.trim()) {
    const term = `%${search.trim()}%`;
    whereClauses.push('(product_code LIKE ? OR product_name LIKE ? OR category LIKE ? OR packaging LIKE ? OR labels LIKE ?)');
    params.push(term, term, term, term, term);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

  const countSql = `SELECT COUNT(*) as total FROM products ${whereSql}`;
  const [countRes] = await query(countSql, params);
  const total = countRes ? countRes.total : 0;

  const dataSql = `
    SELECT 
      id,
      product_code,
      product_name,
      category,
      production_status,
      production_schedule,
      labels,
      label_status,
      packaging,
      packaging_status,
      is_active,
      created_at,
      updated_at
    FROM products
    ${whereSql}
    ORDER BY id ASC
    LIMIT ? OFFSET ?
  `;

  const rows = await query(dataSql, [...params, limit, offset]);

  return formatPaginatedResponse(rows, total, page, limit);
}

async function getProductById(idOrCode) {
  let rows;
  // If numeric ID, search by ID; also allow search by product_code
  if (!isNaN(idOrCode) && String(idOrCode).trim() !== '') {
    rows = await query('SELECT * FROM products WHERE id = ? OR product_code = ?', [idOrCode, idOrCode]);
  } else {
    rows = await query('SELECT * FROM products WHERE product_code = ?', [idOrCode]);
  }

  if (!rows || rows.length === 0) {
    return null;
  }
  const product = rows[0];
  const prodId = product.id;

  // Also fetch production batch count or active batches
  const batches = await query(
    'SELECT id, batch_number, status, planned_quantity, actual_quantity, production_date FROM production_batches WHERE product_id = ? ORDER BY created_at DESC LIMIT 5',
    [prodId]
  );

  // Also fetch finished goods inventory if existing
  const finishedGoods = await query(
    'SELECT id, sku, batch_number, current_stock, unit, mrp FROM finished_goods WHERE product_id = ?',
    [prodId]
  );

  return {
    ...product,
    recent_batches: batches,
    finished_goods: finishedGoods
  };
}

async function getCategories() {
  // Query from central categories table first
  const rows = await query(
    'SELECT name FROM categories WHERE type = "PRODUCT" ORDER BY name ASC'
  );

  if (rows && rows.length > 0) {
    return rows.map(r => r.name);
  }

  // Fallback to distinct categories in products table
  const fallback = await query(
    'SELECT DISTINCT category FROM products WHERE category IS NOT NULL AND category != "" ORDER BY category ASC'
  );
  return fallback.map(r => r.category);
}

async function getDistinctStatuses() {
  const prodStatus = await query(
    'SELECT DISTINCT production_status FROM products WHERE production_status IS NOT NULL AND production_status != "" ORDER BY production_status ASC'
  );
  const labelStatus = await query(
    'SELECT DISTINCT label_status FROM products WHERE label_status IS NOT NULL AND label_status != "" ORDER BY label_status ASC'
  );
  const pkgStatus = await query(
    'SELECT DISTINCT packaging_status FROM products WHERE packaging_status IS NOT NULL AND packaging_status != "" ORDER BY packaging_status ASC'
  );

  return {
    production_statuses: prodStatus.map(r => r.production_status),
    label_statuses: labelStatus.map(r => r.label_status),
    packaging_statuses: pkgStatus.map(r => r.packaging_status)
  };
}

async function createProduct(payload, userId, ipAddress) {
  const {
    product_code: rawProductCode,
    product_name,
    category = 'GENERAL',
    production_status,
    production_schedule,
    labels,
    label_status,
    packaging,
    packaging_status,
    is_active = true
  } = payload;

  if (!product_name || !product_name.trim()) {
    throw new Error('Product name is required.');
  }

  const cleanCategory = (category && category.trim()) ? category.trim() : 'GENERAL';

  const result = await executeTransaction(async (conn) => {
    let finalCode = rawProductCode ? String(rawProductCode).trim().toUpperCase() : null;

    if (finalCode) {
      if (finalCode.length > 50) {
        throw new Error('Product code exceeds maximum length of 50 characters.');
      }
      if (!/^[A-Za-z0-9_\-\.]+$/.test(finalCode)) {
        throw new Error('Product code contains invalid characters. Use alphanumeric characters, hyphens, and underscores.');
      }
      const [existing] = await conn.query('SELECT id FROM products WHERE product_code = ?', [finalCode]);
      if (existing && existing.length > 0) {
        throw new Error(`Product code '${finalCode}' already exists in database.`);
      }
    } else {
      // Deterministically generate product_code
      finalCode = await generateNextProductCode(conn, cleanCategory);
    }

    // Ensure category exists in categories table
    await conn.query(
      `INSERT IGNORE INTO categories (name, type, description)
       VALUES (?, 'PRODUCT', CONCAT(?, ' formulation product category'))`,
      [cleanCategory, cleanCategory]
    );

    const insertSql = `
      INSERT INTO products (
        product_code,
        product_name,
        category,
        production_status,
        production_schedule,
        labels,
        label_status,
        packaging,
        packaging_status,
        is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    const [res] = await conn.query(insertSql, [
      finalCode,
      product_name.trim(),
      cleanCategory,
      production_status ? production_status.trim() : null,
      production_schedule ? production_schedule.trim() : null,
      labels ? labels.trim() : null,
      label_status ? label_status.trim() : null,
      packaging ? packaging.trim() : null,
      packaging_status ? packaging_status.trim() : null,
      is_active !== undefined ? (is_active ? 1 : 0) : 1
    ]);

    const newId = res.insertId;

    await logAudit(conn, {
      userId,
      action: 'PRODUCT_CREATED',
      entityType: 'PRODUCT',
      entityId: newId,
      newValue: {
        id: newId,
        product_code: finalCode,
        product_name: product_name.trim(),
        category: cleanCategory,
        source: 'MANUAL_FORM'
      },
      ipAddress
    });

    return newId;
  });

  return getProductById(result);
}

async function updateProduct(id, payload, userId, ipAddress) {
  const current = await getProductById(id);
  if (!current) {
    throw new Error(`Product with ID ${id} not found.`);
  }

  const {
    product_code: rawCode,
    product_name,
    category,
    production_status,
    production_schedule,
    labels,
    label_status,
    packaging,
    packaging_status,
    is_active
  } = payload;

  await executeTransaction(async (conn) => {
    let finalCode = current.product_code;
    if (rawCode && rawCode.trim()) {
      const candidateCode = rawCode.trim().toUpperCase();
      if (candidateCode !== current.product_code) {
        if (candidateCode.length > 50) {
          throw new Error('Product code exceeds maximum length of 50 characters.');
        }
        if (!/^[A-Za-z0-9_\-\.]+$/.test(candidateCode)) {
          throw new Error('Product code contains invalid characters.');
        }
        const [existing] = await conn.query(
          'SELECT id FROM products WHERE product_code = ? AND id != ?',
          [candidateCode, current.id]
        );
        if (existing && existing.length > 0) {
          throw new Error(`Product code '${candidateCode}' is already taken by another product.`);
        }
        finalCode = candidateCode;
      }
    }

    const cleanCategory = category !== undefined ? (category ? category.trim() : 'GENERAL') : current.category;

    if (cleanCategory) {
      await conn.query(
        `INSERT IGNORE INTO categories (name, type, description)
         VALUES (?, 'PRODUCT', CONCAT(?, ' formulation product category'))`,
        [cleanCategory, cleanCategory]
      );
    }

    const updateSql = `
      UPDATE products SET
        product_code = ?,
        product_name = COALESCE(?, product_name),
        category = ?,
        production_status = ?,
        production_schedule = ?,
        labels = ?,
        label_status = ?,
        packaging = ?,
        packaging_status = ?,
        is_active = COALESCE(?, is_active)
      WHERE id = ?
    `;

    await conn.query(updateSql, [
      finalCode,
      product_name ? product_name.trim() : null,
      cleanCategory,
      production_status !== undefined ? (production_status ? production_status.trim() : null) : current.production_status,
      production_schedule !== undefined ? (production_schedule ? production_schedule.trim() : null) : current.production_schedule,
      labels !== undefined ? (labels ? labels.trim() : null) : current.labels,
      label_status !== undefined ? (label_status ? label_status.trim() : null) : current.label_status,
      packaging !== undefined ? (packaging ? packaging.trim() : null) : current.packaging,
      packaging_status !== undefined ? (packaging_status ? packaging_status.trim() : null) : current.packaging_status,
      is_active !== undefined ? (is_active ? 1 : 0) : null,
      current.id
    ]);

    await logAudit(conn, {
      userId,
      action: 'PRODUCT_UPDATED',
      entityType: 'PRODUCT',
      entityId: current.id,
      oldValue: {
        product_code: current.product_code,
        product_name: current.product_name,
        category: current.category,
        production_status: current.production_status,
        label_status: current.label_status,
        packaging_status: current.packaging_status,
        is_active: current.is_active
      },
      newValue: {
        ...payload,
        product_code: finalCode,
        source: 'MANUAL_FORM'
      },
      ipAddress
    });
  });

  return getProductById(current.id);
}

async function toggleProductStatus(id, isActive, userId, ipAddress) {
  const current = await getProductById(id);
  if (!current) throw new Error(`Product with ID ${id} not found.`);

  const activeVal = (isActive === true || isActive === 1 || isActive === 'true' || isActive === '1') ? 1 : 0;
  await executeTransaction(async (conn) => {
    await conn.query('UPDATE products SET is_active = ? WHERE id = ?', [activeVal, current.id]);

    await logAudit(conn, {
      userId,
      action: activeVal ? 'PRODUCT_ACTIVATED' : 'PRODUCT_DEACTIVATED',
      entityType: 'PRODUCT',
      entityId: current.id,
      oldValue: { is_active: current.is_active },
      newValue: { is_active: activeVal },
      ipAddress
    });
  });

  return getProductById(current.id);
}

async function deleteProduct(id, userId, ipAddress) {
  const current = await getProductById(id);
  if (!current) throw new Error(`Product with ID ${id} not found.`);

  // Check relational integrity across all downstream modules
  const [batches] = await query('SELECT COUNT(*) as count FROM production_batches WHERE product_id = ?', [current.id]);
  const [fg] = await query('SELECT COUNT(*) as count FROM finished_goods WHERE product_id = ?', [current.id]);
  const [formulations] = await query('SELECT COUNT(*) as count FROM formulations WHERE product_id = ?', [current.id]);
  const [dispatches] = await query('SELECT COUNT(*) as count FROM dispatch_order_items WHERE product_id = ?', [current.id]);

  const hasReferences = (batches && batches.count > 0) ||
                        (fg && fg.count > 0) ||
                        (formulations && formulations.count > 0) ||
                        (dispatches && dispatches.count > 0);

  if (hasReferences) {
    // Relational references exist: enforce non-destructive deactivation
    await toggleProductStatus(current.id, false, userId, ipAddress);
    return {
      deleted: false,
      deactivated: true,
      message: 'Product has active downstream records (batches, formulations, or finished goods). Safe deactivation enforced instead of destructive deletion.'
    };
  }

  // Safe hard delete for unreferenced test/draft products
  await executeTransaction(async (conn) => {
    await conn.query('DELETE FROM products WHERE id = ?', [current.id]);
    await logAudit(conn, {
      userId,
      action: 'DELETE_PRODUCT',
      entityType: 'PRODUCT',
      entityId: current.id,
      oldValue: current,
      ipAddress
    });
  });

  return { deleted: true, id: current.id };
}

module.exports = {
  getProducts,
  getProductById,
  getCategories,
  getDistinctStatuses,
  createProduct,
  updateProduct,
  toggleProductStatus,
  deleteProduct,
  generateNextProductCode
};
