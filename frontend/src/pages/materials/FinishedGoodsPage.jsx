import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { PackageCheck, Search, CheckCircle2, Clock, ArrowUpRight, Eye } from 'lucide-react';
import { inventoryService } from '../../services/inventoryService';
import { Button } from '../../components/ui/Button';
import { Table } from '../../components/ui/Table';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { formatCurrency, formatNumber, formatDate } from '../../utils/formatters';
import { useToast } from '../../context/ToastContext';

export function FinishedGoodsPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [qcFilter, setQcFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [selectedGood, setSelectedGood] = useState(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await inventoryService.getFinishedGoods();
      setItems(res.data || res || []);
    } catch (err) {
      console.error('Failed to load finished goods:', err);
      toast.error('Unable to load finished goods inventory.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filteredItems = items.filter((item) => {
    const matchesSearch = !search ||
      item.product_name?.toLowerCase().includes(search.toLowerCase()) ||
      item.batch_number?.toLowerCase().includes(search.toLowerCase());
    const matchesQc = !qcFilter || item.qc_status === qcFilter;
    const matchesCategory = !categoryFilter || item.category === categoryFilter;
    return matchesSearch && matchesQc && matchesCategory;
  });

  const totalUnits = filteredItems.reduce((acc, curr) => acc + Number(curr.units_in_stock || 0), 0);
  const totalValuation = filteredItems.reduce((acc, curr) => acc + (Number(curr.units_in_stock || 0) * Number(curr.cost_per_unit || curr.mrp || 0)), 0);
  const qcPassedCount = filteredItems.filter((i) => i.qc_status === 'PASSED').length;

  const categories = Array.from(new Set(items.map((i) => i.category).filter(Boolean)));

  const columns = [
    {
      header: 'Batch Number',
      accessor: 'batch_number',
      render: (r) => (
        <span className="font-mono text-emerald font-bold text-xs bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
          {r.batch_number}
        </span>
      )
    },
    {
      header: 'Product Name',
      accessor: 'product_name',
      render: (r) => (
        <div>
          <div className="font-semibold text-sm">{r.product_name}</div>
          <span className="text-muted text-xs">{r.category}</span>
        </div>
      )
    },
    {
      header: 'In Stock',
      accessor: 'units_in_stock',
      render: (r) => (
        <span className="font-mono font-bold text-emerald text-sm">
          {formatNumber(r.units_in_stock)} units
        </span>
      )
    },
    {
      header: 'Batch Output',
      render: (r) => (
        <span className="text-xs text-muted font-mono">
          {formatNumber(r.units_produced)} produced
        </span>
      )
    },
    {
      header: 'Cost / MRP',
      render: (r) => (
        <div>
          <div className="font-mono text-xs font-semibold">{formatCurrency(r.cost_per_unit || 0)}</div>
          <div className="font-mono text-xs text-muted">MRP: {formatCurrency(r.mrp || 0)}</div>
        </div>
      )
    },
    {
      header: 'Expiry Date',
      accessor: 'expiry_date',
      render: (r) => {
        if (!r.expiry_date) return <span className="text-muted text-xs">N/A</span>;
        const isNear = new Date(r.expiry_date) - new Date() < 90 * 24 * 60 * 60 * 1000;
        return (
          <span className={`font-mono text-xs ${isNear ? 'text-rose font-bold' : ''}`}>
            {formatDate(r.expiry_date)}
          </span>
        );
      }
    },
    {
      header: 'QC Status',
      accessor: 'qc_status',
      render: (r) => {
        const s = (r.qc_status || 'PENDING').toUpperCase();
        if (s === 'PASSED') return <Badge variant="success">PASSED</Badge>;
        if (s === 'REJECTED') return <Badge variant="danger">REJECTED</Badge>;
        return <Badge variant="warning">PENDING</Badge>;
      }
    },
    {
      header: 'Actions',
      render: (r) => (
        <div className="d-flex align-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setSelectedGood(r)}
            title="View Details"
          >
            <Eye size={14} />
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate(`/traceability?batchNumber=${r.batch_number}`)}
            title="Trace Genealogy"
          >
            <ArrowUpRight size={14} />
            Trace
          </Button>
        </div>
      )
    }
  ];

  return (
    <div>
      {/* Top Header */}
      <div className="d-flex justify-between align-center flex-wrap gap-3 mb-4">
        <div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: 0 }}>
            Finished Goods Warehouse
          </h1>
          <p className="text-secondary text-sm mt-1">
            Production-completed inventory ready for fulfillment, distribution, and quality assurance.
          </p>
        </div>
      </div>

      {/* Summary KPI Cards */}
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
            <PackageCheck size={22} />
          </div>
          <div>
            <div className="text-xs text-muted font-semibold">Finished Stock On Hand</div>
            <div className="text-2xl font-bold font-mono text-emerald">{formatNumber(totalUnits)}</div>
            <div className="text-xs text-muted">Across {filteredItems.length} released batches</div>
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
            <CheckCircle2 size={22} />
          </div>
          <div>
            <div className="text-xs text-muted font-semibold">Quality Release Rate</div>
            <div className="text-2xl font-bold font-mono text-cyan">
              {filteredItems.length ? Math.round((qcPassedCount / filteredItems.length) * 100) : 100}%
            </div>
            <div className="text-xs text-muted">{qcPassedCount} certified batches</div>
          </div>
        </div>

        <div className="card p-4 d-flex align-center gap-3">
          <div
            style={{
              width: '46px',
              height: '46px',
              borderRadius: 'var(--radius-md)',
              background: 'rgba(168, 85, 247, 0.12)',
              color: 'var(--accent-purple)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <Clock size={22} />
          </div>
          <div>
            <div className="text-xs text-muted font-semibold">Stock Valuation (Cost)</div>
            <div className="text-2xl font-bold font-mono">{formatCurrency(totalValuation)}</div>
            <div className="text-xs text-muted">Current inventory value</div>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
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
              placeholder="Search by batch number, product name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div style={{ flex: 1, minWidth: '160px' }}>
            <select
              className="form-select"
              value={qcFilter}
              onChange={(e) => setQcFilter(e.target.value)}
            >
              <option value="">All QC Status</option>
              <option value="PASSED">QC Passed</option>
              <option value="PENDING">QC Pending</option>
              <option value="REJECTED">QC Rejected</option>
            </select>
          </div>

          <div style={{ flex: 1, minWidth: '180px' }}>
            <select
              className="form-select"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="card">
        <Table
          columns={columns}
          data={filteredItems}
          loading={loading}
          emptyText="No finished goods records found."
        />
      </div>

      {/* Detail Modal */}
      {selectedGood && (
        <Modal
          isOpen={Boolean(selectedGood)}
          onClose={() => setSelectedGood(null)}
          title={`Batch Details: ${selectedGood.batch_number}`}
        >
          <div className="d-flex flex-column gap-3">
            <div
              style={{
                padding: '1rem',
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-surface-elevated)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}
            >
              <div>
                <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: 0 }}>{selectedGood.product_name}</h3>
                <span className="text-xs text-muted">{selectedGood.category}</span>
              </div>
              <Badge variant={selectedGood.qc_status === 'PASSED' ? 'success' : 'warning'}>
                {selectedGood.qc_status || 'PENDING'}
              </Badge>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <span className="text-muted text-xs block">Manufacture Date</span>
                <span className="font-semibold">{formatDate(selectedGood.manufacture_date)}</span>
              </div>
              <div>
                <span className="text-muted text-xs block">Expiry Date</span>
                <span className="font-semibold">{formatDate(selectedGood.expiry_date)}</span>
              </div>
              <div>
                <span className="text-muted text-xs block">Units Produced</span>
                <span className="font-mono font-semibold">{formatNumber(selectedGood.units_produced)}</span>
              </div>
              <div>
                <span className="text-muted text-xs block">Units In Stock</span>
                <span className="font-mono font-semibold text-emerald">{formatNumber(selectedGood.units_in_stock)}</span>
              </div>
              <div>
                <span className="text-muted text-xs block">Cost Per Unit</span>
                <span className="font-mono font-semibold">{formatCurrency(selectedGood.cost_per_unit || 0)}</span>
              </div>
              <div>
                <span className="text-muted text-xs block">MRP</span>
                <span className="font-mono font-semibold">{formatCurrency(selectedGood.mrp || 0)}</span>
              </div>
              <div>
                <span className="text-muted text-xs block">Storage Location</span>
                <span className="font-semibold">{selectedGood.storage_location || 'Main Warehouse'}</span>
              </div>
              <div>
                <span className="text-muted text-xs block">Packaging Format</span>
                <span className="font-semibold">{selectedGood.packaging || 'Standard Packaging'}</span>
              </div>
            </div>

            <div className="d-flex justify-between align-center mt-4 pt-3 border-t">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const bNum = selectedGood.batch_number;
                  setSelectedGood(null);
                  navigate(`/traceability?batchNumber=${bNum}`);
                }}
              >
                <ArrowUpRight size={15} />
                Open Traceability Dossier
              </Button>
              <Button variant="primary" size="sm" onClick={() => setSelectedGood(null)}>
                Close
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

export default FinishedGoodsPage;
