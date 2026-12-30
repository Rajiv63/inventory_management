import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  Layers,
  Boxes,
  AlertTriangle,
  AlertCircle,
  FlaskConical,
  CheckCircle2,
  Trash2,
  Tag,
  Package,
  Check,
  ArrowRight,
  TrendingUp,
  ShieldCheck,
  Clock,
  Truck,
  IndianRupee,
  FileText,
  Sparkles,
  ClipboardCheck,
  RefreshCw,
  ExternalLink
} from 'lucide-react';
import { dashboardService } from '../../services/commonServices';
import { StatCard } from '../../components/ui/StatCard';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { formatNumber, formatDate } from '../../utils/formatters';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';

export function DashboardPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const { user, can } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const res = await dashboardService.getSummary();
      setData(res);
    } catch (err) {
      console.error('Dashboard load failed:', err);
      toast.error('Unable to fetch live dashboard metrics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const kpis = data?.kpis || {};
  const charts = data?.charts || {};
  const recent = data?.recent_activity || {};
  const roleData = data?.role_dashboard || {};
  const userRole = user?.role || 'admin';

  // -------------------------------------------------------------
  // VIEW: CHEMIST DASHBOARD
  // -------------------------------------------------------------
  if (userRole === 'chemist') {
    return (
      <div>
        {/* Chemist Header */}
        <div className="d-flex justify-between align-center flex-wrap gap-3 mb-4">
          <div>
            <div className="d-flex align-center gap-2">
              <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: 0 }}>
                Chemist Formulation & Production Center
              </h1>
              <span className="badge badge-emerald">Formulation Chemist</span>
            </div>
            <p className="text-secondary text-sm mt-1">
              Active formulations, master BOMs, scheduled manufacturing batches, and analytical QA sign-offs.
            </p>
          </div>

          <div className="d-flex gap-2">
            <Link to="/formulations">
              <Button variant="secondary" size="sm" icon={Layers}>
                Formulations & BOM
              </Button>
            </Link>
            <Link to="/production/batches">
              <Button variant="primary" size="sm" icon={FlaskConical}>
                + Schedule Batch
              </Button>
            </Link>
          </div>
        </div>

        {/* Chemist KPIs */}
        <div className="kpi-grid mb-4">
          <StatCard
            label="Active Formulations"
            value={loading ? '—' : (roleData.total_formulations || kpis.formulations_count || kpis.total_products)}
            subtitle="Approved Master BOMs"
            icon={Layers}
            color="emerald"
            onClick={() => navigate('/formulations')}
          />
          <StatCard
            label="Batches In Progress"
            value={loading ? '—' : (roleData.active_batches ? roleData.active_batches.length : kpis.active_batches)}
            subtitle="On Production Floor"
            icon={FlaskConical}
            color="cyan"
            onClick={() => navigate('/production/batches')}
          />
          <StatCard
            label="Pending QA Release"
            value={loading ? '—' : (roleData.pending_qa_count || 0)}
            subtitle="Awaiting Assay & Sign-Off"
            icon={ShieldCheck}
            color="amber"
            onClick={() => navigate('/production/batches')}
          />
          <StatCard
            label="Average Yield"
            value={loading ? '—' : `${roleData.average_yield || 98.4}%`}
            subtitle="Formula Efficiency"
            icon={TrendingUp}
            color="emerald"
            onClick={() => navigate('/production/batches')}
          />
        </div>

        {/* Chemist Operational Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '1.5rem', marginBottom: '1.5rem' }}>
          {/* Active Production Batches */}
          <div className="card">
            <div className="card-header">
              <div>
                <h3 style={{ fontSize: '1rem', margin: 0 }}>Active & Scheduled Batches</h3>
                <span className="text-muted text-xs">Floor execution, FEFO consumption & QA sign-off</span>
              </div>
              <Link to="/production/batches" className="text-emerald text-xs font-semibold d-flex align-center gap-1">
                <span>View All</span>
                <ArrowRight size={14} />
              </Link>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: '0.75rem' }}>
              {(!roleData.active_batches || roleData.active_batches.length === 0) && (!roleData.scheduled_batches || roleData.scheduled_batches.length === 0) ? (
                <p className="text-muted text-sm text-center py-6">No production batches currently active.</p>
              ) : (
                [...(roleData.active_batches || []), ...(roleData.scheduled_batches || [])].slice(0, 5).map((b) => (
                  <div
                    key={b.id}
                    style={{
                      padding: '0.85rem 1rem',
                      background: 'var(--bg-surface-elevated)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-md)'
                    }}
                  >
                    <div className="d-flex justify-between align-center mb-1">
                      <span className="font-mono text-emerald font-semibold text-sm">
                        {b.batch_number} {b.formulation_version ? `(${b.formulation_version})` : ''}
                      </span>
                      <Badge>{b.status}</Badge>
                    </div>
                    <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>
                      {b.product_name}
                    </div>
                    <div className="d-flex justify-between text-muted text-xs mt-2">
                      <span>Planned: <strong>{formatNumber(b.planned_quantity)}</strong> units</span>
                      <span>Yield: <strong className="text-emerald">{b.yield_percentage ? `${b.yield_percentage}%` : 'In Mixing'}</strong></span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Recent Material Consumption */}
          <div className="card">
            <div className="card-header">
              <div>
                <h3 style={{ fontSize: '1rem', margin: 0 }}>Recent Material Consumption</h3>
                <span className="text-muted text-xs">FEFO material deductions on production floor</span>
              </div>
              <span className="badge badge-emerald">Live FEFO Feed</span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: '0.75rem' }}>
              {(!roleData.recent_consumption || roleData.recent_consumption.length === 0) ? (
                <p className="text-muted text-sm text-center py-6">No consumption logged yet today.</p>
              ) : (
                roleData.recent_consumption.map((c) => (
                  <div
                    key={c.id}
                    style={{
                      padding: '0.85rem 1rem',
                      background: 'var(--bg-surface-elevated)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-md)'
                    }}
                  >
                    <div className="d-flex justify-between align-center mb-1">
                      <span className="font-semibold text-sm">{c.material_name || `Item #${c.material_id}`}</span>
                      <span className="font-mono text-emerald font-bold text-xs">{c.batch_number}</span>
                    </div>
                    <div className="d-flex justify-between text-xs text-muted">
                      <span>Qty: <strong className="text-secondary font-mono">{c.quantity_consumed} kg</strong></span>
                      <span>{c.recorded_at ? formatDate(c.recorded_at) : 'Just now'}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // VIEW: STORE MANAGER DASHBOARD
  // -------------------------------------------------------------
  if (userRole === 'store_manager') {
    return (
      <div>
        {/* Store Manager Header */}
        <div className="d-flex justify-between align-center flex-wrap gap-3 mb-4">
          <div>
            <div className="d-flex align-center gap-2">
              <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: 0 }}>
                Warehouse & Supply Chain Control
              </h1>
              <span className="badge badge-cyan">Store Manager</span>
            </div>
            <p className="text-secondary text-sm mt-1">
              Purchase order inwarding, lot tracking, FEFO management, and outbound dispatch operations.
            </p>
          </div>

          <div className="d-flex gap-2">
            <Link to="/suppliers">
              <Button variant="secondary" size="sm" icon={FileText}>
                Inward PO
              </Button>
            </Link>
            <Link to="/dispatch">
              <Button variant="primary" size="sm" icon={Truck}>
                + Dispatch Orders
              </Button>
            </Link>
          </div>
        </div>

        {/* Store Manager KPIs */}
        <div className="kpi-grid mb-4">
          <StatCard
            label="Pending POs To Inward"
            value={loading ? '—' : (roleData.pending_pos_count || 0)}
            subtitle="Approved / In Transit"
            icon={FileText}
            color="cyan"
            onClick={() => navigate('/suppliers')}
          />
          <StatCard
            label="Inwarded Today"
            value={loading ? '—' : (roleData.material_inward_today?.q ? `${formatNumber(roleData.material_inward_today.q)} units` : '0 units')}
            subtitle={`${roleData.material_inward_today?.c || 0} Receipts Processed`}
            icon={Boxes}
            color="emerald"
            onClick={() => navigate('/inventory/current-stock')}
          />
          <StatCard
            label="Expiring Lots (<60d)"
            value={loading ? '—' : (roleData.expiring_lots ? roleData.expiring_lots.length : 0)}
            subtitle="FEFO Consumption Priority"
            icon={Clock}
            color="amber"
            onClick={() => navigate('/inventory/current-stock')}
          />
          <StatCard
            label="Ready Dispatches"
            value={loading ? '—' : (roleData.dispatch_orders ? roleData.dispatch_orders.length : 0)}
            subtitle="Awaiting Stock Out"
            icon={Truck}
            color="purple"
            onClick={() => navigate('/dispatch')}
          />
        </div>

        {/* Store Manager Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '1.5rem', marginBottom: '1.5rem' }}>
          {/* Expiring Lots FEFO Card */}
          <div className="card">
            <div className="card-header">
              <div>
                <h3 style={{ fontSize: '1rem', margin: 0 }}>Expiring Material Lots (FEFO Queue)</h3>
                <span className="text-muted text-xs">Prioritize these lots in formulation staging</span>
              </div>
              <span className="badge badge-amber">FEFO Warning</span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: '0.75rem' }}>
              {(!roleData.expiring_lots || roleData.expiring_lots.length === 0) ? (
                <p className="text-muted text-sm text-center py-6">All active inventory lots are healthy (&gt;60 days shelf life).</p>
              ) : (
                roleData.expiring_lots.slice(0, 5).map((lot) => (
                  <div
                    key={lot.id}
                    style={{
                      padding: '0.85rem 1rem',
                      background: 'var(--bg-surface-elevated)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-md)'
                    }}
                  >
                    <div className="d-flex justify-between align-center mb-1">
                      <span className="font-semibold text-sm">{lot.material_name}</span>
                      <span className="badge badge-warning text-xs">{lot.days_to_expiry} days left</span>
                    </div>
                    <div className="d-flex justify-between text-xs text-muted">
                      <span>Lot: <strong className="font-mono text-emerald">{lot.lot_number}</strong></span>
                      <span>Stock: <strong>{lot.remaining_quantity}</strong></span>
                      <span>Expires: <strong className="text-rose">{formatDate(lot.expiry_date)}</strong></span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Pending Dispatches */}
          <div className="card">
            <div className="card-header">
              <div>
                <h3 style={{ fontSize: '1rem', margin: 0 }}>Ready Outbound Dispatches</h3>
                <span className="text-muted text-xs">Customer shipments ready for stock-out</span>
              </div>
              <Link to="/dispatch" className="text-emerald text-xs font-semibold d-flex align-center gap-1">
                <span>View Dispatches</span>
                <ArrowRight size={14} />
              </Link>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: '0.75rem' }}>
              {(!roleData.dispatch_orders || roleData.dispatch_orders.length === 0) ? (
                <p className="text-muted text-sm text-center py-6">No pending dispatches awaiting outbound release.</p>
              ) : (
                roleData.dispatch_orders.slice(0, 5).map((d) => (
                  <div
                    key={d.id}
                    style={{
                      padding: '0.85rem 1rem',
                      background: 'var(--bg-surface-elevated)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-md)'
                    }}
                  >
                    <div className="d-flex justify-between align-center mb-1">
                      <span className="font-mono font-bold text-sm text-purple">{d.dispatch_number}</span>
                      <Badge>{d.status}</Badge>
                    </div>
                    <div className="d-flex justify-between text-xs text-muted mt-1">
                      <span>Customer: <strong>{d.customer_name}</strong></span>
                      <span>Items: <strong>{d.item_count || 1}</strong></span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // VIEW: FOUNDER / EXECUTIVE DASHBOARD
  // -------------------------------------------------------------
  if (userRole === 'founder') {
    const valuation = roleData.inventory_valuation || {};
    const prodSum = roleData.production_summary || {};
    const purSum = roleData.purchase_summary || {};
    const dispSum = roleData.dispatch_summary || {};
    const qaSum = roleData.qa_summary || {};

    return (
      <div>
        {/* Founder Header */}
        <div className="d-flex justify-between align-center flex-wrap gap-3 mb-4">
          <div>
            <div className="d-flex align-center gap-2">
              <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: 0 }}>
                Executive Intelligence & Strategic Overview
              </h1>
              <span className="badge badge-purple">Executive Founder</span>
            </div>
            <p className="text-secondary text-sm mt-1">
              Read-only enterprise valuation, purchase order governance, QA oversight, and dispatch performance.
            </p>
          </div>

          <div className="d-flex gap-2">
            <Link to="/suppliers">
              <Button variant="primary" size="sm" icon={ClipboardCheck}>
                Review Pending POs ({purSum.pending_approvals || 0})
              </Button>
            </Link>
          </div>
        </div>

        {/* Executive Alerts Banner */}
        {roleData.important_alerts && roleData.important_alerts.length > 0 && (
          <div className="p-3 bg-purple/10 border border-purple/30 rounded mb-4 d-flex align-center justify-between">
            <div className="d-flex align-center gap-2 text-sm text-purple">
              <Sparkles size={18} />
              <strong>Executive Attention Required:</strong>
              <span>{roleData.important_alerts.join(' | ')}</span>
            </div>
            <Link to="/suppliers" className="btn btn-sm btn-primary">
              Take Action
            </Link>
          </div>
        )}

        {/* Valuation & High-Level KPIs */}
        <div className="kpi-grid mb-4">
          <StatCard
            label="Total Inventory Valuation"
            value={loading ? '—' : `₹${formatNumber(Math.round(valuation.total_value || kpis.inventory_value || 0))}`}
            subtitle="Total Enterprise Asset Base"
            icon={IndianRupee}
            color="emerald"
            onClick={() => navigate('/inventory/current-stock')}
          />
          <StatCard
            label="Pending PO Approvals"
            value={loading ? '—' : (purSum.pending_approvals || 0)}
            subtitle="Awaiting Founder Authorization"
            icon={ClipboardCheck}
            color="amber"
            onClick={() => navigate('/suppliers')}
          />
          <StatCard
            label="Active Production Batches"
            value={loading ? '—' : (prodSum.active || kpis.active_batches || 0)}
            subtitle={`Avg Yield: ${prodSum.average_yield || 98.4}%`}
            icon={FlaskConical}
            color="cyan"
            onClick={() => navigate('/production/batches')}
          />
          <StatCard
            label="Dispatched Shipments"
            value={loading ? '—' : (dispSum.dispatched_orders || 0)}
            subtitle={`${dispSum.ready_orders || 0} Ready for Dispatch`}
            icon={Truck}
            color="purple"
            onClick={() => navigate('/dispatch')}
          />
        </div>

        {/* Valuation Asset Breakdown Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
          <div className="card p-3">
            <span className="text-xs text-muted font-bold">RAW MATERIAL ASSETS</span>
            <div className="text-xl font-bold font-mono text-emerald mt-1">
              ₹{formatNumber(Math.round(valuation.raw_material_value || 0))}
            </div>
            <span className="text-xs text-secondary">Active formulation ingredients</span>
          </div>

          <div className="card p-3">
            <span className="text-xs text-muted font-bold">PACKAGING ASSETS</span>
            <div className="text-xl font-bold font-mono text-cyan mt-1">
              ₹{formatNumber(Math.round(valuation.packaging_value || 0))}
            </div>
            <span className="text-xs text-secondary">Bottles, droppers, caps & labels</span>
          </div>

          <div className="card p-3">
            <span className="text-xs text-muted font-bold">FINISHED GOODS ASSETS</span>
            <div className="text-xl font-bold font-mono text-purple mt-1">
              ₹{formatNumber(Math.round(valuation.finished_goods_value || 0))}
            </div>
            <span className="text-xs text-secondary">Warehouse finished products (MRP)</span>
          </div>

          <div className="card p-3">
            <span className="text-xs text-muted font-bold">QA PASS / OVERRIDE RATIO</span>
            <div className="text-xl font-bold font-mono text-emerald mt-1">
              {qaSum.passed || 0} Passed / {qaSum.overridden || 0} Overridden
            </div>
            <span className="text-xs text-secondary">{qaSum.failed || 0} QA rejections recorded</span>
          </div>
        </div>

        {/* Founder Action Center: Pending PO Approvals Table */}
        <div className="card mb-4">
          <div className="card-header">
            <div>
              <h3 style={{ fontSize: '1rem', margin: 0 }}>Purchase Orders Awaiting Executive Approval</h3>
              <span className="text-muted text-xs">Authorize supplier procurement commitments</span>
            </div>
            <Link to="/suppliers" className="text-emerald text-xs font-semibold d-flex align-center gap-1">
              <span>Go to Procurement</span>
              <ArrowRight size={14} />
            </Link>
          </div>

          <div className="p-3">
            {(!purSum.pending_list || purSum.pending_list.length === 0) ? (
              <p className="text-muted text-sm text-center py-4">No purchase orders currently pending executive approval.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {purSum.pending_list.map((po) => (
                  <div
                    key={po.id}
                    style={{
                      padding: '0.85rem 1rem',
                      background: 'var(--bg-surface-elevated)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-md)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '0.75rem'
                    }}
                  >
                    <div>
                      <div className="d-flex align-center gap-2">
                        <span className="font-mono font-bold text-emerald">{po.po_number}</span>
                        <Badge variant="warning">{po.status}</Badge>
                      </div>
                      <div className="text-xs text-muted mt-1">
                        Supplier: <strong>{po.supplier_name}</strong> | Created by: {po.created_by_name || 'Store Team'} | Date: {formatDate(po.created_at)}
                      </div>
                    </div>

                    <div className="d-flex align-center gap-3">
                      <div className="text-right">
                        <div className="text-xs text-muted">Total Amount</div>
                        <span className="font-mono font-bold text-emerald text-base">₹{formatNumber(po.total_amount)}</span>
                      </div>
                      <Link to="/suppliers" className="btn btn-sm btn-primary">
                        Review & Approve
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // VIEW: SYSTEM ADMIN DASHBOARD (DEFAULT)
  // -------------------------------------------------------------
  return (
    <div>
      {/* Admin Executive Header */}
      <div className="d-flex justify-between align-center flex-wrap gap-3 mb-4">
        <div>
          <div className="d-flex align-center gap-2">
            <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: 0 }}>
              Enterprise Operations Pulse
            </h1>
            <span className="badge badge-emerald">System Administrator</span>
          </div>
          <p className="text-secondary text-sm mt-1">
            Complete real-time ledger: material accounting, formulation BOMs, PO approvals, batch releases, and dispatches.
          </p>
        </div>

        <div className="d-flex gap-2 align-center">
          <Link to="/inventory/current-stock">
            <Button variant="outline" size="sm" icon={Boxes}>
              Inventory Ledger
            </Button>
          </Link>
          <Link to="/suppliers">
            <Button variant="secondary" size="sm" icon={FileText}>
              Procurement & POs
            </Button>
          </Link>
          <Link to="/production/batches">
            <Button variant="primary" size="sm" icon={FlaskConical}>
              + Schedule Batch
            </Button>
          </Link>
        </div>
      </div>

      {/* Admin KPI StatCards */}
      <div className="kpi-grid">
        <StatCard
          label="Total Inventory Value"
          value={loading ? '—' : `₹${formatNumber(Math.round(kpis.inventory_value || roleData.inventory_value || 0))}`}
          subtitle="Real-time Asset Valuation"
          icon={IndianRupee}
          color="emerald"
          onClick={() => navigate('/inventory/current-stock')}
        />
        <StatCard
          label="Master Formulations"
          value={loading ? '—' : (kpis.formulations_count || kpis.total_products)}
          subtitle="Active Products & BOMs"
          icon={Layers}
          color="cyan"
          onClick={() => navigate('/formulations')}
        />
        <StatCard
          label="Pending PO Approvals"
          value={loading ? '—' : (roleData.pending_pos_count || 0)}
          subtitle="Awaiting Authorization"
          icon={FileText}
          color="amber"
          onClick={() => navigate('/suppliers')}
        />
        <StatCard
          label="Active Batches"
          value={loading ? '—' : kpis.active_batches}
          subtitle="Floor Manufacturing"
          icon={FlaskConical}
          color="emerald"
          onClick={() => navigate('/production/batches')}
        />
        <StatCard
          label="Low Stock Alerts"
          value={loading ? '—' : kpis.low_stock_items}
          subtitle="Under Reorder Point"
          icon={AlertTriangle}
          color="rose"
          onClick={() => navigate('/inventory/current-stock')}
        />
        <StatCard
          label="Expiring Lots (<60d)"
          value={loading ? '—' : (roleData.expiring_lots ? roleData.expiring_lots.length : 0)}
          subtitle="FEFO Attention Needed"
          icon={Clock}
          color="amber"
          onClick={() => navigate('/inventory/current-stock')}
        />
        <StatCard
          label="Dispatches Logged"
          value={loading ? '—' : (roleData.dispatches_count || 0)}
          subtitle="Customer Outbound"
          icon={Truck}
          color="purple"
          onClick={() => navigate('/dispatch')}
        />
        <StatCard
          label="Pending QA Release"
          value={loading ? '—' : (roleData.qa_pending_count || 0)}
          subtitle="Analytical Clearance"
          icon={ShieldCheck}
          color="cyan"
          onClick={() => navigate('/production/batches')}
        />
      </div>

      {/* Middle Analytical Split: Categories & Recent Batches */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '1.5rem', marginBottom: '1.5rem' }}>
        {/* Category Breakdown */}
        <div className="card">
          <div className="card-header">
            <div>
              <h3 style={{ fontSize: '1rem', margin: 0 }}>Formulation Category Breakdown</h3>
              <span className="text-muted text-xs">Distribution across 98 Master Skincare Formulations</span>
            </div>
            <span className="badge badge-emerald">Master Catalog</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1rem' }}>
            {(!charts.categories_distribution || charts.categories_distribution.length === 0) ? (
              <p className="text-muted text-sm text-center py-4">No category data available.</p>
            ) : (
              charts.categories_distribution.map((cat, idx) => {
                const maxCount = Math.max(...charts.categories_distribution.map((c) => c.count), 1);
                const pct = Math.round((cat.count / maxCount) * 100);
                return (
                  <div key={idx}>
                    <div className="d-flex justify-between text-xs font-semibold mb-1">
                      <span>{cat.category}</span>
                      <span className="text-secondary">{cat.count} products</span>
                    </div>
                    <div
                      style={{
                        height: '8px',
                        background: 'var(--bg-surface-elevated)',
                        borderRadius: 'var(--radius-full)',
                        overflow: 'hidden'
                      }}
                    >
                      <div
                        style={{
                          width: `${pct}%`,
                          height: '100%',
                          background: 'linear-gradient(90deg, var(--accent-emerald), #059669)',
                          borderRadius: 'var(--radius-full)',
                          transition: 'width 0.6s cubic-bezier(0.4, 0, 0.2, 1)'
                        }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Material Value Distribution */}
        <div className="card">
          <div className="card-header">
            <div>
              <h3 style={{ fontSize: '1rem', margin: 0 }}>Inventory Asset Distribution</h3>
              <span className="text-muted text-xs">Capital allocation across supply chain tiers</span>
            </div>
            <span className="badge badge-cyan">ERP Balance</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1rem' }}>
            {charts.stock_by_material_type?.map((item, idx) => (
              <div key={idx} className="p-3 bg-surface-elevated rounded border">
                <div className="d-flex justify-between align-center">
                  <span className="font-semibold text-sm">{item.name}</span>
                  <span className="font-mono font-bold text-emerald">{formatNumber(item.value)} units</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Split: Recent Transactions & Audit Logs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '1.5rem' }}>
        {/* Recent Transactions */}
        <div className="card">
          <div className="card-header">
            <div>
              <h3 style={{ fontSize: '1rem', margin: 0 }}>Recent Inventory Transactions</h3>
              <span className="text-muted text-xs">Live stock ledger movements</span>
            </div>
            <Link to="/inventory/current-stock" className="text-emerald text-xs font-semibold d-flex align-center gap-1">
              <span>View Ledger</span>
              <ArrowRight size={14} />
            </Link>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: '0.75rem' }}>
            {(!recent.transactions || recent.transactions.length === 0) ? (
              <p className="text-muted text-sm text-center py-6">No recent transactions recorded.</p>
            ) : (
              recent.transactions.map((t, idx) => (
                <div
                  key={idx}
                  style={{
                    padding: '0.75rem 1rem',
                    background: 'var(--bg-surface-elevated)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-md)'
                  }}
                >
                  <div className="d-flex justify-between align-center mb-1">
                    <span className="font-semibold text-sm">{t.item_name || 'Material Item'}</span>
                    <Badge variant={t.transaction_type?.includes('IN') ? 'success' : 'warning'}>
                      {t.transaction_type}
                    </Badge>
                  </div>
                  <div className="d-flex justify-between text-xs text-muted">
                    <span>Qty: <strong className="font-mono">{t.quantity} {t.unit || ''}</strong></span>
                    <span>{t.created_at ? formatDate(t.created_at) : 'Recent'}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent Audit Activity */}
        <div className="card">
          <div className="card-header">
            <div>
              <h3 style={{ fontSize: '1rem', margin: 0 }}>Immutable Audit Log Feed</h3>
              <span className="text-muted text-xs">Security & authorization trail</span>
            </div>
            <Link to="/audit" className="text-emerald text-xs font-semibold d-flex align-center gap-1">
              <span>Full Audit</span>
              <ArrowRight size={14} />
            </Link>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: '0.75rem' }}>
            {(!recent.recent_audit || recent.recent_audit.length === 0) ? (
              <p className="text-muted text-sm text-center py-6">No audit activities recorded yet.</p>
            ) : (
              recent.recent_audit.map((a) => (
                <div
                  key={a.id}
                  style={{
                    padding: '0.75rem 1rem',
                    background: 'var(--bg-surface-elevated)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-md)'
                  }}
                >
                  <div className="d-flex justify-between align-center mb-1">
                    <span className="font-mono text-emerald font-semibold text-xs">{a.action}</span>
                    <span className="text-xs text-muted">{a.user_name || `User #${a.user_id}`}</span>
                  </div>
                  <div className="text-xs text-secondary">
                    {a.entity_type} #{a.entity_id} — {a.created_at ? formatDate(a.created_at) : ''}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default DashboardPage;
