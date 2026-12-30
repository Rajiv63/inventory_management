import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { AccessDenied } from '../../pages/auth/AccessDenied';

export function PermissionRoute({ permission, roles, children }) {
  const { user, can, loading } = useAuth();

  if (loading) {
    return null;
  }

  if (roles && roles.length > 0 && (!user || !roles.includes(user.role))) {
    return <AccessDenied message={`Access Denied. Required role: ${roles.join(', ')}.`} />;
  }

  if (permission && !can(permission)) {
    return <AccessDenied permission={permission} />;
  }

  return children;
}

export default PermissionRoute;
