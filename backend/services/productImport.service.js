
const xlsx = require('xlsx');
const path = require('path');
const { query, executeTransaction } = require('../config/db');
const { logAudit } = require('./audit.service');

// Expected and recognized headers (canonical and friendly aliases)
const HEADER_MAP = {
  // Product Code
  'product_code': 'product_code',
  'product code': 'product_code',
  'code': 'product_code',
  'sku': 'product_code',
  'product_sku': 'product_code',

  // Product Name
  'product_name': 'product_name',
  'product name': 'product_name',
  'product': 'product_name',
  'name': 'product_name',
  'formulation': 'product_name',
  'formulation_name': 'product_name',

  // Category
  'category': 'category',
  'product_category': 'category',

  // Production Status / Schedule
  'production_status': 'production_status',
  'production status': 'production_status',
  'production': 'production_status',
  'production_schedule': 'production_schedule',
  'production schedule': 'production_schedule',
  'schedule': 'production_schedule',

  // Labels
  'labels': 'labels',
  'label': 'labels',
  'label_status': 'label_status',
  'label status': 'label_status',

  // Packaging
  'packaging': 'packaging',
  'package': 'packaging',
  'packaging_status': 'packaging_status',
  'packaging status': 'packaging_status',

  // Active
  'is_active': 'is_active',
  'is active': 'is_active',
  'active': 'is_active',
  'status': 'is_active'
};

/**
 * Normalizes string header
 */
function normalizeHeader(raw) {
  if (!raw) return '';
  return String(raw).trim().toLowerCase().replace(/[\r\n\t]+/g, ' ');
}

/**
 * Parses boolean values strictly and safely
 */
function parseBoolean(val) {
  if (val === undefined || val === null || val === '') return { value: true, valid: true };
  if (typeof val === 'boolean') return { value: val, valid: true };
  if (typeof val === 'number') {
    if (val === 1) return { value: true, valid: true };
    if (val === 0) return { value: false, valid: true };
    return { value: null, valid: false };
  }
  const s = String(val).trim().toLowerCase();
  if (['true', '1', 'yes', 'y', 'active'].includes(s)) return { value: true, valid: true };
  if (['false', '0', 'no', 'n', 'inactive', 'deactivated'].includes(s)) return { value: false, valid: true };
  return { value: null, valid: false };
}

/**
 * Clean and trim string
 */
function cleanString(val) {
  if (val === undefined || val === null) return null;
  const s = String(val).trim();
  return s.length > 0 ? s : null;
}

/**
 * Auto-generate a product_code from a product name.
 * e.g. "Scalp Microbiome Balancing Shampoo" → "PRD-SCALP-MICR-001"
 * Uses first two meaningful words, uppercased, max 4 chars each, plus a counter suffix.
 */
function generateProductCode(productName, counter) {
  if (!productName) return `PRD-${String(counter).padStart(3, '0')}`;
  const slug = String(productName)
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, '')
    .trim()
    .split(/\s+/)
    .filter(w => w.length > 1)
    .slice(0, 2)
    .map(w => w.slice(0, 4))
    .join('-');
  return `PRD-${slug || 'ITEM'}-${String(counter).padStart(3, '0')}`;
}

/**
 * Parses buffer or array into standardized raw row objects
 */
function parseSpreadsheet(buffer, filename = 'products.xlsx') {
  let workbook;
  try {
    workbook = xlsx.read(buffer, {
      type: 'buffer',
      cellDates: true,
      cellNF: false,
      cellText: true
    });
  } catch (err) {
    throw new Error(`Failed to parse Excel file: ${err.message}`);
  }

  if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
    throw new Error('Excel workbook contains no sheets.');
  }

  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) {
    throw new Error(`Sheet '${sheetName}' is empty or invalid.`);
  }

  // Convert sheet to JSON rows with raw headers
  const rawRows = xlsx.utils.sheet_to_json(sheet, {
    header: 1,
    defval: '',
    blankrows: false
  });

  if (rawRows.length === 0) {
    throw new Error('Excel file is completely empty.');
  }

  // Find header row (first non-empty row)
  let headerIndex = -1;
  let headers = [];
  for (let i = 0; i < rawRows.length; i++) {
    const row = rawRows[i];
    if (row && row.some(cell => String(cell).trim().length > 0)) {
      headerIndex = i;
      headers = row.map(h => normalizeHeader(h));
      break;
    }
  }

  if (headerIndex === -1 || headers.length === 0) {
    throw new Error('No valid header row found in Excel file.');
  }

  // Map headers to canonical fields
  const colIndexToField = {};
  let hasProductNameHeader = false;

  headers.forEach((h, idx) => {
    const canonical = HEADER_MAP[h];
    if (canonical) {
      colIndexToField[idx] = canonical;
      if (canonical === 'product_name') hasProductNameHeader = true;
    }
  });

  // product_code is OPTIONAL — will be auto-generated when absent
  if (!hasProductNameHeader) {
    throw new Error("Missing required header: 'product_name' (or 'Product Name', 'Product', 'Name')");
  }

  // Parse data rows
  const parsedRows = [];
  for (let r = headerIndex + 1; r < rawRows.length; r++) {
    const rawRow = rawRows[r];
    if (!rawRow || !rawRow.some(cell => String(cell).trim().length > 0)) {
      // Empty row, skip
      continue;
    }

    const rowObj = {
      _row_number: r + 1 // 1-indexed Excel row number
    };

    headers.forEach((_, colIdx) => {
      const field = colIndexToField[colIdx];
      if (field) {
        rowObj[field] = rawRow[colIdx] !== undefined ? rawRow[colIdx] : '';
      }
    });

    parsedRows.push(rowObj);
  }

  return { parsedRows, headers };
}

/**
 * Validates rows, checks in-file duplicates, and compares against existing DB products.
 */
async function generatePreview(rows, mode = 'upsert') {
  const normMode = mode === 'create_only' ? 'create_only' : 'upsert';

  if (!rows || rows.length === 0) {
    return {
      summary: {
        total_rows: 0,
        valid_rows: 0,
        invalid_rows: 0,
        new_products: 0,
        existing_products: 0,
        duplicate_rows: 0,
        errors_count: 0
      },
      preview: [],
      can_commit: false
    };
  }

  // 1. First pass: resolve/auto-generate product_codes and track duplicates
  let autoCodeCounter = 1;
  const resolvedRows = rows.map((row, idx) => {
    const rawCode = cleanString(row.product_code);
    let resolvedCode = rawCode ? rawCode.toUpperCase() : null;
    if (!resolvedCode) {
      // Auto-generate from product_name
      resolvedCode = generateProductCode(cleanString(row.product_name), autoCodeCounter++);
    }
    return { ...row, _resolved_code: resolvedCode };
  });

  const codeToRowNumbers = {};
  resolvedRows.forEach((row, idx) => {
    const code = row._resolved_code;
    const rowNum = row._row_number || idx + 2;
    if (code) {
      if (!codeToRowNumbers[code]) codeToRowNumbers[code] = [];
      codeToRowNumbers[code].push(rowNum);
    }
  });

  // 2. Fetch all existing products from DB for lookup
  const existingDbProducts = await query(
    'SELECT id, product_code, product_name, category, is_active FROM products'
  );
  const dbProductMap = new Map();
  existingDbProducts.forEach(p => {
    if (p.product_code) {
      dbProductMap.set(p.product_code.toUpperCase(), p);
    }
  });

  // 3. Evaluate each row
  const previewItems = [];
  let totalRows = 0;
  let validRows = 0;
  let invalidRows = 0;
  let newProducts = 0;
  let existingProducts = 0;
  let duplicateExcelRows = 0;
  let rowsWithErrors = 0;

  for (let i = 0; i < resolvedRows.length; i++) {
    const raw = resolvedRows[i];
    const rowNum = raw._row_number || i + 2;
    totalRows++;

    const errors = [];
    const productCode = raw._resolved_code; // already resolved/generated above
    const wasAutoGenerated = !cleanString(raw.product_code); // true if no code in sheet
    const rawName = cleanString(raw.product_name);
    const rawCategory = cleanString(raw.category);
    const rawProdStatus = cleanString(raw.production_status);
    const rawProdSched = cleanString(raw.production_schedule);
    const rawLabels = cleanString(raw.labels);
    const rawLabelStatus = cleanString(raw.label_status);
    const rawPackaging = cleanString(raw.packaging);
    const rawPackagingStatus = cleanString(raw.packaging_status);

    // Validate resolved product_code length/characters
    if (productCode.length > 50) {
      errors.push(`product_code '${productCode}' exceeds maximum length of 50 characters.`);
    } else if (!/^[A-Za-z0-9_\-\.]+$/.test(productCode)) {
      errors.push(`product_code '${productCode}' contains invalid characters (allowed: alphanumeric, hyphen, underscore, dot).`);
    }

    // Check in-file duplicate codes (only for explicitly supplied codes)
    if (!wasAutoGenerated && codeToRowNumbers[productCode] && codeToRowNumbers[productCode].length > 1) {
      duplicateExcelRows++;
      errors.push(`Duplicate product_code '${productCode}' detected inside import file (rows: ${codeToRowNumbers[productCode].join(', ')}).`);
    }

    // Validate product_name
    let productName = null;
    if (!rawName) {
      errors.push('product_name is missing or empty.');
    } else {
      productName = rawName;
      if (productName.length > 255) {
        errors.push('product_name exceeds maximum length of 255 characters.');
      }
    }

    // Validate category
    let category = rawCategory || 'GENERAL';
    if (category.length > 100) {
      errors.push('category exceeds maximum length of 100 characters.');
    }

    // Validate is_active
    const activeParsed = parseBoolean(raw.is_active);
    if (!activeParsed.valid) {
      errors.push(`Invalid boolean value '${raw.is_active}' for is_active. Accepted: TRUE/FALSE, 1/0, ACTIVE/INACTIVE.`);
    }
    const isActive = activeParsed.value;

    // Check against DB — match by product_code first, then fallback to product_name
    let action = 'CREATE';
    let dbMatch = null;
    dbMatch = dbProductMap.get(productCode);
    if (!dbMatch && productName) {
      // Fallback: match by product_name (case-insensitive)
      const nameLower = productName.toLowerCase();
      for (const [, p] of dbProductMap) {
        if (p.product_name && p.product_name.toLowerCase() === nameLower) {
          dbMatch = p;
          break;
        }
      }
      // Also scan products without a code using product_name only
      if (!dbMatch) {
        for (const p of existingDbProducts) {
          if (!p.product_code && p.product_name && p.product_name.toLowerCase() === nameLower) {
            dbMatch = p;
            break;
          }
        }
      }
    }

    if (dbMatch) {
      if (normMode === 'create_only') {
        action = 'ERROR';
        errors.push(`Product '${productName || productCode}' already exists in database (ID: ${dbMatch.id}). Cannot overwrite in CREATE-ONLY mode.`);
      } else {
        action = 'UPDATE';
        existingProducts++;
      }
    } else {
      action = 'CREATE';
      newProducts++;
    }

    if (errors.length > 0) {
      action = 'ERROR';
      invalidRows++;
      rowsWithErrors++;
    } else {
      validRows++;
    }

    previewItems.push({
      row_number: rowNum,
      product_code: productCode,
      product_name: productName || rawName || '',
      category,
      production_status: rawProdStatus || null,
      production_schedule: rawProdSched || rawProdStatus || null,
      labels: rawLabels || null,
      label_status: rawLabelStatus || null,
      packaging: rawPackaging || null,
      packaging_status: rawPackagingStatus || null,
      is_active: isActive,
      action,
      status: errors.length === 0 ? 'VALID' : 'INVALID',
      existing_id: dbMatch ? dbMatch.id : null,
      auto_code: wasAutoGenerated,
      errors
    });
  }

  return {
    summary: {
      total_rows: totalRows,
      valid_rows: validRows,
      invalid_rows: invalidRows,
      new_products: newProducts,
      existing_products: existingProducts,
      duplicate_rows: duplicateExcelRows,
      errors_count: rowsWithErrors,
      mode: normMode
    },
    preview: previewItems,
    can_commit: validRows > 0 && rowsWithErrors === 0
  };
}

/**
 * Commits verified rows to the database inside a strict single transaction.
 */
async function commitImport({ rows, mode = 'upsert', userId = null, ipAddress = '127.0.0.1' }) {
  const normMode = mode === 'create_only' ? 'create_only' : 'upsert';

  if (!rows || rows.length === 0) {
    throw new Error('No rows provided for import commit.');
  }

  // Pre-validate all rows to ensure zero invalid rows are committed
  const previewResult = await generatePreview(rows, normMode);
  if (previewResult.summary.errors_count > 0) {
    const sampleErrors = previewResult.preview
      .filter(p => p.errors.length > 0)
      .slice(0, 5)
      .map(p => `Row ${p.row_number} (${p.product_code}): ${p.errors.join('; ')}`)
      .join('\n');

    throw new Error(
      `Cannot commit import: ${previewResult.summary.errors_count} rows have validation errors.\n${sampleErrors}`
    );
  }

  const itemsToCommit = previewResult.preview;
  let createdCount = 0;
  let updatedCount = 0;
  const committedProductIds = [];

  const result = await executeTransaction(async (conn) => {
    // Audit log: IMPORT STARTED
    await logAudit(conn, {
      userId,
      action: 'PRODUCT_IMPORT_STARTED',
      entityType: 'PRODUCT',
      entityId: null,
      newValue: {
        mode: normMode,
        total_rows: itemsToCommit.length,
        timestamp: new Date().toISOString()
      },
      ipAddress
    });

    for (const item of itemsToCommit) {
      // 1. Ensure category is recorded in central categories table
      if (item.category) {
        await conn.query(
          `INSERT IGNORE INTO categories (name, type, description) 
           VALUES (?, 'PRODUCT', CONCAT(?, ' formulation product line'))`,
          [item.category, item.category]
        );
      }

      if (item.action === 'CREATE') {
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
        const [insertRes] = await conn.query(insertSql, [
          item.product_code,
          item.product_name,
          item.category,
          item.production_status,
          item.production_schedule,
          item.labels,
          item.label_status,
          item.packaging,
          item.packaging_status,
          item.is_active ? 1 : 0
        ]);

        const newId = insertRes.insertId;
        createdCount++;
        committedProductIds.push({ id: newId, code: item.product_code, action: 'CREATE' });

        await logAudit(conn, {
          userId,
          action: 'PRODUCT_CREATED',
          entityType: 'PRODUCT',
          entityId: newId,
          newValue: {
            id: newId,
            product_code: item.product_code,
            product_name: item.product_name,
            category: item.category,
            source: 'EXCEL_IMPORT'
          },
          ipAddress
        });
      } else if (item.action === 'UPDATE') {
        // Fetch current row for audit trail — use existing_id when available (name-based match)
        let current = null;
        if (item.existing_id) {
          const [currentRows] = await conn.query(
            'SELECT * FROM products WHERE id = ? FOR UPDATE',
            [item.existing_id]
          );
          if (currentRows && currentRows.length > 0) current = currentRows[0];
        }
        if (!current) {
          const [currentRows] = await conn.query(
            'SELECT * FROM products WHERE product_code = ? FOR UPDATE',
            [item.product_code]
          );
          if (currentRows && currentRows.length > 0) current = currentRows[0];
        }

        if (!current) {
          throw new Error(`Product '${item.product_name}' (code: ${item.product_code}) could not be locked for update.`);
        }

        const updateSql = `
          UPDATE products SET
            product_code = COALESCE(product_code, ?),
            product_name = ?,
            category = ?,
            production_status = ?,
            production_schedule = ?,
            labels = ?,
            label_status = ?,
            packaging = ?,
            packaging_status = ?,
            is_active = ?
          WHERE id = ?
        `;

        await conn.query(updateSql, [
          item.product_code,
          item.product_name,
          item.category,
          item.production_status,
          item.production_schedule,
          item.labels,
          item.label_status,
          item.packaging,
          item.packaging_status,
          item.is_active ? 1 : 0,
          current.id
        ]);

        updatedCount++;
        committedProductIds.push({ id: current.id, code: item.product_code, action: 'UPDATE' });

        await logAudit(conn, {
          userId,
          action: 'PRODUCT_UPDATED',
          entityType: 'PRODUCT',
          entityId: current.id,
          oldValue: {
            product_name: current.product_name,
            category: current.category,
            production_status: current.production_status,
            label_status: current.label_status,
            packaging_status: current.packaging_status,
            is_active: current.is_active
          },
          newValue: {
            product_name: item.product_name,
            category: item.category,
            production_status: item.production_status,
            label_status: item.label_status,
            packaging_status: item.packaging_status,
            is_active: item.is_active,
            source: 'EXCEL_IMPORT'
          },
          ipAddress
        });
      }
    }

    // Audit log: IMPORT COMPLETED
    await logAudit(conn, {
      userId,
      action: 'PRODUCT_IMPORT_COMPLETED',
      entityType: 'PRODUCT',
      entityId: null,
      newValue: {
        imported_by: userId,
        mode: normMode,
        total_rows: itemsToCommit.length,
        created_count: createdCount,
        updated_count: updatedCount,
        failed_count: 0,
        timestamp: new Date().toISOString()
      },
      ipAddress
    });

    return {
      total: itemsToCommit.length,
      created: createdCount,
      updated: updatedCount,
      failed: 0,
      mode: normMode,
      products: committedProductIds
    };
  });

  return result;
}

/**
 * Generates an Excel template workbook buffer
 */
function generateTemplateWorkbook() {
  const headers = [
    'product_code',
    'product_name',
    'category',
    'production_status',
    'production_schedule',
    'labels',
    'label_status',
    'packaging',
    'packaging_status',
    'is_active'
  ];

  const sampleRows = [
    {
      'product_code': 'PRD-SHAM-001',
      'product_name': 'Scalp Microbiome Balancing',
      'category': 'SHAMPOO',
      'production_status': 'sunday',
      'production_schedule': 'sunday',
      'labels': 'Ready',
      'label_status': 'ready',
      'packaging': 'KEANU 100 WHITE ON WHITE',
      'packaging_status': 'ready',
      'is_active': 'TRUE'
    },
    {
      'product_code': 'PRD-FSER-099',
      'product_name': 'Niacinamide Glow Face Serum',
      'category': 'FACE SERUM',
      'production_status': 'ready',
      'production_schedule': 'monday',
      'labels': 'Ready',
      'label_status': 'ready',
      'packaging': 'Dropper Bottle 30ml',
      'packaging_status': 'ready',
      'is_active': 'TRUE'
    },
    {
      'product_code': 'PRD-HOIL-006',
      'product_name': 'Rosemary & Bhringraj Scalp Oil',
      'category': 'HAIR OIL',
      'production_status': 'pending',
      'production_schedule': 'wednesday',
      'labels': 'Pending',
      'label_status': 'pending',
      'packaging': 'Amber Glass Bottle 100ml',
      'packaging_status': 'pending',
      'is_active': 'TRUE'
    }
  ];

  const ws = xlsx.utils.json_to_sheet(sampleRows, { header: headers });

  // Set nice column widths
  ws['!cols'] = [
    { wch: 18 }, // product_code
    { wch: 35 }, // product_name
    { wch: 18 }, // category
    { wch: 20 }, // production_status
    { wch: 22 }, // production_schedule
    { wch: 15 }, // labels
    { wch: 15 }, // label_status
    { wch: 28 }, // packaging
    { wch: 18 }, // packaging_status
    { wch: 12 }  // is_active
  ];

  const wb = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(wb, ws, 'Product Master');

  // Instructions sheet
  const instructionRows = [
    { 'Column': 'product_code', 'Required': 'NO (auto-generated if blank)', 'Description': 'Unique product code (e.g. PRD-SHAM-001). If omitted or blank, a code is auto-generated from product_name. Max 50 chars, alphanumeric/hyphen only.' },
    { 'Column': 'product_name', 'Required': 'YES', 'Description': 'Official formulation or product name. Maximum 255 characters.' },
    { 'Column': 'category', 'Required': 'NO', 'Description': 'Category (e.g. SHAMPOO, FACE SERUM, HAIR OIL). Defaults to GENERAL.' },
    { 'Column': 'production_status', 'Required': 'NO', 'Description': 'Production status (e.g. ready, pending, sunday).' },
    { 'Column': 'production_schedule', 'Required': 'NO', 'Description': 'Planned schedule day or shift.' },
    { 'Column': 'labels', 'Required': 'NO', 'Description': 'Label specification description.' },
    { 'Column': 'label_status', 'Required': 'NO', 'Description': 'Label readiness status (ready, pending).' },
    { 'Column': 'packaging', 'Required': 'NO', 'Description': 'Packaging container details.' },
    { 'Column': 'packaging_status', 'Required': 'NO', 'Description': 'Packaging readiness status.' },
    { 'Column': 'is_active', 'Required': 'NO', 'Description': 'TRUE or FALSE (default TRUE).' }
  ];
  const wsGuide = xlsx.utils.json_to_sheet(instructionRows);
  wsGuide['!cols'] = [{ wch: 22 }, { wch: 12 }, { wch: 60 }];
  xlsx.utils.book_append_sheet(wb, wsGuide, 'Data Dictionary');

  return xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

module.exports = {
  parseSpreadsheet,
  generatePreview,
  commitImport,
  generateTemplateWorkbook
};
