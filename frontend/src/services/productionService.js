import api from './api';

export const productionService = {
  async getBatches(params = {}) {
    const res = await api.get('/production/batches', { params });
    return res.data;
  },

  async getBatchById(id) {
    const res = await api.get(`/production/batches/${id}`);
    return res.data;
  },

  async createBatch(payload) {
    const res = await api.post('/production/batches', payload);
    return res.data;
  },

  async scheduleBatch(id, payload) {
    const res = await api.post(`/production/batches/${id}/schedule`, payload);
    return res.data;
  },

  async consumeMaterial(batchId, payload, idempotencyKey = null) {
    const headers = idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {};
    const res = await api.post(`/production/batches/${batchId}/consume`, payload, { headers });
    return res.data;
  },

  async recordQA(batchId, payload) {
    const res = await api.post(`/production/batches/${batchId}/qa`, payload);
    return res.data;
  },

  async overrideQA(batchId, payload) {
    const res = await api.post(`/production/batches/${batchId}/qa-override`, payload);
    return res.data;
  },

  async releaseBatch(batchId, payload) {
    const res = await api.post(`/production/batches/${batchId}/release`, payload);
    return res.data;
  },

  async completeBatch(batchId, payload) {
    const res = await api.post(`/production/batches/${batchId}/complete`, payload);
    return res.data;
  },

  async getFEFORecommendations(materialId, type = 'RAW_MATERIAL', quantity = 0) {
    const res = await api.get(`/materials/lots/fefo/${materialId}`, {
      params: { type, quantity }
    });
    return res.data;
  }
};

export default productionService;
