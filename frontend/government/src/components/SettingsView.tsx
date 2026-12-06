import { useState, useEffect, useCallback } from 'react';
import { Settings, Save, Shield, User, KeyRound, CheckCircle2, XCircle, RefreshCw } from 'lucide-react';
import { authFetch, supabase } from '../utils/supabaseClient';
import type { GovSessionData } from './ProtectedRoute';

interface SettingsViewProps {
  govData: GovSessionData;
}

interface PendingGovRequest {
  id: string;
  org_name: string | null;
  org_type: string | null;
  designation: string | null;
  requested_role: string | null;
  approval_status: string;
  invite_code_used?: string | null;
  profiles?: { full_name?: string | null; account_status?: string | null };
}

interface GovInvitation {
  id: string;
  code: string;
  allowed_role: string;
  org_name?: string | null;
  max_uses: number;
  uses_count: number;
  is_active: boolean;
  expires_at?: string | null;
}

export function SettingsView({ govData }: SettingsViewProps) {
  const email = govData.officialEmail;
  const orgName = govData.orgName;
  const [fullName, setFullName] = useState(govData.fullName);
  const [designation, setDesignation] = useState(govData.designation);

  const [dbMode, setDbMode] = useState(() => {
    const savedDb = typeof window !== 'undefined' ? localStorage.getItem('ev_smartnav_db_mode') || 'supabase' : 'supabase';
    return savedDb === 'memory' ? 'memory' : 'supabase';
  });
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Admin-only queues & invitation management
  const isAdmin = govData.role === 'admin';
  const [requests, setRequests] = useState<PendingGovRequest[]>([]);
  const [invitations, setInvitations] = useState<GovInvitation[]>([]);
  const [adminLoading, setAdminLoading] = useState(false);
  const [newInviteRole, setNewInviteRole] = useState<'operator' | 'government' | 'admin'>('operator');
  const [newInviteOrg, setNewInviteOrg] = useState('');

  const loadAdminQueues = useCallback(async () => {
    if (!isAdmin) return;
    setAdminLoading(true);
    try {
      const [reqRes, invRes] = await Promise.all([
        authFetch('/api/admin/gov-requests'),
        authFetch('/api/admin/invitations'),
      ]);
      if (reqRes.ok) {
        const reqJson = await reqRes.json();
        setRequests(Array.isArray(reqJson.requests) ? reqJson.requests : []);
      }
      if (invRes.ok) {
        const invJson = await invRes.json();
        setInvitations(Array.isArray(invJson.invitations) ? invJson.invitations : []);
      }
    } catch {
      // Non-fatal
    } finally {
      setAdminLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadAdminQueues();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadAdminQueues]);

  const handleSave = async () => {
    setSaveError(null);
    setSaveMessage(null);
    localStorage.setItem('ev_smartnav_db_mode', dbMode);

    try {
      if (govData.id) {
        const [{ error: pErr }, { error: gErr }] = await Promise.all([
          supabase.from('profiles').update({ full_name: fullName.trim() }).eq('id', govData.id),
          supabase.from('gov_profiles').update({ designation: designation.trim() }).eq('id', govData.id),
        ]);
        if (pErr || gErr) {
          setSaveError(pErr?.message || gErr?.message || 'Failed to update profile in Supabase.');
          return;
        }
      }
      setSaveMessage('Profile and preferences saved.');
      setTimeout(() => setSaveMessage(null), 3500);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save configurations.';
      setSaveError(msg);
    }
  };

  const handleReview = async (targetUserId: string, approved: boolean) => {
    const resp = await authFetch(`/api/admin/gov-requests/${encodeURIComponent(targetUserId)}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approved }),
    });
    if (resp.ok) {
      await loadAdminQueues();
    }
  };

  const handleCreateInvite = async () => {
    const resp = await authFetch('/api/admin/invitations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        allowed_role: newInviteRole,
        org_name: newInviteOrg.trim() || undefined,
        max_uses: 5,
        expires_days: 30,
      }),
    });
    if (resp.ok) {
      setNewInviteOrg('');
      await loadAdminQueues();
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Profile & Organization */}
        <div className="lg:col-span-2 space-y-6">
          <div className="liquid-glass border border-[#E2E8F0] rounded-2xl p-5 space-y-5">
            <h3 className="text-sm font-bold tracking-tight uppercase text-[#059669] flex items-center gap-2">
              <User className="w-4 h-4" />
              <span>Profile &amp; Jurisdiction Configuration</span>
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-[10px] text-[#64748B] font-semibold uppercase tracking-wider">Lead Official</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full ev-input rounded-xl px-4 py-2.5 text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] text-[#64748B] font-semibold uppercase tracking-wider">Official Designation</label>
                <input
                  type="text"
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  className="w-full ev-input rounded-xl px-4 py-2.5 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-[10px] text-[#64748B] font-semibold uppercase tracking-wider">Official Email</label>
                <input
                  type="email"
                  value={email}
                  disabled
                  className="w-full bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl px-4 py-2.5 text-[#64748B] cursor-not-allowed text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] text-[#64748B] font-semibold uppercase tracking-wider">Jurisdiction Org</label>
                <input
                  type="text"
                  value={orgName}
                  disabled
                  className="w-full bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl px-4 py-2.5 text-[#64748B] cursor-not-allowed text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-[10px] text-[#64748B] font-semibold uppercase tracking-wider">State</label>
                <input
                  type="text"
                  value={govData.state || 'N/A'}
                  disabled
                  className="w-full bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl px-4 py-2.5 text-[#64748B] cursor-not-allowed text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] text-[#64748B] font-semibold uppercase tracking-wider">Region / District</label>
                <input
                  type="text"
                  value={govData.region || 'N/A'}
                  disabled
                  className="w-full bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl px-4 py-2.5 text-[#64748B] cursor-not-allowed text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-[10px] text-[#64748B] font-semibold uppercase tracking-wider">Active Role</label>
                <input
                  type="text"
                  value={govData.role.toUpperCase()}
                  disabled
                  className="w-full bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl px-4 py-2.5 text-[#047857] font-bold cursor-not-allowed text-xs font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] text-[#64748B] font-semibold uppercase tracking-wider">Assigned Station IDs</label>
                <input
                  type="text"
                  value={govData.stationIds || 'None'}
                  disabled
                  className="w-full bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl px-4 py-2.5 text-[#64748B] cursor-not-allowed text-xs overflow-hidden text-ellipsis"
                />
              </div>
            </div>

            <div className="bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl p-3 text-[11px] text-[#64748B] leading-relaxed">
              Role assignments and organization clearance are enforced via database triggers and administrator review.
            </div>
          </div>
        </div>

        {/* App Configurations */}
        <div className="lg:col-span-1 space-y-6">
          <div className="liquid-glass border border-[#E2E8F0] rounded-2xl p-5 space-y-5">
            <h3 className="text-sm font-bold tracking-tight uppercase text-[#059669] flex items-center gap-2">
              <Settings className="w-4 h-4" />
              <span>App Preferences</span>
            </h3>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[10px] text-[#64748B] font-semibold uppercase tracking-wider flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-[#059669]" />
                  <span>Data Fetch Mode</span>
                </label>
                <select
                  value={dbMode}
                  onChange={(e) => setDbMode(e.target.value)}
                  className="w-full ev-input rounded-xl px-3 py-2 text-xs"
                >
                  <option value="supabase">Supabase REST + Backend API (Canonical)</option>
                  <option value="memory">Local Memory Cache Fallback</option>
                </select>
              </div>
            </div>

            <div className="pt-2 border-t border-[#E2E8F0]">
              <button
                onClick={handleSave}
                className="w-full bg-[#059669] hover:bg-[#047857] text-white font-bold py-2.5 px-4 rounded-xl transition-all duration-200 shadow-sm text-xs flex items-center justify-center gap-2"
              >
                <Save className="w-4 h-4" />
                <span>Save Configurations</span>
              </button>
            </div>

            {saveMessage && (
              <div className="text-[11px] text-[#047857] bg-[#F1F5F9] border border-[#E2E8F0] p-2.5 rounded-lg text-center font-semibold">
                {saveMessage}
              </div>
            )}
            {saveError && (
              <div className="text-[11px] text-red-700 bg-red-50 border border-red-200 p-2.5 rounded-lg text-center font-semibold">
                {saveError}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Admin Governance Panel */}
      {isAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="liquid-glass border border-[#E2E8F0] rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold uppercase text-[#059669] flex items-center gap-2">
                <Shield className="w-4 h-4" />
                <span>Government / Operator Approval Queue</span>
              </h3>
              <button
                type="button"
                onClick={loadAdminQueues}
                className="p-1.5 rounded-lg bg-[#F1F5F9] hover:bg-[#F1F5F9] border border-[#E2E8F0] text-[#64748B] hover:text-[#059669]"
                title="Refresh"
              >
                <RefreshCw className={`w-4 h-4 ${adminLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {requests.length === 0 ? (
              <p className="text-xs text-[#64748B] py-4">No registration applications found.</p>
            ) : (
              <div className="space-y-2.5 max-h-72 overflow-y-auto custom-scrollbar pr-1">
                {requests.map((req) => (
                  <div key={req.id} className="p-3 rounded-xl bg-[#F1F5F9] border border-[#E2E8F0] flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#0F172A] truncate">
                        {req.profiles?.full_name || req.org_name || req.id}
                      </p>
                      <p className="text-[11px] text-[#64748B] truncate">
                        {req.org_name || 'Organization'} • Requested: <span className="text-[#059669] font-semibold uppercase">{req.requested_role || 'operator'}</span>
                      </p>
                      <p className="text-[10px] text-[#64748B]">Status: {req.approval_status.toUpperCase()}</p>
                    </div>
                    {req.approval_status === 'pending' && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleReview(req.id, true)}
                          className="p-1.5 rounded-lg bg-[#F1F5F9] hover:bg-[#059669] text-[#059669] hover:text-white border border-[#E2E8F0] transition-colors"
                          title="Approve"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReview(req.id, false)}
                          className="p-1.5 rounded-lg bg-red-50 hover:bg-red-600 text-red-600 hover:text-white border border-red-200 transition-colors"
                          title="Reject"
                        >
                          <XCircle className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="liquid-glass border border-[#E2E8F0] rounded-2xl p-5 space-y-4">
            <h3 className="text-sm font-bold uppercase text-[#059669] flex items-center gap-2">
              <KeyRound className="w-4 h-4" />
              <span>Invitation Codes (Gov / Operator Signup)</span>
            </h3>

            <div className="flex flex-wrap gap-2">
              <select
                value={newInviteRole}
                onChange={(e) => setNewInviteRole(e.target.value as 'operator' | 'government' | 'admin')}
                className="ev-input rounded-lg px-3 py-1.5 text-xs"
              >
                <option value="operator">operator</option>
                <option value="government">government</option>
                <option value="admin">admin</option>
              </select>
              <input
                type="text"
                value={newInviteOrg}
                onChange={(e) => setNewInviteOrg(e.target.value)}
                placeholder="Organization label (optional)"
                className="flex-1 min-w-[140px] ev-input rounded-lg px-3 py-1.5 text-xs placeholder-[#64748B]/60"
              />
              <button
                type="button"
                onClick={handleCreateInvite}
                className="px-3 py-1.5 rounded-lg bg-[#059669] hover:bg-[#047857] text-white font-bold text-xs shadow-sm transition-colors"
              >
                Generate Code
              </button>
            </div>

            <div className="space-y-2 max-h-56 overflow-y-auto custom-scrollbar pr-1">
              {invitations.map((inv) => (
                <div key={inv.id} className="p-2.5 rounded-xl bg-[#F1F5F9] border border-[#E2E8F0] flex items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-mono font-bold text-[#059669]">{inv.code}</span>
                    <span className="ml-2 text-[#64748B]">({inv.allowed_role})</span>
                    {inv.org_name && <span className="ml-2 text-[#64748B]">• {inv.org_name}</span>}
                  </div>
                  <span className="text-[11px] text-[#64748B] font-mono">
                    {inv.uses_count}/{inv.max_uses} uses
                  </span>
                </div>
              ))}
              {invitations.length === 0 && (
                <p className="text-xs text-[#64748B] py-2">No active invitation codes created yet.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
