import React, { useState, useEffect } from 'react';
import {
  Boxes,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  Undo2,
  Trash2,
  Scale,
  Search,
  Plus
} from 'lucide-react';
import { inventoryService } from '../../services/inventoryService';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Table } from '../../components/ui/Table';
import { Modal } from '../../components/ui/Modal';
import { formatNumber, formatCurrency, formatDate } from '../../utils/formatters';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';

export function CurrentStockPage({ defaultModal = null }) {
  const toast = useToast();
  const { can } = useAuth();

  const [stockItems, setStockItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [itemType, setItemType] = useState('all');

  // Modals
  const [activeModal, setActiveModal] = useState(defaultModal); // 'in' | 'out' | 'transfer' | 'return' | 'wastage' | 'reconcile'
  const [submitting, setSubmitting] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const [modalKey, setModalKey] = useState(() => (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `idemp-${Date.now()}-${Math.random()}`));

  const openModal = (type, prefill = null) => {
    setModalKey(typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `idemp-${Date.now()}-${Math.random()}`);
    if (prefill) {
      setSelectedItem(prefill);
      setFormData({
        item_type: prefill.item_type || 'RAW_MATERIAL',
        item_id: prefill.item_id || '',
        quantity: '',
        unit_cost: prefill.unit_cost || '',
        lot_number: '',
        expiry_date: '',
        location: prefill.location || 'Main Warehouse',
        storage_location: prefill.location || 'Main Warehouse',
        from_location: prefill.location || 'Main Warehouse',
        to_location: 'Main Warehouse - Active Aisle',
        reason: type === 'out' ? 'Stock dispatch' : 'Restock delivery',
        disposal_method: 'Standard Scrap',
        notes: ''
      });
    } else {
      setSelectedItem(null);
      setFormData({
        item_type: 'RAW_MATERIAL',
        item_id: '',
        quantity: '',
        unit_cost: '',
        lot_number: '',
        expiry_date: '',
        location: '',
        storage_location: '',
        from_location: '',
        to_location: 'Main Warehouse - Active Aisle',
        reason: 'Stock operation',
        disposal_method: 'Standard Scrap',
        notes: ''
      });
    }
    setActiveModal(type);
  };

  useEffect(() => {
    if (defaultModal) {
      openModal(defaultModal);
    }
  }, [defaultModal]);

  // Form State
  const [formData, setFormData] = useState({
    item_type: 'RAW_MATERIAL',
    item_id: '',
    quantity: '',
    unit_cost: '',
    lot_number: '',
    expiry_date: '',
    location: '',
    storage_location: '',
    from_location: '',
    to_location: 'Main Warehouse - Active Aisle',
    reason: 'Stock operation',
    disposal_method: 'Standard Scrap',
    notes: ''
  });

  const loadStock = async () => {
    setLoading(true);
    try {
      const res = await inventoryService.getInventory({
        search: search || undefined,
        type: itemType !== 'all' ? itemType : undefined
      });
      setStockItems(res.items || res || []);
    } catch (err) {
      console.error('Failed to load stock:', err);
      toast.error('Unable to fetch live inventory ledger.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStock();
  }, [itemType]);

  const handleStockAction = async (actionType) => {
    if (!formData.quantity || Number(formData.quantity) <= 0) {
      toast.error('Please specify a positive valid quantity.');
      return;
    }
    if (!formData.item_id) {
      toast.error('Please select an item or enter a valid Item ID.');
      return;
    }
    setSubmitting(true);
    try {
      const loc = formData.location || formData.storage_location || selectedItem?.location || 'Main Warehouse';
      const basePayload = {
        ...formData,
        location: loc,
        storage_location: loc,
        from_location: formData.from_location || loc
      };

      if (actionType === 'in') {
        const payload = {
          ...basePayload,
          unit_price: formData.unit_cost ? parseFloat(formData.unit_cost) : undefined
        };
        await inventoryService.stockIn(payload, modalKey);
        toast.success('Inward delivery receipt logged! Inventory increased.');
      } else if (actionType === 'out') {
        await inventoryService.stockOut(basePayload, modalKey);
        toast.success('Stock dispatch logged! Inventory deducted.');
      } else if (actionType === 'transfer') {
        await inventoryService.transfer(basePayload, modalKey);
        toast.success('Inter-store transfer recorded.');
      } else if (actionType === 'return') {
        await inventoryService.recordReturn(basePayload, modalKey);
        toast.success('Material return transaction logged.');
      } else if (actionType === 'wastage') {
        await inventoryService.recordWastage(basePayload, modalKey);
        toast.success('Scrap and wastage recorded against ledger.');
      }
      setActiveModal(null);
      loadStock();
    } catch (err) {
      const message = err.response?.data?.message || err.response?.data?.error?.message || err.message || 'Transaction failed.';
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const columns = [
    {
      header: 'Item Code',
      accessor: 'item_code',
      render: (row) => <span className="font-mono text-xs font-semibold">{row.item_code || `ITM-${row.id}`}</span>
    },
    {
      header: 'Item Description',
      accessor: 'item_name',
      render: (row) => (
        <div>
          <div className="font-semibold text-sm">{row.item_name}</div>
          <span className="text-muted text-xs">{row.category || 'General'}</span>
        </div>
      )
    },
    {
      header: 'Material Type',
      accessor: 'item_type',
      render: (row) => <Badge>{row.item_type || 'RAW_MATERIAL'}</Badge>
    },
    {
      header: 'Current Stock',
      accessor: 'current_stock',
      render: (row) => (
        <span className="font-mono font-bold text-emerald">
          {formatNumber(row.current_stock)} {row.unit || 'units'}
        </span>
      )
    },
    {
      header: 'Available Stock',
      accessor: 'available_stock',
      render: (row) => (
        <span className="font-mono">
          {formatNumber(row.available_stock ?? row.current_stock)} {row.unit || ''}
        </span>
      )
    },
    {
      header: 'Storage Location',
      accessor: 'location',
      render: (row) => <span>{row.location || 'Warehouse Bay 1'}</span>
    },
    {
      header: 'WAC Cost',
      accessor: 'unit_cost',
      render: (row) => {
        const cost = parseFloat(row.unit_cost);
        if (!cost || isNaN(cost) || cost <= 0) {
          return <span className="font-mono text-xs text-muted">N/A</span>;
        }
        return <span className="font-mono font-semibold text-xs text-emerald">₹{cost.toFixed(2)}</span>;
      }
    },
    {
      header: 'Stock Status',
      accessor: 'stock_status',
      render: (row) => <Badge>{row.stock_status || 'NORMAL'}</Badge>
    },
    {
      header: 'Quick Actions',
      accessor: 'actions',
      render: (row) => (
        <div className="d-flex gap-1">
          {can('inventory.stock_out') && (
            <Button
              variant="outline"
              size="xs"
              onClick={() => openModal('out', row)}
              title="Dispatch / Stock OUT this item"
            >
              Out
            </Button>
          )}
          {can('inventory.stock_in') && (
            <Button
              variant="primary"
              size="xs"
              onClick={() => openModal('in', row)}
              title="Inward / Stock IN this item"
            >
              In
            </Button>
          )}
          {can('inventory.transfer') && (
            <Button
              variant="secondary"
              size="xs"
              onClick={() => openModal('transfer', row)}
              title="Transfer stock to another bay"
            >
              Move
            </Button>
          )}
        </div>
      )
    }
  ];

  return (
    <div>
      {/* Header & Quick Action Buttons */}
      <div className="d-flex justify-between align-center flex-wrap gap-3 mb-4">
        <div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: 0 }}>
            Current Stock & Inventory Ledger
          </h1>
          <p className="text-secondary text-sm mt-1">
            Real-time material valuation calculated from immutable warehouse movement ledgers.
          </p>
        </div>

        <div className="d-flex gap-2 flex-wrap">
          {can('inventory.stock_in') && (
            <Button
              variant="primary"
              size="sm"
              icon={ArrowDownLeft}
              onClick={() => openModal('in')}
            >
              Stock IN
            </Button>
          )}
          {can('inventory.stock_out') && (
            <Button
              variant="outline"
              size="sm"
              icon={ArrowUpRight}
              onClick={() => openModal('out')}
            >
              Stock OUT
            </Button>
          )}
          {can('inventory.transfer') && (
            <Button
              variant="secondary"
              size="sm"
              icon={ArrowLeftRight}
              onClick={() => openModal('transfer')}
            >
              Transfer
            </Button>
          )}
          {can('inventory.return') && (
            <Button
              variant="secondary"
              size="sm"
              icon={Undo2}
              onClick={() => openModal('return')}
            >
              Return
            </Button>
          )}
          {can('inventory.wastage') && (
            <Button
              variant="danger"
              size="sm"
              icon={Trash2}
              onClick={() => openModal('wastage')}
            >
              Wastage
            </Button>
          )}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="card mb-4">
        <div className="d-flex gap-3 align-center flex-wrap">
          <div style={{ position: 'relative', flex: 2, minWidth: '240px' }}>
            <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              type="text"
              className="form-input"
              style={{ paddingLeft: '36px' }}
              placeholder="Filter by item code, description, or bay location..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadStock()}
            />
          </div>

          <div style={{ flex: 1, minWidth: '180px' }}>
            <select
              className="form-select"
              value={itemType}
              onChange={(e) => setItemType(e.target.value)}
            >
              <option value="all">All Item Types</option>
              <option value="RAW_MATERIAL">Raw Materials</option>
              <option value="PACKAGING">Packaging Materials</option>
              <option value="FINISHED_GOOD">Finished Goods</option>
            </select>
          </div>

          <Button variant="outline" size="md" onClick={loadStock} icon={Search}>
            Search
          </Button>
        </div>
      </div>

      {/* Stock Table */}
      <div className="card">
        <Table
          columns={columns}
          data={stockItems}
          loading={loading}
          emptyMessage="No stock inventory found matching your filter."
        />
      </div>

      {/* Universal Transaction Modal */}
      <Modal
        isOpen={!!activeModal}
        onClose={() => setActiveModal(null)}
        title={
          activeModal === 'in' ? 'Log Inward Receipt (Stock IN)' :
          activeModal === 'out' ? 'Log Stock Dispatch (Stock OUT)' :
          activeModal === 'transfer' ? 'Record Inter-Bay Material Transfer' :
          activeModal === 'return' ? 'Log Material Return' :
          'Record Scrap & Spoilage Wastage'
        }
      >
        <form onSubmit={(e) => { e.preventDefault(); handleStockAction(activeModal); }}>
          <div className="grid grid-cols-2 gap-3">
            <div className="form-group">
              <label className="form-label">Item Category</label>
              <select
                className="form-select"
                value={formData.item_type}
                onChange={(e) => setFormData({ ...formData, item_type: e.target.value })}
              >
                <option value="RAW_MATERIAL">Raw Material</option>
                <option value="PACKAGING">Packaging Material</option>
                <option value="FINISHED_GOOD">Finished Good</option>
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Item ID / Reference *</label>
              <input
                type="number"
                min="1"
                className="form-input"
                placeholder="e.g. 1"
                value={formData.item_id}
                onWheel={(e) => e.target.blur()}
                onChange={(e) => {
                  const v = e.target.value;
                  setFormData({ ...formData, item_id: v === '' ? '' : Math.max(1, parseInt(v, 10) || 1) });
                }}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="form-group">
              <label className="form-label">Quantity *</label>
              <input
                type="number"
                step="any"
                min="0.001"
                className="form-input"
                placeholder="e.g. 50"
                value={formData.quantity}
                onWheel={(e) => e.target.blur()}
                onChange={(e) => {
                  const v = e.target.value;
                  setFormData({ ...formData, quantity: v === '' ? '' : Math.max(0, parseFloat(v) || 0) });
                }}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">Unit Cost (₹)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                className="form-input"
                placeholder="e.g. 450.00"
                value={formData.unit_cost}
                onWheel={(e) => e.target.blur()}
                onChange={(e) => {
                  const v = e.target.value;
                  setFormData({ ...formData, unit_cost: v === '' ? '' : Math.max(0, parseFloat(v) || 0) });
                }}
              />
            </div>
          </div>

          {activeModal === 'in' && (
            <div className="grid grid-cols-2 gap-3">
              <div className="form-group">
                <label className="form-label">Lot Number</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. LOT-2026-001"
                  value={formData.lot_number}
                  onChange={(e) => setFormData({ ...formData, lot_number: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Expiry Date</label>
                <input
                  type="date"
                  className="form-input"
                  value={formData.expiry_date}
                  onChange={(e) => setFormData({ ...formData, expiry_date: e.target.value })}
                />
              </div>
            </div>
          )}

          {activeModal === 'transfer' ? (
            <div className="grid grid-cols-2 gap-3">
              <div className="form-group">
                <label className="form-label">From Location</label>
                <input
                  type="text"
                  className="form-input"
                  value={formData.from_location}
                  onChange={(e) => setFormData({ ...formData, from_location: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">To Location</label>
                <input
                  type="text"
                  className="form-input"
                  value={formData.to_location}
                  onChange={(e) => setFormData({ ...formData, to_location: e.target.value })}
                />
              </div>
            </div>
          ) : (
            <div className="form-group">
              <label className="form-label">Warehouse Storage Location</label>
              <input
                type="text"
                className="form-input"
                value={formData.storage_location}
                onChange={(e) => setFormData({ ...formData, storage_location: e.target.value })}
              />
            </div>
          )}

          <div className="form-group">
            <label className="form-label">Transaction Reason / Notes</label>
            <input
              type="text"
              className="form-input"
              value={formData.notes || formData.reason}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value, reason: e.target.value })}
              placeholder="e.g. Restock from supplier invoice INV-88"
            />
          </div>

          <div className="d-flex justify-end gap-2 mt-4 pt-3 border-t">
            <Button
              type="button"
              variant="outline"
              onClick={() => setActiveModal(null)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant={activeModal === 'wastage' ? 'danger' : 'primary'}
              loading={submitting}
              disabled={submitting}
            >
              Confirm Transaction
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
