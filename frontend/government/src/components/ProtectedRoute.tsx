import { type ReactNode, useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { authFetch, normalizeRole, supabase } from '../utils/supabaseClient';

export interface GovSessionData {
  id: string;
  officialEmail: string;
  orgName: string;
  orgType: string;
  fullName: string;
  designation: string;
  role: string;
  accountStatus: string;
  state?: string;
  region?: string;
  numChargingStations?: string;
  stationIds?: string;
}

interface ProtectedRouteProps {
  children?: ReactNode;
  renderAuthorized?: (govData: GovSessionData) => ReactNode;
  allowedRoles: string[];
}

export function ProtectedRoute({ children, renderAuthorized, allowedRoles }: ProtectedRouteProps) {
  const [loading, setLoading] = useState(true);
  const [isAllowed, setIsAllowed] = useState(false);
  const [pendingStatus, setPendingStatus] = useState<string | null>(null);
  const [govData, setGovData] = useState<GovSessionData | null>(null);

  useEffect(() => {
    let active = true;

    const checkAuth = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        window.location.href = '/auth';
        return;
      }

      try {
        const meResp = await authFetch('/api/auth/me');
        if (!active) return;

        if (!meResp.ok) {
          if (meResp.status === 401) {
            await supabase.auth.signOut();
            window.location.href = '/auth';
            return;
          }
          setIsAllowed(false);
          setLoading(false);
          return;
        }

        const me = await meResp.json();
        const role = normalizeRole(me.role);
        const status = String(me.account_status || 'active').toLowerCase();
        const gp = me.gov_profile || {};
        const prof = me.profile || {};

        if (status === 'pending_approval' || status === 'rejected') {
          setPendingStatus(status);
          setIsAllowed(false);
          setLoading(false);
          return;
        }

        const allowedSet = new Set(allowedRoles.map((r) => normalizeRole(r)));
        if (status === 'active' && allowedSet.has(role)) {
          setGovData({
            id: me.id || me.user_id || session.user.id,
            officialEmail: me.email || session.user.email || '',
            orgName: gp.org_name || 'Organization',
            orgType: gp.org_type || 'Government',
            fullName: prof.full_name || '',
            designation: gp.designation || '',
            role,
            accountStatus: status,
            state: gp.state || undefined,
            region: gp.region || undefined,
            numChargingStations:
              gp.num_charging_stations != null ? String(gp.num_charging_stations) : undefined,
            stationIds: gp.assigned_stations || undefined,
          });
          setIsAllowed(true);
        } else {
          setIsAllowed(false);
        }
      } catch (err) {
        console.error('Authorization check failed:', err);
        if (active) setIsAllowed(false);
      } finally {
        if (active) setLoading(false);
      }
    };

    checkAuth();
    return () => {
      active = false;
    };
  }, [allowedRoles]);

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F1F5F9] text-[#059669] font-mono text-sm tracking-widest uppercase">
        <div className="w-8 h-8 border-2 border-[#059669] border-t-transparent rounded-full animate-spin mb-4" />
        <span className="text-[#0F172A] font-semibold">Verifying Secure Clearance...</span>
      </div>
    );
  }

  if (pendingStatus) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F1F5F9] text-[#0F172A] p-6 text-center">
        <div className="max-w-md w-full bg-white border border-[#E2E8F0] rounded-2xl p-8 shadow-sm space-y-4">
          <div className="mx-auto w-12 h-12 rounded-xl bg-[#F1F5F9] border border-[#E2E8F0] flex items-center justify-center text-[#059669] font-bold text-xs">
            {pendingStatus === 'rejected' ? 'DECLINED' : 'PENDING'}
          </div>
          <h2 className="text-xl font-bold text-[#0F172A]">
            {pendingStatus === 'rejected' ? 'Application Declined' : 'Pending Admin Approval'}
          </h2>
          <p className="text-sm text-[#64748B] leading-relaxed">
            {pendingStatus === 'rejected'
              ? 'Your request for Government/Operator Portal access was rejected by an administrator.'
              : 'Your Government/Operator registration has been submitted and is awaiting manual administrator verification.'}
          </p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                window.location.href = '/auth';
              }}
              className="px-4 py-2 rounded-xl bg-white hover:bg-[#F1F5F9] border border-[#E2E8F0] text-[#0F172A] text-xs font-bold uppercase tracking-wider transition-colors"
            >
              Back to Auth
            </button>
            <button
              type="button"
              onClick={async () => {
                await supabase.auth.signOut();
                window.location.href = '/auth';
              }}
              className="px-4 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold uppercase tracking-wider shadow-sm transition-colors"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!isAllowed || !govData) {
    return <Navigate to="/unauthorized" replace />;
  }

  return <>{renderAuthorized ? renderAuthorized(govData) : children}</>;
}
