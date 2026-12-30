import api from './api';

export const traceabilityService = {
  async getReverseTrace(batchNumber) {
    const res = await api.get(`/traceability/reverse/${encodeURIComponent(batchNumber)}`);
    return res.data;
  },

  async getForwardTrace(lotNumber) {
    const res = await api.get(`/traceability/forward/${encodeURIComponent(lotNumber)}`);
    return res.data;
  }
};

export const reportService = {
  async getReport(reportType, params = {}) {
    const res = await api.get(`/reports/${reportType}`, { params });
    return res.data;
  },

  getExportUrl(reportType, params = {}) {
    const query = new URLSearchParams({ ...params, export: 'csv' }).toString();
    return `/api/v1/reports/${reportType}?${query}`;
  }
};

export const dashboardService = {
  async getSummary() {
    const res = await api.get('/dashboard/summary');
    return res.data;
  }
};

export const auditService = {
  async getLogs(params = {}) {
    const res = await api.get('/audit', { params });
    return res.data;
  }
};

export const notificationService = {
  async getNotifications(params = {}) {
    const res = await api.get('/notifications', { params });
    return res.data;
  },

  async markAsRead(id) {
    const res = await api.put(`/notifications/${id}/read`);
    return res.data;
  },

  async markAllAsRead() {
    const res = await api.put('/notifications/read-all');
    return res.data;
  }
};

export const searchService = {
  async search(query) {
    const res = await api.get('/search', { params: { q: query } });
    return res.data;
  }
};
