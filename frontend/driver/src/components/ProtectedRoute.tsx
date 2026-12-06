import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

interface ProtectedRouteProps {
  children: React.ReactNode;
}

export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const { session, profile, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F1F5F9] flex items-center justify-center">
        <div className="text-center space-y-4">
          <div className="w-12 h-12 border-4 border-[#F1F5F9] border-t-[#059669] rounded-full animate-spin mx-auto" />
          <p className="text-[#64748B] text-sm font-semibold tracking-wider uppercase">
            Authenticating Session...
          </p>
        </div>
      </div>
    );
  }

  if (!session) {
    return <Navigate to="/auth" replace />;
  }

  if (profile?.account_status && profile.account_status !== 'active') {
    return <Navigate to="/auth" replace />;
  }

  return <>{children}</>;
}
