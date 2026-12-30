import React, { useState, useEffect } from 'react';
import {
  FlaskConical,
  Plus,
  CheckCircle2,
  Calendar,
  Layers,
  ArrowRight,
  TrendingUp,
  Percent,
  Check,
  Search,
  Filter,
  ShieldCheck,
  AlertTriangle,
  Clock,
  Sparkles,
  Info
} from 'lucide-react';
import { productionService } from '../../services/productionService';
import { productService } from '../../services/productService';
import { formulationService } from '../../services/formulationService';
import { inventoryService } from '../../services/inventoryService';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Table } from '../../components/ui/Table';
import { Modal } from '../../components/ui/Modal';
import { formatNumber, formatDate } from '../../utils/formatters';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';

export function BatchesPage() {
  const toast = useToast();
  const { user, can } = useAuth();

  const [batches, setBatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [productsList, setProductsList] = useState([]);
  const [formulationsList, setFormulationsList] = useState([]);
  const [rawMaterialsList, setRawMaterialsList] = useState([]);

  // Modals
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isConsumeOpen, setIsConsumeOpen] = useState(false);
  const [isQAOpen, setIsQAOpen] = useState(false);
  const [isOverrideOpen, setIsOverrideOpen] = useState(false);
  const [isReleaseOpen, setIsReleaseOpen] = useState(false);
  const [selectedBatch, setSelectedBatch] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [consumeKey, setConsumeKey] = useState('');

  const openConsumeModal = (row) => {
    setSelectedBatch(row);
    if (rawMaterialsList.length > 0) {
      handleMaterialSelectForConsume(rawMaterialsList[0].id);
    }
    const key = (typeof crypto !== 'undefined' && crypto.randomUUID)
      ? crypto.randomUUID()
      : `con_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    setConsumeKey(key);
    setIsConsumeOpen(true);
  };

  // FEFO preview state
  const [fefoLots, setFefoLots] = useState([]);
  const [loadingFefo, setLoadingFefo] = useState(false);

  // New Batch Form with dynamic formulation autofill & version
  const [batchForm, setBatchForm] = useState({
    batch_number: `BAT-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`,
    product_id: '',
    formulation_id: '',
    formulation_version: 'v1',
    planned_quantity: 100,
    production_date: new Date().toISOString().split('T')[0],
    packaging_info: '',
    label_info: ''
  });

  // Consumption Form
  const [consumeForm, setConsumeForm] = useState({
    material_type: 'RAW_MATERIAL',
    material_id: '',
    quantity_consumed: 10,
    wastage_quantity: 0,
    lot_id: '',
    notes: 'Floor formulation blending'
  });

  // QA Inspection Form (Chemist / Admin)
  const [qaForm, setQaForm] = useState({
    actual_quantity: 98,
    rejected_quantity: 2,
    status: 'PASSED',
    inspection_notes: 'Meets analytical assay, appearance, pH, and microbial specifications.'
  });

  // Founder QA Override Form (Founder / Admin)
  const [overrideForm, setOverrideForm] = useState({
    override_reason: 'Secondary tolerance parameter verified and approved by Executive Authority.',
    inspection_notes: 'Approved under Executive Authority Order #EO-' + new Date().getFullYear()
  });

  // Release Form
  const [releaseForm, setReleaseForm] = useState({
    location: 'Main Warehouse'
  });

  const loadBatches = async () => {
    setLoading(true);
    try {
      const res = await productionService.getBatches({
        status: statusFilter !== 'all' ? statusFilter : undefined
      });
      setBatches(res.items || res || []);
    } catch (err) {
      console.error('Failed to load batches:', err);
      toast.error('Unable to fetch production batches.');
    } finally {
      setLoading(false);
    }
  };

  const loadReferenceData = async () => {
    try {
      const [prodRes, formRes, rmRes] = await Promise.all([
        productService.getProducts({ limit: 100 }).catch(() => ({ items: [] })),
        formulationService.getFormulations({ limit: 100 }).catch(() => ({ items: [] })),
        inventoryService.getRawMaterials({ limit: 100 }).catch(() => ({ items: [] }))
      ]);
      setProductsList(prodRes.items || prodRes || []);
      setFormulationsList(formRes.items || formRes || []);
      setRawMaterialsList(rmRes.items || rmRes || []);
    } catch (err) {
      console.error('Failed to load reference data:', err);
    }
  };

  useEffect(() => {
    loadBatches();
    loadReferenceData();
  }, [statusFilter]);

  // Dynamic formulation selection autofill
  const handleProductSelect = (productId) => {
    const prod = productsList.find((p) => String(p.id) === String(productId));
    const matchingFormulations = formulationsList.filter((f) => String(f.product_id) === String(productId));
    const activeFormulation = matchingFormulations.find((f) => f.is_active) || matchingFormulations[0];

    setBatchForm((prev) => ({
      ...prev,
      product_id: productId,
      formulation_id: activeFormulation ? activeFormulation.id : '',
      formulation_version: activeFormulation ? activeFormulation.version : 'v1',
      packaging_info: prod ? (prod.packaging || 'Standard Amber Glass') : '',
      label_info: prod ? (prod.labels || 'Standard Labeling') : ''
    }));
  };

  // Load FEFO lots when material is selected in consumption modal
  const handleMaterialSelectForConsume = async (matId) => {
    setConsumeForm((prev) => ({ ...prev, material_id: matId, lot_id: '' }));
    if (!matId) {
      setFefoLots([]);
      return;
    }
    setLoadingFefo(true);
    try {
      const lotsRes = await inventoryService.getFEFOLots(matId);
      const items = lotsRes.lots || lotsRes.items || lotsRes || [];
      setFefoLots(items);
      if (items.length > 0) {
        setConsumeForm((prev) => ({ ...prev, lot_id: items[0].id }));
      }
    } catch (err) {
      console.error('Failed to fetch FEFO lots:', err);
      setFefoLots([]);
    } finally {
      setLoadingFefo(false);
    }
  };

  const handleCreateBatch = async (e) => {
    e.preventDefault();
    if (!batchForm.product_id) {
      toast.error('Please select a formulation product.');
      return;
    }
    setSubmitting(true);
    try {
      await productionService.createBatch(batchForm);
      toast.success(`Batch ${batchForm.batch_number} scheduled successfully!`);
      setIsCreateOpen(false);
      loadBatches();
    } catch (err) {
      toast.error(err.message || 'Failed to schedule batch.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConsume = async (e) => {
    e.preventDefault();
    if (!selectedBatch) return;
    if (!consumeForm.material_id) {
      toast.error('Please select a raw material.');
      return;
    }
    setSubmitting(true);
    try {
      await productionService.consumeMaterial(selectedBatch.id, consumeForm, consumeKey);
      toast.success('Raw material consumption recorded against batch via FEFO engine!');
      setIsConsumeOpen(false);
      loadBatches();
    } catch (err) {
      toast.error(err.message || 'Consumption record failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecordQA = async (e) => {
    e.preventDefault();
    if (!selectedBatch) return;
    setSubmitting(true);
    try {
      await productionService.recordQA(selectedBatch.id, qaForm);
      toast.success(`QA Inspection recorded for Batch ${selectedBatch.batch_number}! Status: ${qaForm.status}`);
      setIsQAOpen(false);
      loadBatches();
    } catch (err) {
      toast.error(err.message || 'Failed to record QA.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOverrideQA = async (e) => {
    e.preventDefault();
    if (!selectedBatch) return;
    if (!overrideForm.override_reason.trim()) {
      toast.error('Please provide an executive justification.');
      return;
    }
    setSubmitting(true);
    try {
      await productionService.overrideQA(selectedBatch.id, overrideForm);
      toast.success(`Founder QA Override recorded for Batch ${selectedBatch.batch_number}!`);
      setIsOverrideOpen(false);
      loadBatches();
    } catch (err) {
      toast.error(err.message || 'QA Override failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRelease = async (e) => {
    e.preventDefault();
    if (!selectedBatch) return;
    setSubmitting(true);
    try {
      await productionService.releaseBatch(selectedBatch.id, releaseForm);
      toast.success(`Batch ${selectedBatch.batch_number} released and added to Finished Goods inventory!`);
      setIsReleaseOpen(false);
      loadBatches();
    } catch (err) {
      toast.error(err.message || 'Release to Finished Goods failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const columns = [
    {
      header: 'Batch No.',
      accessor: 'batch_number',
      render: (row) => (
        <div>
          <span className="font-mono text-emerald font-bold text-xs">{row.batch_number}</span>
          {row.formulation_version && (
            <span className="badge badge-outline text-xs ml-1 font-mono">{row.formulation_version}</span>
          )}
        </div>
      )
    },
    {
      header: 'Formulation Product',
      accessor: 'product_name',
      render: (row) => (
        <div>
          <div className="font-semibold text-sm">{row.product_name}</div>
          <span className="text-muted text-xs">{row.category || 'Cosmetics'}</span>
        </div>
      )
    },
    {
      header: 'Batch Status',
      accessor: 'status',
      render: (row) => {
        let variant = 'default';
        if (row.status === 'COMPLETED' || row.status === 'QA_PASSED') variant = 'success';
        if (row.status === 'IN_PROGRESS') variant = 'info';
        if (row.status === 'QA_PENDING') variant = 'warning';
        if (row.status === 'CANCELLED') variant = 'danger';
        return <Badge variant={variant}>{row.status.replace('_', ' ')}</Badge>;
      }
    },
    {
      header: 'QA Status',
      accessor: 'qa_status',
      render: (row) => {
        const st = row.qa_status || (row.status === 'QA_PASSED' ? 'PASSED' : row.status === 'COMPLETED' ? 'PASSED' : 'PENDING');
        const color = st === 'PASSED' ? 'text-emerald font-bold' : st === 'OVERRIDDEN' ? 'text-purple font-bold' : st === 'FAILED' ? 'text-rose font-bold' : 'text-amber';
        return <span className={`text-xs ${color}`}>{st}</span>;
      }
    },
    {
      header: 'Planned Qty',
      accessor: 'planned_quantity',
      render: (row) => <span className="font-mono font-semibold">{formatNumber(row.planned_quantity)} units</span>
    },
    {
      header: 'Actual Produced',
      accessor: 'actual_quantity',
      render: (row) => <span className="font-mono">{row.actual_quantity ? `${formatNumber(row.actual_quantity)} units` : '—'}</span>
    },
    {
      header: 'Yield %',
      accessor: 'yield_percentage',
      render: (row) => (
        <span className="font-mono font-bold text-emerald">
          {row.yield_percentage ? `${row.yield_percentage}%` : '—'}
        </span>
      )
    },
    {
      header: 'Batch Cost',
      accessor: 'total_cost',
      render: (row) => {
        const cost = parseFloat(row.total_cost);
        if (!cost || isNaN(cost) || cost <= 0) {
          return <span className="font-mono text-xs text-muted">N/A</span>;
        }
        return (
          <div>
            <div className="font-mono font-bold text-xs">₹{formatNumber(cost)}</div>
            <div className="text-muted text-xs font-mono">
              ₹{parseFloat(row.cost_per_unit || 0).toFixed(2)}/u
            </div>
          </div>
        );
      }
    },
    {
      header: 'Production Date',
      accessor: 'production_date',
      render: (row) => <span className="text-xs text-muted">{formatDate(row.production_date)}</span>
    },
    {
      header: 'Actions',
      accessor: 'id',
      render: (row) => {
        const isClosed = row.status === 'COMPLETED' || row.status === 'CANCELLED';
        return (
          <div className="d-flex gap-1 flex-wrap">
            {/* Chemist / Admin: Consume */}
            {!isClosed && can('consumption.create') && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => openConsumeModal(row)}
              >
                Consume
              </Button>
            )}

            {/* Chemist / Admin: Record QA */}
            {!isClosed && can('qa.create') && (
              <Button
                variant="outline"
                size="sm"
                icon={ShieldCheck}
                onClick={() => {
                  setSelectedBatch(row);
                  setQaForm({
                    actual_quantity: row.actual_quantity || row.planned_quantity,
                    rejected_quantity: 0,
                    status: 'PASSED',
                    inspection_notes: 'Meets analytical assay, appearance, and microbial specifications.'
                  });
                  setIsQAOpen(true);
                }}
              >
                QA Sign-Off
              </Button>
            )}

            {/* Founder / Admin: QA Override */}
            {!isClosed && can('qa.override') && row.qa_status !== 'PASSED' && (
              <Button
                variant="outline"
                size="sm"
                className="text-purple border-purple hover:bg-purple/10"
                icon={Sparkles}
                onClick={() => {
                  setSelectedBatch(row);
                  setIsOverrideOpen(true);
                }}
              >
                QA Override
              </Button>
            )}

            {/* Chemist / Admin: Release to FG */}
            {!isClosed && can('qa.complete') && (row.qa_status === 'PASSED' || row.qa_status === 'OVERRIDDEN' || row.status === 'QA_PASSED') && (
              <Button
                variant="primary"
                size="sm"
                icon={Check}
                onClick={() => {
                  setSelectedBatch(row);
                  setIsReleaseOpen(true);
                }}
              >
                Release to FG
              </Button>
            )}
          </div>
        );
      }
    }
  ];

  return (
    <div>
      {/* Header */}
      <div className="d-flex justify-between align-center flex-wrap gap-3 mb-4">
        <div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: 0 }}>
            Manufacturing & Production Batches
          </h1>
          <p className="text-secondary text-sm mt-1">
            Batch formulation scheduling, FEFO lot consumption, and analytical QA sign-off linked to Master Catalog.
          </p>
        </div>

        {can('production.create') && (
          <div>
            <Button
              variant="primary"
              size="sm"
              icon={Plus}
              onClick={() => setIsCreateOpen(true)}
            >
              Schedule New Batch
            </Button>
          </div>
        )}
      </div>

      {/* Filter Tabs */}
      <div className="card mb-4 p-2 d-flex gap-2 flex-wrap">
        {['all', 'PLANNED', 'IN_PROGRESS', 'QA_PENDING', 'QA_PASSED', 'COMPLETED', 'CANCELLED'].map((st) => (
          <button
            key={st}
            onClick={() => setStatusFilter(st)}
            className={`btn btn-sm ${statusFilter === st ? 'btn-primary' : 'btn-ghost'}`}
          >
            {st.replace('_', ' ')}
          </button>
        ))}
      </div>

      {/* Batches Table */}
      <div className="card">
        <Table
          columns={columns}
          data={batches}
          loading={loading}
          emptyMessage="No production batches found for this status."
        />
      </div>

      {/* Schedule Batch Modal */}
      <Modal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Schedule Production Batch"
      >
        <form onSubmit={handleCreateBatch}>
          <div className="grid grid-cols-2 gap-3">
            <div className="form-group">
              <label className="form-label">Batch Number *</label>
              <input
                type="text"
                className="form-input font-mono font-bold"
                value={batchForm.batch_number}
                onChange={(e) => setBatchForm({ ...batchForm, batch_number: e.target.value })}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">Production Date *</label>
              <input
                type="date"
                className="form-input"
                value={batchForm.production_date}
                onChange={(e) => setBatchForm({ ...batchForm, production_date: e.target.value })}
                required
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Select Formulation Product *</label>
            <select
              className="form-select font-semibold"
              value={batchForm.product_id}
              onChange={(e) => handleProductSelect(e.target.value)}
              required
            >
              <option value="">-- Choose Product Formulation --</option>
              {productsList.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.product_name} ({p.category})
                </option>
              ))}
            </select>
          </div>

          {/* Formulation Version Selection */}
          {batchForm.product_id && (
            <div className="grid grid-cols-2 gap-3 mb-3">
              <div className="form-group">
                <label className="form-label">Formulation BOM Record</label>
                <select
                  className="form-select"
                  value={batchForm.formulation_id}
                  onChange={(e) => {
                    const selected = formulationsList.find((f) => String(f.id) === String(e.target.value));
                    setBatchForm((prev) => ({
                      ...prev,
                      formulation_id: e.target.value,
                      formulation_version: selected ? selected.version : prev.formulation_version
                    }));
                  }}
                >
                  <option value="">-- None / Standard Master --</option>
                  {formulationsList
                    .filter((f) => String(f.product_id) === String(batchForm.product_id))
                    .map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.formulation_name} ({f.version}) {f.is_active ? '★ Active' : ''}
                      </option>
                    ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Formulation Version</label>
                <input
                  type="text"
                  className="form-input font-mono"
                  value={batchForm.formulation_version}
                  onChange={(e) => setBatchForm({ ...batchForm, formulation_version: e.target.value })}
                  placeholder="v1, v2..."
                />
              </div>
            </div>
          )}

          {/* Dynamic Autofill Details */}
          {batchForm.product_id && (
            <div className="p-3 bg-surface-elevated rounded border mb-3">
              <span className="text-xs text-muted font-bold">AUTOMATIC PACKAGING & LABEL SPECIFICATIONS:</span>
              <div className="text-xs mt-1">
                <strong>Packaging Spec:</strong> {batchForm.packaging_info || 'Standard Master Package'}
              </div>
              <div className="text-xs mt-1">
                <strong>Label Spec:</strong> {batchForm.label_info || 'Standard Artwork Specification'}
              </div>
            </div>
          )}

          <div className="form-group">
            <label className="form-label">Planned Production Units *</label>
            <input
              type="number"
              className="form-input font-mono font-bold"
              value={batchForm.planned_quantity}
              onWheel={(e) => e.target.blur()}
              onChange={(e) => {
                const v = e.target.value;
                setBatchForm({ ...batchForm, planned_quantity: v === '' ? '' : Math.max(1, parseInt(v, 10) || 1) });
              }}
              required
              min="1"
            />
          </div>

          <div className="d-flex justify-end gap-2 mt-4 pt-3 border-t">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsCreateOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={submitting}
            >
              Schedule Batch
            </Button>
          </div>
        </form>
      </Modal>

      {/* Consume Material Modal with FEFO Preview */}
      <Modal
        isOpen={isConsumeOpen}
        onClose={() => setIsConsumeOpen(false)}
        title={`FEFO Consumption for Batch ${selectedBatch?.batch_number}`}
      >
        <form onSubmit={handleConsume}>
          <div className="form-group">
            <label className="form-label">Select Raw Material *</label>
            <select
              className="form-select font-semibold"
              value={consumeForm.material_id}
              onChange={(e) => handleMaterialSelectForConsume(e.target.value)}
              required
            >
              <option value="">-- Choose Raw Material --</option>
              {rawMaterialsList.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.material_code || `RM-${m.id}`}) — Stock: {m.current_stock || 0} {m.unit || 'kg'}
                </option>
              ))}
            </select>
          </div>

          {/* FEFO Lot Recommendations Card */}
          <div className="p-3 bg-surface-elevated rounded border mb-3">
            <div className="d-flex align-center justify-between mb-2">
              <span className="text-xs font-bold text-emerald d-flex align-center gap-1">
                <Sparkles size={14} /> FEFO LOT ALLOCATION (Earliest Expiry First)
              </span>
              {loadingFefo && <span className="text-xs text-muted">Calculating FEFO lots...</span>}
            </div>

            {fefoLots.length === 0 ? (
              <p className="text-xs text-muted m-0">
                {consumeForm.material_id ? 'No tracked lots with remaining stock found for this material. Consumption will draw from general stock.' : 'Select a raw material to view FEFO lot priority.'}
              </p>
            ) : (
              <div className="d-flex flex-col gap-2">
                {fefoLots.slice(0, 3).map((lot, idx) => (
                  <div
                    key={lot.id}
                    onClick={() => setConsumeForm((p) => ({ ...p, lot_id: lot.id }))}
                    style={{
                      cursor: 'pointer',
                      border: consumeForm.lot_id === lot.id ? '2px solid var(--accent-emerald)' : '1px solid var(--border-color)',
                      borderRadius: '6px',
                      padding: '8px',
                      background: consumeForm.lot_id === lot.id ? 'rgba(16, 185, 129, 0.08)' : 'var(--bg-surface)'
                    }}
                  >
                    <div className="d-flex justify-between align-center">
                      <span className="font-mono font-bold text-xs text-emerald">
                        Lot: {lot.lot_number} {idx === 0 && <span className="badge badge-success text-xs ml-1">FEFO Priority</span>}
                      </span>
                      <span className="text-xs text-muted">
                        Remaining: <strong>{lot.remaining_quantity || lot.quantity}</strong>
                      </span>
                    </div>
                    <div className="text-xs text-secondary mt-1">
                      Expiry Date: <strong className="text-warning">{lot.expiry_date ? formatDate(lot.expiry_date) : 'No Expiry'}</strong>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="form-group">
              <label className="form-label">Quantity Consumed *</label>
              <input
                type="number"
                step="any"
                className="form-input font-mono font-bold"
                value={consumeForm.quantity_consumed}
                onWheel={(e) => e.target.blur()}
                onChange={(e) => {
                  const v = e.target.value;
                  setConsumeForm({ ...consumeForm, quantity_consumed: v === '' ? '' : Math.max(0, parseFloat(v) || 0) });
                }}
                required
                min="0.001"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Wastage / Scrap</label>
              <input
                type="number"
                step="any"
                className="form-input font-mono"
                value={consumeForm.wastage_quantity}
                onWheel={(e) => e.target.blur()}
                onChange={(e) => {
                  const v = e.target.value;
                  setConsumeForm({ ...consumeForm, wastage_quantity: v === '' ? '' : Math.max(0, parseFloat(v) || 0) });
                }}
                min="0"
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Consumption Notes</label>
            <input
              type="text"
              className="form-input"
              value={consumeForm.notes}
              onChange={(e) => setConsumeForm({ ...consumeForm, notes: e.target.value })}
            />
          </div>

          <div className="d-flex justify-end gap-2 mt-4 pt-3 border-t">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsConsumeOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={submitting}
              disabled={submitting}
            >
              Record FEFO Consumption
            </Button>
          </div>
        </form>
      </Modal>

      {/* QA Inspection Modal (Chemist / Admin) */}
      <Modal
        isOpen={isQAOpen}
        onClose={() => setIsQAOpen(false)}
        title={`QA Analytical Sign-Off — Batch ${selectedBatch?.batch_number}`}
      >
        <form onSubmit={handleRecordQA}>
          <div className="p-3 bg-surface-elevated rounded border mb-3">
            <div className="text-sm">
              <strong>Product Formulation:</strong> {selectedBatch?.product_name}
            </div>
            <div className="text-sm">
              <strong>Planned Quantity:</strong> {selectedBatch?.planned_quantity} units
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="form-group">
              <label className="form-label">Actual Finished Units *</label>
              <input
                type="number"
                step="any"
                className="form-input font-mono font-bold text-emerald"
                value={qaForm.actual_quantity}
                onWheel={(e) => e.target.blur()}
                onChange={(e) => {
                  const v = e.target.value;
                  setQaForm({ ...qaForm, actual_quantity: v === '' ? '' : Math.max(0, parseFloat(v) || 0) });
                }}
                required
                min="0"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Rejected Units (QC Fail)</label>
              <input
                type="number"
                step="any"
                className="form-input font-mono text-rose"
                value={qaForm.rejected_quantity}
                onWheel={(e) => e.target.blur()}
                onChange={(e) => {
                  const v = e.target.value;
                  setQaForm({ ...qaForm, rejected_quantity: v === '' ? '' : Math.max(0, parseFloat(v) || 0) });
                }}
                min="0"
              />
            </div>
          </div>

          {/* Computed Yield % */}
          <div className="p-2 bg-emerald/10 border border-emerald/20 rounded mb-3 d-flex justify-between align-center">
            <span className="text-xs font-bold text-emerald">ESTIMATED YIELD %:</span>
            <span className="font-mono font-bold text-emerald text-sm">
              {selectedBatch?.planned_quantity > 0
                ? `${((parseFloat(qaForm.actual_quantity || 0) / parseFloat(selectedBatch.planned_quantity)) * 100).toFixed(2)}%`
                : '100%'}
            </span>
          </div>

          <div className="form-group">
            <label className="form-label">QA Status Decision *</label>
            <select
              className="form-select font-bold"
              value={qaForm.status}
              onChange={(e) => setQaForm({ ...qaForm, status: e.target.value })}
              required
            >
              <option value="PASSED">PASSED — Meets All Analytical Specifications</option>
              <option value="FAILED">FAILED — Reject Batch / Rework Required</option>
              <option value="PENDING_REVIEW">PENDING_REVIEW — Awaiting Incubation Test Results</option>
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Analytical Inspection Notes & Remarks</label>
            <textarea
              rows={3}
              className="form-input"
              value={qaForm.inspection_notes}
              onChange={(e) => setQaForm({ ...qaForm, inspection_notes: e.target.value })}
              placeholder="Record assay, pH, viscosity, microbial swab, and sensory remarks..."
            />
          </div>

          <div className="d-flex justify-end gap-2 mt-4 pt-3 border-t">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsQAOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={submitting}
            >
              Sign-Off & Submit QA
            </Button>
          </div>
        </form>
      </Modal>

      {/* Founder QA Override Modal (Founder / Admin) */}
      <Modal
        isOpen={isOverrideOpen}
        onClose={() => setIsOverrideOpen(false)}
        title={`Founder QA Override — Batch ${selectedBatch?.batch_number}`}
      >
        <form onSubmit={handleOverrideQA}>
          <div className="p-3 bg-purple/10 border border-purple/20 rounded mb-3">
            <div className="d-flex align-center gap-2 text-purple font-bold text-sm mb-1">
              <Sparkles size={16} /> EXECUTIVE OVERRIDE AUTHORITY
            </div>
            <p className="text-xs text-secondary m-0">
              This action exercises executive authority to release batch #{selectedBatch?.batch_number} for packaging and dispatch. Your user identity, timestamp, and justification will be permanently immutably logged in the audit ledger.
            </p>
          </div>

          <div className="form-group">
            <label className="form-label">Executive Override Justification *</label>
            <textarea
              rows={3}
              className="form-input font-medium"
              value={overrideForm.override_reason}
              onChange={(e) => setOverrideForm({ ...overrideForm, override_reason: e.target.value })}
              required
              placeholder="State precise business and technical reason for executive override..."
            />
          </div>

          <div className="form-group">
            <label className="form-label">Audit Notes</label>
            <input
              type="text"
              className="form-input"
              value={overrideForm.inspection_notes}
              onChange={(e) => setOverrideForm({ ...overrideForm, inspection_notes: e.target.value })}
            />
          </div>

          <div className="d-flex justify-end gap-2 mt-4 pt-3 border-t">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsOverrideOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              className="bg-purple text-white hover:bg-purple-dark"
              loading={submitting}
            >
              Approve QA Override
            </Button>
          </div>
        </form>
      </Modal>

      {/* Release to Finished Goods Modal */}
      <Modal
        isOpen={isReleaseOpen}
        onClose={() => setIsReleaseOpen(false)}
        title={`Release Finished Goods — Batch ${selectedBatch?.batch_number}`}
      >
        <form onSubmit={handleRelease}>
          <div className="p-3 bg-surface-elevated rounded border mb-3">
            <div className="text-sm">
              <strong>Product:</strong> {selectedBatch?.product_name}
            </div>
            <div className="text-sm">
              <strong>Units for Stock Inward:</strong>{' '}
              <span className="font-bold text-emerald">{selectedBatch?.actual_quantity || selectedBatch?.planned_quantity} units</span>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Finished Goods Warehouse Location</label>
            <input
              type="text"
              className="form-input"
              value={releaseForm.location}
              onChange={(e) => setReleaseForm({ ...releaseForm, location: e.target.value })}
              required
            />
          </div>

          <div className="d-flex justify-end gap-2 mt-4 pt-3 border-t">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsReleaseOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={submitting}
            >
              Release & Move to Finished Goods
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default BatchesPage;
