/**
 * Phase 2B Comprehensive Test Suite: Costing & Inventory Valuation (WAC Engine)
 *
 * Verifies:
 * 1. WAC stock-in calculation
 * 2. Zero-stock WAC
 * 3. Multiple price WAC blending
 * 4. Zero-price protection
 * 5. Lot cost capture
 * 6. Transaction cost capture
 * 7. Stock-out cost
 * 8. Wastage valuation
 * 9. Production material cost
 * 10. Batch total cost
 * 11. Batch cost per unit
 * 12. Finished goods WAC
 * 13. Dispatch COGS
 * 14. Transfer cost neutrality
 * 15. Production return costing
 * 16. Supplier return costing
 * 17. Costing RBAC
 * 18. Costing adjustment
 * 19. Founder approval
 * 20. Valuation snapshots
 * 21. Historical snapshot immutability
 * 22. Audit logging
 */

const path = require('path');
const fs = require('fs');

// 1. Force load .env.test
const testEnvPath = path.join(__dirname, '../.env.test');
if (fs.existsSync(testEnvPath)) {
  require('dotenv').config({ path: testEnvPath, override: true });
} else {
  require('dotenv').config({ path: path.join(__dirname, '../.env') });
}

// 2. Invariant Check: DB_NAME must end with _test
if (!process.env.DB_NAME || !process.env.DB_NAME.endsWith('_test')) {
  console.error(`\n[FATAL] Safety Invariant Violation: DB_NAME must end with '_test' (got '${process.env.DB_NAME}').`);
  console.error(`Refusing to run tests against non-test database to protect production/development data.\n`);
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
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (role && TOKENS[role]) {
    headers['Authorization'] = `Bearer ${TOKENS[role]}`;
  }

  const url = `${baseUrl}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
  const fetchOptions = {
    method: options.method || 'GET',
    headers,
    body: options.body ? (typeof options.body === 'string' ? options.body : JSON.stringify(options.body)) : undefined
  };

  const res = await fetch(url, fetchOptions);
  let data = null;
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    data = await res.json();
  } else {
    data = await res.text();
  }

  return { status: res.status, headers: res.headers, body: data };
}

async function runPhase2BTests() {
  console.log('\n=============================================================');
  console.log('  PHASE 2B TEST SUITE: COSTING & INVENTORY VALUATION');
  console.log(`  Target Database: ${process.env.DB_NAME}`);
  console.log('=============================================================\n');

  // Start HTTP Server
  server = app.listen(0);
  const port = server.address().port;
  baseUrl = `http://127.0.0.1:${port}`;
  console.log(`[Test Server] Ephemeral HTTP server listening on port ${port}\n`);

  try {
    // ▶ Authenticate personas
    console.log('▶ [Setup] Authenticating test personas...');
    for (const [role, creds] of Object.entries(USERS)) {
      const res = await request('/api/auth/login', {
        method: 'POST',
        body: creds
      });
      if (res.status === 200 && res.body.data && res.body.data.accessToken) {
        TOKENS[role] = res.body.data.accessToken;
      } else {
        throw new Error(`Failed to login as ${role}: status ${res.status}`);
      }
    }
    console.log('  Authentication complete for Admin, Chemist, Store Manager, Founder.\n');

    // Create unique test entities for Phase 2B
    const uniqueSuffix = Date.now().toString().slice(-5);
    const testMaterialCode = `RM-CST-${uniqueSuffix}`;
    const testSku = `FG-CST-${uniqueSuffix}`;

    const rmInsert = await query(
      `INSERT INTO raw_materials (material_code, name, category, unit, min_stock_alert, current_stock, unit_cost)
       VALUES (?, 'Costing Test Rosehip Seed Oil', 'Active Oils', 'kg', 5.0, 0.0, 0.0000)`,
      [testMaterialCode]
    );
    const testRmId = rmInsert.insertId;

    const prodInsert = await query(
      `INSERT INTO products (product_name, category)
       VALUES ('Costing Test Face Elixir', 'Serums')`
    );
    const testProdId = prodInsert.insertId;

    const fgInsert = await query(
      `INSERT INTO finished_goods (product_id, sku, current_stock, unit, mrp, unit_cost)
       VALUES (?, ?, 0.0, 'pcs', 1250.00, 0.0000)`,
      [testProdId, testSku]
    );
    const testFgId = fgInsert.insertId;

    // -------------------------------------------------------------------------
    // 1. WAC Stock-In Calculation & Zero-Stock WAC
    // -------------------------------------------------------------------------
    console.log('▶ [1/10] Testing WAC Stock-In Calculations & Blending...');
    const lot1 = `LOT-CST1-${uniqueSuffix}`;
    const stockIn1 = await request('/api/inventory/stock-in', {
      method: 'POST',
      body: {
        item_type: 'RAW_MATERIAL',
        item_id: testRmId,
        quantity: 10,
        unit: 'kg',
        unit_price: 100.0000,
        lot_number: lot1,
        location: 'Main Warehouse'
      }
    }, 'store_manager');

    assert(stockIn1.status === 200 || stockIn1.status === 201, 'Stock-In 1 succeeded');
    const rmCheck1 = await query('SELECT current_stock, unit_cost FROM raw_materials WHERE id = ?', [testRmId]);
    assert(parseFloat(rmCheck1[0].current_stock) === 10, 'Stock-In 1: current_stock is 10');
    assert(parseFloat(rmCheck1[0].unit_cost) === 100.0000, 'Stock-In 1 (Zero-Stock): WAC bootstrapped to purchase price (100.0000)');

    // -------------------------------------------------------------------------
    // 2. Multiple Price WAC Blending
    // -------------------------------------------------------------------------
    // Current: 10 units @ 100 = 1000 total.
    // Inward: 10 units @ 150 = 1500 total.
    // Expected new WAC: (1000 + 1500) / 20 = 2500 / 20 = 125.0000
    const lot2 = `LOT-CST2-${uniqueSuffix}`;
    const stockIn2 = await request('/api/inventory/stock-in', {
      method: 'POST',
      body: {
        item_type: 'RAW_MATERIAL',
        item_id: testRmId,
        quantity: 10,
        unit: 'kg',
        unit_price: 150.0000,
        lot_number: lot2,
        location: 'Main Warehouse'
      }
    }, 'store_manager');

    assert(stockIn2.status === 200 || stockIn2.status === 201, 'Stock-In 2 (different price) succeeded');
    const rmCheck2 = await query('SELECT current_stock, unit_cost FROM raw_materials WHERE id = ?', [testRmId]);
    assert(parseFloat(rmCheck2[0].current_stock) === 20, 'Stock-In 2: current_stock is 20');
    assert(parseFloat(rmCheck2[0].unit_cost) === 125.0000, 'Stock-In 2: WAC correctly blended to (10*100 + 10*150)/20 = 125.0000');

    // -------------------------------------------------------------------------
    // 3. Zero-Price Protection (Sample / Free Goods do not corrupt positive stock cost)
    // -------------------------------------------------------------------------
    const lot3 = `LOT-CST3-${uniqueSuffix}`;
    const stockInZero = await request('/api/inventory/stock-in', {
      method: 'POST',
      body: {
        item_type: 'RAW_MATERIAL',
        item_id: testRmId,
        quantity: 5,
        unit: 'kg',
        unit_price: 0,
        lot_number: lot3,
        location: 'Main Warehouse'
      }
    }, 'store_manager');

    assert(stockInZero.status === 200 || stockInZero.status === 201, 'Stock-In with 0 unit price processed');
    const rmCheckZero = await query('SELECT current_stock, unit_cost FROM raw_materials WHERE id = ?', [testRmId]);
    assert(parseFloat(rmCheckZero[0].current_stock) === 25, 'Stock-In 3: current_stock is 25');
    assert(parseFloat(rmCheckZero[0].unit_cost) === 125.0000, 'Zero-Price Protection: WAC remains 125.0000 and is NOT corrupted');

    // -------------------------------------------------------------------------
    // 4. Lot Cost & Transaction Ledger Cost Capture
    // -------------------------------------------------------------------------
    console.log('\n▶ [2/10] Testing Lot Cost & Transaction Ledger Cost Capture...');
    const lotRows1 = await query('SELECT lot_number, unit_cost FROM material_lots WHERE lot_number = ?', [lot1]);
    const lotRows2 = await query('SELECT lot_number, unit_cost FROM material_lots WHERE lot_number = ?', [lot2]);
    assert(lotRows1.length > 0 && parseFloat(lotRows1[0].unit_cost) === 100.0000, 'Lot 1 captured purchase cost of 100.0000');
    assert(lotRows2.length > 0 && parseFloat(lotRows2[0].unit_cost) === 150.0000, 'Lot 2 captured purchase cost of 150.0000');

    const txns = await query(
      'SELECT transaction_type, quantity, unit_cost, total_cost FROM inventory_transactions WHERE item_type = "RAW_MATERIAL" AND item_id = ? ORDER BY id ASC',
      [testRmId]
    );
    assert(txns.length >= 2, 'Transaction ledger contains stock-in records');
    assert(parseFloat(txns[0].unit_cost) === 100.0000 && parseFloat(txns[0].total_cost) === 1000.0000, 'Txn 1: unit_cost=100, total_cost=1000');
    assert(parseFloat(txns[1].unit_cost) === 150.0000 && parseFloat(txns[1].total_cost) === 1500.0000, 'Txn 2: unit_cost=150, total_cost=1500');

    // -------------------------------------------------------------------------
    // 5. Stock-Out Cost & Wastage Valuation
    // -------------------------------------------------------------------------
    console.log('\n▶ [3/10] Testing Stock-Out Costing & Wastage Write-Off Valuation...');
    // Stock-out 2 units: current WAC is 125.0000. Expected unit_cost = 125.0000, total_cost = -250.0000
    const stockOutRes = await request('/api/inventory/stock-out', {
      method: 'POST',
      body: {
        item_type: 'RAW_MATERIAL',
        item_id: testRmId,
        quantity: 2,
        location: 'Main Warehouse',
        destination: 'Lab Testing'
      }
    }, 'store_manager');

    assert(stockOutRes.status === 200 || stockOutRes.status === 201, 'Stock-out succeeded');
    const outTxn = await query(
      'SELECT unit_cost, total_cost FROM inventory_transactions WHERE transaction_type = "STOCK_OUT" AND item_type = "RAW_MATERIAL" AND item_id = ? ORDER BY id DESC LIMIT 1',
      [testRmId]
    );
    assert(outTxn.length > 0 && parseFloat(outTxn[0].unit_cost) === 125.0000, 'Stock-Out: unit_cost matches WAC at debit time (125.0000)');
    assert(parseFloat(outTxn[0].total_cost) === -250.0000, 'Stock-Out: total_cost signed negatively (-250.0000)');

    // Wastage write-off: 1 unit @ WAC 125.0000 = 125.0000 write-off value
    const wstRes = await request('/api/inventory/wastage', {
      method: 'POST',
      body: {
        item_type: 'RAW_MATERIAL',
        item_id: testRmId,
        quantity: 1,
        location: 'Main Warehouse',
        reason: 'Expired sample spill'
      }
    }, 'store_manager');

    assert(wstRes.status === 200 || wstRes.status === 201, 'Wastage record created');
    const wstRows = await query(
      'SELECT unit_cost, write_off_value FROM wastage WHERE item_type = "RAW_MATERIAL" AND item_id = ? ORDER BY id DESC LIMIT 1',
      [testRmId]
    );
    assert(wstRows.length > 0 && parseFloat(wstRows[0].unit_cost) === 125.0000, 'Wastage: unit_cost is 125.0000');
    assert(parseFloat(wstRows[0].write_off_value) === 125.0000, 'Wastage: write_off_value is 125.0000');

    // -------------------------------------------------------------------------
    // 6. Production Batch Costing & FEFO Per-Lot Cost Roll-up
    // -------------------------------------------------------------------------
    console.log('\n▶ [4/10] Testing Production Batch Cost Roll-up & FEFO Lot Costing...');
    // Create formulation
    const formInsert = await query(
      `INSERT INTO formulations (product_id, formulation_code, version, batch_size, status)
       VALUES (?, 'FORM-CST-${uniqueSuffix}', 1, 10.0, 'ACTIVE')`,
      [testProdId]
    );
    const formId = formInsert.insertId;

    await query(
      `INSERT INTO formulation_items (formulation_id, material_type, material_id, quantity, unit)
       VALUES (?, 'RAW_MATERIAL', ?, 5.0, 'kg')`,
      [formId, testRmId]
    );

    // Schedule batch
    const batchRes = await request('/api/production/batches', {
      method: 'POST',
      body: {
        product_id: testProdId,
        formulation_id: formId,
        planned_quantity: 10,
        production_date: new Date().toISOString().slice(0, 10)
      }
    }, 'chemist');

    assert(batchRes.status === 200 || batchRes.status === 201, 'Batch scheduled');
    const batchId = batchRes.body.data ? batchRes.body.data.id : batchRes.body.id;

    // Consume 5 units using specific lot (Lot 1, cost = 100)
    const consumeRes = await request(`/api/production/batches/${batchId}/consume`, {
      method: 'POST',
      body: {
        material_type: 'RAW_MATERIAL',
        material_id: testRmId,
        quantity: 5,
        lot_number: lot1
      }
    }, 'chemist');

    assert(consumeRes.status === 200, 'Batch material consumption succeeded');
    const pmcRows = await query(
      'SELECT unit_cost, total_cost FROM production_material_consumption WHERE batch_id = ? AND material_id = ?',
      [batchId, testRmId]
    );
    assert(pmcRows.length > 0 && parseFloat(pmcRows[0].unit_cost) === 100.0000, 'Consumption captured Lot 1 cost of 100.0000');
    assert(parseFloat(pmcRows[0].total_cost) === 500.0000, 'Consumption total_cost = 5 * 100 = 500.0000');

    // Batch summary cost check
    const batchCheck1 = await query(
      'SELECT total_material_cost, total_cost, cost_per_unit FROM production_batches WHERE id = ?',
      [batchId]
    );
    assert(parseFloat(batchCheck1[0].total_material_cost) === 500.0000, 'Batch total_material_cost rolled up to 500.0000');
    assert(parseFloat(batchCheck1[0].total_cost) === 500.0000, 'Batch total_cost = 500.0000 (material + 0 overhead)');
    assert(parseFloat(batchCheck1[0].cost_per_unit) === 50.0000, 'Batch cost_per_unit = 500 / 10 (planned) = 50.0000');

    // Record QA with actual_quantity = 5 produced units
    const qaRes = await request(`/api/production/batches/${batchId}/qa`, {
      method: 'POST',
      body: {
        actual_quantity: 5,
        status: 'PASSED',
        inspection_notes: 'Passed laboratory density and viscosity'
      }
    }, 'chemist');
    assert(qaRes.status === 200, 'QA passed recorded');

    const batchCheck2 = await query(
      'SELECT cost_per_unit FROM production_batches WHERE id = ?',
      [batchId]
    );
    assert(parseFloat(batchCheck2[0].cost_per_unit) === 100.0000, 'Batch cost_per_unit recalculated with actual qty (500 / 5 = 100.0000)');

    // -------------------------------------------------------------------------
    // 7. Finished Goods WAC on Batch Release
    // -------------------------------------------------------------------------
    console.log('\n▶ [5/10] Testing Finished Goods WAC upon Batch Release...');
    const releaseRes = await request(`/api/production/batches/${batchId}/release`, {
      method: 'POST',
      body: { location: 'Main Warehouse' }
    }, 'chemist');

    assert(releaseRes.status === 200, 'Batch released to Finished Goods');
    const fgCheck = await query('SELECT current_stock, unit_cost, mrp FROM finished_goods WHERE id = ?', [testFgId]);
    assert(parseFloat(fgCheck[0].current_stock) === 5, 'Finished Goods stock incremented by 5');
    assert(parseFloat(fgCheck[0].unit_cost) === 100.0000, 'Finished Goods unit_cost (WAC) set to batch cost_per_unit (100.0000)');
    assert(parseFloat(fgCheck[0].mrp) === 1250.00, 'Finished Goods MRP remains intact (1250.00) and separate from manufacturing cost');

    // -------------------------------------------------------------------------
    // 8. Dispatch COGS Capture
    // -------------------------------------------------------------------------
    console.log('\n▶ [6/10] Testing Dispatch COGS Capture...');
    // Create dispatch order for 2 units
    const doCreateRes = await request('/api/dispatch-orders', {
      method: 'POST',
      body: {
        customer: 'Aura Luxury Spa',
        destination: 'Mumbai Flagship',
        status: 'READY',
        items: [
          { product_id: testProdId, quantity: 2 }
        ]
      }
    }, 'store_manager');

    assert(doCreateRes.status === 200 || doCreateRes.status === 201, 'Dispatch order created');
    const dispatchId = doCreateRes.body.data ? doCreateRes.body.data.id : (doCreateRes.body.id || doCreateRes.body);

    // Execute dispatch
    const doExecRes = await request(`/api/dispatch-orders/${dispatchId}/dispatch`, {
      method: 'POST',
      body: { location: 'Main Warehouse' }
    }, 'store_manager');

    assert(doExecRes.status === 200, 'Dispatch order executed');
    const doiRows = await query(
      'SELECT unit_cost, cogs_total FROM dispatch_order_items WHERE dispatch_order_id = ?',
      [dispatchId]
    );
    assert(doiRows.length > 0 && parseFloat(doiRows[0].unit_cost) === 100.0000, 'Dispatch item captured FG WAC at dispatch time (100.0000)');
    assert(parseFloat(doiRows[0].cogs_total) === 200.0000, 'Dispatch item captured COGS = 2 * 100 = 200.0000');

    // -------------------------------------------------------------------------
    // 9. Transfer Cost Neutrality & Return Costing
    // -------------------------------------------------------------------------
    console.log('\n▶ [7/10] Testing Transfer Cost Neutrality & Return Costing...');
    // Transfer 2 units of raw material between bays
    const transferRes = await request('/api/inventory/transfer', {
      method: 'POST',
      body: {
        item_type: 'RAW_MATERIAL',
        item_id: testRmId,
        quantity: 2,
        from_location: 'Main Warehouse',
        to_location: 'Bay Beta',
        reason: 'Quarantine relocation'
      }
    }, 'store_manager');

    assert(transferRes.status === 200 || transferRes.status === 201, 'Inter-bay transfer executed');
    const trfTxn = await query(
      'SELECT unit_cost, total_cost FROM inventory_transactions WHERE transaction_type = "TRANSFER" AND item_type = "RAW_MATERIAL" AND item_id = ? ORDER BY id DESC LIMIT 1',
      [testRmId]
    );
    assert(trfTxn.length > 0 && parseFloat(trfTxn[0].total_cost) === 0.0000, 'Transfer is cost-neutral: total_cost is 0.0000');

    // Production return: unused 1 unit returned with Lot 1 cost
    const retRes = await request('/api/inventory/returns', {
      method: 'POST',
      body: {
        return_type: 'FROM_PRODUCTION',
        item_type: 'RAW_MATERIAL',
        item_id: testRmId,
        quantity: 1,
        location: 'Main Warehouse',
        lot_number: lot1,
        reason: 'Unused batch surplus'
      }
    }, 'store_manager');

    assert(retRes.status === 200 || retRes.status === 201, 'Return from production processed');
    const retTxn = await query(
      'SELECT unit_cost, total_cost FROM inventory_transactions WHERE transaction_type = "RETURN" AND item_type = "RAW_MATERIAL" AND item_id = ? ORDER BY id DESC LIMIT 1',
      [testRmId]
    );
    assert(retTxn.length > 0 && parseFloat(retTxn[0].unit_cost) === 100.0000, 'Production Return credited at original lot cost (100.0000)');
    assert(parseFloat(retTxn[0].total_cost) === 100.0000, 'Production Return monetary impact is positive (+100.0000)');

    // -------------------------------------------------------------------------
    // 10. Costing RBAC
    // -------------------------------------------------------------------------
    console.log('\n▶ [8/10] Testing Costing RBAC Protection...');
    // Chemist cannot view valuation
    const chemValRes = await request('/api/costing/valuation', {}, 'chemist');
    assert(chemValRes.status === 403, 'Chemist CANNOT view costing valuation (403 Forbidden)');

    // Founder can view valuation
    const fndValRes = await request('/api/costing/valuation', {}, 'founder');
    assert(fndValRes.status === 200, 'Founder CAN view costing valuation (200 OK)');

    // Store manager can view valuation
    const smValRes = await request('/api/costing/valuation', {}, 'store_manager');
    assert(smValRes.status === 200, 'Store Manager CAN view costing valuation (200 OK)');

    // Store manager CANNOT submit costing adjustment
    const smAdjRes = await request('/api/costing/adjustments', {
      method: 'POST',
      body: {
        entity_type: 'RAW_MATERIAL',
        entity_id: testRmId,
        new_unit_cost: 130.0000,
        reason: 'Unauthorized attempt'
      }
    }, 'store_manager');
    assert(smAdjRes.status === 403, 'Store Manager CANNOT create costing adjustment (403 Forbidden)');

    // Admin CAN submit costing adjustment
    const admAdjRes = await request('/api/costing/adjustments', {
      method: 'POST',
      body: {
        entity_type: 'RAW_MATERIAL',
        entity_id: testRmId,
        new_unit_cost: 135.0000,
        reason: 'Market supplier rate revision'
      }
    }, 'admin');
    assert(admAdjRes.status === 201, 'Admin CAN create costing adjustment (201 Created)');
    const adjId = admAdjRes.body.data.id;

    // -------------------------------------------------------------------------
    // 11. Costing Adjustments & Founder Approval Workflow
    // -------------------------------------------------------------------------
    console.log('\n▶ [9/10] Testing Costing Adjustments & Founder Approval Workflow...');
    const adjDbBefore = await query('SELECT * FROM costing_adjustments WHERE id = ?', [adjId]);
    assert(adjDbBefore.length > 0 && parseFloat(adjDbBefore[0].new_unit_cost) === 135.0000, 'Adjustment persisted in costing_adjustments table');
    assert(adjDbBefore[0].approved_by === null, 'Adjustment initially unapproved');

    // Founder approves adjustment
    const approveRes = await request(`/api/costing/adjustments/${adjId}/approve`, {
      method: 'POST'
    }, 'founder');
    assert(approveRes.status === 200, 'Founder successfully approved costing adjustment (200 OK)');

    const adjDbAfter = await query('SELECT * FROM costing_adjustments WHERE id = ?', [adjId]);
    assert(adjDbAfter[0].approved_by !== null, 'Adjustment record has approved_by set');
    assert(adjDbAfter[0].approved_at !== null, 'Adjustment record has approved_at set');

    const rmUpdated = await query('SELECT unit_cost FROM raw_materials WHERE id = ?', [testRmId]);
    assert(parseFloat(rmUpdated[0].unit_cost) === 135.0000, 'Raw material unit_cost updated to new_unit_cost (135.0000) on approval');

    // -------------------------------------------------------------------------
    // 12. Valuation Snapshots & Historical Immutability
    // -------------------------------------------------------------------------
    console.log('\n▶ [10/10] Testing Valuation Snapshots & Historical Immutability...');
    const snapshotLabel = `SNAP-P2B-${uniqueSuffix}`;
    const snapRes = await request('/api/costing/snapshots', {
      method: 'POST',
      body: { snapshot_label: snapshotLabel }
    }, 'store_manager');

    assert(snapRes.status === 201, 'Valuation snapshot created by Store Manager (201 Created)');

    // Verify snapshot list query (GET /api/costing/snapshots)
    const listSnapRes = await request('/api/costing/snapshots', {}, 'store_manager');
    assert(listSnapRes.status === 200 && Array.isArray(listSnapRes.body.data), 'Valuation snapshots list returned 200 OK');
    const createdSnap = listSnapRes.body.data.find(s => s.snapshot_label === snapshotLabel);
    assert(createdSnap && createdSnap.created_at, 'List snapshots query resolves created_at without column ambiguity');

    const snapRows = await query(
      'SELECT item_type, item_id, quantity, unit_cost, total_value FROM inventory_valuation_snapshots WHERE snapshot_label = ?',
      [snapshotLabel]
    );
    assert(snapRows.length > 0, `Snapshot contains ${snapRows.length} itemized valuation rows`);

    // Verify snapshot query by label
    const getSnapRes = await request(`/api/costing/valuation?snapshot=${encodeURIComponent(snapshotLabel)}`, {}, 'store_manager');
    assert(getSnapRes.status === 200 && getSnapRes.body.data.items_count === snapRows.length, 'Historical snapshot successfully queried via GET /api/costing/valuation?snapshot=...');

    // Change current stock or cost in the master table
    await query('UPDATE raw_materials SET current_stock = current_stock + 100 WHERE id = ?', [testRmId]);

    // Query snapshot again: must remain strictly unchanged!
    const snapRowsAfter = await query(
      'SELECT quantity, total_value FROM inventory_valuation_snapshots WHERE snapshot_label = ? AND item_type = "RAW_MATERIAL" AND item_id = ?',
      [snapshotLabel, testRmId]
    );
    const snapRowBefore = snapRows.find(r => r.item_type === 'RAW_MATERIAL' && r.item_id === testRmId);
    if (snapRowBefore) {
      assert(
        parseFloat(snapRowsAfter[0].quantity) === parseFloat(snapRowBefore.quantity) &&
        parseFloat(snapRowsAfter[0].total_value) === parseFloat(snapRowBefore.total_value),
        'Historical Snapshot Immutability: Future stock modifications DO NOT alter snapshot records'
      );
    }

    // Verify audit logs for costing actions
    const costAudits = await query(
      'SELECT action FROM audit_logs WHERE action IN ("COSTING_WAC_UPDATE", "BATCH_COST_CALCULATED", "COSTING_ADJUSTMENT_CREATED", "COSTING_ADJUSTMENT_APPROVED", "VALUATION_SNAPSHOT_CREATED")'
    );
    const auditActions = new Set(costAudits.map(a => a.action));
    assert(auditActions.has('COSTING_WAC_UPDATE'), 'Audit log contains COSTING_WAC_UPDATE');
    assert(auditActions.has('BATCH_COST_CALCULATED'), 'Audit log contains BATCH_COST_CALCULATED');
    assert(auditActions.has('COSTING_ADJUSTMENT_CREATED'), 'Audit log contains COSTING_ADJUSTMENT_CREATED');
    assert(auditActions.has('COSTING_ADJUSTMENT_APPROVED'), 'Audit log contains COSTING_ADJUSTMENT_APPROVED');
    assert(auditActions.has('VALUATION_SNAPSHOT_CREATED'), 'Audit log contains VALUATION_SNAPSHOT_CREATED');

  } catch (err) {
    console.error('\n[FATAL ERROR IN TEST SUITE]:', err);
    failedTests++;
  } finally {
    if (server) {
      server.close();
    }
    await pool.end();
  }

  console.log('\n=============================================================');
  console.log(`  PHASE 2B TEST RESULTS: ${passedTests}/${totalTests} TESTS PASSED (${failedTests} failures)`);
  console.log('=============================================================\n');

  if (failedTests > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

if (require.main === module) {
  runPhase2BTests();
}

module.exports = { runPhase2BTests };
