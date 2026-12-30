-- =============================================================================
-- ARAIYA WELLNESS ERP: MIGRATION 003 - COSTING & INVENTORY VALUATION (PHASE 2B)
-- Safe, idempotent schema additions & indexes for Weighted Average Costing (WAC)
-- =============================================================================

SET @dbname = DATABASE();

-- -----------------------------------------------------------------------------
-- 1. MATERIAL LOTS: unit_cost
-- -----------------------------------------------------------------------------
SET @colExists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'material_lots' AND COLUMN_NAME = 'unit_cost'
);
SET @sqlStmt = IF(@colExists = 0,
  'ALTER TABLE material_lots ADD COLUMN unit_cost DECIMAL(10,4) NOT NULL DEFAULT 0.0000 COMMENT ''Purchase price per unit at time of lot receipt''',
  'SELECT 1'
);
PREPARE stmt FROM @sqlStmt; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- -----------------------------------------------------------------------------
-- 2. STOCK IN: unit_price
-- -----------------------------------------------------------------------------
SET @colExists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'stock_in' AND COLUMN_NAME = 'unit_price'
);
SET @sqlStmt = IF(@colExists = 0,
  'ALTER TABLE stock_in ADD COLUMN unit_price DECIMAL(10,4) NOT NULL DEFAULT 0.0000 COMMENT ''Unit purchase price at time of receipt''',
  'SELECT 1'
);
PREPARE stmt FROM @sqlStmt; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- -----------------------------------------------------------------------------
-- 3. INVENTORY TRANSACTIONS: unit_cost & total_cost
-- -----------------------------------------------------------------------------
SET @colExists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'inventory_transactions' AND COLUMN_NAME = 'unit_cost'
);
SET @sqlStmt = IF(@colExists = 0,
  'ALTER TABLE inventory_transactions ADD COLUMN unit_cost DECIMAL(10,4) NOT NULL DEFAULT 0.0000 COMMENT ''WAC or lot cost per unit at transaction time''',
  'SELECT 1'
);
PREPARE stmt FROM @sqlStmt; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @colExists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'inventory_transactions' AND COLUMN_NAME = 'total_cost'
);
SET @sqlStmt = IF(@colExists = 0,
  'ALTER TABLE inventory_transactions ADD COLUMN total_cost DECIMAL(14,4) NOT NULL DEFAULT 0.0000 COMMENT ''unit_cost x quantity (signed)''',
  'SELECT 1'
);
PREPARE stmt FROM @sqlStmt; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- -----------------------------------------------------------------------------
-- 4. PRODUCTION MATERIAL CONSUMPTION: unit_cost & total_cost
-- -----------------------------------------------------------------------------
SET @colExists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'production_material_consumption' AND COLUMN_NAME = 'unit_cost'
);
SET @sqlStmt = IF(@colExists = 0,
  'ALTER TABLE production_material_consumption ADD COLUMN unit_cost DECIMAL(10,4) NOT NULL DEFAULT 0.0000 COMMENT ''WAC or lot cost at consumption time''',
  'SELECT 1'
);
PREPARE stmt FROM @sqlStmt; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @colExists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'production_material_consumption' AND COLUMN_NAME = 'total_cost'
);
SET @sqlStmt = IF(@colExists = 0,
  'ALTER TABLE production_material_consumption ADD COLUMN total_cost DECIMAL(14,4) NOT NULL DEFAULT 0.0000 COMMENT ''unit_cost x actual_qty''',
  'SELECT 1'
);
PREPARE stmt FROM @sqlStmt; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- -----------------------------------------------------------------------------
-- 5. PRODUCTION BATCHES: total_material_cost, total_overhead_cost, total_cost, cost_per_unit
-- -----------------------------------------------------------------------------
SET @colExists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'production_batches' AND COLUMN_NAME = 'total_material_cost'
);
SET @sqlStmt = IF(@colExists = 0,
  'ALTER TABLE production_batches ADD COLUMN total_material_cost DECIMAL(14,4) NOT NULL DEFAULT 0.0000 COMMENT ''Sum of material consumption costs''',
  'SELECT 1'
);
PREPARE stmt FROM @sqlStmt; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @colExists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'production_batches' AND COLUMN_NAME = 'total_overhead_cost'
);
SET @sqlStmt = IF(@colExists = 0,
  'ALTER TABLE production_batches ADD COLUMN total_overhead_cost DECIMAL(14,4) NOT NULL DEFAULT 0.0000 COMMENT ''Overhead allocation''',
  'SELECT 1'
);
PREPARE stmt FROM @sqlStmt; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @colExists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'production_batches' AND COLUMN_NAME = 'total_cost'
);
SET @sqlStmt = IF(@colExists = 0,
  'ALTER TABLE production_batches ADD COLUMN total_cost DECIMAL(14,4) NOT NULL DEFAULT 0.0000 COMMENT ''total_material_cost + total_overhead_cost''',
  'SELECT 1'
);
PREPARE stmt FROM @sqlStmt; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @colExists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'production_batches' AND COLUMN_NAME = 'cost_per_unit'
);
SET @sqlStmt = IF(@colExists = 0,
  'ALTER TABLE production_batches ADD COLUMN cost_per_unit DECIMAL(10,4) NOT NULL DEFAULT 0.0000 COMMENT ''total_cost / actual_quantity''',
  'SELECT 1'
);
PREPARE stmt FROM @sqlStmt; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- -----------------------------------------------------------------------------
-- 6. FINISHED GOODS: unit_cost
-- -----------------------------------------------------------------------------
SET @colExists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'finished_goods' AND COLUMN_NAME = 'unit_cost'
);
SET @sqlStmt = IF(@colExists = 0,
  'ALTER TABLE finished_goods ADD COLUMN unit_cost DECIMAL(10,4) NOT NULL DEFAULT 0.0000 COMMENT ''Weighted Average Cost per unit''',
  'SELECT 1'
);
PREPARE stmt FROM @sqlStmt; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- -----------------------------------------------------------------------------
-- 7. DISPATCH ORDER ITEMS: unit_cost & cogs_total
-- -----------------------------------------------------------------------------
SET @colExists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'dispatch_order_items' AND COLUMN_NAME = 'unit_cost'
);
SET @sqlStmt = IF(@colExists = 0,
  'ALTER TABLE dispatch_order_items ADD COLUMN unit_cost DECIMAL(10,4) NOT NULL DEFAULT 0.0000 COMMENT ''FG WAC at dispatch time''',
  'SELECT 1'
);
PREPARE stmt FROM @sqlStmt; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @colExists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'dispatch_order_items' AND COLUMN_NAME = 'cogs_total'
);
SET @sqlStmt = IF(@colExists = 0,
  'ALTER TABLE dispatch_order_items ADD COLUMN cogs_total DECIMAL(14,4) NOT NULL DEFAULT 0.0000 COMMENT ''Cost of Goods Sold (unit_cost x quantity)''',
  'SELECT 1'
);
PREPARE stmt FROM @sqlStmt; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- -----------------------------------------------------------------------------
-- 8. WASTAGE: unit_cost & write_off_value
-- -----------------------------------------------------------------------------
SET @colExists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'wastage' AND COLUMN_NAME = 'unit_cost'
);
SET @sqlStmt = IF(@colExists = 0,
  'ALTER TABLE wastage ADD COLUMN unit_cost DECIMAL(10,4) NOT NULL DEFAULT 0.0000 COMMENT ''WAC at time of wastage''',
  'SELECT 1'
);
PREPARE stmt FROM @sqlStmt; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @colExists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'wastage' AND COLUMN_NAME = 'write_off_value'
);
SET @sqlStmt = IF(@colExists = 0,
  'ALTER TABLE wastage ADD COLUMN write_off_value DECIMAL(14,4) NOT NULL DEFAULT 0.0000 COMMENT ''unit_cost x quantity write-off''',
  'SELECT 1'
);
PREPARE stmt FROM @sqlStmt; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- -----------------------------------------------------------------------------
-- 9. RETURNS: unit_cost & cost_impact
-- -----------------------------------------------------------------------------
SET @colExists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'returns' AND COLUMN_NAME = 'unit_cost'
);
SET @sqlStmt = IF(@colExists = 0,
  'ALTER TABLE returns ADD COLUMN unit_cost DECIMAL(10,4) NOT NULL DEFAULT 0.0000 COMMENT ''WAC or lot cost at return time''',
  'SELECT 1'
);
PREPARE stmt FROM @sqlStmt; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @colExists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'returns' AND COLUMN_NAME = 'cost_impact'
);
SET @sqlStmt = IF(@colExists = 0,
  'ALTER TABLE returns ADD COLUMN cost_impact DECIMAL(14,4) NOT NULL DEFAULT 0.0000 COMMENT ''Signed monetary impact on stock asset''',
  'SELECT 1'
);
PREPARE stmt FROM @sqlStmt; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- -----------------------------------------------------------------------------
-- 10. EXPAND PRECISION ON RAW_MATERIALS & PACKAGING_MATERIALS unit_cost TO 4 DECIMALS
-- -----------------------------------------------------------------------------
ALTER TABLE raw_materials MODIFY COLUMN unit_cost DECIMAL(10,4) NOT NULL DEFAULT 0.0000;
ALTER TABLE packaging_materials MODIFY COLUMN unit_cost DECIMAL(10,4) NOT NULL DEFAULT 0.0000;

-- -----------------------------------------------------------------------------
-- 11. COSTING ADJUSTMENTS TABLE
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS costing_adjustments (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  adjustment_number VARCHAR(100) NOT NULL,
  adjustment_type   ENUM('UNIT_COST_CORRECTION','OVERHEAD_ALLOCATION','OPENING_BALANCE') NOT NULL,
  entity_type       ENUM('RAW_MATERIAL','PACKAGING','FINISHED_GOOD','PRODUCTION_BATCH') NOT NULL,
  entity_id         INT NOT NULL,
  old_unit_cost     DECIMAL(10,4) NOT NULL DEFAULT 0.0000,
  new_unit_cost     DECIMAL(10,4) NOT NULL DEFAULT 0.0000,
  affected_quantity DECIMAL(12,3) NOT NULL DEFAULT 0.000,
  cost_impact       DECIMAL(14,4) NOT NULL DEFAULT 0.0000 COMMENT '(new_unit_cost - old_unit_cost) x affected_quantity',
  reason            TEXT NOT NULL,
  approved_by       INT NULL,
  approved_at       DATETIME NULL,
  created_by        INT NOT NULL,
  created_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_adj_number (adjustment_number),
  KEY idx_adj_entity (entity_type, entity_id),
  KEY idx_adj_created (created_at),
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE RESTRICT,
  FOREIGN KEY (approved_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 12. INVENTORY VALUATION SNAPSHOTS TABLE
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS inventory_valuation_snapshots (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  snapshot_label VARCHAR(100) NOT NULL COMMENT 'e.g. 2026-09 Month-End',
  item_type      ENUM('RAW_MATERIAL','PACKAGING','FINISHED_GOOD') NOT NULL,
  item_id        INT NOT NULL,
  item_code      VARCHAR(100) NOT NULL,
  item_name      VARCHAR(255) NOT NULL,
  quantity       DECIMAL(12,3) NOT NULL,
  unit_cost      DECIMAL(10,4) NOT NULL,
  total_value    DECIMAL(14,4) NOT NULL,
  snapshot_date  DATE NOT NULL,
  created_by     INT NULL,
  created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  KEY idx_snap_label (snapshot_label),
  KEY idx_snap_date  (snapshot_date),
  KEY idx_snap_item  (item_type, item_id),
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 13. INDEXES
-- -----------------------------------------------------------------------------
SET @idxExists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'raw_materials' AND INDEX_NAME = 'idx_rm_unit_cost'
);
SET @sqlStmt = IF(@idxExists = 0,
  'ALTER TABLE raw_materials ADD INDEX idx_rm_unit_cost (unit_cost)',
  'SELECT 1'
);
PREPARE stmt FROM @sqlStmt; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idxExists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'packaging_materials' AND INDEX_NAME = 'idx_pm_unit_cost'
);
SET @sqlStmt = IF(@idxExists = 0,
  'ALTER TABLE packaging_materials ADD INDEX idx_pm_unit_cost (unit_cost)',
  'SELECT 1'
);
PREPARE stmt FROM @sqlStmt; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idxExists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'finished_goods' AND INDEX_NAME = 'idx_fg_unit_cost'
);
SET @sqlStmt = IF(@idxExists = 0,
  'ALTER TABLE finished_goods ADD INDEX idx_fg_unit_cost (unit_cost)',
  'SELECT 1'
);
PREPARE stmt FROM @sqlStmt; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idxExists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'inventory_transactions' AND INDEX_NAME = 'idx_txn_cost'
);
SET @sqlStmt = IF(@idxExists = 0,
  'ALTER TABLE inventory_transactions ADD INDEX idx_txn_cost (item_type, item_id, total_cost)',
  'SELECT 1'
);
PREPARE stmt FROM @sqlStmt; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idxExists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'production_material_consumption' AND INDEX_NAME = 'idx_pmc_cost'
);
SET @sqlStmt = IF(@idxExists = 0,
  'ALTER TABLE production_material_consumption ADD INDEX idx_pmc_cost (batch_id, total_cost)',
  'SELECT 1'
);
PREPARE stmt FROM @sqlStmt; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idxExists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'dispatch_order_items' AND INDEX_NAME = 'idx_doi_cogs'
);
SET @sqlStmt = IF(@idxExists = 0,
  'ALTER TABLE dispatch_order_items ADD INDEX idx_doi_cogs (dispatch_order_id, cogs_total)',
  'SELECT 1'
);
PREPARE stmt FROM @sqlStmt; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idxExists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'wastage' AND INDEX_NAME = 'idx_wst_cost'
);
SET @sqlStmt = IF(@idxExists = 0,
  'ALTER TABLE wastage ADD INDEX idx_wst_cost (created_at, write_off_value)',
  'SELECT 1'
);
PREPARE stmt FROM @sqlStmt; EXECUTE stmt; DEALLOCATE PREPARE stmt;
