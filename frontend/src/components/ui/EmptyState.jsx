import React from 'react';
import { PackageOpen } from 'lucide-react';

export function EmptyState({
  title = 'No records found',
  description = 'There are no items matching your current criteria.',
  icon: Icon = PackageOpen,
  action
}) {
  return (
    <div
      style={{
        padding: '3rem 1.5rem',
        textAlign: 'center',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '0.75rem',
        color: 'var(--text-muted)'
      }}
    >
      <div
        style={{
          width: '54px',
          height: '54px',
          borderRadius: '50%',
          background: 'var(--bg-surface-elevated)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--text-secondary)'
        }}
      >
        <Icon size={28} />
      </div>
      <h4 style={{ color: 'var(--text-primary)', margin: 0 }}>{title}</h4>
      <p style={{ maxWidth: '420px', fontSize: '0.85rem', margin: 0 }}>
        {description}
      </p>
      {action && <div style={{ marginTop: '0.5rem' }}>{action}</div>}
    </div>
  );
}
