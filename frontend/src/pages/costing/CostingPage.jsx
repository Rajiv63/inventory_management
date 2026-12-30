import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  TrendingUp,
  DollarSign,
  FlaskConical,
  Trash2,
  Camera,
  ShieldAlert,
  Coins
} from 'lucide-react';
import { ValuationTab } from './tabs/ValuationTab';
import { COGSTab } from './tabs/COGSTab';
import { BatchCostTab } from './tabs/BatchCostTab';
import { WastageValueTab } from './tabs/WastageValueTab';
import { SnapshotsTab } from './tabs/SnapshotsTab';
import { AdjustmentsTab } from './tabs/AdjustmentsTab';
import { Button } from '../../components/ui/Button';
import { useAuth } from '../../context/AuthContext';
import { AlertTriangle, RefreshCw } from 'lucide-react';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Costing tab error caught:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="card p-4 text-center" style={{ margin: '1rem 0' }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>
            <div
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '50%',
                background: 'rgba(244, 63, 94, 0.1)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--accent-rose)'
              }}
            >
              <AlertTriangle size={22} />
            </div>
            <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 600 }}>
              Unable to display this tab
            </h4>
            <p className="text-muted text-xs" style={{ maxWidth: '400px', margin: 0 }}>
              {this.state.error?.message || 'An error occurred while loading this view.'}
            </p>
            <Button
              variant="secondary"
              size="sm"
              icon={RefreshCw}
              onClick={() => this.setState({ hasError: false, error: null })}
            >
              Try Again
            </Button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const TABS = [
  { id: 'valuation', label: 'Inventory Valuation', icon: TrendingUp },
  { id: 'cogs', label: 'COGS Report', icon: DollarSign },
  { id: 'batch-cost', label: 'Batch Cost Roll-up', icon: FlaskConical },
  { id: 'wastage-value', label: 'Wastage Write-Off', icon: Trash2 },
  { id: 'snapshots', label: 'Valuation Snapshots', icon: Camera },
  { id: 'adjustments', label: 'Costing Adjustments', icon: ShieldAlert }
];

export function CostingPage() {
  const { can } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const currentTab = searchParams.get('tab') || 'valuation';

  const setTab = (tabId) => {
    setSearchParams({ tab: tabId });
  };

  return (
    <div style={{ paddingBottom: '2.5rem' }}>
      {/* Header */}
      <div className="d-flex justify-between align-center flex-wrap gap-3 mb-4">
        <div>
          <div className="d-flex align-center gap-2">
            <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: 0 }}>
              Costing & Inventory Valuation Engine
            </h1>
            <span className="badge badge-emerald">Weighted Average Cost (WAC)</span>
          </div>
          <p className="text-secondary text-sm mt-1">
            Real-time material asset valuation, manufacturing batch cost roll-up, COGS realization, and point-in-time snapshots.
          </p>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div
        className="d-flex gap-2 flex-wrap mb-4"
        style={{
          borderBottom: '1px solid var(--border-subtle)',
          paddingBottom: '0.5rem'
        }}
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = currentTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              className={`btn btn-sm d-flex align-center gap-2 ${
                isActive ? 'btn-primary' : 'btn-secondary'
              }`}
              onClick={() => setTab(tab.id)}
              style={{
                borderRadius: 'var(--radius-md)',
                fontWeight: isActive ? 700 : 500,
                fontSize: '0.85rem',
                padding: '0.5rem 0.85rem'
              }}
            >
              <Icon size={16} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <ErrorBoundary key={currentTab}>
        {currentTab === 'valuation' && <ValuationTab />}
        {currentTab === 'cogs' && <COGSTab />}
        {currentTab === 'batch-cost' && <BatchCostTab />}
        {currentTab === 'wastage-value' && <WastageValueTab />}
        {currentTab === 'snapshots' && <SnapshotsTab />}
        {currentTab === 'adjustments' && <AdjustmentsTab />}
      </ErrorBoundary>
    </div>
  );
}

export default CostingPage;
