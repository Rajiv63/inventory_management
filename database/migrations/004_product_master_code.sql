-- =============================================================================
-- ARAIYA WELLNESS ERP: MIGRATION 004 - PRODUCT MASTER CANONICAL IDENTIFIER
-- Safe, non-destructive, idempotent migration adding product_code to products
-- =============================================================================

SET @dbname = DATABASE();

-- -----------------------------------------------------------------------------
-- 1. ADD product_code COLUMN (IF NOT EXISTS)
-- -----------------------------------------------------------------------------
SET @colExists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'products' AND COLUMN_NAME = 'product_code'
);

SET @sqlAddCol = IF(@colExists = 0,
  'ALTER TABLE products ADD COLUMN product_code VARCHAR(50) NULL AFTER id',
  'SELECT 1'
);
PREPARE stmtAddCol FROM @sqlAddCol;
EXECUTE stmtAddCol;
DEALLOCATE PREPARE stmtAddCol;

-- -----------------------------------------------------------------------------
-- 2. DETERMINISTIC BACKFILL OF EXISTING PRODUCTS
-- Preserves all 98 existing products with canonical PRD-{CAT}-{SEQ} codes
-- -----------------------------------------------------------------------------
UPDATE products p
JOIN (
  SELECT 
    id,
    CONCAT('PRD-', 
      CASE 
        WHEN UPPER(category) = 'SHAMPOO' THEN 'SHAM'
        WHEN UPPER(category) = 'CONDITIONER' THEN 'COND'
        WHEN UPPER(category) = 'FACE WASH' THEN 'FWSH'
        WHEN UPPER(category) = 'HAIR OIL' THEN 'HOIL'
        WHEN UPPER(category) = 'HAIR SERUM' THEN 'HSER'
        WHEN UPPER(category) = 'FACE SERUM' THEN 'FSER'
        WHEN UPPER(category) = 'FACE PACK' THEN 'FPAC'
        WHEN UPPER(category) = 'FACE SCRUB' THEN 'FSCR'
        WHEN UPPER(category) = 'CREAM' THEN 'CRM'
        WHEN UPPER(category) LIKE 'FACE CREAM%' THEN 'FCRM'
        WHEN UPPER(category) = 'COSMETIC COLOUR' THEN 'COL'
        WHEN UPPER(category) = 'GEL' THEN 'GEL'
        WHEN UPPER(category) LIKE 'MOISTURI%' THEN 'MST'
        WHEN UPPER(category) = 'BODY LOTION' THEN 'BLOT'
        WHEN UPPER(category) = 'BODY BUTTER' THEN 'BBUT'
        WHEN UPPER(category) = 'BODY OIL' THEN 'BOIL'
        WHEN UPPER(category) = 'BODY WASH' THEN 'BWSH'
        WHEN UPPER(category) = 'BODY SCRUB' THEN 'BSCR'
        ELSE 'GEN'
      END,
      '-',
      LPAD(ROW_NUMBER() OVER (PARTITION BY category ORDER BY id), 3, '0')
    ) as gen_code
  FROM products
) sub ON p.id = sub.id
SET p.product_code = sub.gen_code
WHERE p.product_code IS NULL OR p.product_code = '';

-- Fallback for any product that somehow has no category or code
UPDATE products
SET product_code = CONCAT('PRD-GEN-', LPAD(id, 3, '0'))
WHERE product_code IS NULL OR product_code = '';

-- -----------------------------------------------------------------------------
-- 3. ENFORCE NOT NULL ON product_code
-- -----------------------------------------------------------------------------
ALTER TABLE products MODIFY COLUMN product_code VARCHAR(50) NOT NULL;

-- -----------------------------------------------------------------------------
-- 4. UNIQUE CONSTRAINT ON product_code (IF NOT EXISTS)
-- -----------------------------------------------------------------------------
SET @idxExists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'products' AND INDEX_NAME = 'uq_product_code'
);

SET @sqlAddIdx = IF(@idxExists = 0,
  'ALTER TABLE products ADD UNIQUE KEY uq_product_code (product_code)',
  'SELECT 1'
);
PREPARE stmtAddIdx FROM @sqlAddIdx;
EXECUTE stmtAddIdx;
DEALLOCATE PREPARE stmtAddIdx;

-- -----------------------------------------------------------------------------
-- 5. POPULATE CENTRAL CATEGORIES TABLE WITH PRODUCT CATEGORIES
-- -----------------------------------------------------------------------------
INSERT IGNORE INTO categories (name, type, description)
SELECT DISTINCT 
  category, 
  'PRODUCT', 
  CONCAT(category, ' product formulation master category')
FROM products 
WHERE category IS NOT NULL AND category != '';

-- -----------------------------------------------------------------------------
-- 6. BEFORE INSERT TRIGGER FOR LEGACY COMPATIBILITY
-- Ensures any downstream direct raw SQL insert that omits product_code gets a valid code
-- -----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_products_product_code_bi;

CREATE TRIGGER trg_products_product_code_bi
BEFORE INSERT ON products
FOR EACH ROW
BEGIN
  IF NEW.product_code IS NULL OR NEW.product_code = '' THEN
    SET NEW.product_code = CONCAT('PRD-', UPPER(SUBSTRING(COALESCE(NEW.category, 'GEN'), 1, 4)), '-', LPAD(FLOOR(RAND() * 89999 + 10000), 5, '0'));
  END IF;
END;
