/**
 * Centralized Permission Catalog for Araiya Wellness ERP (Frontend)
 * Exact implementation of Role Access Matrix across 4 roles:
 * 1. admin: Full access ['*']
 * 2. chemist: Formulation Chemist
 * 3. store_manager: Store Manager
 * 4. founder: Founder / Executive
 */

export const PERMISSIONS = {
  admin: ['*'],

  chemist: [
    'dashboard.view',

    // Catalog & Formulations (BOM)
    'formulations.view',
    'formulations.create',
    'formulations.edit',
    'products.view',
    'materials.view',

    // Material Lots & Expiry / FEFO
    'lots.view',
    'lots.select',

    // Batch Scheduling
    'production.view',
    'production.create',
    'production.schedule',

    // Material Consumption
    'consumption.view',
    'consumption.create',

    // QA Sign-Off & Yield Release
    'qa.view',
    'qa.create',
    'qa.complete',

    // Traceability
    'traceability.view'
  ],

  store_manager: [
    'dashboard.view',

    // Catalog & Formulations (BOM) - View only
    'formulations.view',
    'products.view',
    'materials.view',

    // Procurement & Purchase Orders
    'procurement.view',
    'suppliers.view',
    'suppliers.create',
    'purchase_orders.view',
    'purchase_orders.create',
    'purchase_orders.edit',
    'purchase_orders.inward',

    // Material Lots & Expiry / FEFO
    'lots.view',
    'lots.inward',
    'lots.move',

    // Batch Scheduling - View schedule only
    'production.view',

    // Inventory & Stock Operations
    'inventory.view',
    'inventory.stock_in',
    'inventory.stock_out',
    'inventory.transfer',
    'inventory.return',
    'inventory.wastage',

    // Dispatches & Stock Out
    'dispatch.view',
    'dispatch.create',
    'dispatch.manage',
    'dispatch.execute'
  ],

  founder: [
    'dashboard.view',

    // Catalog & Formulations (BOM) - View only
    'formulations.view',
    'products.view',
    'materials.view',

    // Procurement & Purchase Orders - View & Approve
    'procurement.view',
    'suppliers.view',
    'purchase_orders.view',
    'purchase_orders.approve',
    'purchase_orders.reject',

    // Material Lots & Expiry / FEFO - View only
    'lots.view',

    // Batch Scheduling - View only
    'production.view',

    // Material Consumption - View only
    'consumption.view',

    // QA Sign-off & Yield Release - View & Override
    'qa.view',
    'qa.override',

    // Dispatches - View only
    'inventory.view',
    'dispatch.view',

    // Audit Logs & Valuations - Full read-only access
    'reports.view',
    'audit.view',
    'valuation.view',
    'traceability.view'
  ]
};

/**
 * Evaluate if a role has the required permission
 */
export function hasPermission(role, permission) {
  if (!role) return false;
  if (role === 'admin') return true;

  const rolePerms = PERMISSIONS[role];
  if (!rolePerms) return false;

  if (rolePerms.includes('*')) return true;
  return rolePerms.includes(permission);
}
