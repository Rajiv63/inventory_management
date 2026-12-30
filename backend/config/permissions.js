
/**
 * Centralized Permission System for Araiya Wellness ERP
 * Exact mapping of Role Access Matrix across 4 roles:
 * 1. admin: Full access ['*']
 * 2. chemist: Formulation Chemist
 * 3. store_manager: Store Manager
 * 4. founder: Founder / Executive
 */

const PERMISSIONS = {
  admin: ['*'],

  chemist: [
    'dashboard.view',

    // 1. Catalog & Formulations (BOM)
    'formulations.view',
    'formulations.create',
    'formulations.edit',
    'products.view',
    'materials.view',

    // 3. Material Lots & Expiry / FEFO
    'lots.view',
    'lots.select',

    // 4. Batch Scheduling
    'production.view',
    'production.create',
    'production.schedule',

    // 5. Material Consumption
    'consumption.view',
    'consumption.create',

    // 6. QA Sign-Off & Yield Release
    'qa.view',
    'qa.create',
    'qa.complete',

    // Traceability
    'traceability.view'
  ],

  store_manager: [
    'dashboard.view',

    // 1. Catalog & Formulations (BOM) - View only
    'formulations.view',
    'products.view',
    'materials.view',

    // 2. Procurement & Purchase Orders
    'procurement.view',
    'suppliers.view',
    'suppliers.create',
    'purchase_orders.view',
    'purchase_orders.create',
    'purchase_orders.edit',
    'purchase_orders.inward',

    // 3. Material Lots & Expiry / FEFO
    'lots.view',
    'lots.inward',
    'lots.move',

    // 4. Batch Scheduling - View schedule only
    'production.view',

    // Inventory & Stock Operations
    'inventory.view',
    'inventory.stock_in',
    'inventory.stock_out',
    'inventory.transfer',
    'inventory.return',
    'inventory.wastage',

    // 7. Dispatches & Stock Out
    'dispatch.view',
    'dispatch.create',
    'dispatch.manage',
    'dispatch.execute',

    // Costing & Inventory Valuation (Phase 2B)
    'valuation.view',
    'valuation.manage',
    'costing.view'
  ],

  founder: [
    'dashboard.view',

    // 1. Catalog & Formulations (BOM) - View only
    'formulations.view',
    'products.view',
    'materials.view',

    // 2. Procurement & Purchase Orders - View & Approval
    'procurement.view',
    'suppliers.view',
    'purchase_orders.view',
    'purchase_orders.approve',
    'purchase_orders.reject',

    // 3. Material Lots & Expiry / FEFO - View only
    'lots.view',

    // 4. Batch Scheduling - View only
    'production.view',

    // 5. Material Consumption - View only
    'consumption.view',

    // 6. QA Sign-off & Yield Release - View & Override
    'qa.view',
    'qa.override',

    // 7. Dispatches - View only
    'inventory.view',
    'dispatch.view',

    // 8. Audit Logs & Valuations - Full read-only access
    'reports.view',
    'audit.view',
    'valuation.view',
    'valuation.manage',
    'valuation.adjust',
    'costing.view',
    'traceability.view'
  ]
};

/**
 * Check if a role possesses a specific permission.
 * Admin role always has wildcard '*' bypass.
 */
function hasPermission(role, permission) {
  if (!role) return false;
  if (role === 'admin') return true;

  const rolePerms = PERMISSIONS[role];
  if (!rolePerms) return false;

  if (rolePerms.includes('*')) return true;
  return rolePerms.includes(permission);
}

module.exports = {
  PERMISSIONS,
  hasPermission
};
