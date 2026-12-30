import React from 'react';

export function StatCard({
  label,
  value,
  subtitle,
  icon: Icon,
  color = 'emerald',
  onClick,
  className = ''
}) {
  const colorMap = {
    emerald: 'text-emerald',
    cyan: 'text-cyan',
    amber: 'text-amber',
    rose: 'text-rose',
    indigo: 'text-indigo'
  };

  const textColor = colorMap[color] || 'text-emerald';

  return (
    <div
      className={`kpi-card ${className}`}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
    >
      <div className="kpi-label">
        <span>{label}</span>
        {Icon && <Icon size={18} className={textColor} style={{ opacity: 0.85 }} />}
      </div>
      <div className={`kpi-value ${textColor}`}>
        {value ?? '—'}
      </div>
      {subtitle && <div className="kpi-subtitle">{subtitle}</div>}
    </div>
  );
}
