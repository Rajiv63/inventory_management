-- =============================================================================
-- ARAIYA WELLNESS ERP: MIGRATION 002 - INVENTORY INTEGRITY & CONCURRENCY
-- Safe, idempotent schema additions & constraints (MySQL 8.0)
-- =============================================================================

USE araiya_inventory;

-- -----------------------------------------------------------------------------
-- 1. IDEMPOTENCY KEYS TABLE
-- Prevents duplicate API requests and double deductions
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS idempotency_keys (
  id INT NOT NULL AUTO_INCREMENT,
  idempotency_key VARCHAR(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  route_path VARCHAR(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  user_id INT NULL,
  response_status INT NOT NULL,
  response_body JSON NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_idempotency_key (idempotency_key),
  INDEX idx_idempotency_created (created_at),
  CONSTRAINT fk_idempotency_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 2. NEGATIVE STOCK PROTECTION (CHECK CONSTRAINTS)
-- Ensures database-level enforcement that stock balances never become negative
-- -----------------------------------------------------------------------------

SET @dbname = DATABASE();

-- 2.1 Constraint on inventory table: current_stock >= 0 AND available_stock >= 0
SET @chkInvExists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
  WHERE TABLE_SCHEMA = @dbname
    AND TABLE_NAME = 'inventory'
    AND CONSTRAINT_NAME = 'chk_inv_stock_non_neg'
);
SET @sqlInv = IF(
  @chkInvExists > 0,
  'SELECT 1',
  'ALTER TABLE inventory ADD CONSTRAINT chk_inv_stock_non_neg CHECK (current_stock >= 0 AND available_stock >= 0)'
);
PREPARE stmtInv FROM @sqlInv;
EXECUTE stmtInv;
DEALLOCATE PREPARE stmtInv;

-- 2.2 Constraint on raw_materials table: current_stock >= 0
SET @chkRmExists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
  WHERE TABLE_SCHEMA = @dbname
    AND TABLE_NAME = 'raw_materials'
    AND CONSTRAINT_NAME = 'chk_rm_stock_non_neg'
);
SET @sqlRm = IF(
  @chkRmExists > 0,
  'SELECT 1',
  'ALTER TABLE raw_materials ADD CONSTRAINT chk_rm_stock_non_neg CHECK (current_stock >= 0)'
);
PREPARE stmtRm FROM @sqlRm;
EXECUTE stmtRm;
DEALLOCATE PREPARE stmtRm;

-- 2.3 Constraint on packaging_materials table: current_stock >= 0
SET @chkPmExists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
  WHERE TABLE_SCHEMA = @dbname
    AND TABLE_NAME = 'packaging_materials'
    AND CONSTRAINT_NAME = 'chk_pm_stock_non_neg'
);
SET @sqlPm = IF(
  @chkPmExists > 0,
  'SELECT 1',
  'ALTER TABLE packaging_materials ADD CONSTRAINT chk_pm_stock_non_neg CHECK (current_stock >= 0)'
);
PREPARE stmtPm FROM @sqlPm;
EXECUTE stmtPm;
DEALLOCATE PREPARE stmtPm;

-- 2.4 Constraint on finished_goods table: current_stock >= 0
SET @chkFgExists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
  WHERE TABLE_SCHEMA = @dbname
    AND TABLE_NAME = 'finished_goods'
    AND CONSTRAINT_NAME = 'chk_fg_stock_non_neg'
);
SET @sqlFg = IF(
  @chkFgExists > 0,
  'SELECT 1',
  'ALTER TABLE finished_goods ADD CONSTRAINT chk_fg_stock_non_neg CHECK (current_stock >= 0)'
);
PREPARE stmtFg FROM @sqlFg;
EXECUTE stmtFg;
DEALLOCATE PREPARE stmtFg;

-- 2.5 Constraint on material_lots table: remaining_quantity >= 0
SET @chkLotExists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
  WHERE TABLE_SCHEMA = @dbname
    AND TABLE_NAME = 'material_lots'
    AND CONSTRAINT_NAME = 'chk_lot_qty_non_neg'
);
SET @sqlLot = IF(
  @chkLotExists > 0,
  'SELECT 1',
  'ALTER TABLE material_lots ADD CONSTRAINT chk_lot_qty_non_neg CHECK (remaining_quantity >= 0)'
);
PREPARE stmtLot FROM @sqlLot;
EXECUTE stmtLot;
DEALLOCATE PREPARE stmtLot;

-- -----------------------------------------------------------------------------
-- 3. COMPOSITE INDEXES FOR PERFORMANCE & RECONCILIATION
-- -----------------------------------------------------------------------------

-- 3.1 Composite index for FEFO lot candidate lookup
SET @idxFefoExists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = @dbname
    AND TABLE_NAME = 'material_lots'
    AND INDEX_NAME = 'idx_ml_fefo_lookup'
);
SET @sqlFefoIdx = IF(
  @idxFefoExists > 0,
  'SELECT 1',
  'ALTER TABLE material_lots ADD INDEX idx_ml_fefo_lookup (material_type, material_id, status, expiry_date, remaining_quantity)'
);
PREPARE stmtFefoIdx FROM @sqlFefoIdx;
EXECUTE stmtFefoIdx;
DEALLOCATE PREPARE stmtFefoIdx;

-- 3.2 Composite index for ledger reconciliation queries
SET @idxReconExists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = @dbname
    AND TABLE_NAME = 'inventory_transactions'
    AND INDEX_NAME = 'idx_txn_recon'
);
SET @sqlReconIdx = IF(
  @idxReconExists > 0,
  'SELECT 1',
  'ALTER TABLE inventory_transactions ADD INDEX idx_txn_recon (item_type, item_id, transaction_type)'
);
PREPARE stmtReconIdx FROM @sqlReconIdx;
EXECUTE stmtReconIdx;
DEALLOCATE PREPARE stmtReconIdx;
