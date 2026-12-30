const express = require('express');
const router = express.Router();
const { query, executeTransaction } = require('../config/db');
const { success, error } = require('../utils/response');
const { authenticateToken } = require('../middleware/auth');
const { authorizePermission } = require('../middleware/role');
const { logAudit } = require('../services/audit.service');
const { getMaterialLots, getFEFOLots } = require('../services/inventory.service');

// Raw Materials (Chemist, Store Manager, Founder, Admin)
router.get(
  '/raw-materials',
  authenticateToken,
  authorizePermission('materials.view'),
  async (req, res, next) => {
    try {
      const search = req.query.search ? `%${req.query.search.trim()}%` : null;
      let sql = `
        SELECT rm.*, s.name as supplier_name
        FROM raw_materials rm
        LEFT JOIN suppliers s ON rm.supplier_id = s.id
      `;
      let params = [];
      if (search) {
        sql += ' WHERE rm.name LIKE ? OR rm.material_code LIKE ? OR rm.category LIKE ?';
        params.push(search, search, search);
      }
      sql += ' ORDER BY rm.name ASC';
      const rows = await query(sql, params);
      return success(res, rows);
    } catch (err) {
      next(err);
    }
  }
);

// Create Raw Material (Store Manager, Admin - Chemist & Founder 403)
router.post(
  '/raw-materials',
  authenticateToken,
  authorizePermission('lots.inward'),
  async (req, res, next) => {
    try {
      const { material_code, name, category, unit, min_stock_alert, unit_cost, supplier_id } = req.body;
      if (!name || !material_code) {
        return error(res, 'Name and Material Code are required', 400);
      }
      if (unit_cost !== undefined && parseFloat(unit_cost) < 0) {
        return error(res, 'Unit cost cannot be negative', 400);
      }
      if (min_stock_alert !== undefined && parseFloat(min_stock_alert) < 0) {
        return error(res, 'Safety stock threshold cannot be negative', 400);
      }
      const code = material_code.trim().toUpperCase();
      const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';

      const result = await executeTransaction(async (conn) => {
        const [insert] = await conn.query(
          `INSERT INTO raw_materials (material_code, name, category, unit, min_stock_alert, current_stock, unit_cost, supplier_id)
           VALUES (?, ?, ?, ?, ?, 0.000, ?, ?)`,
          [code, name.trim(), category || 'Raw Materials', unit || 'kg', Math.max(0, parseFloat(min_stock_alert) || 5.0), Math.max(0, parseFloat(unit_cost) || 0.0), supplier_id || null]
        );
        const newId = insert.insertId;

        // Initialize warehouse inventory record
        await conn.query(
          'INSERT INTO inventory (item_type, item_id, current_stock, reserved_stock, available_stock, location) VALUES ("RAW_MATERIAL", ?, 0, 0, 0, "Main Warehouse")',
          [newId]
        );

        await logAudit(conn, {
          userId: req.user ? req.user.id : null,
          action: 'CREATE_RAW_MATERIAL',
          entityType: 'RAW_MATERIAL',
          entityId: newId,
          newValue: { code, name, category },
          ipAddress
        });

        return newId;
      });

      const [created] = await query('SELECT * FROM raw_materials WHERE id = ?', [result]);
      return success(res, created[0], 'Raw material created', 201);
    } catch (err) {
      next(err);
    }
  }
);

// Packaging Materials (Chemist, Store Manager, Founder, Admin)
router.get(
  '/packaging',
  authenticateToken,
  authorizePermission('materials.view'),
  async (req, res, next) => {
    try {
      const search = req.query.search ? `%${req.query.search.trim()}%` : null;
      let sql = `
        SELECT pm.*, s.name as supplier_name
        FROM packaging_materials pm
        LEFT JOIN suppliers s ON pm.supplier_id = s.id
      `;
      let params = [];
      if (search) {
        sql += ' WHERE pm.name LIKE ? OR pm.material_code LIKE ? OR pm.type LIKE ?';
        params.push(search, search, search);
      }
      sql += ' ORDER BY pm.name ASC';
      const rows = await query(sql, params);
      return success(res, rows);
    } catch (err) {
      next(err);
    }
  }
);

// Create Packaging Material (Store Manager, Admin)
router.post(
  '/packaging',
  authenticateToken,
  authorizePermission('lots.inward'),
  async (req, res, next) => {
    try {
      const { material_code, name, type, unit, min_stock_alert, unit_cost, supplier_id } = req.body;
      if (!name || !material_code) {
        return error(res, 'Name and Material Code are required', 400);
      }
      if (unit_cost !== undefined && parseFloat(unit_cost) < 0) {
        return error(res, 'Unit cost cannot be negative', 400);
      }
      if (min_stock_alert !== undefined && parseFloat(min_stock_alert) < 0) {
        return error(res, 'Reorder level alert cannot be negative', 400);
      }
      const code = material_code.trim().toUpperCase();
      const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';

      const result = await executeTransaction(async (conn) => {
        const [insert] = await conn.query(
          `INSERT INTO packaging_materials (material_code, name, type, unit, min_stock_alert, current_stock, unit_cost, supplier_id)
           VALUES (?, ?, ?, ?, ?, 0.000, ?, ?)`,
          [code, name.trim(), type || 'BOTTLE', unit || 'pcs', Math.max(0, parseFloat(min_stock_alert) || 50.0), Math.max(0, parseFloat(unit_cost) || 0.0), supplier_id || null]
        );
        const newId = insert.insertId;

        await conn.query(
          'INSERT INTO inventory (item_type, item_id, current_stock, reserved_stock, available_stock, location) VALUES ("PACKAGING", ?, 0, 0, 0, "Main Warehouse")',
          [newId]
        );

        await logAudit(conn, {
          userId: req.user ? req.user.id : null,
          action: 'CREATE_PACKAGING_MATERIAL',
          entityType: 'PACKAGING',
          entityId: newId,
          newValue: { code, name, type },
          ipAddress
        });

        return newId;
      });

      const [created] = await query('SELECT * FROM packaging_materials WHERE id = ?', [result]);
      return success(res, created[0], 'Packaging material created', 201);
    } catch (err) {
      next(err);
    }
  }
);

// Finished Goods (Chemist, Store Manager, Founder, Admin)
router.get(
  '/finished-goods',
  authenticateToken,
  authorizePermission('materials.view'),
  async (req, res, next) => {
    try {
      const sql = `
        SELECT fg.*, p.product_name, p.category, p.packaging, p.labels
        FROM finished_goods fg
        JOIN products p ON fg.product_id = p.id
        ORDER BY fg.created_at DESC
      `;
      const rows = await query(sql);
      return success(res, rows);
    } catch (err) {
      next(err);
    }
  }
);

// Material Lots List
router.get(
  '/lots',
  authenticateToken,
  authorizePermission('lots.view'),
  async (req, res, next) => {
    try {
      const lots = await getMaterialLots(req.query);
      return success(res, lots);
    } catch (err) {
      next(err);
    }
  }
);

// Material Lots FEFO Recommendation
router.get(
  '/lots/fefo/:materialId',
  authenticateToken,
  authorizePermission('lots.view'),
  async (req, res, next) => {
    try {
      const { materialId } = req.params;
      const { type = 'RAW_MATERIAL', quantity } = req.query;
      const data = await getFEFOLots(type, materialId, quantity);
      return success(res, data);
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
