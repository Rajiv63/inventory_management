import React, { useState, useEffect } from 'react';
import {
  Truck,
  Plus,
  ArrowUpRight,
  Eye,
  CheckCircle,
  AlertCircle,
  Search,
  Package,
  Calendar,
  Building,
  MapPin
} from 'lucide-react';
import { dispatchService } from '../../services/dispatchService';
import { productService } from '../../services/productService';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Table } from '../../components/ui/Table';
import { Modal } from '../../components/ui/Modal';
import { formatDate, formatNumber } from '../../utils/formatters';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';

export function DispatchOrdersPage() {
  const toast = useToast();
  const { can, user } = useAuth();

  const [orders, setOrders] = useState([]);
  const [productsList, setProductsList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Modals
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isViewOpen, setIsViewOpen] = useState(false);
  const [isDispatchModalOpen, setIsDispatchModalOpen] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    dispatch_number: `DSP-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
    customer: '',
    destination: '',
    notes: '',
    items: [
      { product_id: '', quantity: 50 }
    ]
  });

  const [dispatchDetails, setDispatchDetails] = useState({
    dispatch_date: new Date().toISOString().slice(0, 10),
    location: 'Main Warehouse'
  });
  const [dispatchKey, setDispatchKey] = useState('');

  const openDispatchModal = (order) => {
    setSelectedOrder(order);
    const key = (typeof crypto !== 'undefined' && crypto.randomUUID)
      ? crypto.randomUUID()
      : `disp_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    setDispatchKey(key);
    setIsDispatchModalOpen(true);
  };

  const loadOrders = async () => {
    setLoading(true);
    try {
      const res = await dispatchService.getDispatchOrders({
        status: statusFilter !== 'all' ? statusFilter : undefined
      });
      setOrders(res.items || res || []);
    } catch (err) {
      toast.error('Failed to load dispatch orders.');
    } finally {
      setLoading(false);
    }
  };

  const loadProducts = async () => {
    try {
      const res = await productService.getProducts({ limit: 100 });
      setProductsList(res.items || res || []);
    } catch (err) {
      console.error('Failed to load products for dispatch selector:', err);
    }
  };

  useEffect(() => {
    loadOrders();
    loadProducts();
  }, [statusFilter]);

  const handleOpenView = async (order) => {
    try {
      const full = await dispatchService.getDispatchOrderById(order.id);
      setSelectedOrder(full);
      setIsViewOpen(true);
    } catch (err) {
      toast.error('Failed to load dispatch order details.');
    }
  };

  const handleCreateOrder = async (e) => {
    e.preventDefault();
    if (!formData.customer || !formData.destination) {
      toast.error('Customer and destination are required.');
      return;
    }
    setSubmitting(true);
    try {
      await dispatchService.createDispatchOrder(formData);
      toast.success(`Dispatch order ${formData.dispatch_number} created successfully!`);
      setIsCreateOpen(false);
      loadOrders();
    } catch (err) {
      toast.error(err.message || 'Failed to create dispatch order.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleExecuteDispatch = async (e) => {
    e.preventDefault();
    if (!selectedOrder) return;
    setSubmitting(true);
    try {
      await dispatchService.executeDispatch(selectedOrder.id, dispatchDetails, dispatchKey);
      toast.success(`Dispatch order #${selectedOrder.dispatch_number} dispatched! Stock deducted from inventory.`);
      setIsDispatchModalOpen(false);
      loadOrders();
    } catch (err) {
      toast.error(err.message || 'Dispatch execution failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const addItemRow = () => {
    setFormData(prev => ({
      ...prev,
      items: [...prev.items, { product_id: '', quantity: 20 }]
    }));
  };

  const updateItemRow = (idx, field, val) => {
    setFormData(prev => {
      const copy = [...prev.items];
      copy[idx] = { ...copy[idx], [field]: val };
      return { ...prev, items: copy };
    });
  };

  const removeItemRow = (idx) => {
    setFormData(prev => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== idx)
    }));
  };

  const columns = [
    {
      header: 'Dispatch No.',
      accessor: 'dispatch_number',
      render: (r) => <span className="font-mono text-emerald font-bold text-xs">{r.dispatch_number}</span>
    },
    {
      header: 'Customer / Client',
      accessor: 'customer',
      render: (r) => (
        <div>
          <div className="font-semibold text-sm">{r.customer}</div>
          <span className="text-muted text-xs d-flex align-center gap-1">
            <MapPin size={12} /> {r.destination}
          </span>
        </div>
      )
    },
    {
      header: 'Status',
      accessor: 'status',
      render: (r) => {
        const variants = {
          DRAFT: 'badge-secondary',
          READY: 'badge-cyan',
          APPROVED: 'badge-amber',
          DISPATCHED: 'badge-emerald',
          CANCELLED: 'badge-danger'
        };
        return <Badge variant={variants[r.status] || 'badge-secondary'}>{r.status}</Badge>;
      }
    },
    {
      header: 'Total Units',
      accessor: 'total_units',
      render: (r) => <span className="font-mono font-semibold">{formatNumber(r.total_units || 0)} pcs</span>
    },
    {
      header: 'Total COGS',
      accessor: 'total_cogs',
      render: (r) => {
        const cogs = parseFloat(r.total_cogs);
        if (r.status !== 'DISPATCHED' || !cogs || isNaN(cogs) || cogs <= 0) {
          return <span className="font-mono text-xs text-muted">—</span>;
        }
        return <span className="font-mono font-semibold text-xs text-purple">₹{formatNumber(cogs)}</span>;
      }
    },
    {
      header: 'Dispatch Date',
      accessor: 'dispatch_date',
      render: (r) => <span className="text-xs text-muted">{r.dispatch_date ? formatDate(r.dispatch_date) : 'Pending Delivery'}</span>
    },
    {
      header: 'Requested By',
      accessor: 'requested_by_name',
      render: (r) => <span>{r.requested_by_name || 'Store Team'}</span>
    },
    {
      header: 'Actions',
      accessor: 'id',
      render: (r) => (
        <div className="d-flex gap-2">
          <Button variant="outline" size="sm" icon={Eye} onClick={() => handleOpenView(r)}>
            Details
          </Button>
          {r.status !== 'DISPATCHED' && r.status !== 'CANCELLED' && can('dispatch.execute') && (
            <Button
              variant="primary"
              size="sm"
              icon={ArrowUpRight}
              onClick={() => openDispatchModal(r)}
            >
              Dispatch OUT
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
            Dispatches & Stock OUT Orders
          </h1>
          <p className="text-secondary text-sm mt-1">
            Track customer outbound dispatches, destination routing, batch allocations, and inventory stock-out deductions.
          </p>
        </div>

        <div className="d-flex gap-2 align-center">
          {can('dispatch.create') && (
            <Button
              variant="primary"
              size="sm"
              icon={Plus}
              onClick={() => setIsCreateOpen(true)}
            >
              + Create Dispatch Order
            </Button>
          )}
        </div>
      </div>

      {/* Filter / Search Bar */}
      <div className="card mb-4">
        <div className="d-flex gap-3 align-center flex-wrap">
          <div style={{ position: 'relative', flex: 2, minWidth: '240px' }}>
            <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              type="text"
              className="form-input"
              style={{ paddingLeft: '36px' }}
              placeholder="Search by dispatch number, customer name, or destination..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadOrders()}
            />
          </div>

          <div style={{ width: '180px' }}>
            <select
              className="form-input"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All Dispatch Statuses</option>
              <option value="READY">Ready for Dispatch</option>
              <option value="DISPATCHED">Dispatched</option>
              <option value="DRAFT">Draft</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </div>
        </div>
      </div>

      {/* Orders Table */}
      <div className="card">
        <Table
          columns={columns}
          data={orders}
          loading={loading}
          emptyText="No dispatch orders found matching criteria."
        />
      </div>

      {/* Modal: Create Dispatch Order */}
      <Modal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Create Outbound Dispatch Order"
        size="lg"
      >
        <form onSubmit={handleCreateOrder}>
          <div className="form-row mb-3">
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Dispatch Order Number *</label>
              <input
                type="text"
                className="form-input font-mono"
                value={formData.dispatch_number}
                onChange={(e) => setFormData({ ...formData, dispatch_number: e.target.value })}
                required
              />
            </div>
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Customer / Recipient *</label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. Nykaa Distribution Hub, Delhi"
                value={formData.customer}
                onChange={(e) => setFormData({ ...formData, customer: e.target.value })}
                required
              />
            </div>
          </div>

          <div className="form-group mb-3">
            <label className="form-label">Delivery Destination & Address *</label>
            <input
              type="text"
              className="form-input"
              placeholder="e.g. Warehouse Bay 4, Bhiwandi Logistics Park, Mumbai"
              value={formData.destination}
              onChange={(e) => setFormData({ ...formData, destination: e.target.value })}
              required
            />
          </div>

          {/* Line Items */}
          <div className="d-flex justify-between align-center mb-2 mt-4">
            <h4 style={{ margin: 0, fontSize: '0.9rem', fontWeight: 700 }}>
              Dispatch Items (Finished Goods)
            </h4>
            <Button type="button" variant="outline" size="sm" icon={Plus} onClick={addItemRow}>
              Add Product Line
            </Button>
          </div>

          <div style={{ maxHeight: '220px', overflowY: 'auto', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-sm)', padding: '0.5rem' }}>
            {formData.items.map((row, idx) => (
              <div key={idx} className="d-flex gap-2 align-center mb-2" style={{ background: 'var(--bg-surface)', padding: '0.5rem', borderRadius: 'var(--radius-sm)' }}>
                <select
                  className="form-input text-xs"
                  style={{ flex: 3 }}
                  value={row.product_id}
                  onChange={(e) => updateItemRow(idx, 'product_id', e.target.value)}
                  required
                >
                  <option value="">Select Finished Good...</option>
                  {productsList.map(p => (
                    <option key={p.id} value={p.id}>{p.product_name} ({p.category})</option>
                  ))}
                </select>

                <input
                  type="number"
                  step="1"
                  min="1"
                  className="form-input text-xs font-mono"
                  style={{ flex: 1 }}
                  placeholder="Units"
                  value={row.quantity}
                  onWheel={(e) => e.target.blur()}
                  onChange={(e) => {
                    const v = e.target.value;
                    updateItemRow(idx, 'quantity', v === '' ? '' : Math.max(1, parseInt(v, 10) || 1));
                  }}
                  required
                />

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-danger"
                  onClick={() => removeItemRow(idx)}
                  disabled={formData.items.length === 1}
                >
                  ✕
                </Button>
              </div>
            ))}
          </div>

          <div className="form-group mt-3">
            <label className="form-label">Order Notes / Waybill Instructions</label>
            <textarea
              className="form-input"
              rows={2}
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
            />
          </div>

          <div className="d-flex justify-end gap-2 mt-4 pt-3" style={{ borderTop: '1px solid var(--border-subtle)' }}>
            <Button type="button" variant="secondary" onClick={() => setIsCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              Generate Dispatch Order
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: View Dispatch Order Details */}
      <Modal
        isOpen={isViewOpen}
        onClose={() => setIsViewOpen(false)}
        title={selectedOrder ? `Dispatch Order #${selectedOrder.dispatch_number}` : 'Dispatch Details'}
        size="md"
      >
        {selectedOrder && (
          <div>
            <div className="mb-3 p-3 rounded" style={{ background: 'var(--bg-surface-elevated)' }}>
              <div className="d-flex justify-between align-center mb-2">
                <span className="font-bold text-sm">{selectedOrder.customer}</span>
                <Badge>{selectedOrder.status}</Badge>
              </div>
              <div className="text-xs text-muted d-flex align-center gap-1 mb-1">
                <MapPin size={12} /> {selectedOrder.destination}
              </div>
              <div className="text-xs text-secondary">
                Requested by: {selectedOrder.requested_by_name || 'Store Manager'}
              </div>
              {selectedOrder.dispatched_by_name && (
                <div className="text-xs text-emerald mt-1">
                  Dispatched by: {selectedOrder.dispatched_by_name} on {formatDate(selectedOrder.dispatch_date)}
                </div>
              )}
            </div>

            <h4 style={{ fontSize: '0.88rem', fontWeight: 700, marginBottom: '0.5rem' }}>
              Manifest Items
            </h4>
            <div style={{ maxHeight: '200px', overflowY: 'auto' }}>
              <table className="table" style={{ width: '100%', fontSize: '0.82rem' }}>
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>SKU / Batch</th>
                    <th>Quantity</th>
                    <th>FG Unit Cost</th>
                    <th>COGS Total</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedOrder.items?.map((it, idx) => (
                    <tr key={idx}>
                      <td className="font-semibold">{it.product_name}</td>
                      <td className="font-mono text-muted text-xs">{it.batch_number || it.sku || 'Standard FG'}</td>
                      <td className="font-mono font-bold text-emerald">{it.quantity} pcs</td>
                      <td className="font-mono text-xs">
                        {parseFloat(it.unit_cost) > 0 ? `₹${parseFloat(it.unit_cost).toFixed(2)}` : 'N/A'}
                      </td>
                      <td className="font-mono font-bold text-xs text-purple">
                        {parseFloat(it.cogs_total) > 0 ? `₹${formatNumber(parseFloat(it.cogs_total))}` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="d-flex justify-end gap-2 mt-4 pt-3" style={{ borderTop: '1px solid var(--border-subtle)' }}>
              <Button variant="secondary" onClick={() => setIsViewOpen(false)}>
                Close
              </Button>
              {selectedOrder.status !== 'DISPATCHED' && can('dispatch.execute') && (
                <Button
                  variant="primary"
                  icon={ArrowUpRight}
                  onClick={() => {
                    setIsViewOpen(false);
                    openDispatchModal(selectedOrder);
                  }}
                >
                  Dispatch OUT
                </Button>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Modal: Confirm Stock OUT Dispatch */}
      <Modal
        isOpen={isDispatchModalOpen}
        onClose={() => setIsDispatchModalOpen(false)}
        title="Confirm Stock OUT Dispatch"
        size="md"
      >
        <form onSubmit={handleExecuteDispatch}>
          <div className="p-3 mb-3 rounded" style={{ background: 'rgba(239, 68, 68, 0.05)', border: '1px solid rgba(239, 68, 68, 0.2)' }}>
            <div className="d-flex gap-2">
              <AlertCircle size={20} className="text-danger mt-1" />
              <div>
                <h4 style={{ margin: 0, fontSize: '0.9rem', color: '#ef4444' }}>
                  Irreversible Stock Deduction
                </h4>
                <p style={{ margin: '0.25rem 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                  Dispatching order <strong>#{selectedOrder?.dispatch_number}</strong> will automatically deduct inventory units from the warehouse ledger. The system strictly rejects dispatch if current stock would become negative.
                </p>
              </div>
            </div>
          </div>

          <div className="form-group mb-3">
            <label className="form-label">Source Warehouse Bay *</label>
            <select
              className="form-input"
              value={dispatchDetails.location}
              onChange={(e) => setDispatchDetails({ ...dispatchDetails, location: e.target.value })}
            >
              <option value="Main Warehouse">Main Warehouse - Unit 1</option>
              <option value="Finished Goods Bay C-1">Finished Goods Bay C-1</option>
              <option value="Cold Storage">Cold Storage</option>
            </select>
          </div>

          <div className="form-group mb-3">
            <label className="form-label">Dispatch Date *</label>
            <input
              type="date"
              className="form-input"
              value={dispatchDetails.dispatch_date}
              onChange={(e) => setDispatchDetails({ ...dispatchDetails, dispatch_date: e.target.value })}
              required
            />
          </div>

          <div className="d-flex justify-end gap-2 mt-4 pt-3" style={{ borderTop: '1px solid var(--border-subtle)' }}>
            <Button type="button" variant="secondary" onClick={() => setIsDispatchModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" icon={ArrowUpRight} loading={submitting} disabled={submitting}>
              Confirm & Dispatch Stock OUT
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default DispatchOrdersPage;
