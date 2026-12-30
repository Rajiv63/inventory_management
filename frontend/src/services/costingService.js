import api from './api';

export const costingService = {
  getValuation: async (params = {}) => {
    const res = await api.get('/costing/valuation', { params });
    return res.data;
  },

  getCOGS: async (params = {}) => {
    const res = await api.get('/costing/cogs', { params });
    return res.data;
  },

  getWastageValue: async (params = {}) => {
    const res = await api.get('/costing/wastage-value', { params });
    return res.data;
  },

  getBatchCosts: async (params = {}) => {
    const res = await api.get('/costing/batch-costs', { params });
    return res.data;
  },

  getBatchCost: async (batchId) => {
    const res = await api.get(`/costing/batch-cost/${batchId}`);
    return res.data;
  },

  getMaterialWAC: async (type, id) => {
    const res = await api.get(`/costing/material-wac/${type}/${id}`);
    return res.data;
  },

  getMaterialWACHistory: async (type, id) => {
    const res = await api.get(`/costing/material-wac-history/${type}/${id}`);
    return res.data;
  },

  getCostVariance: async (params = {}) => {
    const res = await api.get('/costing/cost-variance', { params });
    return res.data;
  },

  listSnapshots: async () => {
    const res = await api.get('/costing/snapshots');
    return res.data;
  },

  createSnapshot: async (data) => {
    const res = await api.post('/costing/snapshots', data);
    return res.data;
  },

  compareSnapshots: async (snapshot1, snapshot2) => {
    const res = await api.get('/costing/snapshots/compare', {
      params: { snapshot1, snapshot2 }
    });
    return res.data;
  },

  listAdjustments: async (params = {}) => {
    const res = await api.get('/costing/adjustments', { params });
    return res.data;
  },

  createAdjustment: async (data) => {
    const res = await api.post('/costing/adjustments', data);
    return res.data;
  },

  approveAdjustment: async (id) => {
    const res = await api.post(`/costing/adjustments/${id}/approve`);
    return res.data;
  }
};

export default costingService;
