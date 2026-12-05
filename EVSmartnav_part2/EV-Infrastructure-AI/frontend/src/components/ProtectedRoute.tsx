import { ReactNode, useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { supabase } from '../utils/supabaseClient';

interface ProtectedRouteProps {
  children: ReactNode;
  allowedRoles: string[];
}

export function ProtectedRoute({ children, allowedRoles }: ProtectedRouteProps) {
  const [loading, setLoading] = useState(true);
  const [isAllowed, setIsAllowed] = useState(false);

  useEffect(() => {
    const checkAuth = async () => {
      // 1. Check Supabase Auth (may not exist since login happens on a different origin/port)
      const { data: { session } } = await supabase.auth.getSession();
      
      // 2. Fallback to URL parameters passed from the unified login portal
      const params = new URLSearchParams(window.location.search);
      const urlRole = params.get('role');
      const officialEmail = params.get('officialEmail');
      
      let userRole = 'driver'; // Default

      if (session && session.user && session.user.user_metadata) {
        // Supabase session exists — use its role
        userRole = session.user.user_metadata.role || 'driver';
      } else if (urlRole) {
        // No session but URL params present (cross-origin redirect from login portal)
        userRole = urlRole;
      } else if (officialEmail) {
        // Has email param but no explicit role — treat as legitimate gov access
        userRole = 'government';
      } else {
        // No session, no URL params — user arrived directly without going through login
        // Redirect them to the unified login portal
        window.location.href = 'http://localhost:5173/auth';
        return;
      }

      const normalizedRole = userRole.toLowerCase().trim();

      // Check if role is directly in allowedRoles or if it contains admin/government/operator keywords
      const isRoleAllowed = 
        allowedRoles.includes(normalizedRole) || 
        normalizedRole.includes('government') || 
        normalizedRole.includes('admin') || 
        normalizedRole.includes('operator') ||
        normalizedRole.includes('gov');
        
      setIsAllowed(isRoleAllowed);
      setLoading(false);
    };

    checkAuth();
  }, [allowedRoles]);

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#1c192d] text-cyan-400 font-mono text-sm tracking-widest uppercase">
        <div className="w-8 h-8 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin mb-4" />
        Verifying Secure Clearance...
      </div>
    );
  }

  if (!isAllowed) {
    // Redirect if they lack sufficient role permissions
    return <Navigate to="/unauthorized" replace />;
  }

  return <>{children}</>;
}
