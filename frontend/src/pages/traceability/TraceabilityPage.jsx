import React, { useState } from 'react';
import {
  ShieldCheck,
  Search,
  ArrowRight,
  ArrowDown,
  Layers,
  FlaskConical,
  Truck,
  Box,
  CheckCircle2,
  Calendar,
  AlertCircle
} from 'lucide-react';
import { traceabilityService } from '../../services/commonServices';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { formatDate, formatNumber } from '../../utils/formatters';
import { useToast } from '../../context/ToastContext';

export function TraceabilityPage() {
  const toast = useToast();
  const [mode, setMode] = useState('reverse'); // 'reverse' | 'forward'
  const [query, setQuery] = useState('');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleSearch = async (e) => {
    e?.preventDefault();
    if (!query.trim()) {
      toast.error('Please enter a Batch Number or Material Lot Number.');
      return;
    }

    setLoading(true);
    setResult(null);

    try {
      if (mode === 'reverse') {
        const res = await traceabilityService.getReverseTrace(query.trim());
        setResult(res);
      } else {
        const res = await traceabilityService.getForwardTrace(query.trim());
        setResult(res);
      }
      toast.success('Traceability chain resolved!');
    } catch (err) {
      toast.error(err.message || 'Traceability record not found.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      {/* Header */}
      <div className="d-flex justify-between align-center flex-wrap gap-3 mb-4">
        <div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: 0 }}>
            Bidirectional Traceability Matrix
          </h1>
          <p className="text-secondary text-sm mt-1">
            End-to-end forward and reverse genealogy linking finished cosmetic goods to raw botanical extract lots and suppliers.
          </p>
        </div>
      </div>

      {/* Query Search Card */}
      <div className="card mb-4">
        <div className="d-flex gap-2 mb-3">
          <button
            type="button"
            className={`btn btn-sm ${mode === 'reverse' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => { setMode('reverse'); setResult(null); setQuery(''); }}
          >
            Reverse Trace (Finished Good → Batch → Raw Lots → Suppliers)
          </button>
          <button
            type="button"
            className={`btn btn-sm ${mode === 'forward' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => { setMode('forward'); setResult(null); setQuery(''); }}
          >
            Forward Trace (Material Lot → Downstream Batches → Finished Goods)
          </button>
        </div>

        <form onSubmit={handleSearch} className="d-flex gap-2 align-center">
          <div style={{ position: 'relative', flex: 1 }}>
            <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              type="text"
              className="form-input font-mono"
              style={{ paddingLeft: '38px' }}
              placeholder={mode === 'reverse' ? 'Enter Batch Number (e.g. BAT-2026-001)...' : 'Enter Material Lot Number (e.g. LOT-2026-001)...'}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <Button type="submit" variant="primary" loading={loading} icon={ShieldCheck}>
            Verify Genealogy
          </Button>
        </form>
      </div>

      {/* Visual Trace Lineage Results */}
      {result ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {/* Node 1: Origin / Target */}
          <div className="card" style={{ borderLeft: '4px solid var(--accent-emerald)' }}>
            <div className="d-flex justify-between align-center mb-2">
              <span className="badge badge-emerald">ROOT SEARCH ENTITY</span>
              <span className="text-xs text-muted">Audited Entity</span>
            </div>

            <h3 style={{ fontSize: '1.15rem', margin: '0 0 0.5rem' }}>
              {mode === 'reverse' ? (result.batch?.batch_number || query) : (result.lot?.lot_number || query)}
            </h3>

            <div className="grid grid-cols-3 gap-3 text-sm mt-2">
              <div>
                <span className="text-muted text-xs">PRODUCT / MATERIAL:</span>
                <div className="font-semibold">{result.batch?.product_name || result.lot?.material_name || 'Formulation'}</div>
              </div>
              <div>
                <span className="text-muted text-xs">STATUS:</span>
                <div><Badge>{result.batch?.status || result.lot?.qc_status || 'VERIFIED'}</Badge></div>
              </div>
              <div>
                <span className="text-muted text-xs">TIMESTAMP:</span>
                <div className="text-secondary">{formatDate(result.batch?.production_date || result.lot?.created_at)}</div>
              </div>
            </div>
          </div>

          {/* Flow Connector Arrow */}
          <div style={{ textAlign: 'center', color: 'var(--accent-emerald)' }}>
            <ArrowDown size={24} style={{ margin: '0 auto' }} />
          </div>

          {/* Node 2: Linked Upstream / Downstream Components */}
          <div className="card">
            <div className="card-header">
              <h3 style={{ fontSize: '1rem', margin: 0 }}>
                {mode === 'reverse' ? 'Consumed Material Lots & Packaging Specifications' : 'Downstream Production Batches'}
              </h3>
              <span className="badge badge-cyan">Lineage Verification Active</span>
            </div>

            {mode === 'reverse' ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1rem' }}>
                {(!result.consumed_materials || result.consumed_materials.length === 0) ? (
                  <p className="text-muted text-sm p-4 text-center">No consumed raw materials logged for this batch.</p>
                ) : (
                  result.consumed_materials.map((m, idx) => (
                    <div
                      key={idx}
                      style={{
                        padding: '1rem',
                        background: 'var(--bg-surface-elevated)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: 'var(--radius-md)'
                      }}
                    >
                      <div className="d-flex justify-between align-center mb-1">
                        <span className="font-mono text-emerald font-bold text-xs">{m.lot_number || `LOT-${m.lot_id}`}</span>
                        <Badge variant="badge-cyan">{m.material_type || 'RAW_MATERIAL'}</Badge>
                      </div>
                      <div className="font-semibold text-sm">{m.material_name || 'Botanical Extract'}</div>
                      <div className="text-xs text-muted mt-2">
                        Consumed: <strong>{m.quantity_consumed}</strong> {m.unit || 'kg'}
                      </div>
                      <div className="text-xs text-muted">
                        Supplier: <strong>{m.supplier_name || 'Verified Supplier'}</strong>
                      </div>
                    </div>
                  ))
                )}
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1rem' }}>
                {(!result.batches || result.batches.length === 0) ? (
                  <p className="text-muted text-sm p-4 text-center">This lot has not yet been consumed in any batch.</p>
                ) : (
                  result.batches.map((b, idx) => (
                    <div
                      key={idx}
                      style={{
                        padding: '1rem',
                        background: 'var(--bg-surface-elevated)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: 'var(--radius-md)'
                      }}
                    >
                      <div className="d-flex justify-between align-center mb-1">
                        <span className="font-mono text-emerald font-bold text-xs">{b.batch_number}</span>
                        <Badge>{b.status}</Badge>
                      </div>
                      <div className="font-semibold text-sm">{b.product_name}</div>
                      <div className="text-xs text-muted mt-2">
                        Production Date: <strong>{formatDate(b.production_date)}</strong>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="card text-center p-6 text-muted">
          <ShieldCheck size={48} style={{ margin: '0 auto 1rem', opacity: 0.4 }} />
          <p>Enter a Batch Number or Lot Number above to view complete forward and reverse compliance genealogy.</p>
        </div>
      )}
    </div>
  );
}
