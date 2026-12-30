import React, { useState, useEffect } from 'react';
import { RefreshCw, Download, Calendar, Search, Truck, TrendingDown, DollarSign, Filter, X } from 'lucide-react';
import costingService from '../../../services/costingService';
import { Button } from '../../../components/ui/Button';
import { StatCard } from '../../../components/ui/StatCard';
import { Badge } from '../../../components/ui/Badge';
import { formatNumber, formatDate } from '../../../utils/formatters';
import { useToast } from '../../../context/ToastContext';
import { formatCost } from './ValuationTab';
import * as XLSX from 'xlsx';

export function COGSTab() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [search, setSearch] = useState('');

  const loadCOGS = async (overrideStart, overrideEnd) => {
    setLoading(true);
    try {
      const params = {};
      const s = overrideStart !== undefined ? overrideStart : startDate;
      const e = overrideEnd !== undefined ? overrideEnd : endDate;
      if (s) params.startDate = s;
      if (e) params.endDate = e;
      const res = await costingService.getCOGS(params);
      setData(res);
    } catch (err) {
      console.error('Failed to load COGS report:', err);
      toast.error('Unable to load Cost of Goods Sold report.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetFilters = () => {
    setStartDate('');
    setEndDate('');
    setSearch('');
    loadCOGS('', '');
  };

  useEffect(() => {
    loadCOGS(startDate, endDate);

    // Auto-refresh periodically every 30 seconds
    const interval = setInterval(() => {
      loadCOGS(startDate, endDate);
    }, 30000);

    return () => clearInterval(interval);
  }, [startDate, endDate]);

  const summary = data?.summary || {};
  let items = data?.items || [];

  if (search.trim()) {
    const q = search.toLowerCase();
    items = items.filter(
      (item) =>
        (item.dispatch_number && item.dispatch_number.toLowerCase().includes(q)) ||
        (item.customer_name && item.customer_name.toLowerCase().includes(q)) ||
        (item.sku && item.sku.toLowerCase().includes(q)) ||
        (item.product_name && item.product_name.toLowerCase().includes(q))
    );
  }

  const handleExportExcel = () => {
    if (!items || items.length === 0) {
      toast.error('No COGS items to export.');
      return;
    }

    const wsData = [
      ['ARAIYA WELLNESS ERP — COST OF GOODS SOLD (COGS) REPORT'],
      [`Generated On: ${new Date().toLocaleString('en-IN')}`, '', `Period: ${startDate || 'All Time'} to ${endDate || 'Present'}`],
      [`Total COGS: ₹${formatNumber(summary.total_cogs || 0)}`, '', `Total Units Shipped: ${summary.total_units_shipped || 0}`],
      [],
      ['Dispatch Number', 'Customer', 'Destination', 'Dispatched At', 'SKU', 'Product Name', 'Quantity', 'FG Unit Cost (₹)', 'COGS Total (₹)']
    ];

    items.forEach((item) => {
      wsData.push([
        item.dispatch_number,
        item.customer_name,
        item.destination,
        item.dispatched_at ? formatDate(item.dispatched_at) : '—',
        item.sku,
        item.product_name,
        parseFloat(item.quantity) || 0,
        parseFloat(item.unit_cost) > 0 ? parseFloat(item.unit_cost) : 'N/A',
        parseFloat(item.cogs_total) || 0
      ]);
    });

    const ws = XLSX.utils.aoa_to_sheet(wsData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'COGS');
    XLSX.writeFile(wb, `Araiya_COGS_Report_${Date.now()}.xlsx`);
    toast.success('COGS report exported to Excel.');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* KPI Cards */}
      <div className="kpi-grid">
        <StatCard
          label="Total Cost of Goods Sold"
          value={loading ? '—' : `₹${formatNumber(Math.round(summary.total_cogs || 0))}`}
          subtitle="Cumulative product cost of dispatched stock"
          icon={TrendingDown}
          color="purple"
        />
        <StatCard
          label="Total Units Shipped"
          value={loading ? '—' : `${formatNumber(summary.total_units_shipped || 0)} units`}
          subtitle="Total outbound volume"
          icon={Truck}
          color="cyan"
        />
        <StatCard
          label="Dispatches Processed"
          value={loading ? '—' : summary.total_dispatches_count || items.length}
          subtitle="Fulfilled customer deliveries"
          icon={DollarSign}
          color="emerald"
        />
      </div>

      {/* Filter and Date Bar */}
      <div className="card" style={{ padding: '0.85rem 1.25rem' }}>
        <div className="d-flex justify-between align-center flex-wrap gap-3">
          <div className="d-flex align-center gap-2 flex-wrap" style={{ flex: 1, minWidth: '320px' }}>
            {/* Search Input */}
            <div style={{ position: 'relative', flex: '1 1 260px', minWidth: '220px' }}>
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
                placeholder="Search dispatch number, customer, SKU..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && loadCOGS()}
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
                  title="Clear search text"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {/* Date Range Group */}
            <div
              className="d-flex align-center gap-2"
              style={{
                background: 'var(--bg-surface-elevated)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                padding: '0 0.75rem',
                height: '38px',
                flexShrink: 0
              }}
            >
              <Calendar size={15} style={{ color: 'var(--accent-emerald)', flexShrink: 0 }} />

              <div className="d-flex align-center gap-1">
                <span className="text-xs text-muted font-semibold" style={{ letterSpacing: '0.02em' }}>From:</span>
                <input
                  type="date"
                  className="form-input text-xs"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    padding: '0.2rem 0.25rem',
                    fontSize: '0.8rem',
                    width: '128px',
                    height: '28px',
                    boxShadow: 'none'
                  }}
                />
              </div>

              <span style={{ color: 'var(--border-subtle)' }}>|</span>

              <div className="d-flex align-center gap-1">
                <span className="text-xs text-muted font-semibold" style={{ letterSpacing: '0.02em' }}>To:</span>
                <input
                  type="date"
                  className="form-input text-xs"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    padding: '0.2rem 0.25rem',
                    fontSize: '0.8rem',
                    width: '128px',
                    height: '28px',
                    boxShadow: 'none'
                  }}
                />
              </div>
            </div>

            {/* Filter Action Button */}
            <Button
              variant="primary"
              size="sm"
              icon={Filter}
              onClick={() => loadCOGS()}
              loading={loading}
              style={{ height: '38px' }}
            >
              Apply Filter
            </Button>

            {(startDate || endDate || search) && (
              <Button
                variant="ghost"
                size="sm"
                icon={X}
                onClick={handleResetFilters}
                style={{ height: '38px', color: 'var(--text-muted)' }}
              >
                Reset
              </Button>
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

      {/* COGS Table */}
      <div className="card p-0" style={{ overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          <table className="table w-full">
            <thead>
              <tr style={{ background: 'var(--bg-surface-elevated)', borderBottom: '1px solid var(--border-subtle)' }}>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'left' }}>DISPATCH NUMBER</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'left' }}>CUSTOMER</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'left' }}>DESTINATION</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'left' }}>DISPATCH DATE</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'left' }}>PRODUCT / SKU</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'right' }}>QUANTITY</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'right' }}>FG UNIT COST (WAC)</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'right' }}>COGS TOTAL</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
                    Loading Cost of Goods Sold records...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
                    No dispatch COGS records found for the selected period.
                  </td>
                </tr>
              ) : (
                items.map((item, idx) => (
                  <tr key={`${item.dispatch_number}-${idx}`} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '0.75rem 1rem', fontFamily: 'monospace', fontWeight: 600, color: 'var(--accent-purple)' }}>
                      {item.dispatch_number}
                    </td>
                    <td style={{ padding: '0.75rem 1rem', fontWeight: 600 }}>{item.customer_name}</td>
                    <td style={{ padding: '0.75rem 1rem', color: 'var(--text-secondary)' }}>{item.destination || 'Standard'}</td>
                    <td style={{ padding: '0.75rem 1rem', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                      {item.dispatched_at ? formatDate(item.dispatched_at) : '—'}
                    </td>
                    <td style={{ padding: '0.75rem 1rem' }}>
                      <div className="font-semibold text-sm">{item.product_name}</div>
                      <div className="font-mono text-xs text-muted">{item.sku}</div>
                    </td>
                    <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: 700, fontFamily: 'monospace' }}>
                      {formatNumber(item.quantity)}
                    </td>
                    <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontFamily: 'monospace', fontWeight: 600, color: 'var(--accent-emerald)' }}>
                      {formatCost(item.unit_cost)}
                    </td>
                    <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontFamily: 'monospace', fontWeight: 700, color: 'var(--accent-purple)' }}>
                      ₹{formatNumber(parseFloat(item.cogs_total) || 0)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {items.length > 0 && !loading && (
              <tfoot>
                <tr style={{ background: 'var(--bg-surface-elevated)', fontWeight: 800 }}>
                  <td colSpan={7} style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>
                    TOTAL COGS:
                  </td>
                  <td style={{ padding: '0.85rem 1rem', textAlign: 'right', color: 'var(--accent-purple)', fontSize: '1rem', fontFamily: 'monospace' }}>
                    ₹{formatNumber(items.reduce((acc, curr) => acc + (parseFloat(curr.cogs_total) || 0), 0))}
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

export default COGSTab;
