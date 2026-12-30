import api from './api';
import { authStorage } from '../utils/authStorage';

export const authService = {
  async login(email, password) {
    const res = await api.post('/auth/login', { email, password });
    return res.data;
  },

  async logout() {
    try {
      await api.post('/auth/logout');
    } finally {
      authStorage.clear();
    }
  },

  async getMe() {
    const res = await api.get('/auth/me');
    return res.data;
  },

  async getUsers() {
    const res = await api.get('/users');
    return res.data;
  },

  async createUser(payload) {
    const res = await api.post('/users', payload);
    return res.data;
  },

  async updateTheme(theme) {
    const res = await api.put('/auth/theme', { theme });
    return res.data;
  }
};
