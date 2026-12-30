import api from './api';

export const inventoryService = {
  async getInventory(params = {}) {
    const res = await api.get('/inventory', { params });
    return res.data;
  },

  async getInventorySummary() {
    const res = await api.get('/inventory/summary');
    return res.data;
  },

  async getTransactions(params = {}) {
    const res = await api.get('/inventory/transactions', { params });
    return res.data;
  },

  async stockIn(payload, idempotencyKey = null) {
    const headers = idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {};
    const res = await api.post('/inventory/stock-in', payload, { headers });
    return res.data;
  },

  async stockOut(payload, idempotencyKey = null) {
    const headers = idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {};
    const res = await api.post('/inventory/stock-out', payload, { headers });
    return res.data;
  },

  async transfer(payload, idempotencyKey = null) {
    const headers = idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {};
    const res = await api.post('/inventory/transfer', payload, { headers });
    return res.data;
  },

  async recordReturn(payload, idempotencyKey = null) {
    const headers = idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {};
    const res = await api.post('/inventory/return', payload, { headers });
    return res.data;
  },

  async recordWastage(payload, idempotencyKey = null) {
    const headers = idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {};
    const res = await api.post('/inventory/wastage', payload, { headers });
    return res.data;
  },

  async recordReconciliation(payload, idempotencyKey = null) {
    const headers = idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {};
    const res = await api.post('/inventory/reconciliation', payload, { headers });
    return res.data;
  },

  async getReconciliationReport(params = {}) {
    const res = await api.get('/inventory/reconciliation', { params });
    return res.data;
  },

  // Materials
  async getRawMaterials(params = {}) {
    const res = await api.get('/materials/raw-materials', { params });
    return res.data;
  },

  async createRawMaterial(payload) {
    const res = await api.post('/materials/raw-materials', payload);
    return res.data;
  },

  async getPackagingMaterials(params = {}) {
    const res = await api.get('/materials/packaging', { params });
    return res.data;
  },

  async createPackagingMaterial(payload) {
    const res = await api.post('/materials/packaging', payload);
    return res.data;
  },

  async getFinishedGoods(params = {}) {
    const res = await api.get('/materials/finished-goods', { params });
    return res.data;
  },

  async getMaterialLots(params = {}) {
    const res = await api.get('/inventory/lots', { params });
    return res.data;
  },

  async getFEFOLots(materialId) {
    const res = await api.get(`/inventory/lots/fefo/${materialId}`);
    return res.data;
  }
};
