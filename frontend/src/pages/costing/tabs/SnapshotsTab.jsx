import React, { useState, useEffect } from 'react';
import { RefreshCw, Camera, GitCompare, Calendar, Eye, X, ArrowRight, TrendingUp } from 'lucide-react';
import costingService from '../../../services/costingService';
import { Button } from '../../../components/ui/Button';
import { StatCard } from '../../../components/ui/StatCard';
import { Badge } from '../../../components/ui/Badge';
import { formatNumber, formatDate } from '../../../utils/formatters';
import { useToast } from '../../../context/ToastContext';
import { useAuth } from '../../../context/AuthContext';
import { formatCost } from './ValuationTab';

export function SnapshotsTab() {
  const toast = useToast();
  const { can } = useAuth();
  const [snapshots, setSnapshots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [creating, setCreating] = useState(false);

  // Comparison State
  const [snap1, setSnap1] = useState('');
  const [snap2, setSnap2] = useState('');
  const [comparisonData, setComparisonData] = useState(null);
  const [comparing, setComparing] = useState(false);

  const loadSnapshots = async () => {
    setLoading(true);
    try {
      const res = await costingService.listSnapshots();
      setSnapshots(res || []);
      if (res && res.length >= 2) {
        setSnap1(res[0].snapshot_label);
        setSnap2(res[1].snapshot_label);
      } else if (res && res.length === 1) {
        setSnap1(res[0].snapshot_label);
      }
    } catch (err) {
      console.error('Failed to load snapshots:', err);
      toast.error('Unable to fetch valuation snapshots.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSnapshots();

    // Auto-refresh periodically every 30 seconds
    const interval = setInterval(() => {
      loadSnapshots();
    }, 30000);

    return () => clearInterval(interval);
  }, []);

  const handleCreateSnapshot = async (e) => {
    e.preventDefault();
    if (!newLabel.trim()) {
      toast.error('Please specify a unique snapshot label.');
      return;
    }

    setCreating(true);
    try {
      await costingService.createSnapshot({ snapshot_label: newLabel.trim() });
      toast.success(`Valuation snapshot "${newLabel.trim()}" captured successfully.`);
      setNewLabel('');
      setIsModalOpen(false);
      await loadSnapshots();
    } catch (err) {
      console.error('Snapshot capture failed:', err);
      toast.error(err.response?.data?.message || 'Failed to capture snapshot.');
    } finally {
      setCreating(false);
    }
  };

  const handleCompare = async () => {
    if (!snap1 || !snap2) {
      toast.error('Please select two distinct snapshots to compare.');
      return;
    }
    if (snap1 === snap2) {
      toast.error('Please select two DIFFERENT snapshots to compare variances.');
      return;
    }

    setComparing(true);
    try {
      const res = await costingService.compareSnapshots(snap1, snap2);
      setComparisonData(res);
    } catch (err) {
      console.error('Comparison failed:', err);
      toast.error('Failed to compare selected snapshots.');
    } finally {
      setComparing(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Top Cards */}
      <div className="kpi-grid">
        <StatCard
          label="Total Historical Snapshots"
          value={loading ? '—' : snapshots.length}
          subtitle="Immutable point-in-time valuations"
          icon={Camera}
          color="cyan"
        />
        <StatCard
          label="Latest Snapshot"
          value={loading || snapshots.length === 0 ? 'None' : snapshots[0]?.snapshot_label}
          subtitle={snapshots[0]?.snapshot_date ? formatDate(snapshots[0]?.snapshot_date) : 'No snapshots captured'}
          icon={Calendar}
          color="emerald"
        />
        <StatCard
          label="Comparison Engine"
          value={snapshots.length >= 2 ? 'Ready' : 'Requires ≥ 2'}
          subtitle="Audit variances across financial periods"
          icon={GitCompare}
          color="purple"
        />
      </div>

      {/* Snapshot Management Bar */}
      <div className="card p-3">
        <div className="d-flex justify-between align-center flex-wrap gap-2">
          <div className="d-flex align-center gap-2">
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700 }}>Valuation Snapshots Registry</h3>
            <span className="badge badge-cyan">{snapshots.length} Records</span>
          </div>

          <div className="d-flex gap-2">
            {can('valuation.manage') && (
              <Button variant="primary" size="sm" icon={Camera} onClick={() => setIsModalOpen(true)}>
                + Capture Snapshot
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Comparison Workspace */}
      {snapshots.length >= 2 && (
        <div className="card p-4" style={{ background: 'var(--bg-surface-elevated)', border: '1px solid var(--accent-purple-glow)' }}>
          <div className="d-flex justify-between align-center flex-wrap gap-3 mb-3">
            <div className="d-flex align-center gap-2">
              <GitCompare size={18} className="text-purple" />
              <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700 }}>
                Point-in-Time Snapshot Comparison & Variance Analysis
              </h4>
            </div>

            <div className="d-flex align-center gap-2 flex-wrap">
              <select
                className="form-select text-xs"
                value={snap1}
                onChange={(e) => setSnap1(e.target.value)}
                style={{ height: '36px', minWidth: '180px' }}
              >
                {snapshots.map((s) => (
                  <option key={s.snapshot_label} value={s.snapshot_label}>
                    Baseline: {s.snapshot_label}
                  </option>
                ))}
              </select>

              <ArrowRight size={16} className="text-muted" />

              <select
                className="form-select text-xs"
                value={snap2}
                onChange={(e) => setSnap2(e.target.value)}
                style={{ height: '36px', minWidth: '180px' }}
              >
                {snapshots.map((s) => (
                  <option key={s.snapshot_label} value={s.snapshot_label}>
                    Target: {s.snapshot_label}
                  </option>
                ))}
              </select>

              <Button variant="primary" size="sm" onClick={handleCompare} loading={comparing}>
                Run Comparison
              </Button>
            </div>
          </div>

          {comparisonData && (
            <div style={{ marginTop: '1rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem', marginBottom: '1rem' }}>
                <div className="p-3 bg-surface rounded border border-subtle">
                  <span className="text-xs text-muted font-bold">{snap1} Valuation</span>
                  <div className="text-lg font-bold font-mono text-cyan mt-1">
                    ₹{formatNumber(comparisonData.summary?.snapshot1_total_value || 0)}
                  </div>
                </div>
                <div className="p-3 bg-surface rounded border border-subtle">
                  <span className="text-xs text-muted font-bold">{snap2} Valuation</span>
                  <div className="text-lg font-bold font-mono text-purple mt-1">
                    ₹{formatNumber(comparisonData.summary?.snapshot2_total_value || 0)}
                  </div>
                </div>
                <div className="p-3 bg-surface rounded border border-subtle">
                  <span className="text-xs text-muted font-bold">NET ASSET VARIANCE</span>
                  <div
                    className="text-lg font-bold font-mono mt-1"
                    style={{
                      color:
                        comparisonData.summary?.value_variance >= 0
                          ? 'var(--accent-emerald)'
                          : 'var(--accent-rose)'
                    }}
                  >
                    {comparisonData.summary?.value_variance >= 0 ? '+' : ''}
                    ₹{formatNumber(comparisonData.summary?.value_variance || 0)}
                  </div>
                </div>
              </div>

              <div style={{ overflowX: 'auto', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)' }}>
                <table className="table w-full text-xs">
                  <thead>
                    <tr style={{ background: 'var(--bg-surface)' }}>
                      <th style={{ padding: '0.5rem', textAlign: 'left' }}>TYPE</th>
                      <th style={{ padding: '0.5rem', textAlign: 'left' }}>CODE / SKU</th>
                      <th style={{ padding: '0.5rem', textAlign: 'left' }}>ITEM NAME</th>
                      <th style={{ padding: '0.5rem', textAlign: 'right' }}>{snap1} QTY</th>
                      <th style={{ padding: '0.5rem', textAlign: 'right' }}>{snap2} QTY</th>
                      <th style={{ padding: '0.5rem', textAlign: 'right' }}>QTY DELTA</th>
                      <th style={{ padding: '0.5rem', textAlign: 'right' }}>{snap1} VAL</th>
                      <th style={{ padding: '0.5rem', textAlign: 'right' }}>{snap2} VAL</th>
                      <th style={{ padding: '0.5rem', textAlign: 'right' }}>VALUE DELTA</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(!comparisonData.items || comparisonData.items.length === 0) ? (
                      <tr>
                        <td colSpan={9} style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--text-muted)' }}>
                          No comparative item variations found.
                        </td>
                      </tr>
                    ) : (
                      comparisonData.items.map((it, idx) => (
                        <tr key={idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                          <td style={{ padding: '0.5rem' }}>{it.item_type}</td>
                          <td style={{ padding: '0.5rem', fontFamily: 'monospace' }}>{it.code}</td>
                          <td style={{ padding: '0.5rem', fontWeight: 600 }}>{it.name}</td>
                          <td style={{ padding: '0.5rem', textAlign: 'right', fontFamily: 'monospace' }}>{formatNumber(it.qty1)}</td>
                          <td style={{ padding: '0.5rem', textAlign: 'right', fontFamily: 'monospace' }}>{formatNumber(it.qty2)}</td>
                          <td style={{ padding: '0.5rem', textAlign: 'right', fontFamily: 'monospace', fontWeight: 700 }}>
                            {it.qty_variance > 0 ? `+${it.qty_variance}` : it.qty_variance}
                          </td>
                          <td style={{ padding: '0.5rem', textAlign: 'right', fontFamily: 'monospace' }}>₹{formatNumber(it.value1)}</td>
                          <td style={{ padding: '0.5rem', textAlign: 'right', fontFamily: 'monospace' }}>₹{formatNumber(it.value2)}</td>
                          <td
                            style={{
                              padding: '0.5rem',
                              textAlign: 'right',
                              fontFamily: 'monospace',
                              fontWeight: 700,
                              color: it.value_variance >= 0 ? 'var(--accent-emerald)' : 'var(--accent-rose)'
                            }}
                          >
                            {it.value_variance >= 0 ? '+' : ''}₹{formatNumber(it.value_variance)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Snapshots Table */}
      <div className="card p-0" style={{ overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          <table className="table w-full">
            <thead>
              <tr style={{ background: 'var(--bg-surface-elevated)', borderBottom: '1px solid var(--border-subtle)' }}>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'left' }}>SNAPSHOT LABEL</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'left' }}>SNAPSHOT DATE</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'right' }}>ITEMS COUNT</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'right' }}>TOTAL VALUATION</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'left' }}>CREATED BY</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
                    Loading historical valuation snapshots...
                  </td>
                </tr>
              ) : snapshots.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
                    No snapshots captured yet. Click "+ Capture Snapshot" to preserve point-in-time valuation.
                  </td>
                </tr>
              ) : (
                snapshots.map((s) => (
                  <tr key={s.snapshot_label} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '0.75rem 1rem', fontFamily: 'monospace', fontWeight: 700, color: 'var(--accent-cyan)' }}>
                      {s.snapshot_label}
                    </td>
                    <td style={{ padding: '0.75rem 1rem', color: 'var(--text-muted)' }}>
                      {formatDate(s.snapshot_date)}
                    </td>
                    <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontFamily: 'monospace', fontWeight: 600 }}>
                      {s.items_count} items
                    </td>
                    <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontFamily: 'monospace', fontWeight: 700, color: 'var(--accent-emerald)' }}>
                      ₹{formatNumber(parseFloat(s.total_valuation) || 0)}
                    </td>
                    <td style={{ padding: '0.75rem 1rem', color: 'var(--text-secondary)' }}>
                      {s.created_by_name || 'System Admin'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Capture Snapshot Modal */}
      {isModalOpen && (
        <div className="modal-backdrop">
          <div className="modal-dialog" style={{ maxWidth: '480px', width: '90%' }}>
            <div className="modal-header d-flex justify-between align-center">
              <h3 style={{ margin: 0, fontSize: '1.1rem' }}>Capture Inventory Valuation Snapshot</h3>
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setIsModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateSnapshot}>
              <div className="modal-body p-4">
                <p className="text-secondary text-sm mb-3">
                  This will capture an immutable, point-in-time financial valuation of all current stock at today's Weighted Average Costs.
                </p>
                <div>
                  <label className="label text-sm font-semibold mb-1">Unique Snapshot Label *</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. Q3-2026-CLOSING or AUDIT-SEP-25"
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    required
                  />
                  <span className="text-xs text-muted mt-1 block">
                    Alphanumeric label used for fiscal audits and comparison reports.
                  </span>
                </div>
              </div>
              <div className="modal-footer p-3 d-flex justify-end gap-2">
                <Button variant="secondary" size="sm" type="button" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" size="sm" type="submit" loading={creating}>
                  Capture Now
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default SnapshotsTab;
