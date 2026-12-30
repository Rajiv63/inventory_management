# Araiya Wellness ERP - System Change Log (Changelog)

This document records all modifications, enhancements, bug fixes, and security patches applied across the repository.

---

## [Phase 1 Stabilization & Remediation] - 2026-09-21

### Summary
Comprehensive remediation of all 9 findings identified during the Phase 1 Current-System Verification audit. The system was stabilized with zero regressions: existing tests (56/56) passed, 18 new automated regression tests (18/18) passed (totaling 74/74 tests), frontend production build succeeded, and backend startup and security policies were verified.

---

### File Modifications & Change Details

#### 1. Frontend Access & Permissions
- **[`frontend/src/App.jsx`](file:///c:/Users/umang%20shukla/Desktop/inventory_management/inventory%20management/frontend/src/App.jsx)**
  - **Change:** Changed permission check on `/suppliers` and `/purchase-orders` route wrapper from `po.view` to canonical catalog key `purchase_orders.view`.
  - **Reason:** Allowed Store Manager and Founder roles to access purchase order screens without 403 authorization lockouts.

- **[`frontend/src/layouts/Sidebar.jsx`](file:///c:/Users/umang%20shukla/Desktop/inventory_management/inventory%20management/frontend/src/layouts/Sidebar.jsx)**
  - **Change:** Updated navigation menu permission checks:
    - Replaced `can('po.view')` with `can('purchase_orders.view')`.
    - Replaced ad-hoc keys (`inventory.inward`, `inventory.stockout`, `inventory.move`) with canonical permissions (`inventory.stock_in`, `inventory.stock_out`, `inventory.transfer`).
  - **Reason:** Restored visibility of Purchase Order and Inventory operational menus for authorized roles.

- **[`frontend/src/pages/inventory/CurrentStockPage.jsx`](file:///c:/Users/umang%20shukla/Desktop/inventory_management/inventory%20management/frontend/src/pages/inventory/CurrentStockPage.jsx)**
  - **Change:** Updated action button permission checks to canonical keys: `inventory.stock_in`, `inventory.stock_out`, `inventory.transfer`, `inventory.return`, `inventory.wastage`.
  - **Reason:** Eliminated UI-permission mismatches between backend RBAC definitions and frontend action buttons.

---

#### 2. Security & Access Control Hardening
- **[`backend/routes/products.routes.js`](file:///c:/Users/umang%20shukla/Desktop/inventory_management/inventory%20management/backend/routes/products.routes.js)**
  - **Change:** Changed `router.delete('/:id', ...)` from `authorizeRole('admin', 'chemist')` to strictly `authorizeRole('admin')`.
  - **Reason:** Enforced system security constraint that only Administrators have authority to delete catalog products. Chemist, Store Manager, and Founder are restricted.

- **[`frontend/src/pages/products/ProductsPage.jsx`](file:///c:/Users/umang%20shukla/Desktop/inventory_management/inventory%20management/frontend/src/pages/products/ProductsPage.jsx)**
  - **Change:** Updated `canDelete` check from `user?.role === 'admin' || user?.role === 'chemist'` to `user?.role === 'admin'`.
  - **Reason:** Prevented delete action buttons from showing for non-admin roles in the UI.

- **[`backend/routes/search.routes.js`](file:///c:/Users/umang%20shukla/Desktop/inventory_management/inventory%20management/backend/routes/search.routes.js)**
  - **Change:** Added `authenticateToken` middleware to `router.get('/', authenticateToken, searchController.search)`.
  - **Reason:** Protected global search endpoint against unauthenticated scraping; requests now require a valid JWT bearer token (returns 401 Unauthorized if unauthenticated).

---

#### 3. Procurement Workflow Implementation
- **[`backend/services/supplier.service.js`](file:///c:/Users/umang%20shukla/Desktop/inventory_management/inventory%20management/backend/services/supplier.service.js)**
  - **Change:**
    - Added `orderPurchaseOrder(id, userId, ipAddress)` function to transition PO status from `APPROVED` to `ORDERED`.
    - Added state validation ensuring only `APPROVED` POs can be transitioned to `ORDERED` (rejects `DRAFT`, `PENDING_APPROVAL`, `REJECTED`, etc. with HTTP 400).
    - Added HTTP 404 response for non-existent PO IDs (`statusCode = 404`).
    - Added immutable audit trail logging for action `ORDER_PURCHASE_ORDER`.
    - Hardened `inwardPurchaseOrder` to reject inward attempts when PO status is not `APPROVED` or `ORDERED` (e.g. `PENDING_APPROVAL` or `DRAFT` returns HTTP 400).
    - Added status codes (`400`, `404`) to error objects in `approvePurchaseOrder` and `rejectPurchaseOrder`.
  - **Reason:** Completed the business procurement workflow lifecycle (`DRAFT` -> `PENDING_APPROVAL` -> `APPROVED` -> `ORDERED` -> `PARTIALLY_RECEIVED`/`RECEIVED`) and prevented inwarding unapproved goods.

- **[`backend/controllers/suppliers.controller.js`](file:///c:/Users/umang%20shukla/Desktop/inventory_management/inventory%20management/backend/controllers/suppliers.controller.js)**
  - **Change:** Added `orderPurchaseOrder` controller method handling request, response formatting, and error forwarding.
  - **Reason:** Exposed service logic to the REST API router.

- **[`backend/routes/purchase_orders.routes.js`](file:///c:/Users/umang%20shukla/Desktop/inventory_management/inventory%20management/backend/routes/purchase_orders.routes.js)**
  - **Change:** Registered endpoint `POST /:id/order` protected with `authorizePermission('purchase_orders.edit')`.
  - **Reason:** Allowed Store Managers and Admins to mark approved POs as ordered.

- **[`backend/routes/suppliers.routes.js`](file:///c:/Users/umang%20shukla/Desktop/inventory_management/inventory%20management/backend/routes/suppliers.routes.js)**
  - **Change:** Removed duplicate purchase order endpoint handlers (`/purchase-orders`, `/:id/status`, `/:id/inward`) that were conflicting with canonical routes in `purchase_orders.routes.js`.
  - **Reason:** Route consolidation and elimination of conflicting route definitions.

- **[`frontend/src/services/supplierService.js`](file:///c:/Users/umang%20shukla/Desktop/inventory_management/inventory%20management/frontend/src/services/supplierService.js)**
  - **Change:** Added `orderPurchaseOrder: (id) => api.post(`/purchase-orders/${id}/order`)`.
  - **Reason:** Frontend API service integration for PO status progression.

- **[`frontend/src/pages/suppliers/SuppliersPage.jsx`](file:///c:/Users/umang%20shukla/Desktop/inventory_management/inventory%20management/frontend/src/pages/suppliers/SuppliersPage.jsx)**
  - **Change:** Added "Mark as Ordered" button for POs in `APPROVED` status with modal confirmation and notification feedback.
  - **Reason:** Enabled procurement operators to update PO status directly from the UI.

---

#### 4. Database Schema Synchronization
- **[`database/schema.sql`](file:///c:/Users/umang%20shukla/Desktop/inventory_management/inventory%20management/database/schema.sql)**
  - **Change:**
    - Added `DROP TABLE IF EXISTS notification_reads;` in teardown sequence.
    - Added `theme varchar(20) DEFAULT 'light'` column to `users` table definition and matched seed data.
    - Added `target_role varchar(50) DEFAULT 'ALL'` column to `notifications` table definition and matched seed data.
    - Added `notification_reads` table DDL and foreign key constraints.
  - **Reason:** Brought initialization script in 100% parity with live MySQL database structure and verified clean teardown/creation in temporary test DB.

- **[`backend/scripts/generateWorkbenchSchema.js`](file:///c:/Users/umang%20shukla/Desktop/inventory_management/inventory%20management/backend/scripts/generateWorkbenchSchema.js)**
  - **Change:** Added `notification_reads` to table dependency order list (`TABLE_ORDER`) and seed tables list (`SEED_TABLES`).
  - **Reason:** Ensured exported workbench schema script includes all active database tables in correct relational order.

- **[`database/workbench_full_schema.sql`](file:///c:/Users/umang%20shukla/Desktop/inventory_management/inventory%20management/database/workbench_full_schema.sql)**
  - **Change:** Regenerated complete dump from live MySQL database including all 31 tables, foreign keys, and seed rows.
  - **Reason:** Provided an up-to-date schema dump ready for MySQL Workbench.

---

#### 5. Dead Code Removal
- **`frontend_legacy/` (Deleted)**
  - **Change:** Entire legacy frontend directory deleted.
  - **Reason:** Removed obsolete code to prevent developer confusion and eliminate unused assets.

---

#### 6. Automated Verification & Regression Test Suite
- **[`backend/scripts/runTests.js`](file:///c:/Users/umang%20shukla/Desktop/inventory_management/inventory%20management/backend/scripts/runTests.js)**
  - **Change:**
    - Imported `pool` from `../config/db`.
    - Added `await pool.end()` in the `finally` block to close open database handles upon completion.
    - Added **Section 7: Remediation & Stabilization Regression Tests** covering all 18 requirements:
      1. Store Manager access to purchase orders (`GET /purchase-orders` -> 200)
      2. Founder access to purchase orders (`GET /purchase-orders` -> 200)
      3. Chemist forbidden from purchase orders (`GET /purchase-orders` -> 403)
      4. Protected search endpoint returns 401 unauthenticated (`GET /search` -> 401)
      5. Chemist forbidden from deleting products (`DELETE /products/:id` -> 403)
      6. Store Manager forbidden from deleting products (`DELETE /products/:id` -> 403)
      7. Founder forbidden from deleting products (`DELETE /products/:id` -> 403)
      8. Admin permitted to delete product (`DELETE /products/:id` -> 200)
      9. PO transition from `APPROVED` to `ORDERED` (`POST /purchase-orders/:id/order` -> 200)
      10. Inward rejection if PO not approved/ordered (Returns 400 for `PENDING_APPROVAL` / `DRAFT`)
      11. Inward success when PO is in `ORDERED` status (Returns 200)
      12. Schema validation: `users.theme` column exists
      13. Schema validation: `notifications.target_role` column exists
      14. Schema validation: `notification_reads` table exists
      15. Non-existent PO order transition returns 404
      16. Non-approved PO order transition returns 400
      17. Audit log verification for `ORDER_PURCHASE_ORDER` action
      18. Clean test runner exit with code 0
  - **Reason:** Prevented regressions and automated continuous verification of all remediation points.

---

### Verification Summary Metrics

| Verification Item | Result |
|---|---|
| Existing Base Tests | **56 / 56 PASS** |
| Remediation Regression Tests | **18 / 18 PASS** |
| Total Tests | **74 / 74 PASS (0 failures)** |
| Test Runner Exit Code | **0 (Clean exit)** |
| Frontend Production Build (`npm run build`) | **PASS (0 errors, 1.46s)** |
| Backend Health Check (`/api/health`) | **PASS (HTTP 200)** |
| Database Tables Count | **31 Tables Synced** |

---

*Note: Any future changes must be appended to this document under a new version/date section with the affected files, reasons, and verification commands.*
