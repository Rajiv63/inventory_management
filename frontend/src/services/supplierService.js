import api from './api';

export const supplierService = {
  async getSuppliers(params = {}) {
    const res = await api.get('/suppliers', { params });
    return res.data;
  },

  async getSupplierById(id) {
    const res = await api.get(`/suppliers/${id}`);
    return res.data;
  },

  async createSupplier(payload) {
    const res = await api.post('/suppliers', payload);
    return res.data;
  },

  async updateSupplier(id, payload) {
    const res = await api.put(`/suppliers/${id}`, payload);
    return res.data;
  },

  async getPurchaseOrders(params = {}) {
    const res = await api.get('/purchase-orders', { params });
    return res.data;
  },

  async getPurchaseOrderById(id) {
    const res = await api.get(`/purchase-orders/${id}`);
    return res.data;
  },

  async createPurchaseOrder(payload) {
    const res = await api.post('/purchase-orders', payload);
    return res.data;
  },

  async submitPurchaseOrder(id) {
    const res = await api.post(`/purchase-orders/${id}/submit`);
    return res.data;
  },

  async approvePurchaseOrder(id) {
    const res = await api.post(`/purchase-orders/${id}/approve`);
    return res.data;
  },

  async rejectPurchaseOrder(id, rejection_reason) {
    const res = await api.post(`/purchase-orders/${id}/reject`, { rejection_reason });
    return res.data;
  },

  async orderPurchaseOrder(id) {
    const res = await api.post(`/purchase-orders/${id}/order`);
    return res.data;
  },

  async inwardPurchaseOrder(id, payload) {
    const res = await api.post(`/purchase-orders/${id}/inward`, payload);
    return res.data;
  }
};

export default supplierService;
