import React, { useState, useEffect } from 'react';
import {
  Truck,
  Plus,
  FileText,
  Building,
  Phone,
  Mail,
  CheckCircle,
  XCircle,
  Clock,
  ArrowRight,
  ShieldCheck,
  Check,
  X,
  PackageCheck,
  Calendar
} from 'lucide-react';
import { supplierService } from '../../services/supplierService';
import { inventoryService } from '../../services/inventoryService';
import { Button } from '../../components/ui/Button';
import { Table } from '../../components/ui/Table';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { formatCurrency, formatDate, formatNumber } from '../../utils/formatters';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';

export function SuppliersPage() {
  const toast = useToast();
  const { can, user } = useAuth();

  const [tab, setTab] = useState('orders'); // 'orders' | 'suppliers'
  const [suppliers, setSuppliers] = useState([]);
  const [orders, setOrders] = useState([]);
  const [rawMaterials, setRawMaterials] = useState([]);
  const [packagingMaterials, setPackagingMaterials] = useState([]);
  const [loading, setLoading] = useState(true);

  // Modals
  const [isSupplierModalOpen, setIsSupplierModalOpen] = useState(false);
  const [isPoModalOpen, setIsPoModalOpen] = useState(false);
  const [isInwardModalOpen, setIsInwardModalOpen] = useState(false);
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [selectedPo, setSelectedPo] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Inward Form State
  const [inwardForm, setInwardForm] = useState({
    received_date: new Date().toISOString().slice(0, 10),
    location: 'Main Warehouse',
    items: []
  });

  // Supplier Form
  const [supplierForm, setSupplierForm] = useState({
    name: '',
    contact_person: '',
    email: '',
    phone: '',
    address: '',
    categories_supplied: 'Raw Materials, Packaging'
  });

  // PO Form
  const [poForm, setPoForm] = useState({
    po_number: `PO-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
    supplier_id: '',
    order_date: new Date().toISOString().slice(0, 10),
    expected_delivery: new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
    notes: '',
    items: [
      { item_type: 'RAW_MATERIAL', item_id: '', quantity: 50, unit_price: 500 }
    ]
  });

  const loadData = async () => {
    setLoading(true);
    try {
      if (tab === 'suppliers') {
        const res = await supplierService.getSuppliers();
        setSuppliers(res.items || res || []);
      } else {
        const res = await supplierService.getPurchaseOrders();
        setOrders(res.items || res || []);
      }
    } catch (err) {
      console.error('Failed to load supplier data:', err);
      toast.error('Unable to fetch procurement records.');
    } finally {
      setLoading(false);
    }
  };

  const loadMaterials = async () => {
    try {
      const [rm, pm] = await Promise.all([
        inventoryService.getRawMaterials(),
        inventoryService.getPackagingMaterials()
      ]);
      setRawMaterials(rm.items || rm || []);
      setPackagingMaterials(pm.items || pm || []);
    } catch (err) {
      console.error('Failed loading materials for PO:', err);
    }
  };

  useEffect(() => {
    loadData();
    loadMaterials();
  }, [tab]);

  const handleCreateSupplier = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await supplierService.createSupplier(supplierForm);
      toast.success('Supplier added to procurement registry!');
      setIsSupplierModalOpen(false);
      loadData();
    } catch (err) {
      toast.error(err.message || 'Failed to create supplier.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreatePo = async (e) => {
    e.preventDefault();
    if (!poForm.supplier_id) {
      toast.error('Please select a vendor supplier.');
      return;
    }
    setSubmitting(true);
    try {
      await supplierService.createPurchaseOrder(poForm);
      toast.success(`Purchase order ${poForm.po_number} created and submitted for approval!`);
      setIsPoModalOpen(false);
      loadData();
    } catch (err) {
      toast.error(err.message || 'Failed to generate purchase order.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprovePo = async (poId) => {
    try {
      await supplierService.approvePurchaseOrder(poId);
      toast.success('Purchase Order APPROVED by Executive Authority.');
      loadData();
    } catch (err) {
      toast.error(err.message || 'Approval failed.');
    }
  };

  const handleMarkOrdered = async (poId) => {
    try {
      await supplierService.orderPurchaseOrder(poId);
      toast.success('Purchase Order marked as ORDERED with vendor.');
      loadData();
    } catch (err) {
      toast.error(err.message || 'Failed to update PO status to ORDERED.');
    }
  };

  const handleRejectPo = async (e) => {
    e.preventDefault();
    if (!selectedPo) return;
    if (!rejectionReason.trim()) {
      toast.error('Please provide a reason for rejecting the purchase order.');
      return;
    }
    setSubmitting(true);
    try {
      await supplierService.rejectPurchaseOrder(selectedPo.id, rejectionReason);
      toast.success(`Purchase Order #${selectedPo.po_number} REJECTED.`);
      setIsRejectModalOpen(false);
      setRejectionReason('');
      loadData();
    } catch (err) {
      toast.error(err.message || 'Rejection failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenInward = async (po) => {
    try {
      const fullPo = await supplierService.getPurchaseOrderById(po.id);
      setSelectedPo(fullPo);
      setInwardForm({
        received_date: new Date().toISOString().slice(0, 10),
        location: 'Main Warehouse',
        items: fullPo.items?.map(it => ({
          po_item_id: it.id,
          item_type: it.item_type,
          item_id: it.item_id,
          item_name: it.item_name,
          ordered_qty: it.quantity,
          received_already: it.received_quantity || 0,
          quantity: Math.max(0, parseFloat(it.quantity) - parseFloat(it.received_quantity || 0)),
          unit: it.unit || 'kg',
          lot_number: `LOT-${it.item_code || 'RM'}-${Date.now().toString().slice(-4)}`,
          expiry_date: new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10)
        })) || []
      });
      setIsInwardModalOpen(true);
    } catch (err) {
      toast.error('Failed to load purchase order details.');
    }
  };

  const handleExecuteInward = async (e) => {
    e.preventDefault();
    if (!selectedPo) return;
    setSubmitting(true);
    try {
      await supplierService.inwardPurchaseOrder(selectedPo.id, inwardForm);
      toast.success('Material lots received into warehouse! Inventory and lot expiry records updated.');
      setIsInwardModalOpen(false);
      loadData();
    } catch (err) {
      toast.error(err.message || 'Inwarding failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const addPoItem = () => {
    setPoForm(prev => ({
      ...prev,
      items: [...prev.items, { item_type: 'RAW_MATERIAL', item_id: '', quantity: 10, unit_price: 500 }]
    }));
  };

  const updatePoItem = (idx, field, val) => {
    setPoForm(prev => {
      const copy = [...prev.items];
      copy[idx] = { ...copy[idx], [field]: val };
      return { ...prev, items: copy };
    });
  };

  const removePoItem = (idx) => {
    setPoForm(prev => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== idx)
    }));
  };

  const supplierColumns = [
    {
      header: 'Company / Vendor',
      accessor: 'name',
      render: (r) => (
        <div>
          <div className="font-semibold text-sm">{r.name}</div>
          <span className="text-muted text-xs">{r.address || 'India'}</span>
        </div>
      )
    },
    {
      header: 'Contact Representative',
      accessor: 'contact_person',
      render: (r) => <span>{r.contact_person || 'Representative'}</span>
    },
    {
      header: 'Email & Phone',
      accessor: 'email',
      render: (r) => (
        <div className="text-xs">
          <div>{r.email}</div>
          <div className="text-muted">{r.phone || '—'}</div>
        </div>
      )
    },
    {
      header: 'Categories Supplied',
      accessor: 'categories_supplied',
      render: (r) => <span className="text-xs">{r.categories_supplied || 'Raw Ingredients'}</span>
    },
    {
      header: 'Status',
      accessor: 'status',
      render: (r) => <Badge variant="badge-emerald">{r.status || 'ACTIVE'}</Badge>
    }
  ];

  const orderColumns = [
    {
      header: 'PO Number',
      accessor: 'po_number',
      render: (r) => <span className="font-mono text-emerald font-bold text-xs">{r.po_number}</span>
    },
    {
      header: 'Vendor Supplier',
      accessor: 'supplier_name',
      render: (r) => <span className="font-semibold text-sm">{r.supplier_name || 'Vendor'}</span>
    },
    {
      header: 'Total Value',
      accessor: 'total_amount',
      render: (r) => <span className="font-mono font-bold">{formatCurrency(r.total_amount)}</span>
    },
    {
      header: 'Expected Delivery',
      accessor: 'expected_date',
      render: (r) => <span className="text-xs text-muted">{r.expected_date ? formatDate(r.expected_date) : 'Standard'}</span>
    },
    {
      header: 'PO Status',
      accessor: 'status',
      render: (r) => {
        const variants = {
          DRAFT: 'badge-secondary',
          PENDING_APPROVAL: 'badge-amber',
          APPROVED: 'badge-cyan',
          ORDERED: 'badge-cyan',
          PARTIALLY_RECEIVED: 'badge-amber',
          RECEIVED: 'badge-emerald',
          REJECTED: 'badge-danger',
          CANCELLED: 'badge-danger'
        };
        return <Badge variant={variants[r.status] || 'badge-secondary'}>{r.status}</Badge>;
      }
    },
    {
      header: 'Approval Details',
      accessor: 'approved_by_name',
      render: (r) => (
        <div className="text-xs">
          {r.status === 'APPROVED' && (
            <span className="text-emerald font-semibold">Approved by {r.approved_by_name || 'Founder'}</span>
          )}
          {r.status === 'REJECTED' && (
            <span className="text-danger font-semibold">Rejected: {r.rejection_reason || 'Disapproved'}</span>
          )}
          {r.status === 'PENDING_APPROVAL' && (
            <span className="text-amber">Pending Executive Sign-off</span>
          )}
        </div>
      )
    },
    {
      header: 'Workflow Actions',
      accessor: 'id',
      render: (r) => (
        <div className="d-flex gap-2 align-center">
          {/* Founder / Admin Approval Actions */}
          {r.status === 'PENDING_APPROVAL' && can('purchase_orders.approve') && (
            <Button
              variant="primary"
              size="sm"
              icon={Check}
              onClick={() => handleApprovePo(r.id)}
            >
              Approve
            </Button>
          )}

          {r.status === 'PENDING_APPROVAL' && can('purchase_orders.reject') && (
            <Button
              variant="danger"
              size="sm"
              icon={X}
              onClick={() => {
                setSelectedPo(r);
                setRejectionReason('');
                setIsRejectModalOpen(true);
              }}
            >
              Reject
            </Button>
          )}

          {/* Store Manager / Admin Mark as Ordered Action */}
          {r.status === 'APPROVED' && can('purchase_orders.edit') && (
            <Button
              variant="outline"
              size="sm"
              icon={Truck}
              onClick={() => handleMarkOrdered(r.id)}
            >
              Mark as Ordered
            </Button>
          )}

          {/* Store Manager / Admin Inwarding Actions */}
          {(r.status === 'APPROVED' || r.status === 'ORDERED' || r.status === 'PARTIALLY_RECEIVED') && can('purchase_orders.inward') && (
            <Button
              variant="primary"
              size="sm"
              icon={PackageCheck}
              onClick={() => handleOpenInward(r)}
            >
              Inward Stock
            </Button>
          )}
        </div>
      )
    }
  ];

  return (
    <div>
      {/* Header */}
      <div className="d-flex justify-between align-center flex-wrap gap-3 mb-4">
        <div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: 0 }}>
            Procurement & Purchase Orders
          </h1>
          <p className="text-secondary text-sm mt-1">
            End-to-end procurement: Purchase Order generation, Executive Founder sign-off, and warehouse inwarding.
          </p>
        </div>

        <div className="d-flex gap-2">
          {tab === 'orders' && can('purchase_orders.create') && (
            <Button
              variant="primary"
              size="sm"
              icon={Plus}
              onClick={() => setIsPoModalOpen(true)}
            >
              + Create Purchase Order
            </Button>
          )}
          {tab === 'suppliers' && can('suppliers.create') && (
            <Button
              variant="secondary"
              size="sm"
              icon={Building}
              onClick={() => setIsSupplierModalOpen(true)}
            >
              + Add Supplier
            </Button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="d-flex gap-2 mb-4">
        <Button
          variant={tab === 'orders' ? 'primary' : 'outline'}
          size="sm"
          icon={FileText}
          onClick={() => setTab('orders')}
        >
          Purchase Orders
        </Button>
        <Button
          variant={tab === 'suppliers' ? 'primary' : 'outline'}
          size="sm"
          icon={Truck}
          onClick={() => setTab('suppliers')}
        >
          Suppliers Registry
        </Button>
      </div>

      {/* Main Table */}
      <div className="card">
        <Table
          columns={tab === 'orders' ? orderColumns : supplierColumns}
          data={tab === 'orders' ? orders : suppliers}
          loading={loading}
          emptyText={`No ${tab === 'orders' ? 'purchase orders' : 'suppliers'} found.`}
        />
      </div>

      {/* Modal: Create Purchase Order */}
      <Modal
        isOpen={isPoModalOpen}
        onClose={() => setIsPoModalOpen(false)}
        title="Generate Purchase Order"
        size="lg"
      >
        <form onSubmit={handleCreatePo}>
          <div className="form-row mb-3">
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">PO Reference Code *</label>
              <input
                type="text"
                className="form-input font-mono"
                value={poForm.po_number}
                onChange={(e) => setPoForm({ ...poForm, po_number: e.target.value })}
                required
              />
            </div>

            <div className="form-group" style={{ flex: 2 }}>
              <label className="form-label">Vendor Supplier *</label>
              <select
                className="form-input"
                value={poForm.supplier_id}
                onChange={(e) => setPoForm({ ...poForm, supplier_id: e.target.value })}
                required
              >
                <option value="">Select Vendor...</option>
                {suppliers.map(s => (
                  <option key={s.id} value={s.id}>{s.name} ({s.categories_supplied || 'Supplier'})</option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-row mb-3">
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Order Date</label>
              <input
                type="date"
                className="form-input"
                value={poForm.order_date}
                onChange={(e) => setPoForm({ ...poForm, order_date: e.target.value })}
              />
            </div>

            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Expected Delivery Date</label>
              <input
                type="date"
                className="form-input"
                value={poForm.expected_delivery}
                onChange={(e) => setPoForm({ ...poForm, expected_delivery: e.target.value })}
              />
            </div>
          </div>

          {/* Line Items */}
          <div className="d-flex justify-between align-center mb-2 mt-4">
            <h4 style={{ margin: 0, fontSize: '0.9rem', fontWeight: 700 }}>
              Order Line Items
            </h4>
            <Button type="button" variant="outline" size="sm" icon={Plus} onClick={addPoItem}>
              Add Material Item
            </Button>
          </div>

          <div style={{ maxHeight: '200px', overflowY: 'auto', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-sm)', padding: '0.5rem' }}>
            {poForm.items.map((row, idx) => (
              <div key={idx} className="d-flex gap-2 align-center mb-2" style={{ background: 'var(--bg-surface)', padding: '0.4rem', borderRadius: 'var(--radius-sm)' }}>
                <select
                  className="form-input text-xs"
                  style={{ width: '130px' }}
                  value={row.item_type}
                  onChange={(e) => {
                    updatePoItem(idx, 'item_type', e.target.value);
                    updatePoItem(idx, 'item_id', '');
                  }}
                >
                  <option value="RAW_MATERIAL">Raw Material</option>
                  <option value="PACKAGING">Packaging</option>
                </select>

                <select
                  className="form-input text-xs"
                  style={{ flex: 2 }}
                  value={row.item_id}
                  onChange={(e) => updatePoItem(idx, 'item_id', e.target.value)}
                  required
                >
                  <option value="">Choose material...</option>
                  {row.item_type === 'RAW_MATERIAL'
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
                  step="0.01"
                  min="0.001"
                  className="form-input text-xs font-mono"
                  style={{ width: '90px' }}
                  placeholder="Qty"
                  value={row.quantity}
                  onWheel={(e) => e.target.blur()}
                  onChange={(e) => {
                    const v = e.target.value;
                    updatePoItem(idx, 'quantity', v === '' ? '' : Math.max(0, parseFloat(v) || 0));
                  }}
                  required
                />

                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="form-input text-xs font-mono"
                  style={{ width: '100px' }}
                  placeholder="Unit Price"
                  value={row.unit_price}
                  onWheel={(e) => e.target.blur()}
                  onChange={(e) => {
                    const v = e.target.value;
                    updatePoItem(idx, 'unit_price', v === '' ? '' : Math.max(0, parseFloat(v) || 0));
                  }}
                  required
                />

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-danger"
                  onClick={() => removePoItem(idx)}
                  disabled={poForm.items.length === 1}
                >
                  ✕
                </Button>
              </div>
            ))}
          </div>

          <div className="form-group mt-3">
            <label className="form-label">Notes & Instructions</label>
            <textarea
              className="form-input"
              rows={2}
              value={poForm.notes}
              onChange={(e) => setPoForm({ ...poForm, notes: e.target.value })}
            />
          </div>

          <div className="d-flex justify-end gap-2 mt-4 pt-3" style={{ borderTop: '1px solid var(--border-subtle)' }}>
            <Button type="button" variant="secondary" onClick={() => setIsPoModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              Submit for Executive Approval
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Inward Purchase Order Delivery */}
      <Modal
        isOpen={isInwardModalOpen}
        onClose={() => setIsInwardModalOpen(false)}
        title={`Receive & Inward Delivery: PO #${selectedPo?.po_number}`}
        size="lg"
      >
        <form onSubmit={handleExecuteInward}>
          <div className="form-row mb-3">
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Inward Date *</label>
              <input
                type="date"
                className="form-input"
                value={inwardForm.received_date}
                onChange={(e) => setInwardForm({ ...inwardForm, received_date: e.target.value })}
                required
              />
            </div>
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Receiving Warehouse Location *</label>
              <select
                className="form-input"
                value={inwardForm.location}
                onChange={(e) => setInwardForm({ ...inwardForm, location: e.target.value })}
              >
                <option value="Main Warehouse">Main Warehouse - Unit 1</option>
                <option value="Cold Storage">Cold Storage</option>
                <option value="Packaging Bay">Packaging Bay</option>
              </select>
            </div>
          </div>

          <h4 style={{ fontSize: '0.88rem', fontWeight: 700, marginBottom: '0.5rem' }}>
            Material Lots Inwarding Details (Capture Expiry Date)
          </h4>

          <div style={{ maxHeight: '280px', overflowY: 'auto' }}>
            {inwardForm.items.map((it, idx) => (
              <div
                key={idx}
                className="p-3 mb-2 rounded"
                style={{ background: 'var(--bg-surface-elevated)', border: '1px solid var(--border-subtle)' }}
              >
                <div className="d-flex justify-between align-center mb-2">
                  <div>
                    <span className="font-semibold text-sm">{it.item_name}</span>
                    <span className="text-muted text-xs d-block">
                      Ordered: {it.ordered_qty} {it.unit} | Received so far: {it.received_already} {it.unit}
                    </span>
                  </div>
                  <Badge variant="badge-cyan">{it.item_type}</Badge>
                </div>

                <div className="form-row">
                  <div className="form-group" style={{ flex: 1 }}>
                    <label className="form-label text-xs">Receiving Qty ({it.unit})</label>
                    <input
                      type="number"
                      step="0.001"
                      min="0.001"
                      className="form-input text-xs font-mono"
                      value={it.quantity}
                      onWheel={(e) => e.target.blur()}
                      onChange={(e) => {
                        const copy = [...inwardForm.items];
                        const v = e.target.value;
                        copy[idx].quantity = v === '' ? '' : Math.max(0, parseFloat(v) || 0);
                        setInwardForm({ ...inwardForm, items: copy });
                      }}
                      required
                    />
                  </div>

                  <div className="form-group" style={{ flex: 1 }}>
                    <label className="form-label text-xs">Lot Number *</label>
                    <input
                      type="text"
                      className="form-input text-xs font-mono"
                      value={it.lot_number}
                      onChange={(e) => {
                        const copy = [...inwardForm.items];
                        copy[idx].lot_number = e.target.value;
                        setInwardForm({ ...inwardForm, items: copy });
                      }}
                      required
                    />
                  </div>

                  <div className="form-group" style={{ flex: 1 }}>
                    <label className="form-label text-xs">Expiry Date (FEFO) *</label>
                    <input
                      type="date"
                      className="form-input text-xs"
                      value={it.expiry_date}
                      onChange={(e) => {
                        const copy = [...inwardForm.items];
                        copy[idx].expiry_date = e.target.value;
                        setInwardForm({ ...inwardForm, items: copy });
                      }}
                      required
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="d-flex justify-end gap-2 mt-4 pt-3" style={{ borderTop: '1px solid var(--border-subtle)' }}>
            <Button type="button" variant="secondary" onClick={() => setIsInwardModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" icon={PackageCheck} loading={submitting}>
              Inward Stock & Create Lots
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Founder Rejection Justification */}
      <Modal
        isOpen={isRejectModalOpen}
        onClose={() => setIsRejectModalOpen(false)}
        title={`Reject Purchase Order #${selectedPo?.po_number}`}
        size="sm"
      >
        <form onSubmit={handleRejectPo}>
          <div className="form-group mb-3">
            <label className="form-label">Reason for Rejection *</label>
            <textarea
              className="form-input"
              rows={3}
              placeholder="e.g. Pricing exceeds quarterly budget cap. Please renegotiate vendor discount."
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              required
            />
          </div>

          <div className="d-flex justify-end gap-2 mt-4 pt-3" style={{ borderTop: '1px solid var(--border-subtle)' }}>
            <Button type="button" variant="secondary" onClick={() => setIsRejectModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={submitting}>
              Confirm Rejection
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Add Supplier */}
      <Modal
        isOpen={isSupplierModalOpen}
        onClose={() => setIsSupplierModalOpen(false)}
        title="Add Vendor Supplier"
        size="md"
      >
        <form onSubmit={handleCreateSupplier}>
          <div className="form-group mb-3">
            <label className="form-label">Vendor Company Name *</label>
            <input
              type="text"
              className="form-input"
              value={supplierForm.name}
              onChange={(e) => setSupplierForm({ ...supplierForm, name: e.target.value })}
              required
            />
          </div>

          <div className="form-row mb-3">
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Contact Person</label>
              <input
                type="text"
                className="form-input"
                value={supplierForm.contact_person}
                onChange={(e) => setSupplierForm({ ...supplierForm, contact_person: e.target.value })}
              />
            </div>
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Email</label>
              <input
                type="email"
                className="form-input"
                value={supplierForm.email}
                onChange={(e) => setSupplierForm({ ...supplierForm, email: e.target.value })}
              />
            </div>
          </div>

          <div className="form-group mb-3">
            <label className="form-label">Phone</label>
            <input
              type="text"
              className="form-input"
              value={supplierForm.phone}
              onChange={(e) => setSupplierForm({ ...supplierForm, phone: e.target.value })}
            />
          </div>

          <div className="form-group mb-3">
            <label className="form-label">Address</label>
            <input
              type="text"
              className="form-input"
              value={supplierForm.address}
              onChange={(e) => setSupplierForm({ ...supplierForm, address: e.target.value })}
            />
          </div>

          <div className="d-flex justify-end gap-2 mt-4 pt-3" style={{ borderTop: '1px solid var(--border-subtle)' }}>
            <Button type="button" variant="secondary" onClick={() => setIsSupplierModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              Save Supplier
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default SuppliersPage;
