import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { isAdminRole } from '../../lib/auth';

interface ProtectedRouteProps {
  children: ReactNode;
  requireAdmin?: boolean;
}

export function ProtectedRoute({ children, requireAdmin = false }: ProtectedRouteProps) {
  const { user, role, loading } = useAuth();

  if (loading && (!user || requireAdmin)) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-sm font-medium text-slate-500">
        <span className="h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-blue-600" />
        <span>กำลังตรวจสอบสิทธิ์...</span>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (requireAdmin && !isAdminRole(role)) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}
