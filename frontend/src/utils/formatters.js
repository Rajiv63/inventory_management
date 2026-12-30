/**
 * Formatting and Helper Utilities
 */

export function formatNumber(num) {
  if (num === null || num === undefined || isNaN(num)) return '0';
  return Number(num).toLocaleString('en-IN', {
    maximumFractionDigits: 2
  });
}

export function formatCurrency(amount) {
  if (amount === null || amount === undefined || isNaN(amount)) return '₹0.00';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2
  }).format(amount);
}

export function formatDate(dateString) {
  if (!dateString) return '—';
  try {
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return String(dateString);
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  } catch {
    return String(dateString);
  }
}

export function formatDateTime(dateString) {
  if (!dateString) return '—';
  try {
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return String(dateString);
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return String(dateString);
  }
}

export function getStatusBadgeClass(status) {
  if (!status) return 'badge-neutral';
  const s = String(status).toUpperCase();
  if (['COMPLETED', 'ACTIVE', 'NORMAL', 'READY', 'APPROVED'].includes(s)) {
    return 'badge-emerald';
  }
  if (['IN_PROGRESS', 'REORDER', 'LOW_STOCK', 'SUBMITTED', 'PENDING'].includes(s)) {
    return 'badge-amber';
  }
  if (['CRITICAL', 'OUT_OF_STOCK', 'CANCELLED', 'FAILED', 'REJECTED'].includes(s)) {
    return 'badge-rose';
  }
  if (['PLANNED', 'DRAFT', 'TRANSFERRED'].includes(s)) {
    return 'badge-cyan';
  }
  return 'badge-neutral';
}
