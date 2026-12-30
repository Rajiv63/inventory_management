import React, { useState, useEffect } from 'react';
import { Boxes, Plus, RefreshCw, Search } from 'lucide-react';
import { inventoryService } from '../../services/inventoryService';
import { Button } from '../../components/ui/Button';
import { Table } from '../../components/ui/Table';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { formatCurrency, formatNumber } from '../../utils/formatters';
import { useToast } from '../../context/ToastContext';

export function RawMaterialsPage() {
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    material_code: `RM-${Math.floor(100 + Math.random() * 900)}`,
    name: '',
    category: 'Botanical Extracts',
    current_stock: 50,
    unit: 'kg',
    unit_cost: 650,
    min_stock_alert: 15
  });

  const loadMaterials = async () => {
    setLoading(true);
    try {
      const res = await inventoryService.getRawMaterials({ search: search || undefined });
      setItems(res.items || res || []);
    } catch (err) {
      console.error('Failed to load raw materials:', err);
      toast.error('Unable to fetch raw materials.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMaterials();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await inventoryService.createRawMaterial(form);
      toast.success('Raw material added to catalog!');
      setIsModalOpen(false);
      loadMaterials();
    } catch (err) {
      toast.error(err.message || 'Failed to add raw material.');
    } finally {
      setSubmitting(false);
    }
  };

  const columns = [
    {
      header: 'Code',
      accessor: 'material_code',
      render: (r) => <span className="font-mono text-emerald font-bold text-xs">{r.material_code}</span>
    },
    {
      header: 'Material Name',
      accessor: 'name',
      render: (r) => (
        <div>
          <div className="font-semibold text-sm">{r.name}</div>
          <span className="text-muted text-xs">{r.category}</span>
        </div>
      )
    },
    {
      header: 'Current Stock',
      accessor: 'current_stock',
      render: (r) => (
        <span className="font-mono font-bold text-emerald">
          {formatNumber(r.current_stock)} {r.unit}
        </span>
      )
    },
    {
      header: 'Unit Cost',
      accessor: 'unit_cost',
      render: (r) => <span className="font-mono font-semibold">{formatCurrency(r.unit_cost)}</span>
    },
    {
      header: 'Min Stock Alert',
      accessor: 'min_stock_alert',
      render: (r) => <span className="font-mono text-xs text-amber">{formatNumber(r.min_stock_alert)} {r.unit}</span>
    },
    {
      header: 'Supplier',
      accessor: 'supplier_name',
      render: (r) => <span>{r.supplier_name || 'Verified Supplier'}</span>
    }
  ];

  return (
    <div>
      <div className="d-flex justify-between align-center flex-wrap gap-3 mb-4">
        <div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: 0 }}>
            Raw Materials Catalog
          </h1>
          <p className="text-secondary text-sm mt-1">
            Active botanical extracts, carrier oils, hydrosols, and therapeutic peptides.
          </p>
        </div>

        <Button variant="primary" size="sm" icon={Plus} onClick={() => setIsModalOpen(true)}>
          Add Raw Material
        </Button>
      </div>

      <div className="card">
        <Table
          columns={columns}
          data={items}
          loading={loading}
          emptyMessage="No raw materials registered in catalog."
        />
      </div>

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Add Raw Material to Catalog"
      >
        <form onSubmit={handleCreate}>
          <div className="grid grid-cols-2 gap-3">
            <div className="form-group">
              <label className="form-label">Material Code *</label>
              <input
                type="text"
                className="form-input font-mono"
                value={form.material_code}
                onChange={(e) => setForm({ ...form, material_code: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Material Name *</label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. Saffron Stigma Extract"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="form-group">
              <label className="form-label">Category</label>
              <input
                type="text"
                className="form-input"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Unit of Measure</label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. kg / L"
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="form-group">
              <label className="form-label">Unit Cost (₹)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                className="form-input"
                value={form.unit_cost}
                onWheel={(e) => e.target.blur()}
                onChange={(e) => {
                  const v = e.target.value;
                  setForm({ ...form, unit_cost: v === '' ? '' : Math.max(0, parseFloat(v) || 0) });
                }}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Safety Stock Threshold</label>
              <input
                type="number"
                step="0.01"
                min="0"
                className="form-input"
                value={form.min_stock_alert}
                onWheel={(e) => e.target.blur()}
                onChange={(e) => {
                  const v = e.target.value;
                  setForm({ ...form, min_stock_alert: v === '' ? '' : Math.max(0, parseFloat(v) || 0) });
                }}
              />
            </div>
          </div>

          <div className="d-flex justify-end gap-2 mt-4 pt-3 border-t">
            <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              Save Material
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
