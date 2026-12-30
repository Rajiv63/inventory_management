-- =============================================================================
-- ARAIYA WELLNESS ERP: MIGRATION 001 - UPGRADE ERP MODULES & RBAC
-- Safe, idempotent schema additions & enhancements (MySQL 8.0)
-- =============================================================================

USE araiya_inventory;

-- -----------------------------------------------------------------------------
-- 1. FORMULATIONS (BOM MASTER & VERSIONING)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS formulations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    product_id INT NOT NULL,
    formulation_code VARCHAR(50) NOT NULL,
    version INT NOT NULL DEFAULT 1,
    batch_size DECIMAL(12, 3) NOT NULL DEFAULT 100.000,
    unit VARCHAR(20) NOT NULL DEFAULT 'kg',
    instructions TEXT NULL,
    status ENUM('DRAFT', 'ACTIVE', 'ARCHIVED') NOT NULL DEFAULT 'ACTIVE',
    created_by INT NULL,
    updated_by INT NULL,
    approved_by INT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (approved_by) REFERENCES users(id) ON DELETE SET NULL,
    UNIQUE KEY uq_product_version (product_id, version),
    INDEX idx_formulation_code (formulation_code),
    INDEX idx_formulation_status (status)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS formulation_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    formulation_id INT NOT NULL,
    material_type ENUM('RAW_MATERIAL', 'PACKAGING') NOT NULL,
    material_id INT NOT NULL,
    quantity DECIMAL(12, 3) NOT NULL,
    unit VARCHAR(20) NOT NULL DEFAULT 'kg',
    tolerance_percent DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
    sequence INT NOT NULL DEFAULT 1,
    notes TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (formulation_id) REFERENCES formulations(id) ON DELETE CASCADE,
    INDEX idx_fi_formulation (formulation_id),
    INDEX idx_fi_material (material_type, material_id)
) ENGINE=InnoDB;

-- -----------------------------------------------------------------------------
-- 2. PURCHASE ORDERS ENHANCEMENTS (APPROVALS & WORKFLOW)
-- -----------------------------------------------------------------------------
-- Safe ALTER for purchase_orders status enum
ALTER TABLE purchase_orders 
MODIFY COLUMN status ENUM('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'ORDERED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED', 'REJECTED') NOT NULL DEFAULT 'DRAFT';

-- Add approval & rejection tracking columns if they do not exist
SET @dbname = DATABASE();
SET @tablename = "purchase_orders";

-- approved_by
SET @preparedStatement = (SELECT IF(
  (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = @dbname
      AND TABLE_NAME = @tablename
      AND COLUMN_NAME = "approved_by"
  ) > 0,
  "SELECT 1",
  "ALTER TABLE purchase_orders ADD COLUMN approved_by INT NULL, ADD CONSTRAINT fk_po_approved_by FOREIGN KEY (approved_by) REFERENCES users(id) ON DELETE SET NULL"
));
PREPARE alterIfNotExists FROM @preparedStatement;
EXECUTE alterIfNotExists;
DEALLOCATE PREPARE alterIfNotExists;

-- approved_at
SET @preparedStatement = (SELECT IF(
  (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = @dbname
      AND TABLE_NAME = @tablename
      AND COLUMN_NAME = "approved_at"
  ) > 0,
  "SELECT 1",
  "ALTER TABLE purchase_orders ADD COLUMN approved_at DATETIME NULL"
));
PREPARE alterIfNotExists FROM @preparedStatement;
EXECUTE alterIfNotExists;
DEALLOCATE PREPARE alterIfNotExists;

-- rejected_by
SET @preparedStatement = (SELECT IF(
  (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = @dbname
      AND TABLE_NAME = @tablename
      AND COLUMN_NAME = "rejected_by"
  ) > 0,
  "SELECT 1",
  "ALTER TABLE purchase_orders ADD COLUMN rejected_by INT NULL, ADD CONSTRAINT fk_po_rejected_by FOREIGN KEY (rejected_by) REFERENCES users(id) ON DELETE SET NULL"
));
PREPARE alterIfNotExists FROM @preparedStatement;
EXECUTE alterIfNotExists;
DEALLOCATE PREPARE alterIfNotExists;

-- rejected_at
SET @preparedStatement = (SELECT IF(
  (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = @dbname
      AND TABLE_NAME = @tablename
      AND COLUMN_NAME = "rejected_at"
  ) > 0,
  "SELECT 1",
  "ALTER TABLE purchase_orders ADD COLUMN rejected_at DATETIME NULL"
));
PREPARE alterIfNotExists FROM @preparedStatement;
EXECUTE alterIfNotExists;
DEALLOCATE PREPARE alterIfNotExists;

-- rejection_reason
SET @preparedStatement = (SELECT IF(
  (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = @dbname
      AND TABLE_NAME = @tablename
      AND COLUMN_NAME = "rejection_reason"
  ) > 0,
  "SELECT 1",
  "ALTER TABLE purchase_orders ADD COLUMN rejection_reason TEXT NULL"
));
PREPARE alterIfNotExists FROM @preparedStatement;
EXECUTE alterIfNotExists;
DEALLOCATE PREPARE alterIfNotExists;

-- -----------------------------------------------------------------------------
-- 3. PRODUCTION BATCHES ENHANCEMENTS (FORMULATION LINK, VERSION, EXTENDED STATUS)
-- -----------------------------------------------------------------------------
ALTER TABLE production_batches
MODIFY COLUMN status ENUM('PLANNED', 'SCHEDULED', 'IN_PROGRESS', 'QA_PENDING', 'QA_PASSED', 'RELEASED', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'PLANNED';

-- formulation_id
SET @tablename = "production_batches";
SET @preparedStatement = (SELECT IF(
  (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = @dbname
      AND TABLE_NAME = @tablename
      AND COLUMN_NAME = "formulation_id"
  ) > 0,
  "SELECT 1",
  "ALTER TABLE production_batches ADD COLUMN formulation_id INT NULL, ADD CONSTRAINT fk_pb_formulation FOREIGN KEY (formulation_id) REFERENCES formulations(id) ON DELETE SET NULL"
));
PREPARE alterIfNotExists FROM @preparedStatement;
EXECUTE alterIfNotExists;
DEALLOCATE PREPARE alterIfNotExists;

-- formulation_version
SET @preparedStatement = (SELECT IF(
  (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = @dbname
      AND TABLE_NAME = @tablename
      AND COLUMN_NAME = "formulation_version"
  ) > 0,
  "SELECT 1",
  "ALTER TABLE production_batches ADD COLUMN formulation_version INT NULL DEFAULT 1"
));
PREPARE alterIfNotExists FROM @preparedStatement;
EXECUTE alterIfNotExists;
DEALLOCATE PREPARE alterIfNotExists;

-- scheduled_date
SET @preparedStatement = (SELECT IF(
  (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = @dbname
      AND TABLE_NAME = @tablename
      AND COLUMN_NAME = "scheduled_date"
  ) > 0,
  "SELECT 1",
  "ALTER TABLE production_batches ADD COLUMN scheduled_date DATE NULL"
));
PREPARE alterIfNotExists FROM @preparedStatement;
EXECUTE alterIfNotExists;
DEALLOCATE PREPARE alterIfNotExists;

-- start_date
SET @preparedStatement = (SELECT IF(
  (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = @dbname
      AND TABLE_NAME = @tablename
      AND COLUMN_NAME = "start_date"
  ) > 0,
  "SELECT 1",
  "ALTER TABLE production_batches ADD COLUMN start_date DATETIME NULL"
));
PREPARE alterIfNotExists FROM @preparedStatement;
EXECUTE alterIfNotExists;
DEALLOCATE PREPARE alterIfNotExists;

-- completion_date
SET @preparedStatement = (SELECT IF(
  (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = @dbname
      AND TABLE_NAME = @tablename
      AND COLUMN_NAME = "completion_date"
  ) > 0,
  "SELECT 1",
  "ALTER TABLE production_batches ADD COLUMN completion_date DATETIME NULL"
));
PREPARE alterIfNotExists FROM @preparedStatement;
EXECUTE alterIfNotExists;
DEALLOCATE PREPARE alterIfNotExists;

-- -----------------------------------------------------------------------------
-- 4. BATCH QA & YIELD RELEASE
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS batch_qa (
    id INT AUTO_INCREMENT PRIMARY KEY,
    batch_id INT NOT NULL,
    status ENUM('PENDING', 'PASSED', 'FAILED', 'OVERRIDDEN') NOT NULL DEFAULT 'PENDING',
    actual_quantity DECIMAL(12, 3) NULL,
    rejected_quantity DECIMAL(12, 3) NOT NULL DEFAULT 0.000,
    yield_percentage DECIMAL(5, 2) NULL,
    inspection_notes TEXT NULL,
    qa_by INT NULL,
    approved_by INT NULL,
    approved_at DATETIME NULL,
    override_reason TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (batch_id) REFERENCES production_batches(id) ON DELETE CASCADE,
    FOREIGN KEY (qa_by) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (approved_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_bqa_batch (batch_id),
    INDEX idx_bqa_status (status)
) ENGINE=InnoDB;

-- -----------------------------------------------------------------------------
-- 5. DISPATCH ORDERS & ITEMS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS dispatch_orders (
    id INT AUTO_INCREMENT PRIMARY KEY,
    dispatch_number VARCHAR(100) NOT NULL UNIQUE,
    customer VARCHAR(255) NOT NULL,
    destination VARCHAR(255) NOT NULL,
    status ENUM('DRAFT', 'READY', 'APPROVED', 'DISPATCHED', 'CANCELLED') NOT NULL DEFAULT 'DRAFT',
    requested_by INT NULL,
    approved_by INT NULL,
    dispatched_by INT NULL,
    dispatch_date DATE NULL,
    notes TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (requested_by) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (approved_by) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (dispatched_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_do_number (dispatch_number),
    INDEX idx_do_status (status)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS dispatch_order_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    dispatch_order_id INT NOT NULL,
    product_id INT NOT NULL,
    batch_id INT NULL,
    quantity DECIMAL(12, 3) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (dispatch_order_id) REFERENCES dispatch_orders(id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT,
    FOREIGN KEY (batch_id) REFERENCES production_batches(id) ON DELETE SET NULL,
    INDEX idx_doi_order (dispatch_order_id),
    INDEX idx_doi_product (product_id)
) ENGINE=InnoDB;

-- -----------------------------------------------------------------------------
-- 6. SEED SEED DATA FOR FORMULATIONS & DEVELOPMENT USERS
-- -----------------------------------------------------------------------------
-- Ensure standard test accounts exist with bcrypt hashes
INSERT IGNORE INTO users (name, email, password_hash, role) VALUES
('Development Admin', 'admin@example.com', '$2a$10$/R74XhkQ3TMttoiTjEkY/OFKLiCobt22JUe62dFvWLTvpDkToV8WC', 'admin'),
('Development Chemist', 'chemist@example.com', '$2a$10$JC8rdN.pVhmlXdcqiaB8xuc/OiiYqyj2fNAdxJyrwbf.IhsOgMBYW', 'chemist'),
('Development Store Manager', 'store@example.com', '$2a$10$VCcjKJXWnCo40/eDOys.uu/AaVn6WRMfqoB3uiisaG7Hx5S5LgdmW', 'store_manager'),
('Development Founder', 'founder@example.com', '$2a$10$YNxD7jNY/6DpokNm/crEK.Al4kepIDZMU0EOHovMbr/9kaKDul9l.', 'founder');

-- Initial Seed Formulation for Product 1 (Scalp Microbiome Balancing)
INSERT INTO formulations (id, product_id, formulation_code, version, batch_size, unit, instructions, status, created_by)
SELECT 1, 1, 'FORM-SHAMP-001', 1, 100.000, 'kg', 'Standard temperature phase blending under 45C.', 'ACTIVE', 4
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM formulations WHERE id = 1);

INSERT INTO formulation_items (formulation_id, material_type, material_id, quantity, unit, tolerance_percent, sequence)
SELECT 1, 'RAW_MATERIAL', 1, 10.000, 'kg', 2.00, 1
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM formulation_items WHERE formulation_id = 1 AND material_id = 1);

INSERT INTO formulation_items (formulation_id, material_type, material_id, quantity, unit, tolerance_percent, sequence)
SELECT 1, 'RAW_MATERIAL', 4, 85.000, 'kg', 1.00, 2
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM formulation_items WHERE formulation_id = 1 AND material_id = 4);

INSERT INTO formulation_items (formulation_id, material_type, material_id, quantity, unit, tolerance_percent, sequence)
SELECT 1, 'PACKAGING', 1, 100.000, 'pcs', 0.00, 3
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM formulation_items WHERE formulation_id = 1 AND material_type = 'PACKAGING');

-- Initial Seed Formulation for Product 2 if exists
INSERT INTO formulations (id, product_id, formulation_code, version, batch_size, unit, instructions, status, created_by)
SELECT 2, 2, 'FORM-SERUM-001', 1, 50.000, 'kg', 'Cold processing with gentle nitrogen blanket purge.', 'ACTIVE', 4
FROM DUAL WHERE EXISTS (SELECT 1 FROM products WHERE id = 2) AND NOT EXISTS (SELECT 1 FROM formulations WHERE id = 2);

INSERT INTO formulation_items (formulation_id, material_type, material_id, quantity, unit, tolerance_percent, sequence)
SELECT 2, 'RAW_MATERIAL', 1, 25.000, 'kg', 1.50, 1
FROM DUAL WHERE EXISTS (SELECT 1 FROM formulations WHERE id = 2) AND NOT EXISTS (SELECT 1 FROM formulation_items WHERE formulation_id = 2 AND material_id = 1);

INSERT INTO formulation_items (formulation_id, material_type, material_id, quantity, unit, tolerance_percent, sequence)
SELECT 2, 'RAW_MATERIAL', 2, 5.000, 'kg', 1.00, 2
FROM DUAL WHERE EXISTS (SELECT 1 FROM formulations WHERE id = 2) AND NOT EXISTS (SELECT 1 FROM formulation_items WHERE formulation_id = 2 AND material_id = 2);

-- Update existing batches with formulation links
UPDATE production_batches SET formulation_id = 1, formulation_version = 1 WHERE formulation_id IS NULL AND product_id = 1;
UPDATE production_batches SET formulation_id = 2, formulation_version = 1 WHERE formulation_id IS NULL AND product_id = 2;
