import React, { useState, useEffect } from 'react';
import {
  Search,
  Plus,
  Tag,
  Package,
  Calendar,
  Trash2,
  ExternalLink,
  FileSpreadsheet
} from 'lucide-react';
import { productService } from '../../services/productService';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Pagination } from '../../components/ui/Pagination';
import { Modal } from '../../components/ui/Modal';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import { ProductImportModal } from './ProductImportModal';

export function ProductsPage() {
  const toast = useToast();
  const { can, user } = useAuth();

  const [products, setProducts] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 12, total: 0, totalPages: 1 });
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [prodSchedule, setProdSchedule] = useState('');
  const [labelStatus, setLabelStatus] = useState('');

  // Modals
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [productToDelete, setProductToDelete] = useState(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const canDelete = user?.role === 'admin';

  // Form State
  const [formData, setFormData] = useState({
    product_name: '',
    category: 'GENERAL',
    production_schedule: 'Sunday',
    labels: 'Ready',
    label_status: 'ready',
    packaging: '',
    packaging_status: 'ready'
  });
  const [saving, setSaving] = useState(false);

  const loadCategories = async () => {
    try {
      const data = await productService.getCategories();
      setCategories(data || []);
    } catch (err) {
      console.error('Failed to load categories:', err);
    }
  };

  const loadProducts = async (page = 1) => {
    setLoading(true);
    try {
      const params = {
        page,
        limit: 12,
        search: search || undefined,
        category: category || undefined,
        production_status: prodSchedule || undefined,
        label_status: labelStatus || undefined
      };
      const res = await productService.getProducts(params);
      setProducts(res.items || []);
      setPagination(res.pagination || { page: 1, limit: 12, total: 0, totalPages: 1 });
    } catch (err) {
      console.error('Failed to load products:', err);
      toast.error('Unable to fetch formulations catalog.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCategories();
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadProducts(1);
    }, 200);
    return () => clearTimeout(timer);
  }, [search, category, prodSchedule, labelStatus]);

  const handleCreateProduct = async (e) => {
    e.preventDefault();
    if (!formData.product_name) {
      toast.error('Product name is required.');
      return;
    }
    setSaving(true);
    try {
      await productService.createProduct(formData);
      toast.success('Formulation successfully added to MySQL master!');
      setIsAddModalOpen(false);
      setFormData({
        product_name: '',
        category: 'GENERAL',
        production_schedule: 'Sunday',
        labels: 'Ready',
        label_status: 'ready',
        packaging: '',
        packaging_status: 'ready'
      });
      loadProducts(1);
    } catch (err) {
      toast.error(err.message || 'Failed to create product.');
    } finally {
      setSaving(false);
    }
  };

  const handleOpenDetail = async (prod) => {
    setSelectedProduct(prod);
    setIsDetailModalOpen(true);
  };

  const handlePromptDelete = (prod, e) => {
    if (e) e.stopPropagation();
    setProductToDelete(prod);
    setIsDeleteModalOpen(true);
  };

  const handleDeleteProduct = async () => {
    if (!productToDelete) return;
    setDeleting(true);
    try {
      await productService.deleteProduct(productToDelete.id);
      toast.success(`Formulation "${productToDelete.product_name}" removed successfully.`);
      setIsDeleteModalOpen(false);
      setProductToDelete(null);
      if (products.length === 1 && pagination.page > 1) {
        loadProducts(pagination.page - 1);
      } else {
        loadProducts(pagination.page);
      }
    } catch (err) {
      console.error('Failed to delete formulation:', err);
      toast.error(err.message || 'Failed to delete formulation.');
    } finally {
      setDeleting(false);
    }
  };

  const resetFilters = () => {
    setSearch('');
    setCategory('');
    setProdSchedule('');
    setLabelStatus('');
  };

  return (
    <div>
      {/* Page Header */}
      <div className="d-flex justify-between align-center flex-wrap gap-3 mb-4">
        <div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: 0 }}>
            Products Master Catalog
          </h1>
          <p className="text-secondary text-sm mt-1">
            Official formulation master containing all 98 skincare formulations with packaging and label statuses.
          </p>
        </div>

        <div className="d-flex gap-2">
          {user?.role === 'admin' && (
            <Button
              variant="outline"
              size="sm"
              icon={FileSpreadsheet}
              onClick={() => setIsImportModalOpen(true)}
            >
              Import Excel
            </Button>
          )}
          {can('formulations.create') && (
            <Button
              variant="primary"
              size="sm"
              icon={Plus}
              onClick={() => setIsAddModalOpen(true)}
            >
              Add Formulation
            </Button>
          )}
        </div>
      </div>

      {/* Filter Toolbar Card */}
      <div className="card mb-4">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.85rem' }}>
          <div>
            <label className="form-label">Search Formulation</label>
            <div style={{ position: 'relative' }}>
              <Search size={16} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type="text"
                className="form-input"
                style={{ paddingLeft: '34px' }}
                placeholder="Name, bottle, or label..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="form-label">Category</label>
            <select
              className="form-select"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="">All Categories ({categories.length})</option>
              {categories.map((c, i) => (
                <option key={i} value={c}>{c}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="form-label">Production Schedule</label>
            <select
              className="form-select"
              value={prodSchedule}
              onChange={(e) => setProdSchedule(e.target.value)}
            >
              <option value="">All Schedules</option>
              <option value="sunday">Sunday</option>
              <option value="ready">Ready</option>
              <option value="not ready">Not Ready</option>
            </select>
          </div>

          <div>
            <label className="form-label">Label Status</label>
            <select
              className="form-select"
              value={labelStatus}
              onChange={(e) => setLabelStatus(e.target.value)}
            >
              <option value="">All Label Statuses</option>
              <option value="ready">Ready</option>
              <option value="pending">Pending</option>
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'flex-end' }}>
            <Button
              variant="outline"
              size="md"
              style={{ width: '100%' }}
              onClick={resetFilters}
            >
              Reset Filters
            </Button>
          </div>
        </div>

        <div className="d-flex justify-between align-center text-xs text-muted mt-3 pt-2 border-t">
          <span>Total Database Records: <strong>{pagination.total}</strong> products</span>
          <span>Connected Table: <code>products</code></span>
        </div>
      </div>

      {/* Products Grid */}
      {loading ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '1.25rem' }}>
          {[...Array(6)].map((_, i) => (
            <div key={i} className="card" style={{ height: '220px', animation: 'pulse 1.5s infinite', background: 'var(--bg-surface)' }} />
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="card text-center p-6 text-muted">
          No formulations matched your filters.
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '1.25rem' }}>
          {products.map((p) => (
            <div
              key={p.id}
              className="card"
              style={{
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                transition: 'all 0.2s ease',
                cursor: 'pointer'
              }}
              onClick={() => handleOpenDetail(p)}
            >
              <div>
                <div className="d-flex justify-between align-start gap-2 mb-2">
                  <span className="badge badge-emerald text-xs">{p.category}</span>
                  <span className="font-mono text-xs text-muted">ID: {p.id}</span>
                </div>

                <h3 style={{ fontSize: '1.05rem', fontWeight: 700, margin: '0 0 0.75rem', lineHeight: 1.3 }}>
                  {p.product_name}
                </h3>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  <div className="d-flex align-center gap-2">
                    <Calendar size={14} className="text-muted" />
                    <span>Schedule: <strong>{p.production_schedule || p.production_status || 'Unscheduled'}</strong></span>
                  </div>
                  <div className="d-flex align-center gap-2">
                    <Package size={14} className="text-muted" />
                    <span>Packaging: <strong title={p.packaging}>{p.packaging ? (p.packaging.length > 28 ? p.packaging.slice(0, 28) + '...' : p.packaging) : 'None specified'}</strong></span>
                  </div>
                  <div className="d-flex align-center gap-2">
                    <Tag size={14} className="text-muted" />
                    <span>Labels: <strong>{p.labels || 'Pending'}</strong></span>
                  </div>
                </div>
              </div>

              <div className="d-flex justify-between align-center pt-3 mt-3 border-t text-xs">
                <Badge variant={p.label_status?.toLowerCase().includes('ready') ? 'badge-emerald' : 'badge-amber'}>
                  Label: {p.label_status || 'Pending'}
                </Badge>
                <div className="d-flex align-center gap-3">
                  {canDelete && (
                    <button
                      type="button"
                      className="d-flex align-center gap-1"
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: 'var(--accent-rose, #ef4444)',
                        cursor: 'pointer',
                        fontWeight: 600,
                        fontSize: '0.78rem',
                        padding: '2px 6px',
                        borderRadius: '4px',
                        transition: 'opacity 0.2s'
                      }}
                      title="Delete Product"
                      onClick={(e) => handlePromptDelete(p, e)}
                    >
                      <Trash2 size={13} />
                      <span>Delete</span>
                    </button>
                  )}
                  <span className="text-emerald font-semibold d-flex align-center gap-1">
                    <span>View Details</span>
                    <ExternalLink size={12} />
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pagination Bar */}
      <Pagination
        page={pagination.page}
        totalPages={pagination.totalPages}
        total={pagination.total}
        limit={pagination.limit}
        onPageChange={(p) => loadProducts(p)}
      />

      {/* Add Formulation Modal */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title="Add New Formulation Master"
      >
        <form onSubmit={handleCreateProduct}>
          <div className="form-group">
            <label className="form-label">Formulation / Product Name *</label>
            <input
              type="text"
              className="form-input"
              placeholder="e.g. Kumkumadi Night Revitalizing Elixir"
              value={formData.product_name}
              onChange={(e) => setFormData({ ...formData, product_name: e.target.value })}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="form-group">
              <label className="form-label">Category</label>
              <select
                className="form-select"
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
              >
                {categories.map((c, i) => (
                  <option key={i} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Production Schedule</label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. Sunday / Ready"
                value={formData.production_schedule}
                onChange={(e) => setFormData({ ...formData, production_schedule: e.target.value })}
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Packaging Specifications</label>
            <input
              type="text"
              className="form-input"
              placeholder="e.g. 50ml Amber Glass Jar with Gold Lid"
              value={formData.packaging}
              onChange={(e) => setFormData({ ...formData, packaging: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="form-group">
              <label className="form-label">Label Description</label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. Ready / Gold Foil Embossed"
                value={formData.labels}
                onChange={(e) => setFormData({ ...formData, labels: e.target.value })}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Label Status</label>
              <select
                className="form-select"
                value={formData.label_status}
                onChange={(e) => setFormData({ ...formData, label_status: e.target.value })}
              >
                <option value="ready">Ready</option>
                <option value="pending">Pending</option>
                <option value="in_design">In Design</option>
              </select>
            </div>
          </div>

          <div className="d-flex justify-end gap-2 mt-4 pt-3 border-t">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsAddModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={saving}
            >
              Save Formulation
            </Button>
          </div>
        </form>
      </Modal>

      {/* Product Detail Modal */}
      <Modal
        isOpen={isDetailModalOpen}
        onClose={() => setIsDetailModalOpen(false)}
        title={selectedProduct?.product_name || 'Product Details'}
      >
        {selectedProduct && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div className="d-flex justify-between align-center p-3 bg-surface-elevated rounded border">
              <div>
                <span className="text-muted text-xs">CATEGORY</span>
                <div className="font-bold text-sm text-emerald">{selectedProduct.category}</div>
              </div>
              <div>
                <span className="text-muted text-xs">RECORD ID</span>
                <div className="font-mono text-sm">PRD-{selectedProduct.id}</div>
              </div>
              <div>
                <span className="text-muted text-xs">STATUS</span>
                <div><Badge>{selectedProduct.is_active ? 'ACTIVE' : 'INACTIVE'}</Badge></div>
              </div>
            </div>

            <div>
              <span className="text-muted text-xs font-semibold">PACKAGING SPECIFICATIONS</span>
              <div className="p-3 bg-input rounded border mt-1 font-semibold text-sm">
                {selectedProduct.packaging || 'No packaging specifications registered.'}
              </div>
            </div>

            <div>
              <span className="text-muted text-xs font-semibold">LABEL SPECIFICATIONS</span>
              <div className="p-3 bg-input rounded border mt-1 font-semibold text-sm">
                {selectedProduct.labels || 'No label specifications registered.'}
              </div>
            </div>

            <div className="d-flex justify-between align-center mt-3 pt-3 border-t">
              {canDelete ? (
                <Button
                  type="button"
                  variant="outline"
                  style={{ color: 'var(--accent-rose, #ef4444)', borderColor: 'rgba(239, 68, 68, 0.4)' }}
                  onClick={() => {
                    const toDel = selectedProduct;
                    setIsDetailModalOpen(false);
                    handlePromptDelete(toDel);
                  }}
                >
                  <Trash2 size={14} style={{ marginRight: '6px' }} />
                  Delete Formulation
                </Button>
              ) : <div />}
              <Button
                variant="outline"
                onClick={() => setIsDetailModalOpen(false)}
              >
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={isDeleteModalOpen}
        onClose={() => {
          if (!deleting) {
            setIsDeleteModalOpen(false);
            setProductToDelete(null);
          }
        }}
        title="Delete Formulation"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <p className="text-secondary text-sm" style={{ margin: 0, lineHeight: 1.5 }}>
            Are you sure you want to delete formulation <strong>"{productToDelete?.product_name}"</strong> (ID: {productToDelete?.id})?
          </p>

          <div
            style={{
              padding: '0.75rem 1rem',
              borderRadius: '6px',
              backgroundColor: 'rgba(239, 68, 68, 0.08)',
              border: '1px solid rgba(239, 68, 68, 0.25)',
              fontSize: '0.8rem',
              color: 'var(--accent-rose, #ef4444)',
              lineHeight: 1.4
            }}
          >
            ⚠️ If there are no production batches or finished goods referencing this formulation, it will be permanently removed. Otherwise, it will be safely deactivated to protect inventory history.
          </div>

          <div className="d-flex justify-end gap-2 mt-3 pt-3 border-t">
            <Button
              type="button"
              variant="outline"
              disabled={deleting}
              onClick={() => {
                setIsDeleteModalOpen(false);
                setProductToDelete(null);
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              style={{
                backgroundColor: 'var(--accent-rose, #ef4444)',
                borderColor: 'var(--accent-rose, #ef4444)',
                color: '#fff'
              }}
              loading={deleting}
              onClick={handleDeleteProduct}
            >
              Confirm Delete
            </Button>
          </div>
        </div>
      </Modal>

      {/* Excel Import Modal — Admin Only */}
      <ProductImportModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onSuccess={() => {
          setIsImportModalOpen(false);
          loadProducts(1);
        }}
      />
    </div>
  );
}
