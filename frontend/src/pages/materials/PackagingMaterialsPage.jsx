import React, { useState, useEffect } from 'react';
import { Package, Plus, Search, AlertTriangle, Box } from 'lucide-react';
import { inventoryService } from '../../services/inventoryService';
import { supplierService } from '../../services/supplierService';
import { Button } from '../../components/ui/Button';
import { Table } from '../../components/ui/Table';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { formatCurrency, formatNumber } from '../../utils/formatters';
import { useToast } from '../../context/ToastContext';

export function PackagingMaterialsPage() {
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    material_code: `PKG-${Math.floor(100 + Math.random() * 900)}`,
    name: '',
    type: 'BOTTLE',
    current_stock: 500,
    unit: 'pcs',
    unit_cost: 15.5,
    min_stock_alert: 100,
    supplier_id: ''
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [matRes, supRes] = await Promise.all([
        inventoryService.getPackagingMaterials({ search: search || undefined }),
        supplierService.getSuppliers().catch(() => ({ data: [] }))
      ]);
      setItems(matRes.data || matRes || []);
      setSuppliers(supRes.data || supRes || []);
    } catch (err) {
      console.error('Failed to load packaging materials:', err);
      toast.error('Unable to fetch packaging materials.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await inventoryService.createPackagingMaterial(form);
      toast.success('Packaging material registered successfully!');
      setIsModalOpen(false);
      setForm({
        material_code: `PKG-${Math.floor(100 + Math.random() * 900)}`,
        name: '',
        type: 'BOTTLE',
        current_stock: 500,
        unit: 'pcs',
        unit_cost: 15.5,
        min_stock_alert: 100,
        supplier_id: ''
      });
      loadData();
    } catch (err) {
      toast.error(err.message || 'Failed to register packaging material.');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredItems = items.filter((item) => {
    const matchesSearch = !search ||
      item.name?.toLowerCase().includes(search.toLowerCase()) ||
      item.material_code?.toLowerCase().includes(search.toLowerCase());
    const matchesType = !typeFilter || item.type === typeFilter;
    return matchesSearch && matchesType;
  });

  const totalStock = filteredItems.reduce((acc, curr) => acc + Number(curr.current_stock || 0), 0);
  const totalValuation = filteredItems.reduce((acc, curr) => acc + (Number(curr.current_stock || 0) * Number(curr.unit_cost || 0)), 0);
  const lowStockCount = filteredItems.filter((item) => Number(item.current_stock || 0) <= Number(item.min_stock_alert || 0)).length;

  const columns = [
    {
      header: 'Code',
      accessor: 'material_code',
      render: (r) => <span className="font-mono text-emerald font-bold text-xs">{r.material_code}</span>
    },
    {
      header: 'Packaging Item',
      accessor: 'name',
      render: (r) => (
        <div>
          <div className="font-semibold text-sm">{r.name}</div>
          <span className="text-muted text-xs capitalize">{r.type?.toLowerCase() || 'packaging'}</span>
        </div>
      )
    },
    {
      header: 'Type',
      accessor: 'type',
      render: (r) => (
        <span className="badge badge-neutral text-xs">
          {r.type}
        </span>
      )
    },
    {
      header: 'Current Stock',
      accessor: 'current_stock',
      render: (r) => {
        const isLow = Number(r.current_stock) <= Number(r.min_stock_alert);
        return (
          <div className="d-flex align-center gap-1">
            <span className={`font-mono font-bold ${isLow ? 'text-rose' : 'text-emerald'}`}>
              {formatNumber(r.current_stock)} {r.unit}
            </span>
            {isLow && <AlertTriangle size={14} className="text-amber" title="Below reorder threshold" />}
          </div>
        );
      }
    },
    {
      header: 'Unit Cost',
      accessor: 'unit_cost',
      render: (r) => <span className="font-mono font-semibold">{formatCurrency(r.unit_cost)}</span>
    },
    {
      header: 'Reorder Level',
      accessor: 'min_stock_alert',
      render: (r) => <span className="font-mono text-xs text-amber">{formatNumber(r.min_stock_alert)} {r.unit}</span>
    },
    {
      header: 'Supplier',
      accessor: 'supplier_name',
      render: (r) => <span className="text-sm">{r.supplier_name || 'Verified Supplier'}</span>
    },
    {
      header: 'Status',
      render: (r) => {
        const stock = Number(r.current_stock);
        const min = Number(r.min_stock_alert);
        if (stock <= 0) return <Badge variant="danger">Out of Stock</Badge>;
        if (stock <= min) return <Badge variant="warning">Low Stock</Badge>;
        return <Badge variant="success">Optimal</Badge>;
      }
    }
  ];

  return (
    <div>
      {/* Top Header */}
      <div className="d-flex justify-between align-center flex-wrap gap-3 mb-4">
        <div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: 0 }}>
            Packaging Materials Inventory
          </h1>
          <p className="text-secondary text-sm mt-1">
            Manage containers, jars, amber bottles, cosmetic pumps, droppers, and compliance labels.
          </p>
        </div>
        <Button variant="primary" size="sm" icon={Plus} onClick={() => setIsModalOpen(true)}>
          Add Packaging Material
        </Button>
      </div>

      {/* Summary Stat Cards */}
      <div className="kpi-grid mb-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
        <div className="card p-4 d-flex align-center gap-3">
          <div
            style={{
              width: '46px',
              height: '46px',
              borderRadius: 'var(--radius-md)',
              background: 'rgba(16, 185, 129, 0.12)',
              color: 'var(--accent-emerald)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <Box size={22} />
          </div>
          <div>
            <div className="text-xs text-muted font-semibold">Total Packaging SKUs</div>
            <div className="text-2xl font-bold font-mono">{filteredItems.length}</div>
            <div className="text-xs text-muted">Active configurations</div>
          </div>
        </div>

        <div className="card p-4 d-flex align-center gap-3">
          <div
            style={{
              width: '46px',
              height: '46px',
              borderRadius: 'var(--radius-md)',
              background: 'rgba(6, 182, 212, 0.12)',
              color: 'var(--accent-cyan)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <Package size={22} />
          </div>
          <div>
            <div className="text-xs text-muted font-semibold">Units in Stock</div>
            <div className="text-2xl font-bold font-mono text-emerald">{formatNumber(totalStock)}</div>
            <div className="text-xs text-muted">Value: {formatCurrency(totalValuation)}</div>
          </div>
        </div>

        <div className="card p-4 d-flex align-center gap-3">
          <div
            style={{
              width: '46px',
              height: '46px',
              borderRadius: 'var(--radius-md)',
              background: 'rgba(245, 158, 11, 0.12)',
              color: 'var(--accent-amber)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <AlertTriangle size={22} />
          </div>
          <div>
            <div className="text-xs text-muted font-semibold">Reorder Alerts</div>
            <div className="text-2xl font-bold font-mono text-amber">{lowStockCount}</div>
            <div className="text-xs text-muted">Below min threshold</div>
          </div>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="card mb-4">
        <div className="d-flex gap-3 align-center flex-wrap">
          <div style={{ position: 'relative', flex: 2, minWidth: '240px' }}>
            <Search
              size={16}
              style={{
                position: 'absolute',
                left: '12px',
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)'
              }}
            />
            <input
              type="text"
              className="form-input"
              style={{ paddingLeft: '36px' }}
              placeholder="Search by material code, description, type..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div style={{ flex: 1, minWidth: '180px' }}>
            <select
              className="form-select"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
            >
              <option value="">All Packaging Types</option>
              <option value="BOTTLE">Bottles</option>
              <option value="JAR">Jars</option>
              <option value="LABEL">Labels</option>
              <option value="CAP">Caps / Closures</option>
              <option value="PUMP">Dispenser Pumps</option>
              <option value="DROPPER">Droppers</option>
              <option value="BOX">Cartons / Boxes</option>
              <option value="TUBE">Tubes</option>
            </select>
          </div>
        </div>
      </div>

      {/* Materials Table */}
      <div className="card">
        <Table
          columns={columns}
          data={filteredItems}
          loading={loading}
          emptyText="No packaging materials found matching the search criteria."
        />
      </div>

      {/* Add Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Register New Packaging Material"
      >
        <form onSubmit={handleCreate} className="d-flex flex-column gap-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="form-group">
              <label className="form-label">Material Code *</label>
              <input
                type="text"
                className="form-input font-mono"
                required
                value={form.material_code}
                onChange={(e) => setForm({ ...form, material_code: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Type / Category *</label>
              <select
                className="form-select"
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value })}
              >
                <option value="BOTTLE">Bottle</option>
                <option value="JAR">Jar</option>
                <option value="LABEL">Label</option>
                <option value="CAP">Cap / Closure</option>
                <option value="PUMP">Pump Dispenser</option>
                <option value="DROPPER">Dropper</option>
                <option value="BOX">Outer Carton / Box</option>
                <option value="TUBE">Tube</option>
              </select>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Material Name *</label>
            <input
              type="text"
              className="form-input"
              required
              placeholder="e.g. 50ml Amber Glass Jar with Gold Lid"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="form-group">
              <label className="form-label">Initial Units</label>
              <input
                type="number"
                className="form-input font-mono"
                min="0"
                value={form.current_stock}
                onWheel={(e) => e.target.blur()}
                onChange={(e) => setForm({ ...form, current_stock: Math.max(0, parseFloat(e.target.value) || 0) })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Unit</label>
              <input
                type="text"
                className="form-input font-mono"
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Unit Cost (₹)</label>
              <input
                type="number"
                className="form-input font-mono"
                step="0.01"
                min="0"
                value={form.unit_cost}
                onWheel={(e) => e.target.blur()}
                onChange={(e) => setForm({ ...form, unit_cost: Math.max(0, parseFloat(e.target.value) || 0) })}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="form-group">
              <label className="form-label">Reorder Level Alert</label>
              <input
                type="number"
                className="form-input font-mono"
                min="0"
                value={form.min_stock_alert}
                onWheel={(e) => e.target.blur()}
                onChange={(e) => setForm({ ...form, min_stock_alert: Math.max(0, parseFloat(e.target.value) || 0) })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Supplier (Optional)</label>
              <select
                className="form-select"
                value={form.supplier_id}
                onChange={(e) => setForm({ ...form, supplier_id: e.target.value })}
              >
                <option value="">Select Supplier</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.supplier_code || 'SUP'})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="d-flex justify-end gap-2 mt-4 pt-3 border-t">
            <Button variant="outline" type="button" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" loading={submitting}>
              Register Material
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default PackagingMaterialsPage;
