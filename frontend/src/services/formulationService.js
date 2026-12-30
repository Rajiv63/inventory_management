import api from './api';

export const formulationService = {
  async getFormulations(params = {}) {
    const res = await api.get('/formulations', { params });
    return res.data;
  },

  async getFormulationById(id) {
    const res = await api.get(`/formulations/${id}`);
    return res.data;
  },

  async getVersions(productId) {
    const res = await api.get(`/formulations/product/${productId}/versions`);
    return res.data;
  },

  async createFormulation(payload) {
    const res = await api.post('/formulations', payload);
    return res.data;
  },

  async updateFormulation(id, payload) {
    const res = await api.put(`/formulations/${id}`, payload);
    return res.data;
  }
};

export default formulationService;
