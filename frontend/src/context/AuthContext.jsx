import React, { createContext, useContext, useState, useEffect } from 'react';
import { authService } from '../services/authService';
import { authStorage } from '../utils/authStorage';
import { hasPermission } from '../utils/permissions';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    return authStorage.getUser();
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function checkAuth() {
      const token = authStorage.getAccessToken();
      if (token) {
        try {
          const userData = await authService.getMe();
          setUser(userData);
          authStorage.setUser(userData);
        } catch (err) {
          console.error('Session validation error:', err);
          setUser(null);
          authStorage.clear();
        }
      }
      setLoading(false);
    }

    checkAuth();

    const handleLogout = () => {
      setUser(null);
    };

    window.addEventListener('auth:logout', handleLogout);
    return () => window.removeEventListener('auth:logout', handleLogout);
  }, []);

  const login = async (email, password) => {
    const data = await authService.login(email, password);
    setUser(data.user);
    authStorage.setUser(data.user);
    if (data.accessToken) {
      authStorage.setAccessToken(data.accessToken);
    }
    if (data.refreshToken) {
      authStorage.setRefreshToken(data.refreshToken);
    }
    return data;
  };

  const logout = async () => {
    await authService.logout();
    setUser(null);
  };

  // Centralized role permissions checker
  const can = (action) => {
    if (!user) return false;
    return hasPermission(user.role, action);
  };

  return (
    <AuthContext.Provider value={{ user, isAuthenticated: !!user, loading, login, logout, can }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
