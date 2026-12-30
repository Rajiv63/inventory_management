import React, { useState, useEffect } from 'react';
import { Users, Plus, Shield, Mail, Key } from 'lucide-react';
import { authService } from '../../services/authService';
import { Button } from '../../components/ui/Button';
import { Table } from '../../components/ui/Table';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { formatDate } from '../../utils/formatters';
import { useToast } from '../../context/ToastContext';

export function UsersPage() {
  const toast = useToast();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'store_manager'
  });

  const loadUsers = async () => {
    setLoading(true);
    try {
      const data = await authService.getUsers();
      setUsers(data || []);
    } catch (err) {
      console.error('Failed to load users:', err);
      toast.error('Unable to fetch system users.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await authService.createUser(form);
      toast.success(`User account for ${form.name} created!`);
      setIsModalOpen(false);
      setForm({ name: '', email: '', password: '', role: 'store_manager' });
      loadUsers();
    } catch (err) {
      toast.error(err.message || 'Failed to create user account.');
    } finally {
      setSubmitting(false);
    }
  };

  const columns = [
    {
      header: 'User Name',
      accessor: 'name',
      render: (r) => (
        <div className="d-flex align-center gap-2">
          <div
            style={{
              width: '28px',
              height: '28px',
              borderRadius: '50%',
              background: 'var(--accent-emerald)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '0.75rem',
              fontWeight: 700
            }}
          >
            {r.name ? r.name[0].toUpperCase() : 'U'}
          </div>
          <span className="font-semibold text-sm">{r.name}</span>
        </div>
      )
    },
    {
      header: 'Email Address',
      accessor: 'email',
      render: (r) => <span>{r.email}</span>
    },
    {
      header: 'Access Role',
      accessor: 'role',
      render: (r) => <Badge>{r.role}</Badge>
    },
    {
      header: 'Account Status',
      accessor: 'is_active',
      render: (r) => <Badge variant={r.is_active ? 'badge-emerald' : 'badge-rose'}>{r.is_active ? 'ACTIVE' : 'DEACTIVATED'}</Badge>
    },
    {
      header: 'Created On',
      accessor: 'created_at',
      render: (r) => <span className="text-xs text-muted">{formatDate(r.created_at)}</span>
    }
  ];

  return (
    <div>
      <div className="d-flex justify-between align-center flex-wrap gap-3 mb-4">
        <div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: 0 }}>
            System Users & Access Control
          </h1>
          <p className="text-secondary text-sm mt-1">
            Enterprise role-based permissions management and staff credentials.
          </p>
        </div>

        <Button
          variant="primary"
          size="sm"
          icon={Plus}
          onClick={() => setIsModalOpen(true)}
        >
          Add Staff Account
        </Button>
      </div>

      <div className="card">
        <Table
          columns={columns}
          data={users}
          loading={loading}
          emptyMessage="No system users found."
        />
      </div>

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Create Staff Account"
      >
        <form onSubmit={handleCreateUser}>
          <div className="form-group">
            <label className="form-label">Full Name *</label>
            <input
              type="text"
              className="form-input"
              placeholder="e.g. Dr. Aakash Verma"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">Email Address *</label>
            <input
              type="email"
              className="form-input"
              placeholder="name@araiya.com"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="form-group">
              <label className="form-label">Temporary Password *</label>
              <input
                type="password"
                className="form-input"
                placeholder="••••••••••••"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">System Role *</label>
              <select
                className="form-select"
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
              >
                <option value="store_manager">Store Manager</option>
                <option value="chemist">Formulation Chemist</option>
                <option value="founder">Founder / Executive</option>
                <option value="admin">System Administrator</option>
              </select>
            </div>
          </div>

          <div className="d-flex justify-end gap-2 mt-4 pt-3 border-t">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={submitting}
            >
              Create Account
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
