import React, { useState, useEffect } from 'react';
import { RefreshCw, PlusCircle, CheckCircle, Clock, AlertCircle, X, ShieldAlert } from 'lucide-react';
import costingService from '../../../services/costingService';
import { Button } from '../../../components/ui/Button';
import { StatCard } from '../../../components/ui/StatCard';
import { Badge } from '../../../components/ui/Badge';
import { formatNumber, formatDate } from '../../../utils/formatters';
import { useToast } from '../../../context/ToastContext';
import { useAuth } from '../../../context/AuthContext';
import { formatCost } from './ValuationTab';

export function AdjustmentsTab() {
  const toast = useToast();
  const { user, can } = useAuth();
  const [adjustments, setAdjustments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [approvingId, setApprovingId] = useState(null);

  // Form State
  const [entityType, setEntityType] = useState('RAW_MATERIAL');
  const [entityId, setEntityId] = useState('');
  const [newUnitCost, setNewUnitCost] = useState('');
  const [reason, setReason] = useState('');

  const loadAdjustments = async () => {
    setLoading(true);
    try {
      const res = await costingService.listAdjustments();
      setAdjustments(res || []);
    } catch (err) {
      console.error('Failed to load adjustments:', err);
      toast.error('Unable to fetch costing adjustments.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdjustments();

    // Auto-refresh periodically every 30 seconds
    const interval = setInterval(() => {
      loadAdjustments();
    }, 30000);

    return () => clearInterval(interval);
  }, []);

  const handleCreateAdjustment = async (e) => {
    e.preventDefault();
    if (!entityId || !newUnitCost || !reason.trim()) {
      toast.error('Please complete all required fields.');
      return;
    }

    setSubmitting(true);
    try {
      await costingService.createAdjustment({
        entity_type: entityType,
        entity_id: Number(entityId),
        new_unit_cost: parseFloat(newUnitCost),
        reason: reason.trim()
      });
      toast.success('Costing adjustment proposed successfully. Awaiting Executive Founder approval.');
      setIsModalOpen(false);
      setEntityId('');
      setNewUnitCost('');
      setReason('');
      await loadAdjustments();
    } catch (err) {
      console.error('Adjustment proposal failed:', err);
      toast.error(err.response?.data?.message || 'Failed to submit costing adjustment.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprove = async (id, adjNum) => {
    if (!window.confirm(`Approve costing adjustment ${adjNum}? This will formally update the master WAC.`)) {
      return;
    }

    setApprovingId(id);
    try {
      await costingService.approveAdjustment(id);
      toast.success(`Costing adjustment ${adjNum} approved and master WAC updated.`);
      await loadAdjustments();
    } catch (err) {
      console.error('Approval failed:', err);
      toast.error(err.response?.data?.message || 'Failed to approve adjustment.');
    } finally {
      setApprovingId(null);
    }
  };

  const pendingCount = adjustments.filter((a) => !a.approved_by).length;
  const approvedCount = adjustments.filter((a) => a.approved_by).length;
  const isAdmin = user?.role === 'admin';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Top Cards */}
      <div className="kpi-grid">
        <StatCard
          label="Total Cost Adjustments"
          value={loading ? '—' : adjustments.length}
          subtitle="Audit ledger of rate revisions"
          icon={ShieldAlert}
          color="cyan"
        />
        <StatCard
          label="Pending Approvals"
          value={loading ? '—' : pendingCount}
          subtitle="Awaiting Founder Authorization"
          icon={Clock}
          color="amber"
        />
        <StatCard
          label="Approved Adjustments"
          value={loading ? '—' : approvedCount}
          subtitle="Formally applied to inventory"
          icon={CheckCircle}
          color="emerald"
        />
      </div>

      {/* Action Header */}
      <div className="card p-3">
        <div className="d-flex justify-between align-center flex-wrap gap-2">
          <div className="d-flex align-center gap-2">
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700 }}>Costing Adjustments Ledger</h3>
            <span className="badge badge-purple">Separate from Transaction Ledger</span>
          </div>

          <div className="d-flex gap-2">
            {isAdmin && (
              <Button variant="primary" size="sm" icon={PlusCircle} onClick={() => setIsModalOpen(true)}>
                + Propose Cost Adjustment
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Adjustments Table */}
      <div className="card p-0" style={{ overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          <table className="table w-full">
            <thead>
              <tr style={{ background: 'var(--bg-surface-elevated)', borderBottom: '1px solid var(--border-subtle)' }}>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'left' }}>ADJUSTMENT NUMBER</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'left' }}>ENTITY</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'left' }}>ITEM / ID</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'right' }}>OLD WAC</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'right' }}>NEW WAC</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'right' }}>AFFECTED QTY</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'right' }}>COST IMPACT</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'left' }}>REASON</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'center' }}>STATUS</th>
                <th style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'center' }}>ACTION</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={10} style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
                    Loading costing adjustments ledger...
                  </td>
                </tr>
              ) : adjustments.length === 0 ? (
                <tr>
                  <td colSpan={10} style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
                    No costing adjustments recorded.
                  </td>
                </tr>
              ) : (
                adjustments.map((a) => (
                  <tr key={a.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '0.75rem 1rem', fontFamily: 'monospace', fontWeight: 700, color: 'var(--accent-purple)' }}>
                      {a.adjustment_number}
                    </td>
                    <td style={{ padding: '0.75rem 1rem' }}>
                      <Badge variant={a.entity_type === 'RAW_MATERIAL' ? 'cyan' : a.entity_type === 'PACKAGING' ? 'amber' : 'purple'}>
                        {a.entity_type.replace(/_/g, ' ')}
                      </Badge>
                    </td>
                    <td style={{ padding: '0.75rem 1rem' }}>
                      <div className="font-semibold text-sm">{a.item_name || `ID: ${a.entity_id}`}</div>
                      <div className="font-mono text-xs text-muted">{a.item_code || ''}</div>
                    </td>
                    <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontFamily: 'monospace' }}>
                      {formatCost(a.old_unit_cost)}
                    </td>
                    <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontFamily: 'monospace', fontWeight: 700, color: 'var(--accent-emerald)' }}>
                      ₹{parseFloat(a.new_unit_cost).toFixed(4)}
                    </td>
                    <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontFamily: 'monospace' }}>
                      {formatNumber(a.affected_quantity)}
                    </td>
                    <td
                      style={{
                        padding: '0.75rem 1rem',
                        textAlign: 'right',
                        fontFamily: 'monospace',
                        fontWeight: 700,
                        color: parseFloat(a.cost_impact) >= 0 ? 'var(--accent-emerald)' : 'var(--accent-rose)'
                      }}
                    >
                      {parseFloat(a.cost_impact) >= 0 ? '+' : ''}₹{formatNumber(parseFloat(a.cost_impact) || 0)}
                    </td>
                    <td style={{ padding: '0.75rem 1rem', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                      {a.reason}
                    </td>
                    <td style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>
                      {a.approved_by ? (
                        <Badge variant="emerald">APPROVED</Badge>
                      ) : (
                        <Badge variant="amber">PENDING APPROVAL</Badge>
                      )}
                    </td>
                    <td style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>
                      {!a.approved_by && can('valuation.adjust') ? (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => handleApprove(a.id, a.adjustment_number)}
                          loading={approvingId === a.id}
                        >
                          Approve
                        </Button>
                      ) : a.approved_by ? (
                        <span className="text-xs text-muted">
                          by {a.approved_by_name || 'Founder'}
                        </span>
                      ) : (
                        <span className="text-xs text-muted">Founder Auth Required</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Propose Adjustment Modal */}
      {isModalOpen && (
        <div className="modal-backdrop">
          <div className="modal-dialog" style={{ maxWidth: '520px', width: '90%' }}>
            <div className="modal-header d-flex justify-between align-center">
              <h3 style={{ margin: 0, fontSize: '1.1rem' }}>Propose Costing Adjustment</h3>
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setIsModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateAdjustment}>
              <div className="modal-body p-4" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <p className="text-secondary text-sm">
                  Historical transaction costs remain immutable. This will record a separate costing adjustment with audit tracking, requiring Founder approval to update the master WAC.
                </p>

                <div>
                  <label className="label text-sm font-semibold mb-1">Entity Type *</label>
                  <select
                    className="form-select"
                    value={entityType}
                    onChange={(e) => setEntityType(e.target.value)}
                    required
                  >
                    <option value="RAW_MATERIAL">Raw Material</option>
                    <option value="PACKAGING">Packaging Material</option>
                    <option value="FINISHED_GOOD">Finished Good</option>
                    <option value="PRODUCTION_BATCH">Production Batch</option>
                  </select>
                </div>

                <div>
                  <label className="label text-sm font-semibold mb-1">Entity ID *</label>
                  <input
                    type="number"
                    className="form-input"
                    placeholder="Database ID of the material or product"
                    value={entityId}
                    onChange={(e) => setEntityId(e.target.value)}
                    required
                  />
                </div>

                <div>
                  <label className="label text-sm font-semibold mb-1">New Unit Cost (₹) *</label>
                  <input
                    type="number"
                    step="0.0001"
                    min="0"
                    className="form-input"
                    placeholder="e.g. 135.5000"
                    value={newUnitCost}
                    onChange={(e) => setNewUnitCost(e.target.value)}
                    required
                  />
                </div>

                <div>
                  <label className="label text-sm font-semibold mb-1">Business Justification / Reason *</label>
                  <textarea
                    className="form-textarea"
                    rows={3}
                    placeholder="Detailed reason (e.g. Supplier invoice rate reconciliation, currency variance correction)"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="modal-footer p-3 d-flex justify-end gap-2">
                <Button variant="secondary" size="sm" type="button" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" size="sm" type="submit" loading={submitting}>
                  Submit for Approval
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdjustmentsTab;
