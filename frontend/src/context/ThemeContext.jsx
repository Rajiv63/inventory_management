import React, { createContext, useContext, useState, useEffect } from 'react';
import { useAuth } from './AuthContext';
import { authService } from '../services/authService';

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const { user } = useAuth() || {};

  // Resolve initial theme based on current user
  const getInitialTheme = () => {
    if (user?.id) {
      return user.theme || localStorage.getItem(`araiya_theme_${user.id}`) || 'light';
    }
    return localStorage.getItem('araiya_theme_guest') || 'light';
  };

  const [theme, setTheme] = useState(getInitialTheme);

  // When logged-in user changes (e.g. login, logout, switch account)
  useEffect(() => {
    if (user?.id) {
      const userTheme = user.theme || localStorage.getItem(`araiya_theme_${user.id}`) || 'light';
      setTheme(userTheme);
      document.documentElement.setAttribute('data-theme', userTheme);
      localStorage.setItem(`araiya_theme_${user.id}`, userTheme);
    } else {
      const guestTheme = localStorage.getItem('araiya_theme_guest') || 'light';
      setTheme(guestTheme);
      document.documentElement.setAttribute('data-theme', guestTheme);
    }
  }, [user?.id, user?.theme]);

  // Synchronize document theme attribute
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const toggleTheme = async () => {
    const nextTheme = theme === 'light' ? 'dark' : 'light';
    setTheme(nextTheme);
    document.documentElement.setAttribute('data-theme', nextTheme);

    if (user?.id) {
      localStorage.setItem(`araiya_theme_${user.id}`, nextTheme);
      try {
        await authService.updateTheme(nextTheme);
      } catch (err) {
        console.error('Failed to sync theme preference to database:', err);
      }
    } else {
      localStorage.setItem('araiya_theme_guest', nextTheme);
    }
  };

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
