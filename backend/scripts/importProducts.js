const fs = require('fs');
const path = require('path');
const { parse } = require('csv-parse/sync');
const { pool, executeTransaction } = require('../config/db');

/**
 * Normalizes and cleans a cell value:
 * Trims whitespace. If empty or whitespace-only, returns null.
 */
function cleanValue(val) {
  if (val === undefined || val === null) return null;
  const trimmed = String(val).trim();
  return trimmed.length > 0 ? trimmed : null;
}

async function importProductsFromCsv() {
  console.log('--- Starting Products CSV Import ---');

  // Search for the CSV file in seeds folder or backend/seeds folder
  const possiblePaths = [
    path.join(__dirname, '../seeds/products.csv'),
    path.join(__dirname, '../../seeds/products.csv'),
    path.join(__dirname, 'seeds/products.csv')
  ];

  let csvPath = null;
  for (const p of possiblePaths) {
    if (fs.existsSync(p)) {
      csvPath = p;
      break;
    }
  }

  if (!csvPath) {
    throw new Error('products.csv file not found in any seeds directory.');
  }

  console.log(`Reading CSV from: ${csvPath}`);
  const fileContent = fs.readFileSync(csvPath, 'utf8');

  // Parse CSV safely
  const records = parse(fileContent, {
    columns: true,
    skip_empty_lines: false,
    trim: false
  });

  console.log(`Parsed ${records.length} total rows from CSV.`);

  const expectedHeaders = ['product', 'category', 'PRODUCTION', 'LABELS', 'LABEL STATUS', 'PACKAGING', 'PACKAGING STATUS'];
  if (records.length > 0) {
    const headers = Object.keys(records[0]);
    console.log('CSV Headers found:', headers);
  }

  let insertedCount = 0;
  let updatedCount = 0;
  let errorCount = 0;
  let skippedCount = 0;

  await executeTransaction(async (connection) => {
    // Clear existing products to ensure clean idempotent seeding
    // (Disable foreign keys temporarily if referenced in initial seed)
    await connection.query('SET FOREIGN_KEY_CHECKS = 0;');
    await connection.query('TRUNCATE TABLE products;');
    await connection.query('SET FOREIGN_KEY_CHECKS = 1;');

    let lastCategory = null;
    const categoryCounts = {};
    const categoryPrefixMap = {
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
      'BODY SCRUB': 'BSCR'
    };

    for (let i = 0; i < records.length; i++) {
      const row = records[i];
      const rowNum = i + 1;

      let rawProduct = cleanValue(row['product']);
      let rawCategory = cleanValue(row['category']);
      let rawProduction = cleanValue(row['PRODUCTION']);
      let rawLabels = cleanValue(row['LABELS']);
      let rawLabelStatus = cleanValue(row['LABEL STATUS']);
      let rawPackaging = cleanValue(row['PACKAGING']);
      let rawPackagingStatus = cleanValue(row['PACKAGING STATUS']);

      // Track running category for unnamed variants
      if (rawCategory) {
        lastCategory = rawCategory;
      }

      // Preserve meaningful values; if product name is blank in the CSV row, give it an identifiable name
      let productName = rawProduct;
      if (!productName) {
        if (rawCategory) {
          productName = `${rawCategory} Formulation #${rowNum}`;
        } else if (lastCategory) {
          productName = `${lastCategory} Variant #${rowNum}`;
        } else {
          productName = `Unnamed Formulation #${rowNum}`;
        }
      }

      let category = rawCategory || lastCategory || 'GENERAL';

      // Deterministic product_code mapping
      const catKey = category.trim().toUpperCase();
      const prefix = categoryPrefixMap[catKey] || catKey.replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'GEN';
      categoryCounts[catKey] = (categoryCounts[catKey] || 0) + 1;
      const productCode = `PRD-${prefix}-${String(categoryCounts[catKey]).padStart(3, '0')}`;

      // Distinguish production status vs schedule
      let productionSchedule = rawProduction;
      let productionStatus = rawProduction;

      const sql = `
        INSERT INTO products (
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
          is_active
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE);
      `;

      try {
        await connection.query(sql, [
          rowNum,
          productCode,
          productName,
          category,
          productionStatus,
          productionSchedule,
          rawLabels,
          rawLabelStatus,
          rawPackaging,
          rawPackagingStatus
        ]);
        insertedCount++;
      } catch (rowErr) {
        console.error(`Error inserting row ${rowNum} (${productName}):`, rowErr.message);
        errorCount++;
      }
    }
  });

  const summary = {
    totalRows: records.length,
    inserted: insertedCount,
    updated: updatedCount,
    errors: errorCount,
    skipped: skippedCount
  };

  console.log('Import finished with summary:', summary);
  return summary;
}

if (require.main === module) {
  importProductsFromCsv()
    .then((stats) => {
      console.log('Products import successfully completed.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Products import failed:', err);
      process.exit(1);
    });
}

module.exports = { importProductsFromCsv };
