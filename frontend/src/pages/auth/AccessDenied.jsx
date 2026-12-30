import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldAlert, ArrowLeft, Home } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { useAuth } from '../../context/AuthContext';

export function AccessDenied({ permission = null }) {
  const navigate = useNavigate();
  const { user } = useAuth();

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '70vh',
        padding: '2rem'
      }}
    >
      <div
        className="card text-center"
        style={{
          maxWidth: '520px',
          width: '100%',
          padding: '3rem 2rem',
          borderRadius: 'var(--radius-lg)',
          boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)'
        }}
      >
        <div
          style={{
            width: '64px',
            height: '64px',
            margin: '0 auto 1.5rem',
            borderRadius: '50%',
            background: 'rgba(239, 68, 68, 0.1)',
            color: '#ef4444',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          <ShieldAlert size={36} />
        </div>

        <h1 style={{ fontSize: '1.75rem', fontWeight: 800, margin: '0 0 0.5rem' }}>
          403 — Access Denied
        </h1>

        <p className="text-secondary" style={{ fontSize: '0.95rem', lineHeight: 1.6, margin: '0 0 1.5rem' }}>
          Your current account role (<strong>{user?.role || 'Guest'}</strong>) does not have authorization to view or perform operations on this module.
          {permission && (
            <span style={{ display: 'block', marginTop: '0.5rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Required permission: <code className="font-mono">{permission}</code>
            </span>
          )}
        </p>

        <div className="d-flex justify-center gap-3">
          <Button variant="secondary" icon={ArrowLeft} onClick={() => navigate(-1)}>
            Go Back
          </Button>
          <Button variant="primary" icon={Home} onClick={() => navigate('/dashboard')}>
            Return to Dashboard
          </Button>
        </div>
      </div>
    </div>
  );
}

export default AccessDenied;
