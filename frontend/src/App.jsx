import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { AppLayout } from './layouts/AppLayout';
import { AuthLayout } from './layouts/AuthLayout';
import { LoginPage } from './pages/auth/LoginPage';
import { AccessDenied } from './pages/auth/AccessDenied';
import { PermissionRoute } from './components/auth/PermissionRoute';
import { DashboardPage } from './pages/dashboard/DashboardPage';
import { ProductsPage } from './pages/products/ProductsPage';
import { FormulationsPage } from './pages/formulations/FormulationsPage';
import { CurrentStockPage } from './pages/inventory/CurrentStockPage';
import { RawMaterialsPage } from './pages/materials/RawMaterialsPage';
import { PackagingMaterialsPage } from './pages/materials/PackagingMaterialsPage';
import { FinishedGoodsPage } from './pages/materials/FinishedGoodsPage';
import { BatchesPage } from './pages/production/BatchesPage';
import { SuppliersPage } from './pages/suppliers/SuppliersPage';
import { DispatchOrdersPage } from './pages/dispatch/DispatchOrdersPage';
import { TraceabilityPage } from './pages/traceability/TraceabilityPage';
import { ReportsPage } from './pages/reports/ReportsPage';
import { AuditLogsPage } from './pages/audit/AuditLogsPage';
import { UsersPage } from './pages/settings/UsersPage';
import { CostingPage } from './pages/costing/CostingPage';

export function App() {
  React.useEffect(() => {
    const handleWheel = (e) => {
      if (e.target && e.target.tagName === 'INPUT' && e.target.type === 'number') {
        e.preventDefault();
        e.stopPropagation();
        e.target.blur();
      }
    };
    window.addEventListener('wheel', handleWheel, { passive: false, capture: true });
    document.addEventListener('wheel', handleWheel, { passive: false, capture: true });
    return () => {
      window.removeEventListener('wheel', handleWheel, { capture: true });
      document.removeEventListener('wheel', handleWheel, { capture: true });
    };
  }, []);

  return (
    <Routes>
      {/* Public Auth Routes */}
      <Route element={<AuthLayout />}>
        <Route path="/login" element={<LoginPage />} />
      </Route>

      {/* Protected Enterprise ERP Routes */}
      <Route element={<AppLayout />}>
        {/* Core & Dashboard */}
        <Route
          path="/dashboard"
          element={
            <PermissionRoute permission="dashboard.view">
              <DashboardPage />
            </PermissionRoute>
          }
        />

        {/* Master Catalog */}
        <Route
          path="/products"
          element={
            <PermissionRoute permission="products.view">
              <ProductsPage />
            </PermissionRoute>
          }
        />

        {/* Formulations & BOM */}
        <Route
          path="/formulations"
          element={
            <PermissionRoute permission="formulations.view">
              <FormulationsPage />
            </PermissionRoute>
          }
        />

        {/* Inventory & Stock Ledger */}
        <Route path="/inventory" element={<Navigate to="/inventory/current-stock" replace />} />
        <Route
          path="/inventory/current-stock"
          element={
            <PermissionRoute permission="inventory.view">
              <CurrentStockPage />
            </PermissionRoute>
          }
        />
        <Route
          path="/inventory/stock-in"
          element={
            <PermissionRoute permission="inventory.view">
              <CurrentStockPage defaultModal="in" />
            </PermissionRoute>
          }
        />
        <Route
          path="/inventory/stock-out"
          element={
            <PermissionRoute permission="inventory.view">
              <CurrentStockPage defaultModal="out" />
            </PermissionRoute>
          }
        />
        <Route
          path="/inventory/transfers"
          element={
            <PermissionRoute permission="inventory.view">
              <CurrentStockPage defaultModal="transfer" />
            </PermissionRoute>
          }
        />
        <Route
          path="/inventory/returns"
          element={
            <PermissionRoute permission="inventory.view">
              <CurrentStockPage defaultModal="return" />
            </PermissionRoute>
          }
        />
        <Route
          path="/inventory/wastage"
          element={
            <PermissionRoute permission="inventory.view">
              <CurrentStockPage defaultModal="wastage" />
            </PermissionRoute>
          }
        />

        {/* Materials Directory */}
        <Route path="/materials" element={<Navigate to="/materials/raw-materials" replace />} />
        <Route
          path="/materials/raw-materials"
          element={
            <PermissionRoute permission="inventory.view">
              <RawMaterialsPage />
            </PermissionRoute>
          }
        />
        <Route
          path="/materials/packaging"
          element={
            <PermissionRoute permission="inventory.view">
              <PackagingMaterialsPage />
            </PermissionRoute>
          }
        />
        <Route
          path="/materials/finished-goods"
          element={
            <PermissionRoute permission="inventory.view">
              <FinishedGoodsPage />
            </PermissionRoute>
          }
        />

        {/* Manufacturing & Batches */}
        <Route path="/production" element={<Navigate to="/production/batches" replace />} />
        <Route
          path="/production/batches"
          element={
            <PermissionRoute permission="production.view">
              <BatchesPage />
            </PermissionRoute>
          }
        />

        {/* Procurement & Purchase Orders (Store Manager, Founder, Admin) */}
        <Route
          path="/suppliers"
          element={
            <PermissionRoute permission="purchase_orders.view">
              <SuppliersPage />
            </PermissionRoute>
          }
        />

        {/* Dispatches & Stock Out (Store Manager, Founder, Admin) */}
        <Route
          path="/dispatch"
          element={
            <PermissionRoute permission="dispatch.view">
              <DispatchOrdersPage />
            </PermissionRoute>
          }
        />

        {/* Compliance, Reports & Audit */}
        <Route
          path="/traceability"
          element={
            <PermissionRoute permission="traceability.view">
              <TraceabilityPage />
            </PermissionRoute>
          }
        />
        <Route
          path="/reports"
          element={
            <PermissionRoute permission="reports.view">
              <ReportsPage />
            </PermissionRoute>
          }
        />
        <Route
          path="/costing"
          element={
            <PermissionRoute permission="valuation.view">
              <CostingPage />
            </PermissionRoute>
          }
        />
        <Route
          path="/audit"
          element={
            <PermissionRoute permission="audit.view">
              <AuditLogsPage />
            </PermissionRoute>
          }
        />

        {/* System Settings (Admin Only) */}
        <Route
          path="/settings/users"
          element={
            <PermissionRoute roles={['admin']}>
              <UsersPage />
            </PermissionRoute>
          }
        />

        {/* Fallback Access Denied */}
        <Route path="/access-denied" element={<AccessDenied />} />

        {/* Root Redirect */}
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
      </Route>

      {/* Wildcard Fallback */}
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}

export default App;
