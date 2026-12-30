const fs = require('fs');
const path = require('path');
const { query, pool } = require('../config/db');

// Order tables to drop cleanly and create in dependency order
const TABLE_ORDER = [
  'users',
  'categories',
  'products',
  'suppliers',
  'raw_materials',
  'packaging_materials',
  'finished_goods',
  'formulations',
  'formulation_items',
  'purchase_orders',
  'purchase_order_items',
  'material_lots',
  'inventory',
  'inventory_transactions',
  'stock_in',
  'stock_out',
  'transfers',
  'returns',
  'wastage',
  'production_batches',
  'production_material_consumption',
  'batch_qa',
  'production_outputs',
  'production_returns',
  'traceability_links',
  'dispatch_orders',
  'dispatch_order_items',
  'notifications',
  'notification_reads',
  'audit_logs',
  'idempotency_keys',
  'costing_adjustments',
  'inventory_valuation_snapshots',
  'settings'
];

async function generate() {
  console.log('Generating Workbench SQL schema...');
  let sql = `-- =============================================================================
-- ARAIYA WELLNESS ENTERPRISE ERP
-- Complete Database Schema & Master Seeds (MySQL 8.0 / MySQL Workbench Ready)
-- Database: araiya_inventory
-- Includes: Core Master Catalog, Formulations BOM, FEFO Lots, QA Inspection,
--           Procurement Approvals, Outbound Dispatches & Audit Logs
-- =============================================================================

CREATE DATABASE IF NOT EXISTS araiya_inventory
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE araiya_inventory;

-- Temporarily disable foreign key constraints during table creation & initial seeding
SET FOREIGN_KEY_CHECKS = 0;

`;

  // 1. Drop tables in reverse order
  sql += `-- -----------------------------------------------------------------------------
-- TEARDOWN EXISTING TABLES (IF ANY)
-- -----------------------------------------------------------------------------
`;
  for (let i = TABLE_ORDER.length - 1; i >= 0; i--) {
    sql += `DROP TABLE IF EXISTS \`${TABLE_ORDER[i]}\`;\n`;
  }
  sql += `\nSET FOREIGN_KEY_CHECKS = 1;\n\n`;

  // 2. CREATE TABLE DDLs
  sql += `-- =============================================================================
-- TABLE DEFINITIONS (DDL)
-- =============================================================================\n\n`;

  for (const table of TABLE_ORDER) {
    const res = await query(`SHOW CREATE TABLE \`${table}\``);
    if (res && res.length > 0) {
      let createSql = res[0]['Create Table'];
      // Ensure IF NOT EXISTS for cleanliness
      createSql = createSql.replace('CREATE TABLE', 'CREATE TABLE IF NOT EXISTS');
      sql += `-- Table structure for table \`${table}\`\n`;
      sql += `${createSql};\n\n`;
    }
  }

  // 3. Seed data
  sql += `-- =============================================================================
-- SEED DATA & FOUNDATIONAL ENTERPRISE RECORDS
-- =============================================================================\n\n`;
  sql += `SET FOREIGN_KEY_CHECKS = 0;\n\n`;

  // Seed tables to export
  const SEED_TABLES = [
    'users',
    'categories',
    'suppliers',
    'products',
    'raw_materials',
    'packaging_materials',
    'finished_goods',
    'formulations',
    'formulation_items',
    'material_lots',
    'inventory',
    'settings',
    'notifications',
    'notification_reads'
  ];

  for (const table of SEED_TABLES) {
    const rows = await query(`SELECT * FROM \`${table}\``);
    if (rows && rows.length > 0) {
      sql += `-- Dumping data for table \`${table}\` (${rows.length} rows)\n`;
      sql += `INSERT INTO \`${table}\` VALUES\n`;
      
      const rowStrings = rows.map(r => {
        const values = Object.values(r).map(val => {
          if (val === null || val === undefined) return 'NULL';
          if (typeof val === 'number') return val;
          if (typeof val === 'boolean') return val ? 1 : 0;
          if (val instanceof Date) {
            return `'${val.toISOString().slice(0, 19).replace('T', ' ')}'`;
          }
          // String escaping
          const escaped = String(val)
            .replace(/\\/g, '\\\\')
            .replace(/'/g, "\\'")
            .replace(/\n/g, '\\n')
            .replace(/\r/g, '\\r');
          return `'${escaped}'`;
        });
        return `(${values.join(', ')})`;
      });

      sql += `${rowStrings.join(',\n')};\n\n`;
    }
  }

  sql += `SET FOREIGN_KEY_CHECKS = 1;\n\n`;
  sql += `-- =============================================================================
-- END OF COMPLETE WORKBENCH SCHEMA SCRIPT
-- =============================================================================\n`;

  const outputPath = path.join(__dirname, '../../database/workbench_full_schema.sql');
  fs.writeFileSync(outputPath, sql, 'utf8');
  console.log(`Successfully generated Workbench schema at: ${outputPath} (${sql.length} bytes)`);
  process.exit(0);
}

generate().catch(err => {
  console.error('Failed to generate schema:', err);
  process.exit(1);
});
