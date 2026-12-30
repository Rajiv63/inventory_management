import React, { useState, useEffect } from 'react';
import { RefreshCw, Download, Filter, Search, TrendingUp, Layers, Package, PackageCheck, Camera, X } from 'lucide-react';
import costingService from '../../../services/costingService';
import { Button } from '../../../components/ui/Button';
import { StatCard } from '../../../components/ui/StatCard';
import { Badge } from '../../../components/ui/Badge';
import { formatNumber } from '../../../utils/formatters';
import { useToast } from '../../../context/ToastContext';
import * as XLSX from 'xlsx';

export function formatCost(value) {
  const num = parseFloat(value);
  if (!num || isNaN(num) || num <= 0) {
    return 'N/A';
  }
  return `₹${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
}

export function ValuationTab() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [selectedSnapshot, setSelectedSnapshot] = useState('');
  const [snapshots, setSnapshots] = useState([]);

  const loadValuation = async () => {
    setLoading(true);
    try {
      const params = {};
      if (selectedSnapshot) params.snapshot = selectedSnapshot;
      const res = await costingService.getValuation(params);
      setData(res);
    } catch (err) {
      console.error('Failed to load valuation:', err);
      toast.error('Unable to load inventory valuation.');
    } finally {
      setLoading(false);
    }
  };

  const loadSnapshots = async () => {
    try {
      const res = await costingService.listSnapshots();
      setSnapshots(res || []);
    } catch (err) {
      console.error('Failed to load snapshots:', err);
    }
  };

  useEffect(() => {
    loadSnapshots();
  }, []);

  useEffect(() => {
    loadValuation();

    const interval = setInterval(() => {
      loadValuation();
    }, 30000);

    return () => clearInterval(interval);
  }, [selectedSnapshot]);

  const summary = data?.summary || {};
  let items = data?.items || [];

  if (typeFilter !== 'ALL') {
    items = items.filter((item) => item.item_type === typeFilter);
  }

  if (search.trim()) {
    const q = search.toLowerCase();
    items = items.filter(
      (item) =>
        (item.code && item.code.toLowerCase().includes(q)) ||
        (item.name && item.name.toLowerCase().includes(q)) ||
        (item.category && item.category.toLowerCase().includes(q))
    );
  }

  const handleExportExcel = () => {
    if (!items || items.length === 0) {
      toast.error('No inventory items to export.');
      return;
    }

    const wsData = [
      ['ARAIYA WELLNESS ERP — INVENTORY VALUATION (WAC)'],
      [`Generated On: ${new Date().toLocaleString('en-IN')}`, '', `Snapshot: ${selectedSnapshot || 'Live Real-Time'}`],
      [`Total Valuation: ₹${formatNumber(summary.total_valuation || 0)}`, '', `Total Items: ${items.length}`],
      [],
      ['Type', 'Item Code / SKU', 'Item Name', 'Category', 'Current Stock', 'UOM', 'WAC Unit Cost (₹)', 'Selling Price (MRP)', 'Total Valuation (₹)']
    ];

    items.forEach((item) => {
      wsData.push([
        item.item_type,
        item.code,
        item.name,
        item.category,
        parseFloat(item.current_stock) || 0,
        item.unit,
        parseFloat(item.unit_cost) > 0 ? parseFloat(item.unit_cost) : 'N/A',
        item.mrp ? parseFloat(item.mrp) : '—',
        parseFloat(item.total_value) || 0
      ]);
    });

    const ws = XLSX.utils.aoa_to_sheet(wsData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Valuation');
    XLSX.writeFile(wb, `Araiya_Inventory_Valuation_${Date.now()}.xlsx`);
    toast.success('Inventory valuation exported to Excel.');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Top Metric Cards */}
      <div className="kpi-grid">
        <StatCard
          label="Total Inventory Value"
          value={loading ? '—' : `₹${formatNumber(Math.round(summary.total_valuation || 0))}`}
          subtitle={`${summary.total_items_count || items.length} active inventory items`}
          icon={TrendingUp}
          color="emerald"
        />
        <StatCard
          label="Raw Materials Valuation"
          value={loading ? '—' : `₹${formatNumber(Math.round(summary.raw_materials_valuation || 0))}`}
          subtitle="Formulation ingredients"
          icon={Layers}
          color="cyan"
        />
        <StatCard
          label="Packaging Materials Valuation"
          value={loading ? '—' : `₹${formatNumber(Math.round(summary.packaging_valuation || 0))}`}
          subtitle="Bottles, droppers & containers"
          icon={Package}
          color="amber"
        />
        <StatCard
          label="Finished Goods Valuation"
          value={loading ? '—' : `₹${formatNumber(Math.round(summary.finished_goods_valuation || 0))}`}
          subtitle="Stock at WAC (Separate from MRP)"
          icon={PackageCheck}
          color="purple"
        />
      </div>

      {/* Control Header & Filters */}
      <div className="card" style={{ padding: '0.85rem 1.25rem' }}>
        <div className="d-flex justify-between align-center flex-wrap gap-3">
          <div className="d-flex align-center gap-2 flex-wrap" style={{ flex: 1, minWidth: '320px' }}>
            {/* Search Input */}
            <div style={{ position: 'relative', flex: '1 1 240px', minWidth: '200px' }}>
              <Search
                size={15}
                style={{
                  position: 'absolute',
                  left: '12px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--text-muted)',
                  pointerEvents: 'none'
                }}
              />
              <input
                type="text"
                className="form-input"
                placeholder="Search code, name, category..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{
                  paddingLeft: '36px',
                  paddingRight: search ? '30px' : '12px',
                  height: '38px',
                  fontSize: '0.85rem'
                }}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  style={{
                    position: 'absolute',
                    right: '10px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-muted)',
                    cursor: 'pointer',
                    padding: 0,
                    display: 'flex',
                    alignItems: 'center'
                  }}
                  title="Clear search"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {/* Type filter pill segmented control */}
            <div
              className="d-flex align-center gap-1"
              style={{
                background: 'var(--bg-surface-elevated)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                padding: '3px',
                height: '38px'
              }}
            >
              {['ALL', 'RAW_MATERIAL', 'PACKAGING', 'FINISHED_GOOD'].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  style={{
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    padding: '0 0.65rem',
                    height: '30px',
                    borderRadius: 'var(--radius-sm)',
                    border: 'none',
                    cursor: 'pointer',
                    transition: 'all var(--transition-fast)',
                    background: typeFilter === t ? 'var(--accent-emerald)' : 'transparent',
                    color: typeFilter === t ? '#ffffff' : 'var(--text-secondary)'
                  }}
                >
                  {t === 'ALL' ? 'All Items' : t === 'RAW_MATERIAL' ? 'Raw Mat.' : t === 'PACKAGING' ? 'Packaging' : 'FG'}
                </button>
              ))}
            </div>

            {snapshots.length > 0 && (
              <div
                className="d-flex align-center gap-1.5"
                style={{
                  background: 'var(--bg-surface-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  padding: '0 0.65rem',
                  height: '38px'
                }}
              >
                <Camera size={14} style={{ color: 'var(--accent-purple)' }} />
                <span className="text-xs text-muted font-semibold">Snapshot:</span>
                <select
                  value={selectedSnapshot}
                  onChange={(e) => setSelectedSnapshot(e.target.value)}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    fontSize: '0.8rem',
                    color: 'var(--text-primary)',
                    cursor: 'pointer',
                    outline: 'none',
                    padding: '0.2rem 0.25rem'
                  }}
                >
                  <option value="">Live Real-Time Inventory</option>
                  {snapshots.map((s) => (
                    <option key={s.snapshot_label} value={s.snapshot_label}>
                      {s.snapshot_label} ({new Date(s.snapshot_date).toLocaleDateString()})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="d-flex gap-2 align-center">
            <Button
              variant="outline"
              size="sm"
              icon={Download}
              onClick={handleExportExcel}
              disabled={items.length === 0}
              style={{ height: '38px' }}
            >
              Export Excel
            </Button>
          </div>
        </div>
      </div>

      {/* Itemized Table */}
      <div className="card p-0" style={{ overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          <table className="table w-full">
            <thead>
              <tr style={{ background: 'var(--bg-surface-elevated)', borderBottom: '1px solid var(--border-subtle)' }}>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'left' }}>TYPE</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'left' }}>CODE / SKU</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'left' }}>ITEM NAME</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'left' }}>CATEGORY</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'right' }}>CURRENT STOCK</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'center' }}>UOM</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'right' }}>WAC UNIT COST</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'right' }}>MRP (SALES)</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'right' }}>TOTAL VALUE</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
                    Calculating weighted average valuation...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
                    No matching inventory items found.
                  </td>
                </tr>
              ) : (
                items.map((item, idx) => (
                  <tr key={`${item.item_type}-${item.id || idx}`} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '0.75rem 1rem' }}>
                      <Badge
                        variant={
                          item.item_type === 'RAW_MATERIAL'
                            ? 'cyan'
                            : item.item_type === 'PACKAGING'
                            ? 'amber'
                            : 'purple'
                        }
                      >
                        {item.item_type.replace(/_/g, ' ')}
                      </Badge>
                    </td>
                    <td style={{ padding: '0.75rem 1rem', fontFamily: 'monospace', fontWeight: 600 }}>{item.code}</td>
                    <td style={{ padding: '0.75rem 1rem', fontWeight: 600 }}>{item.name}</td>
                    <td style={{ padding: '0.75rem 1rem', color: 'var(--text-secondary)' }}>{item.category || 'General'}</td>
                    <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: 700, fontFamily: 'monospace' }}>
                      {formatNumber(item.current_stock)}
                    </td>
                    <td style={{ padding: '0.75rem 1rem', textAlign: 'center', color: 'var(--text-muted)' }}>{item.unit || '—'}</td>
                    <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontFamily: 'monospace', fontWeight: 600, color: 'var(--accent-emerald)' }}>
                      {formatCost(item.unit_cost)}
                    </td>
                    <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontFamily: 'monospace', color: 'var(--text-secondary)' }}>
                      {item.mrp && parseFloat(item.mrp) > 0 ? `₹${parseFloat(item.mrp).toFixed(2)}` : '—'}
                    </td>
                    <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontFamily: 'monospace', fontWeight: 700 }}>
                      ₹{formatNumber(parseFloat(item.total_value) || 0)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {items.length > 0 && !loading && (
              <tfoot>
                <tr style={{ background: 'var(--bg-surface-elevated)', fontWeight: 800 }}>
                  <td colSpan={8} style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>
                    TOTAL VALUATION:
                  </td>
                  <td style={{ padding: '0.85rem 1rem', textAlign: 'right', color: 'var(--accent-emerald)', fontSize: '1rem', fontFamily: 'monospace' }}>
                    ₹{formatNumber(items.reduce((acc, curr) => acc + (parseFloat(curr.total_value) || 0), 0))}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
}

export default ValuationTab;
