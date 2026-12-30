import api from './api';

export const dispatchService = {
  async getDispatchOrders(params = {}) {
    const res = await api.get('/dispatch-orders', { params });
    return res.data;
  },

  async getDispatchOrderById(id) {
    const res = await api.get(`/dispatch-orders/${id}`);
    return res.data;
  },

  async createDispatchOrder(payload) {
    const res = await api.post('/dispatch-orders', payload);
    return res.data;
  },

  async updateDispatchOrder(id, payload) {
    const res = await api.put(`/dispatch-orders/${id}`, payload);
    return res.data;
  },

  async executeDispatch(id, payload, idempotencyKey = null) {
    const headers = idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {};
    const res = await api.post(`/dispatch-orders/${id}/dispatch`, payload, { headers });
    return res.data;
  }
};

export default dispatchService;
