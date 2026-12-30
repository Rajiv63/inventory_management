import React, { useState, useEffect } from 'react';
import { RefreshCw, Download, Search, Trash2, AlertTriangle, TrendingDown, Calendar, Filter, X } from 'lucide-react';
import costingService from '../../../services/costingService';
import { Button } from '../../../components/ui/Button';
import { StatCard } from '../../../components/ui/StatCard';
import { Badge } from '../../../components/ui/Badge';
import { formatNumber, formatDate } from '../../../utils/formatters';
import { useToast } from '../../../context/ToastContext';
import { formatCost } from './ValuationTab';
import * as XLSX from 'xlsx';

export function WastageValueTab() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [search, setSearch] = useState('');

  const loadWastageValue = async (overrideStart, overrideEnd) => {
    setLoading(true);
    try {
      const params = {};
      const s = overrideStart !== undefined ? overrideStart : startDate;
      const e = overrideEnd !== undefined ? overrideEnd : endDate;
      if (s) params.startDate = s;
      if (e) params.endDate = e;
      const res = await costingService.getWastageValue(params);
      setData(res);
    } catch (err) {
      console.error('Failed to load wastage value:', err);
      toast.error('Unable to load wastage write-off financial report.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetFilters = () => {
    setStartDate('');
    setEndDate('');
    setSearch('');
    loadWastageValue('', '');
  };

  useEffect(() => {
    loadWastageValue(startDate, endDate);

    // Auto-refresh periodically every 30 seconds
    const interval = setInterval(() => {
      loadWastageValue(startDate, endDate);
    }, 30000);

    return () => clearInterval(interval);
  }, [startDate, endDate]);

  const summary = data?.summary || {};
  let items = data?.items || [];

  if (search.trim()) {
    const q = search.toLowerCase();
    items = items.filter(
      (item) =>
        (item.wastage_number && item.wastage_number.toLowerCase().includes(q)) ||
        (item.item_name && item.item_name.toLowerCase().includes(q)) ||
        (item.reason && item.reason.toLowerCase().includes(q))
    );
  }

  const handleExportExcel = () => {
    if (!items || items.length === 0) {
      toast.error('No wastage records to export.');
      return;
    }

    const wsData = [
      ['ARAIYA WELLNESS ERP — INVENTORY WASTAGE & WRITE-OFF VALUATION'],
      [`Generated On: ${new Date().toLocaleString('en-IN')}`, '', `Total Write-off: ₹${formatNumber(summary.total_write_off_value || 0)}`],
      [],
      ['Wastage Number', 'Item Type', 'Item Code / SKU', 'Item Name', 'Reason', 'Quantity', 'UOM', 'WAC at Write-off (₹)', 'Write-Off Loss (₹)', 'Reported By', 'Date']
    ];

    items.forEach((w) => {
      wsData.push([
        w.wastage_number,
        w.item_type,
        w.item_code,
        w.item_name,
        w.reason,
        parseFloat(w.quantity) || 0,
        w.unit,
        parseFloat(w.unit_cost) > 0 ? parseFloat(w.unit_cost) : 'N/A',
        parseFloat(w.write_off_value) || 0,
        w.reported_by_name || 'System',
        w.created_at ? formatDate(w.created_at) : '—'
      ]);
    });

    const ws = XLSX.utils.aoa_to_sheet(wsData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'WastageWriteOff');
    XLSX.writeFile(wb, `Araiya_Wastage_Valuation_${Date.now()}.xlsx`);
    toast.success('Wastage valuation exported to Excel.');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Metric Cards */}
      <div className="kpi-grid">
        <StatCard
          label="Total Loss Written Off"
          value={loading ? '—' : `₹${formatNumber(Math.round(summary.total_write_off_value || 0))}`}
          subtitle="Cumulative inventory asset depreciation"
          icon={TrendingDown}
          color="rose"
        />
        <StatCard
          label="Total Incidents"
          value={loading ? '—' : summary.total_incidents || items.length}
          subtitle="Scrap, spill, and expiry disposals"
          icon={AlertTriangle}
          color="amber"
        />
        <StatCard
          label="Total Quantity Scrapped"
          value={loading ? '—' : `${formatNumber(summary.total_quantity_scrapped || 0)} units`}
          subtitle="Physical material disposed"
          icon={Trash2}
          color="purple"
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
                placeholder="Search wastage number, item, reason..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && loadWastageValue()}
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
              onClick={() => loadWastageValue()}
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

      {/* Table */}
      <div className="card p-0" style={{ overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          <table className="table w-full">
            <thead>
              <tr style={{ background: 'var(--bg-surface-elevated)', borderBottom: '1px solid var(--border-subtle)' }}>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'left' }}>WASTAGE NUMBER</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'left' }}>TYPE</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'left' }}>ITEM NAME / CODE</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'left' }}>REASON</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'right' }}>QUANTITY</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'right' }}>WAC AT WRITE-OFF</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'right' }}>WRITE-OFF VALUE</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'left' }}>REPORTED BY</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'left' }}>DATE</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
                    Loading wastage write-off accounting records...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
                    No wastage loss write-off records found for the period.
                  </td>
                </tr>
              ) : (
                items.map((w, idx) => (
                  <tr key={`${w.wastage_number}-${idx}`} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '0.75rem 1rem', fontFamily: 'monospace', fontWeight: 600, color: 'var(--accent-rose)' }}>
                      {w.wastage_number}
                    </td>
                    <td style={{ padding: '0.75rem 1rem' }}>
                      <Badge variant={w.item_type === 'RAW_MATERIAL' ? 'cyan' : w.item_type === 'PACKAGING' ? 'amber' : 'purple'}>
                        {w.item_type.replace(/_/g, ' ')}
                      </Badge>
                    </td>
                    <td style={{ padding: '0.75rem 1rem' }}>
                      <div className="font-semibold text-sm">{w.item_name}</div>
                      <div className="font-mono text-xs text-muted">{w.item_code}</div>
                    </td>
                    <td style={{ padding: '0.75rem 1rem', color: 'var(--text-secondary)' }}>{w.reason || 'Scrap'}</td>
                    <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: 700, fontFamily: 'monospace' }}>
                      {formatNumber(w.quantity)} {w.unit}
                    </td>
                    <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontFamily: 'monospace', fontWeight: 600 }}>
                      {formatCost(w.unit_cost)}
                    </td>
                    <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontFamily: 'monospace', fontWeight: 700, color: 'var(--accent-rose)' }}>
                      ₹{formatNumber(parseFloat(w.write_off_value) || 0)}
                    </td>
                    <td style={{ padding: '0.75rem 1rem', color: 'var(--text-secondary)' }}>{w.reported_by_name || 'System'}</td>
                    <td style={{ padding: '0.75rem 1rem', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                      {w.created_at ? formatDate(w.created_at) : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {items.length > 0 && !loading && (
              <tfoot>
                <tr style={{ background: 'var(--bg-surface-elevated)', fontWeight: 800 }}>
                  <td colSpan={6} style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>
                    TOTAL LOSS WRITTEN OFF:
                  </td>
                  <td style={{ padding: '0.85rem 1rem', textAlign: 'right', color: 'var(--accent-rose)', fontSize: '1rem', fontFamily: 'monospace' }}>
                    ₹{formatNumber(items.reduce((acc, curr) => acc + (parseFloat(curr.write_off_value) || 0), 0))}
                  </td>
                  <td colSpan={2}></td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
}

export default WastageValueTab;
