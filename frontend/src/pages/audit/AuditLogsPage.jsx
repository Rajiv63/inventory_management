import React, { useState, useEffect } from 'react';
import { Navigate } from 'react-router-dom';
import { History, Shield } from 'lucide-react';
import { auditService } from '../../services/commonServices';
import { useAuth } from '../../context/AuthContext';
import { Table } from '../../components/ui/Table';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { formatDateTime } from '../../utils/formatters';
import { useToast } from '../../context/ToastContext';

export function AuditLogsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  if (user && user.role !== 'admin' && user.role !== 'founder') {
    return <Navigate to="/dashboard" replace />;
  }

  const loadLogs = async () => {
    setLoading(true);
    try {
      const res = await auditService.getLogs({ limit: 50 });
      setLogs(res.items || res || []);
    } catch (err) {
      console.error('Failed to load audit logs:', err);
      toast.error('Unable to fetch audit timeline.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
  }, []);

  const columns = [
    {
      header: 'ID',
      accessor: 'id',
      render: (r) => <span className="font-mono text-xs">{r.id}</span>
    },
    {
      header: 'Action',
      accessor: 'action',
      render: (r) => <Badge variant="badge-cyan">{r.action}</Badge>
    },
    {
      header: 'Entity',
      accessor: 'entity_type',
      render: (r) => (
        <div>
          <span className="font-semibold text-xs">{r.entity_type}</span>
          <span className="text-muted text-xs"> ID: {r.entity_id}</span>
        </div>
      )
    },
    {
      header: 'User Account',
      accessor: 'user_name',
      render: (r) => <span>{r.user_name || `User ${r.user_id || 'System'}`}</span>
    },
    {
      header: 'IP Address',
      accessor: 'ip_address',
      render: (r) => <span className="font-mono text-xs text-muted">{r.ip_address || '127.0.0.1'}</span>
    },
    {
      header: 'Timestamp',
      accessor: 'created_at',
      render: (r) => <span className="text-xs text-muted">{formatDateTime(r.created_at)}</span>
    }
  ];

  return (
    <div>
      <div className="d-flex justify-between align-center flex-wrap gap-3 mb-4">
        <div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: 0 }}>
            Compliance Audit Trail
          </h1>
          <p className="text-secondary text-sm mt-1">
            Immutable, append-only security timeline recording user actions, logins, and inventory mutations.
          </p>
        </div>
      </div>

      <div className="card">
        <Table
          columns={columns}
          data={logs}
          loading={loading}
          emptyMessage="No audit records logged yet."
        />
      </div>
    </div>
  );
}
