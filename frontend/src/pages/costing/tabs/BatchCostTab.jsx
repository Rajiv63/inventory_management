import React, { useState, useEffect } from 'react';
import { RefreshCw, Download, Search, FlaskConical, Eye, X, Layers, TrendingUp, Calendar, Filter } from 'lucide-react';
import costingService from '../../../services/costingService';
import { Button } from '../../../components/ui/Button';
import { StatCard } from '../../../components/ui/StatCard';
import { Badge } from '../../../components/ui/Badge';
import { formatNumber, formatDate } from '../../../utils/formatters';
import { useToast } from '../../../context/ToastContext';
import { formatCost } from './ValuationTab';
import * as XLSX from 'xlsx';

export function BatchCostTab() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [search, setSearch] = useState('');
  const [selectedBatch, setSelectedBatch] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const loadBatchCosts = async (overrideStart, overrideEnd) => {
    setLoading(true);
    try {
      const params = {};
      const s = overrideStart !== undefined ? overrideStart : startDate;
      const e = overrideEnd !== undefined ? overrideEnd : endDate;
      if (s) params.startDate = s;
      if (e) params.endDate = e;
      const res = await costingService.getBatchCosts(params);
      setData(res);
    } catch (err) {
      console.error('Failed to load batch costs:', err);
      toast.error('Unable to load production batch cost report.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetFilters = () => {
    setStartDate('');
    setEndDate('');
    setSearch('');
    loadBatchCosts('', '');
  };

  useEffect(() => {
    loadBatchCosts(startDate, endDate);

    // Auto-refresh periodically every 30 seconds
    const interval = setInterval(() => {
      loadBatchCosts(startDate, endDate);
    }, 30000);

    return () => clearInterval(interval);
  }, [startDate, endDate]);

  const viewBatchDetail = async (batchId) => {
    setDetailLoading(true);
    try {
      const res = await costingService.getBatchCost(batchId);
      setSelectedBatch(res);
    } catch (err) {
      console.error('Failed to load batch detail:', err);
      toast.error('Unable to fetch detailed batch consumption breakdown.');
    } finally {
      setDetailLoading(false);
    }
  };

  const summary = data?.summary || {};
  let items = data?.items || [];

  if (search.trim()) {
    const q = search.toLowerCase();
    items = items.filter(
      (item) =>
        (item.batch_number && item.batch_number.toLowerCase().includes(q)) ||
        (item.product_name && item.product_name.toLowerCase().includes(q))
    );
  }

  const handleExportExcel = () => {
    if (!items || items.length === 0) {
      toast.error('No batch records to export.');
      return;
    }

    const wsData = [
      ['ARAIYA WELLNESS ERP — PRODUCTION BATCH COST ROLL-UP REPORT'],
      [`Generated On: ${new Date().toLocaleString('en-IN')}`, '', `Total Batches: ${items.length}`],
      [`Total Production Cost: ₹${formatNumber(summary.total_production_spend || 0)}`],
      [],
      ['Batch Number', 'Product Name', 'Status', 'Production Date', 'Planned Qty', 'Actual Qty', 'Material Cost (₹)', 'Overhead (₹)', 'Total Cost (₹)', 'Cost Per Unit (₹)']
    ];

    items.forEach((b) => {
      wsData.push([
        b.batch_number,
        b.product_name,
        b.status,
        b.production_date ? formatDate(b.production_date) : '—',
        parseFloat(b.planned_quantity) || 0,
        parseFloat(b.actual_quantity) || 0,
        parseFloat(b.total_material_cost) || 0,
        parseFloat(b.total_overhead_cost) || 0,
        parseFloat(b.total_cost) || 0,
        parseFloat(b.cost_per_unit) > 0 ? parseFloat(b.cost_per_unit) : 'N/A'
      ]);
    });

    const ws = XLSX.utils.aoa_to_sheet(wsData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'BatchCosts');
    XLSX.writeFile(wb, `Araiya_Batch_Costs_${Date.now()}.xlsx`);
    toast.success('Batch cost report exported to Excel.');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Metric Cards */}
      <div className="kpi-grid">
        <StatCard
          label="Total Production Spend"
          value={loading ? '—' : `₹${formatNumber(Math.round(summary.total_production_spend || 0))}`}
          subtitle="Material & overhead manufacturing expenditure"
          icon={TrendingUp}
          color="emerald"
        />
        <StatCard
          label="Batches Costed"
          value={loading ? '—' : summary.total_batches_count || items.length}
          subtitle="Processed production orders"
          icon={FlaskConical}
          color="cyan"
        />
        <StatCard
          label="Finished Units Produced"
          value={loading ? '—' : `${formatNumber(summary.total_units_produced || 0)} units`}
          subtitle="Actual yield output"
          icon={Layers}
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
                placeholder="Search batch number, product..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && loadBatchCosts()}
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
              onClick={() => loadBatchCosts()}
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

      {/* Batch Table */}
      <div className="card p-0" style={{ overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          <table className="table w-full">
            <thead>
              <tr style={{ background: 'var(--bg-surface-elevated)', borderBottom: '1px solid var(--border-subtle)' }}>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'left' }}>BATCH NUMBER</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'left' }}>PRODUCT NAME</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'center' }}>STATUS</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'left' }}>PROD DATE</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'right' }}>PLANNED</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'right' }}>ACTUAL</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'right' }}>MATERIAL COST</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'right' }}>TOTAL COST</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'right' }}>COST / UNIT</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'center' }}>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={10} style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
                    Loading manufacturing batch cost roll-ups...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={10} style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
                    No production batch cost records found.
                  </td>
                </tr>
              ) : (
                items.map((b) => (
                  <tr key={b.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '0.75rem 1rem', fontFamily: 'monospace', fontWeight: 600, color: 'var(--accent-cyan)' }}>
                      {b.batch_number}
                    </td>
                    <td style={{ padding: '0.75rem 1rem', fontWeight: 600 }}>{b.product_name}</td>
                    <td style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>
                      <Badge
                        variant={
                          b.status === 'RELEASED' || b.status === 'COMPLETED'
                            ? 'emerald'
                            : b.status === 'QA_PASSED'
                            ? 'cyan'
                            : 'amber'
                        }
                      >
                        {b.status}
                      </Badge>
                    </td>
                    <td style={{ padding: '0.75rem 1rem', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                      {b.production_date ? formatDate(b.production_date) : '—'}
                    </td>
                    <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontFamily: 'monospace' }}>
                      {formatNumber(b.planned_quantity)}
                    </td>
                    <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: 700, fontFamily: 'monospace' }}>
                      {b.actual_quantity ? formatNumber(b.actual_quantity) : '—'}
                    </td>
                    <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontFamily: 'monospace' }}>
                      {formatCost(b.total_material_cost)}
                    </td>
                    <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontFamily: 'monospace', fontWeight: 700 }}>
                      ₹{formatNumber(parseFloat(b.total_cost) || 0)}
                    </td>
                    <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontFamily: 'monospace', fontWeight: 700, color: 'var(--accent-emerald)' }}>
                      {formatCost(b.cost_per_unit)}
                    </td>
                    <td style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>
                      <button
                        type="button"
                        className="btn btn-sm btn-secondary"
                        onClick={() => viewBatchDetail(b.id)}
                        title="View Material Consumption Cost Breakdown"
                        style={{ padding: '0.25rem 0.5rem' }}
                      >
                        <Eye size={14} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Batch Breakdown Modal */}
      {selectedBatch && (
        <div className="modal-backdrop">
          <div className="modal-dialog" style={{ maxWidth: '750px', width: '90%' }}>
            <div className="modal-header d-flex justify-between align-center">
              <div>
                <h3 style={{ margin: 0, fontSize: '1.15rem' }}>
                  Batch {selectedBatch.batch?.batch_number} — Cost Roll-up
                </h3>
                <span className="text-xs text-muted">
                  Product: {selectedBatch.batch?.product_name} | Status: {selectedBatch.batch?.status}
                </span>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={() => setSelectedBatch(null)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-body p-4">
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem', marginBottom: '1.25rem' }}>
                <div className="p-3 bg-surface-elevated rounded border border-subtle">
                  <span className="text-xs text-muted font-bold">TOTAL MATERIAL COST</span>
                  <div className="text-lg font-bold font-mono text-emerald mt-1">
                    {formatCost(selectedBatch.batch?.total_material_cost)}
                  </div>
                </div>
                <div className="p-3 bg-surface-elevated rounded border border-subtle">
                  <span className="text-xs text-muted font-bold">TOTAL BATCH COST</span>
                  <div className="text-lg font-bold font-mono text-purple mt-1">
                    ₹{formatNumber(parseFloat(selectedBatch.batch?.total_cost) || 0)}
                  </div>
                </div>
                <div className="p-3 bg-surface-elevated rounded border border-subtle">
                  <span className="text-xs text-muted font-bold">COST PER FINISHED UNIT</span>
                  <div className="text-lg font-bold font-mono text-cyan mt-1">
                    {formatCost(selectedBatch.batch?.cost_per_unit)}
                  </div>
                </div>
              </div>

              <h4 style={{ fontSize: '0.9rem', marginBottom: '0.5rem' }}>FEFO Lot Consumption Breakdown</h4>
              <div style={{ overflowX: 'auto', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)' }}>
                <table className="table w-full text-xs">
                  <thead>
                    <tr style={{ background: 'var(--bg-surface-elevated)' }}>
                      <th style={{ padding: '0.5rem', textAlign: 'left' }}>TYPE</th>
                      <th style={{ padding: '0.5rem', textAlign: 'left' }}>MATERIAL</th>
                      <th style={{ padding: '0.5rem', textAlign: 'left' }}>LOT NUMBER</th>
                      <th style={{ padding: '0.5rem', textAlign: 'right' }}>CONSUMED</th>
                      <th style={{ padding: '0.5rem', textAlign: 'right' }}>LOT UNIT COST</th>
                      <th style={{ padding: '0.5rem', textAlign: 'right' }}>TOTAL COST</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(!selectedBatch.consumed_materials || selectedBatch.consumed_materials.length === 0) ? (
                      <tr>
                        <td colSpan={6} style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--text-muted)' }}>
                          No material consumption recorded against this batch yet.
                        </td>
                      </tr>
                    ) : (
                      selectedBatch.consumed_materials.map((m, i) => (
                        <tr key={i} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                          <td style={{ padding: '0.5rem' }}>{m.material_type}</td>
                          <td style={{ padding: '0.5rem', fontWeight: 600 }}>{m.material_name}</td>
                          <td style={{ padding: '0.5rem', fontFamily: 'monospace' }}>{m.lot_number || '—'}</td>
                          <td style={{ padding: '0.5rem', textAlign: 'right', fontFamily: 'monospace' }}>
                            {formatNumber(m.quantity)} {m.unit}
                          </td>
                          <td style={{ padding: '0.5rem', textAlign: 'right', fontFamily: 'monospace', color: 'var(--accent-emerald)' }}>
                            {formatCost(m.unit_cost)}
                          </td>
                          <td style={{ padding: '0.5rem', textAlign: 'right', fontFamily: 'monospace', fontWeight: 700 }}>
                            ₹{formatNumber(parseFloat(m.total_cost) || 0)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="modal-footer p-3 d-flex justify-end">
              <Button variant="secondary" size="sm" onClick={() => setSelectedBatch(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default BatchCostTab;
