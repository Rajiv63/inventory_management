import React, { useState, useEffect } from 'react';
import {
  FlaskConical,
  Plus,
  GitBranch,
  FileText,
  Eye,
  CheckCircle,
  Clock,
  Layers,
  Search,
  Trash2,
  Copy
} from 'lucide-react';
import { formulationService } from '../../services/formulationService';
import { productService } from '../../services/productService';
import { inventoryService } from '../../services/inventoryService';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Table } from '../../components/ui/Table';
import { Modal } from '../../components/ui/Modal';
import { formatDate, formatNumber } from '../../utils/formatters';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';

export function FormulationsPage() {
  const toast = useToast();
  const { can, user } = useAuth();

  const [formulations, setFormulations] = useState([]);
  const [productsList, setProductsList] = useState([]);
  const [rawMaterials, setRawMaterials] = useState([]);
  const [packagingMaterials, setPackagingMaterials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Modals
  const [isViewOpen, setIsViewOpen] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isVersionOpen, setIsVersionOpen] = useState(false);
  const [selectedFormulation, setSelectedFormulation] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Formulation Form
  const [formData, setFormData] = useState({
    product_id: '',
    formulation_code: `FORM-${Date.now().toString().slice(-4)}`,
    batch_size: 100,
    unit: 'kg',
    instructions: '',
    items: [
      { material_type: 'RAW_MATERIAL', material_id: '', quantity: 10, unit: 'kg', tolerance_percent: 1.0, notes: '' }
    ]
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await formulationService.getFormulations({ search: search || undefined });
      setFormulations(res.items || res || []);
    } catch (err) {
      console.error('Failed to load formulations:', err);
      toast.error('Unable to fetch formulations catalog.');
    } finally {
      setLoading(false);
    }
  };

  const loadDependencies = async () => {
    try {
      const [prodRes, rmRes, pkgRes] = await Promise.all([
        productService.getProducts({ limit: 100 }).catch(err => {
          console.warn('Could not fetch products for formulation dependencies:', err?.message);
          return { items: [] };
        }),
        inventoryService.getRawMaterials().catch(err => {
          console.warn('Could not fetch raw materials for formulation dependencies:', err?.message);
          return { items: [] };
        }),
        inventoryService.getPackagingMaterials().catch(err => {
          console.warn('Could not fetch packaging materials for formulation dependencies:', err?.message);
          return { items: [] };
        })
      ]);
      setProductsList(prodRes?.items || (Array.isArray(prodRes) ? prodRes : []));
      setRawMaterials(rmRes?.items || (Array.isArray(rmRes) ? rmRes : []));
      setPackagingMaterials(pkgRes?.items || (Array.isArray(pkgRes) ? pkgRes : []));
    } catch (err) {
      console.error('Failed to load formulation dependencies:', err);
    }
  };

  useEffect(() => {
    loadData();
    loadDependencies();
  }, [search]);

  const handleOpenView = async (formulation) => {
    try {
      const full = await formulationService.getFormulationById(formulation.id);
      setSelectedFormulation(full);
      setIsViewOpen(true);
    } catch (err) {
      toast.error('Failed to load formulation details.');
    }
  };

  const handleOpenVersion = async (formulation) => {
    try {
      const full = await formulationService.getFormulationById(formulation.id);
      setSelectedFormulation(full);
      setFormData({
        product_id: full.product_id,
        formulation_code: `${full.formulation_code.split('-v')[0]}-v${full.version + 1}`,
        batch_size: full.batch_size,
        unit: full.unit,
        instructions: full.instructions || '',
        items: full.items && full.items.length > 0 ? full.items.map(it => ({
          material_type: it.material_type,
          material_id: it.material_id,
          quantity: it.quantity,
          unit: it.unit,
          tolerance_percent: it.tolerance_percent,
          notes: it.notes || ''
        })) : [
          { material_type: 'RAW_MATERIAL', material_id: '', quantity: 10, unit: 'kg', tolerance_percent: 1.0, notes: '' }
        ]
      });
      setIsVersionOpen(true);
    } catch (err) {
      toast.error('Failed to load formulation for versioning.');
    }
  };

  const addItemRow = () => {
    setFormData(prev => ({
      ...prev,
      items: [
        ...prev.items,
        { material_type: 'RAW_MATERIAL', material_id: '', quantity: 5, unit: 'kg', tolerance_percent: 1.0, notes: '' }
      ]
    }));
  };

  const removeItemRow = (index) => {
    setFormData(prev => ({
      ...prev,
      items: prev.items.filter((_, idx) => idx !== index)
    }));
  };

  const updateItemRow = (index, field, value) => {
    setFormData(prev => {
      const copy = [...prev.items];
      copy[index] = { ...copy[index], [field]: value };
      return { ...prev, items: copy };
    });
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!formData.product_id) {
      toast.error('Please select a target product for the formulation.');
      return;
    }
    setSubmitting(true);
    try {
      await formulationService.createFormulation(formData);
      toast.success('New Formulation Master and BOM created successfully!');
      setIsCreateOpen(false);
      loadData();
    } catch (err) {
      toast.error(err.message || 'Failed to create formulation.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveVersion = async (e) => {
    e.preventDefault();
    if (!selectedFormulation) return;
    setSubmitting(true);
    try {
      await formulationService.updateFormulation(selectedFormulation.id, {
        ...formData,
        create_new_version: true
      });
      toast.success(`New formulation version v${selectedFormulation.version + 1} generated! Historical version preserved.`);
      setIsVersionOpen(false);
      loadData();
    } catch (err) {
      toast.error(err.message || 'Failed to generate new version.');
    } finally {
      setSubmitting(false);
    }
  };

  const columns = [
    {
      header: 'Formula Code',
      accessor: 'formulation_code',
      render: (r) => (
        <div className="d-flex align-center gap-2">
          <FlaskConical size={16} className="text-emerald" />
          <span className="font-mono text-emerald font-bold text-xs">{r.formulation_code}</span>
        </div>
      )
    },
    {
      header: 'Target Product',
      accessor: 'product_name',
      render: (r) => (
        <div>
          <div className="font-semibold text-sm">{r.product_name}</div>
          <span className="text-muted text-xs">{r.product_category || 'Skincare'}</span>
        </div>
      )
    },
    {
      header: 'Version',
      accessor: 'version',
      render: (r) => (
        <span className="badge badge-cyan font-mono" style={{ fontSize: '0.75rem' }}>
          v{r.version}
        </span>
      )
    },
    {
      header: 'Standard Batch Size',
      accessor: 'batch_size',
      render: (r) => <span className="font-mono font-semibold">{formatNumber(r.batch_size)} {r.unit}</span>
    },
    {
      header: 'BOM Items',
      accessor: 'item_count',
      render: (r) => <span>{r.item_count || 0} materials</span>
    },
    {
      header: 'Status',
      accessor: 'status',
      render: (r) => (
        <Badge variant={r.status === 'ACTIVE' ? 'badge-emerald' : 'badge-amber'}>
          {r.status}
        </Badge>
      )
    },
    {
      header: 'Created By / Date',
      accessor: 'created_at',
      render: (r) => (
        <div className="text-xs">
          <div>{r.creator_name || 'System Chemist'}</div>
          <span className="text-muted">{formatDate(r.created_at)}</span>
        </div>
      )
    },
    {
      header: 'Actions',
      accessor: 'id',
      render: (r) => (
        <div className="d-flex gap-2">
          <Button variant="outline" size="sm" icon={Eye} onClick={() => handleOpenView(r)}>
            View BOM
          </Button>
          {can('formulations.edit') && (
            <Button variant="secondary" size="sm" icon={GitBranch} onClick={() => handleOpenVersion(r)}>
              New Version
            </Button>
          )}
        </div>
      )
    }
  ];

  return (
    <div>
      {/* Page Header */}
      <div className="d-flex justify-between align-center flex-wrap gap-3 mb-4">
        <div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: 0 }}>
            Catalog & Formulations (BOM)
          </h1>
          <p className="text-secondary text-sm mt-1">
            Master recipes, multi-phase BOM composition, ingredient tolerances, and revision history.
          </p>
        </div>

        <div className="d-flex gap-2 align-center">
          {can('formulations.create') && (
            <Button
              variant="primary"
              size="sm"
              icon={Plus}
              onClick={() => {
                setFormData({
                  product_id: '',
                  formulation_code: `FORM-${Date.now().toString().slice(-4)}`,
                  batch_size: 100,
                  unit: 'kg',
                  instructions: '',
                  items: [
                    { material_type: 'RAW_MATERIAL', material_id: '', quantity: 10, unit: 'kg', tolerance_percent: 1.0, notes: '' }
                  ]
                });
                setIsCreateOpen(true);
              }}
            >
              + Create Formulation
            </Button>
          )}
        </div>
      </div>

      {/* Filter / Search Bar */}
      <div className="card mb-4">
        <div className="d-flex gap-3 align-center">
          <div style={{ position: 'relative', flex: 1 }}>
            <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              type="text"
              className="form-input"
              style={{ paddingLeft: '36px' }}
              placeholder="Filter by product name, formulation code, or version..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Formulations Master Table */}
      <div className="card">
        <Table
          columns={columns}
          data={formulations}
          loading={loading}
          emptyText="No formulation records found matching criteria."
        />
      </div>

      {/* Modal: View Formulation & BOM */}
      <Modal
        isOpen={isViewOpen}
        onClose={() => setIsViewOpen(false)}
        title={selectedFormulation ? `${selectedFormulation.product_name} (v${selectedFormulation.version})` : 'Formulation BOM'}
        size="lg"
      >
        {selectedFormulation && (
          <div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: '1rem',
                marginBottom: '1.5rem',
                background: 'var(--bg-surface-elevated)',
                padding: '1rem',
                borderRadius: 'var(--radius-md)'
              }}
            >
              <div>
                <span className="text-muted text-xs">Formulation Code</span>
                <div className="font-mono font-bold text-emerald">{selectedFormulation.formulation_code}</div>
              </div>
              <div>
                <span className="text-muted text-xs">Batch Scaling Base</span>
                <div className="font-semibold">{selectedFormulation.batch_size} {selectedFormulation.unit}</div>
              </div>
              <div>
                <span className="text-muted text-xs">Lifecycle Status</span>
                <div><Badge>{selectedFormulation.status}</Badge></div>
              </div>
              <div>
                <span className="text-muted text-xs">Formulator</span>
                <div>{selectedFormulation.creator_name || 'Araiya Chemist'}</div>
              </div>
            </div>

            {selectedFormulation.instructions && (
              <div className="mb-4">
                <span className="text-muted text-xs font-semibold uppercase">Mixing & Compounding Instructions</span>
                <p className="text-sm mt-1 p-2 rounded" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
                  {selectedFormulation.instructions}
                </p>
              </div>
            )}

            <h3 style={{ fontSize: '0.95rem', fontWeight: 700, marginBottom: '0.5rem' }}>
              Bill of Materials (BOM Breakdown)
            </h3>
            <div style={{ overflowX: 'auto' }}>
              <table className="table" style={{ width: '100%', fontSize: '0.85rem' }}>
                <thead>
                  <tr>
                    <th>Seq</th>
                    <th>Type</th>
                    <th>Material Name & Code</th>
                    <th>Required Qty</th>
                    <th>Tolerance %</th>
                    <th>Warehouse Stock</th>
                    <th>Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedFormulation.items?.map((it, idx) => (
                    <tr key={idx}>
                      <td className="font-mono text-muted">{it.sequence}</td>
                      <td>
                        <Badge variant={it.material_type === 'RAW_MATERIAL' ? 'badge-emerald' : 'badge-cyan'}>
                          {it.material_type === 'RAW_MATERIAL' ? 'Raw Material' : 'Packaging'}
                        </Badge>
                      </td>
                      <td>
                        <div className="font-semibold">{it.material_name || `ID ${it.material_id}`}</div>
                        <span className="font-mono text-muted text-xs">{it.material_code || ''}</span>
                      </td>
                      <td className="font-mono font-bold">
                        {it.quantity} {it.unit}
                      </td>
                      <td className="font-mono text-xs">
                        ±{it.tolerance_percent}%
                      </td>
                      <td className="font-mono">
                        {it.current_stock !== undefined ? `${it.current_stock} ${it.unit}` : '—'}
                      </td>
                      <td className="text-muted text-xs">{it.notes || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="d-flex justify-end gap-2 mt-4 pt-3" style={{ borderTop: '1px solid var(--border-subtle)' }}>
              <Button variant="secondary" onClick={() => setIsViewOpen(false)}>
                Close Viewer
              </Button>
              {can('formulations.edit') && (
                <Button
                  variant="primary"
                  icon={GitBranch}
                  onClick={() => {
                    setIsViewOpen(false);
                    handleOpenVersion(selectedFormulation);
                  }}
                >
                  Create New Revision (v{selectedFormulation.version + 1})
                </Button>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Modal: Create Formulation / New Revision */}
      <Modal
        isOpen={isCreateOpen || isVersionOpen}
        onClose={() => { setIsCreateOpen(false); setIsVersionOpen(false); }}
        title={isVersionOpen ? `Create New Version for ${selectedFormulation?.product_name}` : 'New Master Formulation & BOM'}
        size="lg"
      >
        <form onSubmit={isVersionOpen ? handleSaveVersion : handleCreate}>
          <div className="form-row mb-3">
            <div className="form-group" style={{ flex: 2 }}>
              <label className="form-label">Target Finished Product *</label>
              <select
                className="form-input"
                value={formData.product_id}
                onChange={(e) => setFormData({ ...formData, product_id: e.target.value })}
                disabled={isVersionOpen}
                required
              >
                <option value="">Select Finished Good Product...</option>
                {productsList.map(p => (
                  <option key={p.id} value={p.id}>{p.product_name} ({p.category})</option>
                ))}
              </select>
            </div>

            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Formulation Code *</label>
              <input
                type="text"
                className="form-input font-mono"
                value={formData.formulation_code}
                onChange={(e) => setFormData({ ...formData, formulation_code: e.target.value })}
                required
              />
            </div>
          </div>

          <div className="form-row mb-3">
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Base Batch Size *</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                className="form-input font-mono"
                value={formData.batch_size}
                onWheel={(e) => e.target.blur()}
                onChange={(e) => {
                  const v = e.target.value;
                  setFormData({ ...formData, batch_size: v === '' ? '' : Math.max(0, parseFloat(v) || 0) });
                }}
                required
              />
            </div>

            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Base Unit</label>
              <select
                className="form-input"
                value={formData.unit}
                onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
              >
                <option value="kg">kg (Kilograms)</option>
                <option value="liters">liters</option>
                <option value="pcs">pcs (Pieces)</option>
              </select>
            </div>
          </div>

          <div className="form-group mb-3">
            <label className="form-label">Compounding & Homogenization Instructions</label>
            <textarea
              className="form-input"
              rows={2}
              placeholder="e.g. Blend oil phase at 70C, slowly add aqueous phase with high shear..."
              value={formData.instructions}
              onChange={(e) => setFormData({ ...formData, instructions: e.target.value })}
            />
          </div>

          {/* BOM Item Editor */}
          <div className="d-flex justify-between align-center mb-2 mt-4">
            <h4 style={{ margin: 0, fontSize: '0.9rem', fontWeight: 700 }}>
              Bill of Materials (Ingredients & Packaging List)
            </h4>
            <Button type="button" variant="outline" size="sm" icon={Plus} onClick={addItemRow}>
              Add Line Item
            </Button>
          </div>

          <div style={{ maxHeight: '280px', overflowY: 'auto', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-sm)', padding: '0.5rem' }}>
            {formData.items.map((row, idx) => (
              <div key={idx} className="d-flex gap-2 align-center mb-2 flex-wrap" style={{ background: 'var(--bg-surface)', padding: '0.5rem', borderRadius: 'var(--radius-sm)' }}>
                <select
                  className="form-input text-xs"
                  style={{ width: '130px' }}
                  value={row.material_type}
                  onChange={(e) => {
                    updateItemRow(idx, 'material_type', e.target.value);
                    updateItemRow(idx, 'material_id', '');
                  }}
                >
                  <option value="RAW_MATERIAL">Raw Material</option>
                  <option value="PACKAGING">Packaging</option>
                </select>

                <select
                  className="form-input text-xs"
                  style={{ flex: 2, minWidth: '160px' }}
                  value={row.material_id}
                  onChange={(e) => updateItemRow(idx, 'material_id', e.target.value)}
                  required
                >
                  <option value="">Choose material...</option>
                  {row.material_type === 'RAW_MATERIAL'
                    ? rawMaterials.map(rm => (
                        <option key={rm.id} value={rm.id}>{rm.material_code} - {rm.name}</option>
                      ))
                    : packagingMaterials.map(pm => (
                        <option key={pm.id} value={pm.id}>{pm.material_code} - {pm.name}</option>
                      ))
                  }
                </select>

                <input
                  type="number"
                  step="0.001"
                  min="0.001"
                  className="form-input text-xs font-mono"
                  style={{ width: '90px' }}
                  placeholder="Quantity"
                  value={row.quantity}
                  onWheel={(e) => e.target.blur()}
                  onChange={(e) => {
                    const v = e.target.value;
                    updateItemRow(idx, 'quantity', v === '' ? '' : Math.max(0, parseFloat(v) || 0));
                  }}
                  required
                />

                <input
                  type="text"
                  className="form-input text-xs font-mono"
                  style={{ width: '60px' }}
                  value={row.unit}
                  onChange={(e) => updateItemRow(idx, 'unit', e.target.value)}
                />

                <input
                  type="number"
                  step="0.1"
                  min="0"
                  className="form-input text-xs font-mono"
                  style={{ width: '70px' }}
                  placeholder="±Tol %"
                  value={row.tolerance_percent}
                  onWheel={(e) => e.target.blur()}
                  onChange={(e) => {
                    const v = e.target.value;
                    updateItemRow(idx, 'tolerance_percent', v === '' ? '' : Math.max(0, parseFloat(v) || 0));
                  }}
                />

                <button
                  type="button"
                  className="btn-ghost btn-icon text-danger"
                  style={{ width: '28px', height: '28px' }}
                  onClick={() => removeItemRow(idx)}
                  disabled={formData.items.length === 1}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>

          <div className="d-flex justify-end gap-2 mt-4 pt-3" style={{ borderTop: '1px solid var(--border-subtle)' }}>
            <Button
              type="button"
              variant="secondary"
              onClick={() => { setIsCreateOpen(false); setIsVersionOpen(false); }}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              {isVersionOpen ? `Commit Revision v${selectedFormulation?.version + 1}` : 'Save Master Formulation'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default FormulationsPage;
