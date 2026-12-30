import api from './api';

export const productService = {
  async getProducts(params = {}) {
    const res = await api.get('/products', { params });
    return res.data;
  },

  async getProductById(id) {
    const res = await api.get(`/products/${id}`);
    return res.data;
  },

  async getCategories() {
    const res = await api.get('/products/categories');
    return res.data;
  },

  async getStatuses() {
    const res = await api.get('/products/statuses');
    return res.data;
  },

  async createProduct(payload) {
    const res = await api.post('/products', payload);
    return res.data;
  },

  async updateProduct(id, payload) {
    const res = await api.put(`/products/${id}`, payload);
    return res.data;
  },

  async toggleProductStatus(id, isActive) {
    const res = await api.patch(`/products/${id}/status`, { is_active: isActive });
    return res.data;
  },

  async deleteProduct(id) {
    const res = await api.delete(`/products/${id}`);
    return res.data;
  },

  async downloadTemplate() {
    // api interceptor returns response.data directly (the Blob itself for blob responseType)
    // so 'res' IS the blob — do not access .data again
    const res = await api.get('/products/import/template', {
      responseType: 'blob'
    });
    return res;
  },

  async previewImport(data) {
    const config = data instanceof FormData
      ? { headers: { 'Content-Type': 'multipart/form-data' } }
      : {};
    const res = await api.post('/products/import/preview', data, config);
    return res.data;
  },

  async commitImport(data) {
    const config = data instanceof FormData
      ? { headers: { 'Content-Type': 'multipart/form-data' } }
      : {};
    const res = await api.post('/products/import/commit', data, config);
    return res.data;
  }
};
