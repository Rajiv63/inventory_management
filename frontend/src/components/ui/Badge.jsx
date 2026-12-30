import React from 'react';
import { getStatusBadgeClass } from '../../utils/formatters';

export function Badge({ children, variant, className = '' }) {
  const badgeClass = variant || getStatusBadgeClass(children);
  return (
    <span className={`badge ${badgeClass} ${className}`}>
      {children}
    </span>
  );
}
