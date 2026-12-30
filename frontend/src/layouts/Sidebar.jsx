import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Layers,
  Package,
  PackageCheck,
  Boxes,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  RotateCcw,
  Trash2,
  FlaskConical,
  Truck,
  FileText,
  ShieldCheck,
  History,
  Users,
  LogOut,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  X,
  Sparkles,
  Coins
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function Sidebar({ isCollapsed, isMobileOpen, onToggleCollapse, onCloseMobile }) {
  const { user, can, logout } = useAuth();
  const [inventoryOpen, setInventoryOpen] = useState(true);
  const [materialsOpen, setMaterialsOpen] = useState(true);

  const handleLinkClick = () => {
    if (onCloseMobile) {
      onCloseMobile();
    }
  };

  const navLinkClass = ({ isActive }) =>
    `d-flex align-center ${isCollapsed ? 'justify-center' : 'justify-between'} p-2 rounded text-sm font-semibold transition ${
      isActive
        ? 'bg-emerald-50 text-emerald border-emerald'
        : 'text-secondary hover:text-primary hover:bg-hover'
    }`;

  const getRoleDisplayName = (role) => {
    switch (role) {
      case 'admin': return 'System Admin';
      case 'chemist': return 'Formulation Chemist';
      case 'store_manager': return 'Store Manager';
      case 'founder': return 'Executive Founder';
      default: return role || 'Guest';
    }
  };

  const getRoleBadgeClass = (role) => {
    switch (role) {
      case 'founder': return 'badge-purple';
      case 'store_manager': return 'badge-cyan';
      case 'chemist': return 'badge-emerald';
      default: return 'badge-emerald';
    }
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div
          className="sidebar-backdrop"
          onClick={onCloseMobile}
          aria-label="Close sidebar backdrop"
        />
      )}

      <aside
        className={`sidebar-container ${isCollapsed ? 'collapsed' : ''} ${
          isMobileOpen ? 'mobile-open' : ''
        }`}
      >
        {/* Brand Header */}
        <div
          style={{
            padding: isCollapsed ? '1rem 0.5rem' : '1.15rem 1rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: isCollapsed ? 'center' : 'space-between',
            borderBottom: '1px solid var(--border-subtle)',
            minHeight: '65px'
          }}
        >
          <div
            className="d-flex align-center gap-2"
            style={{ overflow: 'hidden', cursor: isCollapsed ? 'pointer' : 'default' }}
            onClick={isCollapsed ? onToggleCollapse : undefined}
            title={isCollapsed ? 'Click to expand sidebar' : undefined}
          >
            <div
              style={{
                width: '38px',
                height: '38px',
                minWidth: '38px',
                borderRadius: 'var(--radius-md)',
                background: 'linear-gradient(135deg, var(--accent-emerald), #047857)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '1.25rem',
                boxShadow: '0 4px 12px var(--accent-emerald-glow)',
                userSelect: 'none'
              }}
            >
              🌿
            </div>
            {!isCollapsed && (
              <div style={{ overflow: 'hidden', whiteSpace: 'nowrap' }}>
                <h1 style={{ fontSize: '0.92rem', fontWeight: 800, margin: 0, letterSpacing: '-0.01em' }}>
                  ARAIYA WELLNESS
                </h1>
                <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                  Enterprise ERP OS
                </span>
              </div>
            )}
          </div>

          {/* Desktop Collapse / Mobile Close Button */}
          {!isCollapsed && (
            <div className="d-flex align-center gap-1">
              {/* Desktop toggle button */}
              <button
                type="button"
                onClick={onToggleCollapse}
                className="btn-ghost btn-icon"
                title="Collapse sidebar"
                style={{
                  width: '30px',
                  height: '30px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 'var(--radius-sm)'
                }}
              >
                <ChevronLeft size={16} />
              </button>

              {/* Mobile close button */}
              <button
                type="button"
                onClick={onCloseMobile}
                className="btn-ghost btn-icon lg:hidden"
                title="Close drawer"
                style={{
                  width: '30px',
                  height: '30px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                <X size={18} />
              </button>
            </div>
          )}

          {/* Icon when collapsed to expand */}
          {isCollapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              className="btn-ghost btn-icon mt-1"
              title="Expand sidebar"
              style={{ display: 'none' }}
            >
              <ChevronRight size={16} />
            </button>
          )}
        </div>

        {/* Navigation Items */}
        <nav
          className="sidebar-nav"
          style={{
            padding: isCollapsed ? '0.75rem 0.4rem' : '1rem 0.75rem',
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            gap: '0.25rem',
            overflowY: 'auto',
            overflowX: 'hidden'
          }}
        >
          {/* CORE */}
          {can('dashboard.view') && (
            <>
              {!isCollapsed ? (
                <span
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    color: 'var(--text-muted)',
                    padding: '0.5rem 0.5rem 0.2rem'
                  }}
                >
                  Core
                </span>
              ) : (
                <hr style={{ margin: '0.4rem 0.25rem', border: 'none', borderTop: '1px solid var(--border-subtle)' }} />
              )}
              <NavLink
                to="/dashboard"
                className={navLinkClass}
                onClick={handleLinkClick}
                title={isCollapsed ? 'Dashboard' : undefined}
              >
                <div className={`d-flex align-center gap-2 ${isCollapsed ? 'justify-center w-full' : ''}`}>
                  <LayoutDashboard size={18} />
                  {!isCollapsed && <span>Dashboard</span>}
                </div>
              </NavLink>
            </>
          )}

          {/* MASTER CATALOG & FORMULATIONS */}
          {(can('products.view') || can('formulations.view')) && (
            <>
              {!isCollapsed ? (
                <span
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    color: 'var(--text-muted)',
                    padding: '0.75rem 0.5rem 0.2rem'
                  }}
                >
                  Formulations & Catalog
                </span>
              ) : (
                <hr style={{ margin: '0.4rem 0.25rem', border: 'none', borderTop: '1px solid var(--border-subtle)' }} />
              )}

              {can('products.view') && (
                <NavLink
                  to="/products"
                  className={navLinkClass}
                  onClick={handleLinkClick}
                  title={isCollapsed ? 'Products Master' : undefined}
                >
                  <div className={`d-flex align-center gap-2 ${isCollapsed ? 'justify-center w-full' : ''}`}>
                    <Layers size={18} />
                    {!isCollapsed && <span>Products Master</span>}
                  </div>
                  {!isCollapsed && (
                    <span className="badge badge-emerald" style={{ fontSize: '0.65rem' }}>
                      98
                    </span>
                  )}
                </NavLink>
              )}

              {can('formulations.view') && (
                <NavLink
                  to="/formulations"
                  className={navLinkClass}
                  onClick={handleLinkClick}
                  title={isCollapsed ? 'Formulations & BOM' : undefined}
                >
                  <div className={`d-flex align-center gap-2 ${isCollapsed ? 'justify-center w-full' : ''}`}>
                    <Sparkles size={18} />
                    {!isCollapsed && <span>Formulations & BOM</span>}
                  </div>
                </NavLink>
              )}
            </>
          )}

          {/* INVENTORY & STOCK */}
          {can('inventory.view') && (
            <div style={{ marginTop: '0.25rem' }}>
              {!isCollapsed ? (
                <button
                  type="button"
                  onClick={() => setInventoryOpen(!inventoryOpen)}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0.5rem',
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-secondary)',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  <div className="d-flex align-center gap-2">
                    <Package size={18} />
                    <span>Inventory & Stock</span>
                  </div>
                  <ChevronDown
                    size={14}
                    style={{
                      transform: inventoryOpen ? 'rotate(180deg)' : 'none',
                      transition: 'transform 0.2s'
                    }}
                  />
                </button>
              ) : (
                <NavLink
                  to="/inventory/current-stock"
                  className={navLinkClass}
                  onClick={handleLinkClick}
                  title="Current Stock Ledger"
                >
                  <Package size={18} />
                </NavLink>
              )}

              {(!isCollapsed && inventoryOpen) && (
                <div
                  style={{
                    paddingLeft: '1.25rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.2rem',
                    marginTop: '0.2rem'
                  }}
                >
                  <NavLink to="/inventory/current-stock" className={navLinkClass} onClick={handleLinkClick}>
                    <div className="d-flex align-center gap-2">
                      <Boxes size={16} />
                      <span>Current Stock</span>
                    </div>
                  </NavLink>
                  {can('inventory.stock_in') && (
                    <NavLink to="/inventory/stock-in" className={navLinkClass} onClick={handleLinkClick}>
                      <div className="d-flex align-center gap-2">
                        <ArrowDownLeft size={16} />
                        <span>Stock IN</span>
                      </div>
                    </NavLink>
                  )}
                  {can('inventory.stock_out') && (
                    <NavLink to="/inventory/stock-out" className={navLinkClass} onClick={handleLinkClick}>
                      <div className="d-flex align-center gap-2">
                        <ArrowUpRight size={16} />
                        <span>Stock OUT</span>
                      </div>
                    </NavLink>
                  )}
                  {can('inventory.transfer') && (
                    <NavLink to="/inventory/transfers" className={navLinkClass} onClick={handleLinkClick}>
                      <div className="d-flex align-center gap-2">
                        <ArrowLeftRight size={16} />
                        <span>Transfers</span>
                      </div>
                    </NavLink>
                  )}
                  {can('inventory.return') && (
                    <NavLink to="/inventory/returns" className={navLinkClass} onClick={handleLinkClick}>
                      <div className="d-flex align-center gap-2">
                        <RotateCcw size={16} />
                        <span>Returns</span>
                      </div>
                    </NavLink>
                  )}
                  {can('inventory.wastage') && (
                    <NavLink to="/inventory/wastage" className={navLinkClass} onClick={handleLinkClick}>
                      <div className="d-flex align-center gap-2">
                        <Trash2 size={16} />
                        <span>Wastage & Scrap</span>
                      </div>
                    </NavLink>
                  )}
                </div>
              )}
            </div>
          )}

          {/* MATERIALS DIRECTORY */}
          {can('inventory.view') && (
            <div style={{ marginTop: '0.25rem' }}>
              {!isCollapsed ? (
                <button
                  type="button"
                  onClick={() => setMaterialsOpen(!materialsOpen)}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0.5rem',
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-secondary)',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  <div className="d-flex align-center gap-2">
                    <Boxes size={18} />
                    <span>Materials Directory</span>
                  </div>
                  <ChevronDown
                    size={14}
                    style={{
                      transform: materialsOpen ? 'rotate(180deg)' : 'none',
                      transition: 'transform 0.2s'
                    }}
                  />
                </button>
              ) : (
                <NavLink
                  to="/materials/raw-materials"
                  className={navLinkClass}
                  onClick={handleLinkClick}
                  title="Materials Directory"
                >
                  <Boxes size={18} />
                </NavLink>
              )}

              {(!isCollapsed && materialsOpen) && (
                <div
                  style={{
                    paddingLeft: '1.25rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.2rem',
                    marginTop: '0.2rem'
                  }}
                >
                  <NavLink to="/materials/raw-materials" className={navLinkClass} onClick={handleLinkClick}>
                    <div className="d-flex align-center gap-2">
                      <Boxes size={15} />
                      <span>Raw Materials</span>
                    </div>
                  </NavLink>
                  <NavLink to="/materials/packaging" className={navLinkClass} onClick={handleLinkClick}>
                    <div className="d-flex align-center gap-2">
                      <Package size={15} />
                      <span>Packaging Materials</span>
                    </div>
                  </NavLink>
                  <NavLink to="/materials/finished-goods" className={navLinkClass} onClick={handleLinkClick}>
                    <div className="d-flex align-center gap-2">
                      <PackageCheck size={15} />
                      <span>Finished Goods</span>
                    </div>
                  </NavLink>
                </div>
              )}
            </div>
          )}

          {/* MANUFACTURING */}
          {can('production.view') && (
            <>
              {!isCollapsed ? (
                <span
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    color: 'var(--text-muted)',
                    padding: '0.75rem 0.5rem 0.2rem'
                  }}
                >
                  Manufacturing
                </span>
              ) : (
                <hr style={{ margin: '0.4rem 0.25rem', border: 'none', borderTop: '1px solid var(--border-subtle)' }} />
              )}
              <NavLink
                to="/production/batches"
                className={navLinkClass}
                onClick={handleLinkClick}
                title={isCollapsed ? 'Production Batches' : undefined}
              >
                <div className={`d-flex align-center gap-2 ${isCollapsed ? 'justify-center w-full' : ''}`}>
                  <FlaskConical size={18} />
                  {!isCollapsed && <span>Production Batches</span>}
                </div>
              </NavLink>
            </>
          )}

          {/* PROCUREMENT & VENDORS (Hidden for Chemist) */}
          {can('purchase_orders.view') && (
            <>
              {!isCollapsed ? (
                <span
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    color: 'var(--text-muted)',
                    padding: '0.75rem 0.5rem 0.2rem'
                  }}
                >
                  Procurement
                </span>
              ) : (
                <hr style={{ margin: '0.4rem 0.25rem', border: 'none', borderTop: '1px solid var(--border-subtle)' }} />
              )}
              <NavLink
                to="/suppliers"
                className={navLinkClass}
                onClick={handleLinkClick}
                title={isCollapsed ? 'Suppliers & POs' : undefined}
              >
                <div className={`d-flex align-center gap-2 ${isCollapsed ? 'justify-center w-full' : ''}`}>
                  <FileText size={18} />
                  {!isCollapsed && <span>Suppliers & POs</span>}
                </div>
              </NavLink>
            </>
          )}

          {/* DISPATCHES & LOGISTICS (Hidden for Chemist) */}
          {can('dispatch.view') && (
            <>
              {!isCollapsed ? (
                <span
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    color: 'var(--text-muted)',
                    padding: '0.75rem 0.5rem 0.2rem'
                  }}
                >
                  Logistics & Outbound
                </span>
              ) : (
                <hr style={{ margin: '0.4rem 0.25rem', border: 'none', borderTop: '1px solid var(--border-subtle)' }} />
              )}
              <NavLink
                to="/dispatch"
                className={navLinkClass}
                onClick={handleLinkClick}
                title={isCollapsed ? 'Dispatches & Stock Out' : undefined}
              >
                <div className={`d-flex align-center gap-2 ${isCollapsed ? 'justify-center w-full' : ''}`}>
                  <Truck size={18} />
                  {!isCollapsed && <span>Dispatches & Outbound</span>}
                </div>
              </NavLink>
            </>
          )}

          {/* COMPLIANCE & REPORTS */}
          {(can('traceability.view') || can('reports.view') || can('audit.view')) && (
            <>
              {!isCollapsed ? (
                <span
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    color: 'var(--text-muted)',
                    padding: '0.75rem 0.5rem 0.2rem'
                  }}
                >
                  Intelligence & Audit
                </span>
              ) : (
                <hr style={{ margin: '0.4rem 0.25rem', border: 'none', borderTop: '1px solid var(--border-subtle)' }} />
              )}

              {can('traceability.view') && (
                <NavLink
                  to="/traceability"
                  className={navLinkClass}
                  onClick={handleLinkClick}
                  title={isCollapsed ? 'Traceability Matrix' : undefined}
                >
                  <div className={`d-flex align-center gap-2 ${isCollapsed ? 'justify-center w-full' : ''}`}>
                    <ShieldCheck size={18} />
                    {!isCollapsed && <span>Traceability Matrix</span>}
                  </div>
                </NavLink>
              )}

              {can('reports.view') && (
                <NavLink
                  to="/reports"
                  className={navLinkClass}
                  onClick={handleLinkClick}
                  title={isCollapsed ? '9 Analytical Reports' : undefined}
                >
                  <div className={`d-flex align-center gap-2 ${isCollapsed ? 'justify-center w-full' : ''}`}>
                    <FileText size={18} />
                    {!isCollapsed && <span>9 Reports & Export</span>}
                  </div>
                </NavLink>
              )}

              {can('valuation.view') && (
                <NavLink
                  to="/costing"
                  className={navLinkClass}
                  onClick={handleLinkClick}
                  title={isCollapsed ? 'Costing & Valuation' : undefined}
                >
                  <div className={`d-flex align-center gap-2 ${isCollapsed ? 'justify-center w-full' : ''}`}>
                    <Coins size={18} />
                    {!isCollapsed && <span>Costing & Valuation</span>}
                  </div>
                </NavLink>
              )}

              {/* Audit Timeline: Admin & Founder only */}
              {can('audit.view') && (
                <NavLink
                  to="/audit"
                  className={navLinkClass}
                  onClick={handleLinkClick}
                  title={isCollapsed ? 'Audit Timeline' : undefined}
                >
                  <div className={`d-flex align-center gap-2 ${isCollapsed ? 'justify-center w-full' : ''}`}>
                    <History size={18} />
                    {!isCollapsed && <span>Audit Timeline</span>}
                  </div>
                </NavLink>
              )}
            </>
          )}

          {/* SYSTEM SETTINGS (Admin only) */}
          {user?.role === 'admin' && (
            <>
              {!isCollapsed ? (
                <span
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    color: 'var(--text-muted)',
                    padding: '0.75rem 0.5rem 0.2rem'
                  }}
                >
                  System
                </span>
              ) : (
                <hr style={{ margin: '0.4rem 0.25rem', border: 'none', borderTop: '1px solid var(--border-subtle)' }} />
              )}
              <NavLink
                to="/settings/users"
                className={navLinkClass}
                onClick={handleLinkClick}
                title={isCollapsed ? 'Users & Access' : undefined}
              >
                <div className={`d-flex align-center gap-2 ${isCollapsed ? 'justify-center w-full' : ''}`}>
                  <Users size={18} />
                  {!isCollapsed && <span>Users & Access</span>}
                </div>
              </NavLink>
            </>
          )}
        </nav>

        {/* User Footer Profile */}
        <div
          style={{
            padding: isCollapsed ? '0.75rem 0.5rem' : '0.85rem 1rem',
            borderTop: '1px solid var(--border-subtle)',
            background: 'var(--bg-surface-elevated)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: isCollapsed ? 'center' : 'space-between',
            flexDirection: isCollapsed ? 'column' : 'row',
            gap: isCollapsed ? '0.5rem' : '0.75rem'
          }}
        >
          <div
            className="d-flex align-center gap-2"
            style={{ overflow: 'hidden' }}
            title={isCollapsed ? `${user?.name || 'User'} (${getRoleDisplayName(user?.role)})` : undefined}
          >
            <div
              style={{
                width: '34px',
                height: '34px',
                minWidth: '34px',
                borderRadius: '50%',
                background: user?.role === 'founder' ? 'var(--accent-purple, #8b5cf6)' : 'var(--accent-emerald)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 700,
                fontSize: '0.82rem'
              }}
            >
              {user?.name ? user.name[0].toUpperCase() : 'U'}
            </div>
            {!isCollapsed && (
              <div style={{ overflow: 'hidden' }}>
                <div
                  style={{
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis'
                  }}
                >
                  {user?.name || 'User'}
                </div>
                <span className={`badge ${getRoleBadgeClass(user?.role)}`} style={{ fontSize: '0.62rem', padding: '1px 6px' }}>
                  {getRoleDisplayName(user?.role)}
                </span>
              </div>
            )}
          </div>
          <button
            onClick={logout}
            className="btn-ghost btn-icon"
            title="Sign Out"
            aria-label="Logout"
            style={{
              width: '32px',
              height: '32px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <LogOut size={16} />
          </button>
        </div>
      </aside>
    </>
  );
}

export default Sidebar;
