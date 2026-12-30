import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import App from './App';
import './index.css';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Root element #root not found in document.');
}

// Global safeguards for all number inputs across the entire application:
// 1. Disable mouse wheel value changes completely (passive: false, capture: true)
// 2. Disallow typing negative '-' or scientific 'e'/'E'
// 3. Prevent ArrowDown from decrementing below min (or 0)
// 4. Sanitize pasted or entered negative numbers
if (typeof window !== 'undefined') {
  const disableInputWheel = (e) => {
    if (e.target && e.target.tagName === 'INPUT' && e.target.type === 'number') {
      e.preventDefault();
      e.stopPropagation();
      e.target.blur();
    }
  };

  window.addEventListener('wheel', disableInputWheel, { passive: false, capture: true });
  document.addEventListener('wheel', disableInputWheel, { passive: false, capture: true });

  // Attach direct wheel listeners on focus
  document.addEventListener('focusin', (e) => {
    if (e.target && e.target.tagName === 'INPUT' && e.target.type === 'number') {
      if (!e.target.__hasWheelHandler) {
        e.target.__hasWheelHandler = true;
        e.target.addEventListener('wheel', (we) => {
          we.preventDefault();
          we.stopPropagation();
          e.target.blur();
        }, { passive: false });
      }
    }
  }, true);

  // Prevent typing '-' or 'e'/'E' on number inputs unless explicitly allowed
  window.addEventListener(
    'keydown',
    (e) => {
      const target = e.target;
      if (target && target.tagName === 'INPUT' && target.type === 'number') {
        const allowNegative = target.getAttribute('data-allow-negative') === 'true' || (target.min !== '' && Number(target.min) < 0);
        if (!allowNegative && (e.key === '-' || e.key === 'Minus')) {
          e.preventDefault();
        }
        if (e.key === 'e' || e.key === 'E') {
          e.preventDefault();
        }
        // Prevent ArrowDown from reducing value below min (or 0)
        if (!allowNegative && (e.key === 'ArrowDown' || e.keyCode === 40)) {
          const minVal = target.min !== '' ? parseFloat(target.min) : 0;
          const currentVal = parseFloat(target.value);
          if (!isNaN(currentVal) && currentVal <= minVal) {
            e.preventDefault();
          }
        }
      }
    },
    { capture: true }
  );

  // Prevent pasting negative values
  window.addEventListener('paste', (e) => {
    const target = e.target;
    if (target && target.tagName === 'INPUT' && target.type === 'number') {
      const allowNegative = target.getAttribute('data-allow-negative') === 'true' || (target.min !== '' && Number(target.min) < 0);
      if (!allowNegative) {
        const text = (e.clipboardData || window.clipboardData)?.getData('text');
        if (text && text.includes('-')) {
          e.preventDefault();
          const sanitized = text.replace(/-/g, '');
          document.execCommand('insertText', false, sanitized);
        }
      }
    }
  });

  // Clamp any negative values that might occur via programmatic input
  window.addEventListener(
    'input',
    (e) => {
      const target = e.target;
      if (target && target.tagName === 'INPUT' && target.type === 'number') {
        const allowNegative = target.getAttribute('data-allow-negative') === 'true' || (target.min !== '' && Number(target.min) < 0);
        if (!allowNegative && target.value !== '') {
          const val = parseFloat(target.value);
          if (!isNaN(val) && val < 0) {
            target.value = Math.abs(val);
          }
        }
      }
    },
    { capture: true }
  );
}

createRoot(rootElement).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <ThemeProvider>
          <ToastProvider>
            <App />
          </ToastProvider>
        </ThemeProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
