/**
 * ARAIYA WELLNESS ERP: PRODUCT MASTER TEST SUITE
 * Verifies 100% of Product Master requirements:
 * Manual Management, Excel Import, Validation, RBAC, Downstream Compatibility
 */
const path = require('path');
const fs = require('fs');
const xlsx = require('xlsx');

// Ensure test environment
const testEnvPath = path.join(__dirname, '../.env.test');
if (fs.existsSync(testEnvPath)) {
  require('dotenv').config({ path: testEnvPath, override: true });
} else {
  require('dotenv').config({ path: path.join(__dirname, '../.env') });
}

// Safety check
if (!process.env.DB_NAME || !process.env.DB_NAME.endsWith('_test')) {
  console.error(`[FATAL] Safety Violation: DB_NAME must end with '_test' (got '${process.env.DB_NAME}').`);
  process.exit(1);
}

const app = require('../app');
const { query, pool } = require('../config/db');

let server;
let baseUrl;

const USERS = {
  admin: { email: 'admin@example.com', password: 'Admin@123' },
  chemist: { email: 'chemist@example.com', password: 'Chemist@123' },
  store_manager: { email: 'store@example.com', password: 'Manager@123' },
  founder: { email: 'founder@example.com', password: 'Founder@123' }
};

const TOKENS = {};

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assert(condition, message) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  ✓ PASS: ${message}`);
  } else {
    failedTests++;
    console.error(`  ✗ FAIL: ${message}`);
  }
}

async function request(endpoint, options = {}, role = null) {
  const headers = { ...(options.headers || {}) };
  if (!headers['Content-Type'] && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }
  if (role && TOKENS[role]) {
    headers['Authorization'] = `Bearer ${TOKENS[role]}`;
  }

  const url = `${baseUrl}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
  let body = options.body;
  if (body && typeof body === 'object' && !(body instanceof FormData) && !(body instanceof Buffer)) {
    body = JSON.stringify(body);
  }

  const fetchOptions = {
    method: options.method || 'GET',
    headers,
    body
  };

  const res = await fetch(url, fetchOptions);
  let data = null;
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    data = await res.json();
  } else if (contentType.includes('spreadsheet') || contentType.includes('octet-stream')) {
    const arrayBuffer = await res.arrayBuffer();
    data = Buffer.from(arrayBuffer);
  } else {
    data = await res.text();
  }

  return { status: res.status, ok: res.ok, data, headers: res.headers };
}

// Helper to build Excel buffer from objects
function createExcelBuffer(rows, headers) {
  const ws = xlsx.utils.json_to_sheet(rows, { header: headers });
  const wb = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(wb, ws, 'Products');
  return xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

async function runTestSuite() {
  console.log('\n=============================================================');
  console.log('  ARAIYA WELLNESS ERP: PRODUCT MASTER VERIFICATION SUITE');
  console.log('=============================================================\n');

  // Start ephemeral test server
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      const port = server.address().port;
      baseUrl = `http://localhost:${port}/api`;
      console.log(`[Test Server] Ephemeral server listening on port ${port}\n`);
      resolve();
    });
  });

  try {
    // -------------------------------------------------------------
    // SETUP: LOGIN ALL PERSONAS
    // -------------------------------------------------------------
    console.log('▶ [0/10] Authenticating test personas...');
    for (const [role, creds] of Object.entries(USERS)) {
      const res = await request('/auth/login', {
        method: 'POST',
        body: creds
      });
      if (res.ok && res.data?.data?.token) {
        TOKENS[role] = res.data.data.token;
      } else {
        throw new Error(`Failed to login role ${role}: ${JSON.stringify(res.data)}`);
      }
    }
    console.log('  Authentication complete for Admin, Chemist, Store Manager, Founder.\n');

    // -------------------------------------------------------------
    // SECTION 1: AUTHENTICATION & RBAC ENFORCEMENT
    // -------------------------------------------------------------
    console.log('▶ [1/10] Testing Authentication & RBAC Security...');
    // Unauthenticated access returns 401
    const unauthTemplate = await request('/products/import/template', {});
    assert(unauthTemplate.status === 401, 'Unauthenticated access to template returns 401');

    const unauthPreview = await request('/products/import/preview', { method: 'POST' });
    assert(unauthPreview.status === 401, 'Unauthenticated access to import preview returns 401');

    const unauthCommit = await request('/products/import/commit', { method: 'POST' });
    assert(unauthCommit.status === 401, 'Unauthenticated access to import commit returns 401');

    // Unauthorized roles return 403
    const chemPreview = await request('/products/import/preview', { method: 'POST', body: { rows: [] } }, 'chemist');
    assert(chemPreview.status === 403, 'Chemist forbidden from Excel import preview (403)');

    const smPreview = await request('/products/import/preview', { method: 'POST', body: { rows: [] } }, 'store_manager');
    assert(smPreview.status === 403, 'Store Manager forbidden from Excel import preview (403)');

    const founderPreview = await request('/products/import/preview', { method: 'POST', body: { rows: [] } }, 'founder');
    assert(founderPreview.status === 403, 'Founder forbidden from Excel import preview (403)');

    const founderCommit = await request('/products/import/commit', { method: 'POST', body: { rows: [] } }, 'founder');
    assert(founderCommit.status === 403, 'Founder forbidden from Excel import commit (403)');

    // Store manager & founder cannot manually create products (403)
    const smCreate = await request('/products', { method: 'POST', body: { product_name: 'SM Prod' } }, 'store_manager');
    assert(smCreate.status === 403, 'Store Manager forbidden from manual product creation (403)');

    const founderCreate = await request('/products', { method: 'POST', body: { product_name: 'Founder Prod' } }, 'founder');
    assert(founderCreate.status === 403, 'Founder forbidden from manual product creation (403)');

    // -------------------------------------------------------------
    // SECTION 2: TEMPLATE DOWNLOAD
    // -------------------------------------------------------------
    console.log('\n▶ [2/10] Testing Excel Template Download...');
    const templateRes = await request('/products/import/template', {}, 'admin');
    assert(templateRes.status === 200, 'Admin can download template (200 OK)');
    assert(templateRes.headers.get('content-type')?.includes('spreadsheet'), 'Template content type is Excel spreadsheet');
    assert(Buffer.isBuffer(templateRes.data) && templateRes.data.length > 1000, 'Template workbook buffer is valid');

    // Parse template to verify required headers
    const templateWb = xlsx.read(templateRes.data, { type: 'buffer' });
    const templateSheet = templateWb.Sheets[templateWb.SheetNames[0]];
    const templateJson = xlsx.utils.sheet_to_json(templateSheet, { header: 1 });
    const templateHeaders = templateJson[0];
    assert(templateHeaders.includes('product_code'), 'Template contains product_code header');
    assert(templateHeaders.includes('product_name'), 'Template contains product_name header');
    assert(templateHeaders.includes('category'), 'Template contains category header');
    assert(templateHeaders.includes('is_active'), 'Template contains is_active header');

    // -------------------------------------------------------------
    // SECTION 3: MANUAL PRODUCT CREATION & UPDATE FLOW
    // -------------------------------------------------------------
    console.log('\n▶ [3/10] Testing Manual Product Management (CRUD)...');
    const testCode = `PRD-TEST-${Date.now().toString().slice(-4)}`;
    const createRes = await request('/products', {
      method: 'POST',
      body: {
        product_code: testCode,
        product_name: 'Hydrating Botanical Tonic',
        category: 'FACE TONER',
        production_status: 'ready',
        production_schedule: 'monday',
        packaging: 'Amber Glass 120ml',
        packaging_status: 'ready',
        labels: 'Gold Foil',
        label_status: 'ready',
        is_active: true
      }
    }, 'admin');

    assert(createRes.status === 201, 'Manual product created successfully (201)');
    const createdProd = createRes.data?.data;
    assert(createdProd?.product_code === testCode, `Product code matches provided code: ${testCode}`);
    assert(createdProd?.category === 'FACE TONER', 'Category accurately assigned');

    // Category auto-sync to categories table
    const [catInDb] = await query('SELECT * FROM categories WHERE name = "FACE TONER" AND type = "PRODUCT"');
    assert(catInDb !== undefined, 'New category was automatically registered in central categories table');

    // Duplicate product_code rejection
    const dupRes = await request('/products', {
      method: 'POST',
      body: {
        product_code: testCode,
        product_name: 'Duplicate Code Tonic',
        category: 'FACE TONER'
      }
    }, 'admin');
    assert(dupRes.status === 400, 'Duplicate product_code rejected with HTTP 400');
    assert(dupRes.data?.message?.includes('already exists'), 'Duplicate error message is clear and descriptive');

    // Auto-generation of product_code when omitted
    const autoGenRes = await request('/products', {
      method: 'POST',
      body: {
        product_name: 'Auto-Code Formulation',
        category: 'HAIR OIL'
      }
    }, 'admin');
    assert(autoGenRes.status === 201, 'Product created with auto-generated product_code');
    const autoProd = autoGenRes.data?.data;
    assert(autoProd?.product_code?.startsWith('PRD-HOIL-'), `Auto-generated code matches convention: ${autoProd?.product_code}`);

    // Manual update
    const updateRes = await request(`/products/${createdProd.id}`, {
      method: 'PUT',
      body: {
        product_name: 'Hydrating Botanical Tonic (Enhanced Formula)',
        packaging: 'Frosted Glass 150ml'
      }
    }, 'admin');
    assert(updateRes.status === 200, 'Product updated successfully (200 OK)');
    assert(updateRes.data?.data?.product_name === 'Hydrating Botanical Tonic (Enhanced Formula)', 'Updated product name verified');
    assert(updateRes.data?.data?.product_code === testCode, 'product_code remains intact on update');

    // Activation and deactivation
    const deactRes = await request(`/products/${createdProd.id}/status`, {
      method: 'PATCH',
      body: { is_active: false }
    }, 'admin');
    assert(deactRes.status === 200, 'Product deactivated successfully (200 OK)');
    assert(deactRes.data?.data?.is_active === 0, 'is_active verified as 0');

    const actRes = await request(`/products/${createdProd.id}/status`, {
      method: 'PATCH',
      body: { is_active: true }
    }, 'admin');
    assert(actRes.status === 200, 'Product re-activated successfully (200 OK)');
    assert(actRes.data?.data?.is_active === 1, 'is_active verified as 1');

    // -------------------------------------------------------------
    // SECTION 4: SEARCH, FILTERING & PAGINATION
    // -------------------------------------------------------------
    console.log('\n▶ [4/10] Testing Search, Filtering & Server Pagination...');
    const searchCodeRes = await request(`/products?search=${testCode}`, {}, 'admin');
    assert(searchCodeRes.status === 200, 'Search by product_code returns 200 OK');
    assert(searchCodeRes.data?.data?.items?.some(p => p.product_code === testCode), 'Search found product by code');

    const searchNameRes = await request('/products?search=Botanical', {}, 'admin');
    assert(searchNameRes.data?.data?.items?.some(p => p.product_name.includes('Botanical')), 'Search found product by name');

    const catFilterRes = await request('/products?category=FACE TONER', {}, 'admin');
    assert(catFilterRes.data?.data?.items?.every(p => p.category === 'FACE TONER'), 'Category filter strictly applied');

    const paginationRes = await request('/products?page=1&limit=5', {}, 'admin');
    assert(paginationRes.data?.data?.items?.length === 5, 'Pagination limit=5 returns exactly 5 items');
    assert(paginationRes.data?.data?.pagination?.totalPages > 1, 'Pagination metadata indicates multiple pages');

    // -------------------------------------------------------------
    // SECTION 5: EXCEL IMPORT VALIDATION & PREVIEW (ERROR DETECTION)
    // -------------------------------------------------------------
    console.log('\n▶ [5/10] Testing Excel Import Validation & Row-Level Errors...');
    // 5.1 Missing headers error
    const badHeadersExcel = createExcelBuffer([
      { 'Random1': 'Val1', 'Random2': 'Val2' }
    ], ['Random1', 'Random2']);
    const badHeaderRes = await request('/products/import/preview', {
      method: 'POST',
      body: { file_base64: badHeadersExcel.toString('base64'), filename: 'bad.xlsx' }
    }, 'admin');
    assert(badHeaderRes.status === 400, 'Missing required headers rejected with HTTP 400');
    assert(badHeaderRes.data?.message?.includes('product_code'), 'Error indicates missing product_code header');

    // 5.2 Invalid row values (missing product_code, missing product_name, bad boolean, duplicate inside Excel)
    const dupExcelCode = `PRD-DUP-${Date.now().toString().slice(-4)}`;
    const invalidRowsData = [
      // Row 2: Missing product_code
      { product_code: '', product_name: 'No Code Cream', category: 'CREAM', is_active: 'TRUE' },
      // Row 3: Missing product_name
      { product_code: 'PRD-NONAME-01', product_name: '', category: 'CREAM', is_active: 'TRUE' },
      // Row 4: Invalid is_active boolean
      { product_code: 'PRD-BADBOOL-01', product_name: 'Bad Bool Gel', category: 'GEL', is_active: 'maybe' },
      // Row 5 & 6: Duplicate product_code INSIDE the Excel file
      { product_code: dupExcelCode, product_name: 'Duplicate First Entry', category: 'SERUM', is_active: 'TRUE' },
      { product_code: dupExcelCode, product_name: 'Duplicate Second Entry', category: 'SERUM', is_active: 'TRUE' },
      // Row 7: Valid new product
      { product_code: `PRD-VAL-${Date.now().toString().slice(-4)}`, product_name: 'Completely Valid Scrub', category: 'FACE SCRUB', is_active: 'TRUE' }
    ];

    const invalidExcelBuffer = createExcelBuffer(invalidRowsData, [
      'product_code', 'product_name', 'category', 'is_active'
    ]);

    const previewRes = await request('/products/import/preview', {
      method: 'POST',
      body: { file_base64: invalidExcelBuffer.toString('base64'), filename: 'invalid_test.xlsx', mode: 'upsert' }
    }, 'admin');

    assert(previewRes.status === 200, 'Preview endpoint processes file and returns 200 OK');
    const previewSummary = previewRes.data?.data?.summary;
    const previewItems = previewRes.data?.data?.preview;

    assert(previewSummary?.total_rows === 6, 'Total rows detected is accurately 6');
    assert(previewSummary?.duplicate_rows >= 2, 'In-file duplicate rows detected');
    assert(previewSummary?.errors_count > 0, 'Rows with errors flagged');
    assert(previewRes.data?.data?.can_commit === false, 'can_commit is false when validation errors exist');

    // Verify row-level errors
    const row2 = previewItems.find(p => p.row_number === 2);
    assert(row2?.errors?.some(e => e.includes('product_code is missing')), 'Row 2 flagged: product_code is missing');

    const row3 = previewItems.find(p => p.row_number === 3);
    assert(row3?.errors?.some(e => e.includes('product_name is missing')), 'Row 3 flagged: product_name is missing');

    const row4 = previewItems.find(p => p.row_number === 4);
    assert(row4?.errors?.some(e => e.includes('Invalid boolean value')), 'Row 4 flagged: invalid boolean');

    const row5 = previewItems.find(p => p.row_number === 5);
    const row6 = previewItems.find(p => p.row_number === 6);
    assert(row5?.errors?.some(e => e.includes('Duplicate product_code')), 'Row 5 flagged for in-file duplicate');
    assert(row6?.errors?.some(e => e.includes('Duplicate product_code')), 'Row 6 flagged for in-file duplicate');

    // -------------------------------------------------------------
    // SECTION 6: CREATE-ONLY VS UPSERT MODES
    // -------------------------------------------------------------
    console.log('\n▶ [6/10] Testing Import Modes (UPSERT vs CREATE-ONLY)...');
    // PRD-SHAM-001 already exists in DB
    const existingCode = 'PRD-SHAM-001';
    const testModeRows = [
      { product_code: existingCode, product_name: 'Scalp Microbiome Balancing (Updated via Excel)', category: 'SHAMPOO', is_active: 'TRUE' },
      { product_code: `PRD-NEW-${Date.now().toString().slice(-4)}`, product_name: 'Brand New Excel Product', category: 'FACE WASH', is_active: 'TRUE' }
    ];
    const modeBuffer = createExcelBuffer(testModeRows, ['product_code', 'product_name', 'category', 'is_active']);

    // 6.1 In CREATE-ONLY mode: existing product must be flagged as ERROR
    const createOnlyRes = await request('/products/import/preview', {
      method: 'POST',
      body: { file_base64: modeBuffer.toString('base64'), filename: 'mode_test.xlsx', mode: 'create_only' }
    }, 'admin');
    const coItems = createOnlyRes.data?.data?.preview;
    const existingInCo = coItems.find(p => p.product_code === existingCode);
    assert(existingInCo?.action === 'ERROR', 'CREATE-ONLY mode marks existing product as ERROR');
    assert(existingInCo?.errors?.some(e => e.includes('already exists in database')), 'CREATE-ONLY explains DB duplicate collision');

    // 6.2 In UPSERT mode: existing product is marked as UPDATE, new as CREATE
    const upsertRes = await request('/products/import/preview', {
      method: 'POST',
      body: { file_base64: modeBuffer.toString('base64'), filename: 'mode_test.xlsx', mode: 'upsert' }
    }, 'admin');
    const upItems = upsertRes.data?.data?.preview;
    const existingInUpsert = upItems.find(p => p.product_code === existingCode);
    const newInUpsert = upItems.find(p => p.product_code !== existingCode);
    assert(existingInUpsert?.action === 'UPDATE', 'UPSERT mode marks existing product as UPDATE');
    assert(newInUpsert?.action === 'CREATE', 'UPSERT mode marks new product as CREATE');
    assert(upsertRes.data?.data?.can_commit === true, 'can_commit is true for valid UPSERT preview');

    // -------------------------------------------------------------
    // SECTION 7: TRANSACTIONAL COMMIT & ATOMICITY (ROLLBACK)
    // -------------------------------------------------------------
    console.log('\n▶ [7/10] Testing Transactional Commit & Fault Rollback...');
    // 7.1 Fault Injection: Commit with invalid rows must be rejected and ROLL BACK completely
    const preCount = (await query('SELECT COUNT(*) as c FROM products'))[0].c;
    const failCommitRes = await request('/products/import/commit', {
      method: 'POST',
      body: { file_base64: invalidExcelBuffer.toString('base64'), filename: 'invalid.xlsx', mode: 'upsert' }
    }, 'admin');
    assert(failCommitRes.status === 400, 'Commit with validation errors rejected (400 Bad Request)');
    const postCount = (await query('SELECT COUNT(*) as c FROM products'))[0].c;
    assert(preCount === postCount, 'Atomicity: Zero rows inserted on validation failure (Count unchanged)');

    // 7.2 Successful UPSERT Commit
    const importCode1 = `PRD-IMP-${Date.now().toString().slice(-4)}`;
    const importRows = [
      {
        product_code: existingCode,
        product_name: 'Scalp Microbiome Balancing (Import Tested)',
        category: 'SHAMPOO',
        production_status: 'sunday',
        production_schedule: 'sunday',
        packaging: 'KEANU 100 WHITE ON WHITE',
        packaging_status: 'ready',
        labels: 'Ready',
        label_status: 'ready',
        is_active: 'TRUE'
      },
      {
        product_code: importCode1,
        product_name: 'Imported Peptide Facial Mist',
        category: 'FACE MIST',
        production_status: 'ready',
        production_schedule: 'tuesday',
        packaging: 'Aluminium Spray 100ml',
        packaging_status: 'ready',
        labels: 'Silk Screen',
        label_status: 'ready',
        is_active: 'TRUE'
      }
    ];

    const validImportBuffer = createExcelBuffer(importRows, [
      'product_code', 'product_name', 'category', 'production_status', 'production_schedule', 'packaging', 'packaging_status', 'labels', 'label_status', 'is_active'
    ]);

    const commitSuccessRes = await request('/products/import/commit', {
      method: 'POST',
      body: { file_base64: validImportBuffer.toString('base64'), filename: 'valid_import.xlsx', mode: 'upsert' }
    }, 'admin');

    assert(commitSuccessRes.status === 200, 'Valid import committed successfully (200 OK)');
    assert(commitSuccessRes.data?.data?.created === 1, 'Summary reports 1 product created');
    assert(commitSuccessRes.data?.data?.updated === 1, 'Summary reports 1 product updated');

    // Verify DB state
    const [dbExisting] = await query('SELECT * FROM products WHERE product_code = ?', [existingCode]);
    assert(dbExisting.id === 1, 'Existing product ID 1 remained unchanged');
    assert(dbExisting.product_name === 'Scalp Microbiome Balancing (Import Tested)', 'Existing product name successfully updated in MySQL');

    const [dbNew] = await query('SELECT * FROM products WHERE product_code = ?', [importCode1]);
    assert(dbNew !== undefined, 'New imported product successfully inserted in MySQL');
    assert(dbNew.category === 'FACE MIST', 'New imported category persisted');

    // 7.3 REPEAT IMPORT: Verify importing the SAME Excel twice DOES NOT create duplicates!
    const repeatRes = await request('/products/import/commit', {
      method: 'POST',
      body: { file_base64: validImportBuffer.toString('base64'), filename: 'repeat.xlsx', mode: 'upsert' }
    }, 'admin');
    assert(repeatRes.status === 200, 'Re-import of identical Excel succeeded');
    assert(repeatRes.data?.data?.created === 0, 'Re-import created 0 duplicates (created === 0)');
    assert(repeatRes.data?.data?.updated === 2, 'Re-import cleanly updated both rows (updated === 2)');

    // -------------------------------------------------------------
    // SECTION 8: LARGE EXCEL IMPORT
    // -------------------------------------------------------------
    console.log('\n▶ [8/10] Testing Large Excel Import (50 Rows)...');
    const largeRows = [];
    const timestampBatch = Date.now().toString().slice(-4);
    for (let i = 1; i <= 50; i++) {
      largeRows.push({
        product_code: `PRD-BULK-${timestampBatch}-${String(i).padStart(3, '0')}`,
        product_name: `Bulk Formulation SKU #${i}`,
        category: i % 2 === 0 ? 'BODY LOTION' : 'BODY WASH',
        production_status: 'ready',
        production_schedule: 'wednesday',
        packaging: 'Pump Bottle 250ml',
        packaging_status: 'ready',
        labels: 'Waterproof Vinyl',
        label_status: 'ready',
        is_active: 'TRUE'
      });
    }

    const largeBuffer = createExcelBuffer(largeRows, [
      'product_code', 'product_name', 'category', 'production_status', 'production_schedule', 'packaging', 'packaging_status', 'labels', 'label_status', 'is_active'
    ]);

    const largeCommitRes = await request('/products/import/commit', {
      method: 'POST',
      body: { file_base64: largeBuffer.toString('base64'), filename: 'bulk_50.xlsx', mode: 'upsert' }
    }, 'admin');

    assert(largeCommitRes.status === 200, 'Large 50-row Excel import committed successfully');
    assert(largeCommitRes.data?.data?.created === 50, 'All 50 rows created without corruption');

    // -------------------------------------------------------------
    // SECTION 9: AUDIT LOG VERIFICATION
    // -------------------------------------------------------------
    console.log('\n▶ [9/10] Testing Audit Ledger Trail...');
    const auditRes = await request('/audit?entityType=PRODUCT&limit=50', {}, 'admin');
    assert(auditRes.status === 200, 'Admin can fetch product audit logs (200 OK)');
    const auditActions = auditRes.data?.data?.items?.map(a => a.action) || [];

    assert(auditActions.includes('PRODUCT_CREATED'), 'Audit ledger recorded PRODUCT_CREATED');
    assert(auditActions.includes('PRODUCT_UPDATED'), 'Audit ledger recorded PRODUCT_UPDATED');
    assert(auditActions.includes('PRODUCT_ACTIVATED'), 'Audit ledger recorded PRODUCT_ACTIVATED');
    assert(auditActions.includes('PRODUCT_DEACTIVATED'), 'Audit ledger recorded PRODUCT_DEACTIVATED');
    assert(auditActions.includes('PRODUCT_IMPORT_STARTED'), 'Audit ledger recorded PRODUCT_IMPORT_STARTED');
    assert(auditActions.includes('PRODUCT_IMPORT_COMPLETED'), 'Audit ledger recorded PRODUCT_IMPORT_COMPLETED');

    // -------------------------------------------------------------
    // SECTION 10: DOWNSTREAM ERP MODULE COMPATIBILITY
    // -------------------------------------------------------------
    console.log('\n▶ [10/10] Testing Downstream ERP Module Compatibility...');
    // Verify an imported product (dbNew) works seamlessly in Formulations, Batches, FG, Dispatches!
    const targetProdId = dbNew.id;

    // 10.1 Formulations (BOM) compatibility
    const formCode = `FORM-IMPORT-${Date.now().toString().slice(-4)}`;
    const formRes = await request('/formulations', {
      method: 'POST',
      body: {
        product_id: targetProdId,
        formulation_code: formCode,
        formulation_name: 'BOM for Imported Mist',
        version: 'v1.0',
        items: [{ material_type: 'RAW_MATERIAL', material_id: 1, quantity: 2.0, unit: 'kg' }]
      }
    }, 'chemist');
    assert(formRes.status === 201 || formRes.status === 200, 'Formulation successfully created for imported product');

    // 10.2 Production Batches compatibility
    const batchRes = await request('/production/batches', {
      method: 'POST',
      body: {
        product_id: targetProdId,
        planned_quantity: 25,
        production_date: new Date().toISOString().split('T')[0]
      }
    }, 'chemist');
    assert(batchRes.status === 201, 'Production batch successfully scheduled for imported product');
    const createdBatchId = batchRes.data?.data?.id;

    // 10.3 Finished Goods compatibility
    const fgSku = `FG-IMP-${Date.now().toString().slice(-4)}`;
    await query(
      `INSERT INTO finished_goods (product_id, sku, batch_number, current_stock, unit, mrp)
       VALUES (?, ?, 'BATCH-TEST', 10, 'units', 499.00)`,
      [targetProdId, fgSku]
    );
    const [fgRow] = await query('SELECT * FROM finished_goods WHERE sku = ?', [fgSku]);
    assert(fgRow !== undefined, 'Finished goods record exists referencing imported product');

    // 10.4 Dispatch Order compatibility
    const dispatchRes = await request('/dispatch-orders', {
      method: 'POST',
      body: {
        customer_name: 'Retail Partner Alpha',
        shipping_address: '100 Regent Boulevard',
        items: [{ finished_good_id: fgRow.id, quantity_ordered: 2, unit_price: 499.00 }]
      }
    }, 'store_manager');
    assert(dispatchRes.status === 201, 'Dispatch order successfully created using finished goods of imported product');

    // 10.5 Deactivation protection: deleting product with downstream references must NOT hard delete
    const delReferencedRes = await request(`/products/${targetProdId}`, { method: 'DELETE' }, 'admin');
    assert(delReferencedRes.status === 200, 'Delete request processed successfully');
    assert(delReferencedRes.data?.data?.deactivated === true, 'Safe deactivation enforced (deactivated: true, NOT hard deleted)');

    // Verify row still exists in products table, but is_active = 0
    const [stillExists] = await query('SELECT is_active FROM products WHERE id = ?', [targetProdId]);
    assert(stillExists !== undefined, 'Product record preserved in products table');
    assert(stillExists.is_active === 0, 'Product safely deactivated');

    // 10.6 Canonical 98 products verification
    const [orig98] = await query('SELECT COUNT(*) as c FROM products WHERE id <= 98');
    assert(orig98.c === 98, 'All original 98 products remain intact with identical primary keys (1 to 98)');

    console.log('\n=============================================================');
    console.log(`  PRODUCT MASTER TEST RESULTS: ${passedTests}/${totalTests} TESTS PASSED (${failedTests} failures)`);
    console.log('=============================================================\n');

    server.close();
    await pool.end();

    if (failedTests > 0) {
      process.exit(1);
    } else {
      process.exit(0);
    }
  } catch (err) {
    console.error('[FATAL TEST RUNNER ERROR]', err);
    if (server) server.close();
    await pool.end();
    process.exit(1);
  }
}

if (require.main === module) {
  runTestSuite();
}

module.exports = { runTestSuite };
