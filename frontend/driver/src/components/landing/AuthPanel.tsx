import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Mail,
  Lock,
  User,
  Car,
  Settings,
  Building2,
  Briefcase,
  Award,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Shield,
  Eye,
  EyeOff,
  KeyRound,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { authFetch, normalizeRole, supabase } from '../../lib/supabase';

const REMEMBER_EMAIL_KEY = 'ev_smartnav_remembered_email';
const REMEMBER_GOV_EMAIL_KEY = 'ev_smartnav_remembered_gov_email';

const inputBaseClass =
  'w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-4 py-2.5 text-sm text-[#0F172A] placeholder-[#94A3B8] focus:outline-none focus:bg-white focus:border-[#059669] focus:ring-2 focus:ring-[#059669]/20 transition-all';

const selectBaseClass =
  'w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-4 py-2.5 text-sm text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#059669] focus:ring-2 focus:ring-[#059669]/20 transition-all';

const labelBaseClass =
  'block text-[11px] font-bold uppercase tracking-wider text-[#0F172A]/80 mb-1.5';

function readSavedEmail(key: string): string {
  try {
    return localStorage.getItem(key) || '';
  } catch {
    return '';
  }
}

function getErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

interface AuthPanelProps {
  autoRedirectIfSignedIn?: boolean;
}

export function AuthPanel({ autoRedirectIfSignedIn = false }: AuthPanelProps) {
  const navigate = useNavigate();
  const {
    signIn,
    signUp,
    signOut,
    submitGovRegistration,
    refreshProfile,
    session,
    profile,
    govProfile,
  } = useAuth();

  // Active portal: 'driver' (false) or 'gov' (true)
  const [isGovPortal, setIsGovPortal] = useState(false);
  const [submittedAuth, setSubmittedAuth] = useState(false);
  const driverFormRef = useRef<HTMLFormElement>(null);
  const govFormRef = useRef<HTMLFormElement>(null);

  const hasPendingOrRejectedApproval = Boolean(
    session &&
      profile &&
      (profile.account_status === 'pending_approval' || profile.account_status === 'rejected')
  );

  const activeCanonicalRole = normalizeRole(profile?.role);
  const hasActiveSessionOnLanding = Boolean(
    !autoRedirectIfSignedIn &&
      !submittedAuth &&
      session &&
      profile &&
      (profile.account_status || 'active') === 'active'
  );

  useEffect(() => {
    if (!session || !profile) return;
    if (!autoRedirectIfSignedIn && !submittedAuth) return;

    const status = profile.account_status || 'active';
    const canonicalRole = normalizeRole(profile.role);

    if (status === 'pending_approval' || status === 'rejected') {
      return;
    }

    if (status === 'active' && ['operator', 'government', 'admin'].includes(canonicalRole)) {
      window.location.href = '/admin';
      return;
    }

    if (!isGovPortal) {
      navigate('/dashboard');
    }
  }, [session, profile, navigate, isGovPortal, autoRedirectIfSignedIn, submittedAuth]);

  const [driverError, setDriverError] = useState<string | null>(null);
  const [govError, setGovError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  // Forgot password inline view
  const [forgotMode, setForgotMode] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [resetStatus, setResetStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Driver form states
  const [driverMode, setDriverMode] = useState<'signin' | 'signup'>('signin');
  const [driverStep, setDriverStep] = useState(1);
  const [showDriverPassword, setShowDriverPassword] = useState(false);
  const [showDriverSignupPassword, setShowDriverSignupPassword] = useState(false);
  const [driverSuccess, setDriverSuccess] = useState(false);
  const [driverConfirmationPending, setDriverConfirmationPending] = useState(false);
  const [rememberDriverEmail, setRememberDriverEmail] = useState(() => {
    try {
      return Boolean(localStorage.getItem(REMEMBER_EMAIL_KEY));
    } catch {
      return false;
    }
  });

  const [driverData, setDriverData] = useState(() => ({
    email: readSavedEmail(REMEMBER_EMAIL_KEY),
    phone: '',
    password: '',
    fullName: '',
    vehicleCompany: '',
    vehicleModelName: '',
    vehicleVariant: '',
    manufacturingYear: 2024,
    batteryCapacity: '',
    batteryHealth: '',
    totalRange: '',
    preferredRoute: 'Fastest',
    minBatteryBuffer: '20',
    currentBatteryCharge: '85',
    destinationLocation: '',
  }));

  // Gov / Operator form states
  const [govMode, setGovMode] = useState<'signin' | 'signup'>('signin');
  const [govStep, setGovStep] = useState(1);
  const [showGovPassword, setShowGovPassword] = useState(false);
  const [showGovSignupPassword, setShowGovSignupPassword] = useState(false);
  const [govSuccess, setGovSuccess] = useState(false);
  const [govNeedsEmailConfirm, setGovNeedsEmailConfirm] = useState(false);
  const [rememberGovEmail, setRememberGovEmail] = useState(() =>
    Boolean(readSavedEmail(REMEMBER_GOV_EMAIL_KEY))
  );

  const [govData, setGovData] = useState(() => ({
    officialEmail: readSavedEmail(REMEMBER_GOV_EMAIL_KEY),
    password: '',
    inviteCode: '',
    orgName: '',
    orgType: 'Government',
    gstNumber: '',
    orgContact: '',
    orgAddress: '',
    fullName: '',
    designation: '',
    employeeId: '',
    contactNumber: '',
    role: 'Government User',
    state: '',
    departmentName: '',
    region: '',
    assignedStations: '',
    accessLevel: 'L1',
    numChargingStations: '',
    stationIds: '',
    operatorName: '',
    serviceAreas: '',
  }));

  const handleDriverInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setDriverData((prev) => ({ ...prev, [name]: value }));
  };

  const handleGovInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setGovData((prev) => ({ ...prev, [name]: value }));
  };

  const handlePortalSwitch = (govSelected: boolean) => {
    if (isGovPortal === govSelected) return;
    setIsGovPortal(govSelected);
    setForgotMode(false);
    setResetStatus(null);
    setDriverError(null);
    setGovError(null);
  };

  const handleModeChange = (mode: 'signin' | 'signup') => {
    setForgotMode(false);
    setResetStatus(null);
    if (!isGovPortal) {
      setDriverError(null);
      setDriverMode(mode);
      setDriverStep(1);
    } else {
      setGovError(null);
      setGovMode(mode);
      setGovStep(1);
    }
  };

  const openForgotPassword = (prefillEmail: string) => {
    setResetEmail(prefillEmail || '');
    setResetStatus(null);
    setForgotMode(true);
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetStatus(null);
    const trimmed = resetEmail.trim();
    if (!trimmed) {
      setResetStatus({ type: 'error', text: 'Please enter your registered email address.' });
      return;
    }

    setResetLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(trimmed, {
        redirectTo: `${window.location.origin}/auth`,
      });
      if (error) {
        setResetStatus({ type: 'error', text: error.message });
      } else {
        setResetStatus({
          type: 'success',
          text: `Password recovery link sent to ${trimmed}. Check your inbox.`,
        });
      }
    } catch (err: unknown) {
      setResetStatus({
        type: 'error',
        text: getErrorMessage(err, 'Unable to send reset link right now.'),
      });
    } finally {
      setResetLoading(false);
    }
  };

  const handleDriverSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setDriverError(null);
    setAuthLoading(true);

    try {
      if (driverMode === 'signin') {
        try {
          if (rememberDriverEmail) {
            localStorage.setItem(REMEMBER_EMAIL_KEY, driverData.email.trim());
          } else {
            localStorage.removeItem(REMEMBER_EMAIL_KEY);
          }
        } catch {
          // Ignore storage quota errors
        }

        setSubmittedAuth(true);
        const { error } = await signIn(driverData.email, driverData.password);
        if (error) {
          setDriverError(error.message);
        } else {
          const meResp = await authFetch('/api/auth/me').catch(() => null);
          if (meResp && meResp.ok) {
            const me = await meResp.json();
            const role = normalizeRole(me.role);
            const accountStatus = String(me.account_status || 'active').toLowerCase();
            if (accountStatus === 'active' && ['operator', 'government', 'admin'].includes(role)) {
              window.location.href = '/admin';
              return;
            }
          }
          navigate('/dashboard');
        }
      } else {
        if (driverFormRef.current && !driverFormRef.current.reportValidity()) {
          setAuthLoading(false);
          return;
        }
        if (driverStep < 3) {
          setDriverStep((prev) => prev + 1);
          setAuthLoading(false);
          return;
        } else {
          setSubmittedAuth(true);
          const { error, needsConfirmation } = await signUp(driverData.email, driverData.password, {
            full_name: driverData.fullName,
            phone: driverData.phone,
            preferred_route: driverData.preferredRoute,
            min_battery_buffer: parseInt(driverData.minBatteryBuffer, 10) || 20,
            vehicle_company: driverData.vehicleCompany,
            vehicle_model: driverData.vehicleModelName,
            vehicle_variant: driverData.vehicleVariant,
            manufacturing_year: driverData.manufacturingYear,
            battery_capacity: parseFloat(driverData.batteryCapacity) || null,
            battery_health: parseFloat(driverData.batteryHealth) || null,
            total_range: parseFloat(driverData.totalRange) || null,
          });
          if (error) {
            setDriverError(error.message);
          } else if (needsConfirmation) {
            setDriverConfirmationPending(true);
            setDriverSuccess(true);
          } else {
            navigate('/dashboard');
          }
        }
      }
    } catch (err: unknown) {
      setDriverError(getErrorMessage(err, 'An unexpected error occurred'));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGovSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setGovError(null);
    setAuthLoading(true);

    try {
      const requestedRole: 'government' | 'operator' | 'admin' =
        govData.role === 'Government User'
          ? 'government'
          : govData.role === 'Operator User'
          ? 'operator'
          : 'admin';

      if (govMode === 'signin') {
        try {
          if (rememberGovEmail) {
            localStorage.setItem(REMEMBER_GOV_EMAIL_KEY, govData.officialEmail.trim());
          } else {
            localStorage.removeItem(REMEMBER_GOV_EMAIL_KEY);
          }
        } catch {
          // Ignore storage quota errors
        }

        setSubmittedAuth(true);
        const { error } = await signIn(govData.officialEmail, govData.password);
        if (error) {
          setGovError(error.message);
        } else {
          const meResp = await authFetch('/api/auth/me');
          if (!meResp.ok) {
            setGovError('Could not verify your account role with the backend. Please try again.');
            setAuthLoading(false);
            return;
          }
          const me = await meResp.json();
          const role = normalizeRole(me.role);
          const accountStatus = String(me.account_status || 'active').toLowerCase();

          if (accountStatus === 'pending_approval') {
            setGovNeedsEmailConfirm(false);
            setGovSuccess(true);
            return;
          }
          if (accountStatus === 'rejected') {
            setGovError('Your Government/Operator registration request was rejected by an administrator.');
            return;
          }
          if (['operator', 'government', 'admin'].includes(role) && accountStatus === 'active') {
            sessionStorage.removeItem('ev_pending_gov_reg');
            window.location.href = '/admin';
            return;
          }

          const pendingDraftRaw = sessionStorage.getItem('ev_pending_gov_reg');
          if (pendingDraftRaw) {
            try {
              const draft = JSON.parse(pendingDraftRaw);
              if (
                draft &&
                String(draft.email || '').toLowerCase() === govData.officialEmail.trim().toLowerCase() &&
                draft.payload?.invite_code
              ) {
                const { error: deferredErr } = await submitGovRegistration(draft.payload);
                sessionStorage.removeItem('ev_pending_gov_reg');
                if (!deferredErr) {
                  setGovNeedsEmailConfirm(false);
                  setGovSuccess(true);
                  return;
                }
                setGovError(deferredErr);
                return;
              }
            } catch {
              sessionStorage.removeItem('ev_pending_gov_reg');
            }
          }

          setGovError(
            'This account currently has Driver permissions. Register with an official invitation code to request Government/Operator access.'
          );
        }
      } else {
        if (govFormRef.current && !govFormRef.current.reportValidity()) {
          setAuthLoading(false);
          return;
        }
        if (govStep < 3) {
          setGovStep((prev) => prev + 1);
          setAuthLoading(false);
          return;
        }

        if (!govData.inviteCode.trim()) {
          setGovError(
            'A valid invitation code from an administrator is required for Government/Operator access.'
          );
          setAuthLoading(false);
          return;
        }

        setSubmittedAuth(true);
        const { error, needsConfirmation } = await signUp(govData.officialEmail, govData.password, {
          full_name: govData.fullName,
          phone: govData.contactNumber,
        });

        if (error) {
          setGovError(error.message);
          setAuthLoading(false);
          return;
        }

        const registrationPayload = {
          invite_code: govData.inviteCode.trim(),
          requested_role: requestedRole,
          org_name: govData.orgName.trim(),
          org_type: govData.orgType,
          gst_number: govData.gstNumber.trim() || undefined,
          org_contact: govData.orgContact.trim() || undefined,
          org_address: govData.orgAddress.trim() || undefined,
          designation: govData.designation.trim() || undefined,
          employee_id: govData.employeeId.trim() || undefined,
          department_name: govData.departmentName.trim() || undefined,
          state: govData.state.trim() || undefined,
          region: govData.region.trim() || undefined,
          assigned_stations: govData.stationIds.trim() || govData.assignedStations.trim() || undefined,
          access_level: govData.accessLevel,
          num_charging_stations: parseInt(govData.numChargingStations, 10) || 0,
          service_areas: govData.serviceAreas.trim() || undefined,
        };

        if (needsConfirmation) {
          sessionStorage.setItem(
            'ev_pending_gov_reg',
            JSON.stringify({ email: govData.officialEmail.trim(), payload: registrationPayload })
          );
          setGovNeedsEmailConfirm(true);
          setGovSuccess(true);
          setAuthLoading(false);
          return;
        }

        const { error: regErr } = await submitGovRegistration(registrationPayload);

        if (regErr) {
          setGovError(regErr);
          setAuthLoading(false);
          return;
        }

        setGovNeedsEmailConfirm(false);
        setGovSuccess(true);
      }
    } catch (err: unknown) {
      setGovError(getErrorMessage(err, 'An unexpected error occurred'));
    } finally {
      setAuthLoading(false);
    }
  };

  const resetForms = async () => {
    if (session) {
      await signOut();
    }
    setDriverSuccess(false);
    setDriverConfirmationPending(false);
    setGovSuccess(false);
    setGovNeedsEmailConfirm(false);
    setDriverError(null);
    setGovError(null);
    setDriverStep(1);
    setGovStep(1);
    setDriverMode('signin');
    setGovMode('signin');
    setForgotMode(false);
    setResetStatus(null);
  };

  const activeMode = isGovPortal ? govMode : driverMode;
  const activeError = isGovPortal ? govError : driverError;

  const headingTitle = forgotMode
    ? 'Reset Your Password'
    : activeMode === 'signin'
    ? 'Sign In to EV SmartNav'
    : isGovPortal
    ? 'Request Gov / Operator Access'
    : 'Create Your EV Account';

  const headingSubtitle = forgotMode
    ? 'Enter your email address to receive a recovery link'
    : isGovPortal
    ? activeMode === 'signin'
      ? 'Access your Government & Charging Operator portal'
      : 'Submit institutional credentials with an invite code'
    : activeMode === 'signin'
    ? 'Access your EV driver dashboard'
    : 'Complete your driver & vehicle profile in 3 quick steps';

  return (
    <div id="auth-panel" className="w-full flex flex-col items-center lg:items-end gap-3.5 scroll-mt-24">
            {/* Portal Selector Pill */}
            <div
              role="tablist"
              aria-label="Select EV SmartNav Portal"
              className="w-full max-w-[490px] bg-white/95 border border-[#E2E8F0] rounded-full p-1.5 shadow-[0_8px_28px_rgba(18,55,42,0.07)] grid grid-cols-2 gap-1"
            >
              <button
                type="button"
                role="tab"
                id="portal-tab-driver"
                aria-selected={!isGovPortal}
                onClick={() => handlePortalSwitch(false)}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-full text-xs sm:text-sm font-bold transition-all duration-200 ${
                  !isGovPortal
                    ? 'bg-gradient-to-r from-[#059669] to-[#047857] text-white shadow-[0_6px_16px_rgba(5,150,105,0.28)]'
                    : 'text-[#0F172A]/75 hover:text-[#0F172A] hover:bg-[#F1F5F9]'
                }`}
              >
                <Car className="w-4 h-4 shrink-0" />
                <span className="truncate">Driver Portal</span>
              </button>
              <button
                type="button"
                role="tab"
                id="portal-tab-gov"
                aria-selected={isGovPortal}
                onClick={() => handlePortalSwitch(true)}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-full text-xs sm:text-sm font-bold transition-all duration-200 ${
                  isGovPortal
                    ? 'bg-gradient-to-r from-[#059669] to-[#047857] text-white shadow-[0_6px_16px_rgba(5,150,105,0.28)]'
                    : 'text-[#0F172A]/75 hover:text-[#0F172A] hover:bg-[#F1F5F9]'
                }`}
              >
                <Building2 className="w-4 h-4 shrink-0" />
                <span className="truncate">Gov / Operator Portal</span>
              </button>
            </div>

            {/* White Rounded Auth Card */}
            <div className="w-full max-w-[490px] bg-white border border-[#E2E8F0] rounded-[28px] p-6 sm:p-8 shadow-[0_24px_60px_rgba(18,55,42,0.09)]">
              {hasActiveSessionOnLanding ? (
                <div className="py-4 text-center space-y-5">
                  <div className="w-16 h-16 rounded-full bg-[#D1FAE5] border border-[#D1FAE5] flex items-center justify-center mx-auto text-[#059669]">
                    <CheckCircle2 className="w-8 h-8" />
                  </div>
                  <div>
                    <h3 className="text-2xl font-extrabold text-[#0F172A]">
                      Signed In Session Active
                    </h3>
                    <p className="text-sm text-[#64748B] mt-2">
                      Signed in as{' '}
                      <span className="font-semibold text-[#0F172A]">
                        {profile?.full_name || session?.user?.email || 'EV SmartNav User'}
                      </span>{' '}
                      ({activeCanonicalRole}).
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-3">
                    {['operator', 'government', 'admin'].includes(activeCanonicalRole) ? (
                      <a
                        href="/admin"
                        className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-[#059669] to-[#047857] text-white font-semibold text-sm shadow-[0_8px_20px_rgba(5,150,105,0.25)] hover:opacity-95 transition-all inline-flex items-center justify-center gap-2"
                      >
                        <span>Open Government Portal</span>
                        <ArrowRight className="w-4 h-4" />
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => navigate('/dashboard')}
                        className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-[#059669] to-[#047857] text-white font-semibold text-sm shadow-[0_8px_20px_rgba(5,150,105,0.25)] hover:opacity-95 transition-all inline-flex items-center justify-center gap-2"
                      >
                        <span>Open Driver Dashboard</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        void resetForms();
                      }}
                      className="flex-1 py-3 px-4 rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] hover:bg-[#D1FAE5]/60 text-[#0F172A] font-semibold text-sm transition-all"
                    >
                      Switch Account
                    </button>
                  </div>
                </div>
              ) : !isGovPortal && driverSuccess ? (
                <div className="py-4 text-center space-y-5">
                  <div className="w-16 h-16 rounded-full bg-[#D1FAE5] border border-[#D1FAE5] flex items-center justify-center mx-auto text-[#059669]">
                    <CheckCircle2 className="w-8 h-8" />
                  </div>
                  <div>
                    <h2 className="text-2xl font-extrabold text-[#0F172A]">
                      {driverConfirmationPending ? 'Verify Your Email' : 'Access Granted!'}
                    </h2>
                    <p className="text-sm text-[#64748B] mt-2">
                      {driverConfirmationPending
                        ? 'We sent a confirmation link to your inbox. Confirm your email, then sign in to open your Driver Dashboard.'
                        : 'Connecting to your EV SmartNav Dashboard & configured vehicle profile.'}
                    </p>
                  </div>

                  <div className="w-full bg-[#F1F5F9] border border-[#E2E8F0] rounded-2xl p-4 text-left text-xs space-y-1.5 text-[#0F172A]">
                    <p className="font-bold text-[#059669] uppercase tracking-wider text-[10px]">
                      Registration Summary
                    </p>
                    <p>Owner: {driverData.fullName || driverData.email || 'EV Driver'}</p>
                    <p>
                      EV Model: {driverData.vehicleCompany || 'Generic'}{' '}
                      {driverData.vehicleModelName || 'EV'}
                    </p>
                    <p>
                      Capacity: {driverData.batteryCapacity || 'N/A'} kWh | Health:{' '}
                      {driverData.batteryHealth || '100'}%
                    </p>
                    <p>
                      Strategy: {driverData.preferredRoute} | Buffer: {driverData.minBatteryBuffer}%
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      void resetForms();
                    }}
                    className="w-full py-3 rounded-xl bg-gradient-to-r from-[#059669] to-[#047857] text-white font-semibold text-sm shadow-[0_8px_20px_rgba(5,150,105,0.25)] hover:opacity-95 transition-all"
                  >
                    {driverConfirmationPending ? 'Back to Sign In' : 'Sign Out / Disconnect'}
                  </button>
                </div>
              ) : (isGovPortal && govSuccess) || hasPendingOrRejectedApproval ? (
                /* Gov / Operator Pending Approval / Rejection Status View */
                <div className="py-4 text-center space-y-5">
                  <div className="w-16 h-16 rounded-full bg-[#D1FAE5] border border-[#D1FAE5] flex items-center justify-center mx-auto text-[#059669]">
                    <Shield className="w-8 h-8" />
                  </div>
                  <div>
                    <h2 className="text-2xl font-extrabold text-[#0F172A]">
                      {profile?.account_status === 'rejected'
                        ? 'Application Rejected'
                        : govNeedsEmailConfirm
                        ? 'Confirm Your Official Email'
                        : 'Pending Admin Approval'}
                    </h2>
                    <p className="text-sm text-[#64748B] mt-2">
                      {profile?.account_status === 'rejected'
                        ? govProfile?.review_notes ||
                          'Your Government/Operator request was declined by a platform administrator.'
                        : govNeedsEmailConfirm
                        ? 'Confirm your email via the link sent to your inbox, then sign in here to submit your invitation code for review.'
                        : 'Your Government/Operator registration has been logged securely and awaits manual administrator verification before /admin access is activated.'}
                    </p>
                  </div>

                  <div className="w-full bg-[#F1F5F9] border border-[#E2E8F0] rounded-2xl p-4 text-left text-xs space-y-1.5 text-[#0F172A]">
                    <p className="font-bold text-[#059669] uppercase tracking-wider text-[10px]">
                      Access Request Status
                    </p>
                    <p>Organization: {govProfile?.org_name || govData.orgName || 'Organization'}</p>
                    <p>
                      Applicant:{' '}
                      {profile?.full_name || govData.fullName || session?.user?.email || 'Applicant'}
                    </p>
                    <p>
                      Requested Role:{' '}
                      {profile?.requested_role || govProfile?.requested_role || govData.role}
                    </p>
                    <p>
                      Status:{' '}
                      <span className="font-bold text-[#059669]">
                        {(
                          profile?.account_status ||
                          govProfile?.approval_status ||
                          'pending_approval'
                        ).toUpperCase()}
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3">
                    {session && profile?.account_status === 'pending_approval' && (
                      <button
                        type="button"
                        onClick={() => {
                          void refreshProfile();
                        }}
                        className="flex-1 py-3 px-4 rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] hover:bg-[#D1FAE5]/60 text-[#0F172A] font-semibold text-sm flex items-center justify-center gap-2 transition-all"
                      >
                        <RefreshCw className="w-4 h-4 text-[#059669]" />
                        <span>Refresh Status</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        void resetForms();
                      }}
                      className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-[#059669] to-[#047857] text-white font-semibold text-sm shadow-[0_8px_20px_rgba(5,150,105,0.25)] hover:opacity-95 transition-all"
                    >
                      Sign Out &amp; Return
                    </button>
                  </div>
                </div>
              ) : (
                /* Standard Sign In / Sign Up / Forgot Password Views */
                <div className="space-y-5">
                  {/* Sign In / Sign Up Toggle Pill */}
                  {!forgotMode && (
                    <div className="flex justify-center">
                      <div className="inline-flex bg-[#F1F5F9] border border-[#E2E8F0] rounded-full p-1">
                        <button
                          type="button"
                          onClick={() => handleModeChange('signin')}
                          className={`px-7 py-1.5 rounded-full text-xs sm:text-sm font-semibold transition-all duration-200 ${
                            activeMode === 'signin'
                              ? 'bg-gradient-to-r from-[#059669] to-[#047857] text-white shadow-sm'
                              : 'text-[#0F172A]/75 hover:text-[#0F172A]'
                          }`}
                        >
                          Sign In
                        </button>
                        <button
                          type="button"
                          onClick={() => handleModeChange('signup')}
                          className={`px-7 py-1.5 rounded-full text-xs sm:text-sm font-semibold transition-all duration-200 ${
                            activeMode === 'signup'
                              ? 'bg-gradient-to-r from-[#059669] to-[#047857] text-white shadow-sm'
                              : 'text-[#0F172A]/75 hover:text-[#0F172A]'
                          }`}
                        >
                          Sign Up
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Dynamic Form Header */}
                  <div className="text-center space-y-1">
                    <h2 className="text-2xl font-extrabold text-[#0F172A] tracking-tight">
                      {headingTitle}
                    </h2>
                    <p className="text-sm text-[#64748B]">{headingSubtitle}</p>
                  </div>

                  {/* Auth Error Banner */}
                  {!forgotMode && activeError && (
                    <div
                      role="alert"
                      className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs font-semibold flex items-start gap-2"
                    >
                      <Shield className="w-4 h-4 shrink-0 mt-0.5 text-red-500" />
                      <span>{activeError}</span>
                    </div>
                  )}

                  {/* Forgot Password View */}
                  {forgotMode ? (
                    <form onSubmit={handlePasswordReset} className="space-y-4 pt-1">
                      {resetStatus && (
                        <div
                          role="status"
                          className={`p-3 rounded-xl text-xs font-semibold border ${
                            resetStatus.type === 'success'
                              ? 'bg-[#F1F5F9] border-[#D1FAE5] text-[#047857]'
                              : 'bg-red-50 border-red-200 text-red-700'
                          }`}
                        >
                          {resetStatus.text}
                        </div>
                      )}

                      <div>
                        <label htmlFor="reset-email" className={labelBaseClass}>
                          Registered Email
                        </label>
                        <div className="relative">
                          <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#64748B]" />
                          <input
                            id="reset-email"
                            type="email"
                            required
                            placeholder="driver@evsmartnav.com"
                            value={resetEmail}
                            onChange={(e) => setResetEmail(e.target.value)}
                            className={`${inputBaseClass} pl-10`}
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={resetLoading}
                        className="w-full py-3.5 px-6 rounded-xl bg-gradient-to-r from-[#059669] via-[#059669] to-[#047857] text-white font-semibold text-sm shadow-[0_10px_24px_rgba(5,150,105,0.28)] hover:shadow-[0_12px_28px_rgba(5,150,105,0.36)] active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-60"
                      >
                        {resetLoading ? (
                          <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        ) : (
                          <>
                            <span>Send Recovery Link</span>
                            <ArrowRight className="w-4 h-4" />
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setForgotMode(false);
                          setResetStatus(null);
                        }}
                        className="w-full py-2 text-xs font-bold text-[#059669] hover:text-[#0F172A] flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Back to Sign In</span>
                      </button>
                    </form>
                  ) : !isGovPortal ? (
                    /* ================= DRIVER PORTAL ================= */
                    driverMode === 'signin' ? (
                      <form onSubmit={handleDriverSubmit} className="space-y-4">
                        <div>
                          <label htmlFor="driver-signin-email" className={labelBaseClass}>
                            <span className="inline-flex items-center gap-1.5">
                              <Mail className="w-3.5 h-3.5 text-[#059669]" /> Email
                            </span>
                          </label>
                          <div className="relative">
                            <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#64748B]" />
                            <input
                              id="driver-signin-email"
                              type="email"
                              name="email"
                              required
                              autoComplete="email"
                              placeholder="driver@evsmartnav.com"
                              value={driverData.email}
                              onChange={handleDriverInputChange}
                              className={`${inputBaseClass} pl-10`}
                            />
                          </div>
                        </div>

                        <div>
                          <label htmlFor="driver-signin-password" className={labelBaseClass}>
                            <span className="inline-flex items-center gap-1.5">
                              <Lock className="w-3.5 h-3.5 text-[#059669]" /> Password
                            </span>
                          </label>
                          <div className="relative">
                            <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#64748B]" />
                            <input
                              id="driver-signin-password"
                              type={showDriverPassword ? 'text' : 'password'}
                              name="password"
                              required
                              autoComplete="current-password"
                              placeholder="••••••••••"
                              value={driverData.password}
                              onChange={handleDriverInputChange}
                              className={`${inputBaseClass} pl-10 pr-11`}
                            />
                            <button
                              type="button"
                              aria-label="Toggle password visibility"
                              onClick={() => setShowDriverPassword((prev) => !prev)}
                              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A] transition-colors"
                            >
                              {showDriverPassword ? (
                                <EyeOff className="w-4 h-4" />
                              ) : (
                                <Eye className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <label
                            htmlFor="driver-remember-me"
                            className="inline-flex items-center gap-2 cursor-pointer text-xs sm:text-sm font-medium text-[#0F172A]"
                          >
                            <input
                              id="driver-remember-me"
                              type="checkbox"
                              checked={rememberDriverEmail}
                              onChange={(e) => setRememberDriverEmail(e.target.checked)}
                              className="w-4 h-4 rounded border-[#E2E8F0] text-[#059669] accent-[#059669] cursor-pointer"
                            />
                            <span>Remember me</span>
                          </label>

                          <button
                            type="button"
                            onClick={() => openForgotPassword(driverData.email)}
                            className="text-xs sm:text-sm font-semibold text-[#059669] hover:text-[#0F172A] transition-colors"
                          >
                            Forgot password?
                          </button>
                        </div>

                        <button
                          type="submit"
                          id="driver-signin-btn"
                          disabled={authLoading}
                          className="w-full py-3.5 px-6 rounded-xl bg-gradient-to-r from-[#059669] via-[#059669] to-[#047857] text-white font-semibold text-sm shadow-[0_10px_24px_rgba(5,150,105,0.28)] hover:shadow-[0_14px_28px_rgba(5,150,105,0.36)] active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed mt-2"
                        >
                          {authLoading ? (
                            <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                          ) : (
                            <>
                              <span>Continue</span>
                              <ArrowRight className="w-4 h-4" />
                            </>
                          )}
                        </button>
                      </form>
                    ) : (
                      /* Driver 3-Step Sign Up Form */
                      <div className="space-y-4">
                        <div className="flex items-center gap-2">
                          {[
                            { step: 1, label: 'Personal' },
                            { step: 2, label: 'Vehicle' },
                            { step: 3, label: 'Preferences' },
                          ].map((item, idx) => (
                            <div key={item.step} className="flex-1 flex items-center gap-2">
                              <div
                                className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold transition-all ${
                                  driverStep >= item.step
                                    ? 'bg-[#059669] text-white shadow-sm'
                                    : 'bg-[#F1F5F9] border border-[#E2E8F0] text-[#64748B]'
                                }`}
                              >
                                {item.step}
                              </div>
                              <span
                                className={`text-[11px] font-semibold hidden sm:inline ${
                                  driverStep >= item.step ? 'text-[#0F172A]' : 'text-[#64748B]'
                                }`}
                              >
                                {item.label}
                              </span>
                              {idx < 2 && (
                                <div
                                  className={`flex-1 h-0.5 rounded-full ${
                                    driverStep > item.step ? 'bg-[#059669]' : 'bg-[#E2E8F0]'
                                  }`}
                                />
                              )}
                            </div>
                          ))}
                        </div>

                        <form
                          ref={driverFormRef}
                          onSubmit={handleDriverSubmit}
                          className="max-h-[310px] overflow-y-auto overflow-x-hidden pr-1.5 custom-scrollbar-light space-y-3.5"
                        >
                          {driverStep === 1 && (
                            <div className="space-y-3.5">
                              <h3 className="text-xs font-bold uppercase tracking-wider text-[#059669] flex items-center gap-1.5">
                                <User className="w-4 h-4" />
                                <span>Personal Information</span>
                              </h3>
                              <div>
                                <label className={labelBaseClass}>Full Name</label>
                                <input
                                  type="text"
                                  name="fullName"
                                  required
                                  placeholder="Aarav Sharma"
                                  value={driverData.fullName}
                                  onChange={handleDriverInputChange}
                                  className={inputBaseClass}
                                />
                              </div>
                              <div>
                                <label className={labelBaseClass}>Phone Number</label>
                                <input
                                  type="tel"
                                  name="phone"
                                  required
                                  placeholder="+91 98765 43210"
                                  value={driverData.phone}
                                  onChange={handleDriverInputChange}
                                  className={inputBaseClass}
                                />
                              </div>
                              <div>
                                <label className={labelBaseClass}>Email ID</label>
                                <input
                                  type="email"
                                  name="email"
                                  required
                                  placeholder="driver@evsmartnav.com"
                                  value={driverData.email}
                                  onChange={handleDriverInputChange}
                                  className={inputBaseClass}
                                />
                              </div>
                              <div>
                                <label className={labelBaseClass}>Password</label>
                                <div className="relative">
                                  <input
                                    type={showDriverSignupPassword ? 'text' : 'password'}
                                    name="password"
                                    required
                                    minLength={6}
                                    placeholder="••••••••"
                                    value={driverData.password}
                                    onChange={handleDriverInputChange}
                                    className={`${inputBaseClass} pr-10`}
                                  />
                                  <button
                                    type="button"
                                    aria-label="Toggle password visibility"
                                    onClick={() => setShowDriverSignupPassword((p) => !p)}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A]"
                                  >
                                    {showDriverSignupPassword ? (
                                      <EyeOff className="w-4 h-4" />
                                    ) : (
                                      <Eye className="w-4 h-4" />
                                    )}
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}

                          {driverStep === 2 && (
                            <div className="space-y-3.5">
                              <h3 className="text-xs font-bold uppercase tracking-wider text-[#059669] flex items-center gap-1.5">
                                <Car className="w-4 h-4" />
                                <span>Vehicle Information</span>
                              </h3>
                              <div className="grid grid-cols-2 gap-3">
                                <div>
                                  <label className={labelBaseClass}>Vehicle Company</label>
                                  <input
                                    type="text"
                                    name="vehicleCompany"
                                    required
                                    placeholder="Tata / Tesla"
                                    value={driverData.vehicleCompany}
                                    onChange={handleDriverInputChange}
                                    className={inputBaseClass}
                                  />
                                </div>
                                <div>
                                  <label className={labelBaseClass}>Model Name</label>
                                  <input
                                    type="text"
                                    name="vehicleModelName"
                                    required
                                    placeholder="Nexon EV / Model Y"
                                    value={driverData.vehicleModelName}
                                    onChange={handleDriverInputChange}
                                    className={inputBaseClass}
                                  />
                                </div>
                              </div>
                              <div className="grid grid-cols-2 gap-3">
                                <div>
                                  <label className={labelBaseClass}>Variant</label>
                                  <input
                                    type="text"
                                    name="vehicleVariant"
                                    required
                                    placeholder="Long Range"
                                    value={driverData.vehicleVariant}
                                    onChange={handleDriverInputChange}
                                    className={inputBaseClass}
                                  />
                                </div>
                                <div>
                                  <label className={labelBaseClass}>Mfg Year</label>
                                  <input
                                    type="number"
                                    name="manufacturingYear"
                                    required
                                    placeholder="2024"
                                    value={driverData.manufacturingYear}
                                    onChange={handleDriverInputChange}
                                    className={inputBaseClass}
                                  />
                                </div>
                              </div>
                              <div className="grid grid-cols-2 gap-3">
                                <div>
                                  <label className={labelBaseClass}>Capacity (kWh)</label>
                                  <input
                                    type="number"
                                    name="batteryCapacity"
                                    required
                                    placeholder="60"
                                    value={driverData.batteryCapacity}
                                    onChange={handleDriverInputChange}
                                    className={inputBaseClass}
                                  />
                                </div>
                                <div>
                                  <label className={labelBaseClass}>Battery Health (%)</label>
                                  <input
                                    type="number"
                                    name="batteryHealth"
                                    required
                                    placeholder="98"
                                    value={driverData.batteryHealth}
                                    onChange={handleDriverInputChange}
                                    className={inputBaseClass}
                                  />
                                </div>
                              </div>
                              <div>
                                <label className={labelBaseClass}>Total Range (km) at 100%</label>
                                <input
                                  type="number"
                                  name="totalRange"
                                  required
                                  placeholder="450"
                                  value={driverData.totalRange}
                                  onChange={handleDriverInputChange}
                                  className={inputBaseClass}
                                />
                              </div>
                            </div>
                          )}

                          {driverStep === 3 && (
                            <div className="space-y-3.5">
                              <h3 className="text-xs font-bold uppercase tracking-wider text-[#059669] flex items-center gap-1.5">
                                <Settings className="w-4 h-4" />
                                <span>Routing Preferences</span>
                              </h3>
                              <div>
                                <label className={labelBaseClass}>Preferred Route Type</label>
                                <select
                                  name="preferredRoute"
                                  value={driverData.preferredRoute}
                                  onChange={handleDriverInputChange}
                                  className={selectBaseClass}
                                >
                                  <option>Fastest</option>
                                  <option>Shortest</option>
                                  <option>Eco-Friendly</option>
                                </select>
                              </div>
                              <div>
                                <label className={labelBaseClass}>Minimum Battery Buffer (%)</label>
                                <input
                                  type="number"
                                  name="minBatteryBuffer"
                                  required
                                  placeholder="20"
                                  value={driverData.minBatteryBuffer}
                                  onChange={handleDriverInputChange}
                                  className={inputBaseClass}
                                />
                              </div>
                            </div>
                          )}
                        </form>

                        <div className="flex justify-between items-center pt-3 border-t border-[#E2E8F0]">
                          {driverStep > 1 ? (
                            <button
                              type="button"
                              onClick={() => setDriverStep((prev) => prev - 1)}
                              className="px-4 py-2 rounded-xl text-xs font-bold text-[#64748B] hover:text-[#0F172A] flex items-center gap-1.5 transition-colors"
                            >
                              <ArrowLeft className="w-3.5 h-3.5" />
                              <span>Back</span>
                            </button>
                          ) : (
                            <div />
                          )}

                          <button
                            type="button"
                            onClick={handleDriverSubmit}
                            disabled={authLoading}
                            className="px-6 py-2.5 bg-gradient-to-r from-[#059669] to-[#047857] text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-[0_6px_18px_rgba(5,150,105,0.25)] hover:opacity-95 transition-all disabled:opacity-60"
                          >
                            {authLoading && driverStep === 3 ? (
                              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin mr-1" />
                            ) : null}
                            <span>{driverStep === 3 ? 'Complete Sign Up' : 'Continue'}</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )
                  ) : /* ================= GOV / OPERATOR PORTAL ================= */
                  govMode === 'signin' ? (
                    <form onSubmit={handleGovSubmit} className="space-y-4">
                      <div>
                        <label htmlFor="gov-signin-email" className={labelBaseClass}>
                          <span className="inline-flex items-center gap-1.5">
                            <Mail className="w-3.5 h-3.5 text-[#059669]" /> Official Email ID
                          </span>
                        </label>
                        <div className="relative">
                          <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#64748B]" />
                          <input
                            id="gov-signin-email"
                            type="email"
                            name="officialEmail"
                            required
                            autoComplete="email"
                            placeholder="admin@government.gov"
                            value={govData.officialEmail}
                            onChange={handleGovInputChange}
                            className={`${inputBaseClass} pl-10`}
                          />
                        </div>
                      </div>

                      <div>
                        <label htmlFor="gov-signin-password" className={labelBaseClass}>
                          <span className="inline-flex items-center gap-1.5">
                            <Lock className="w-3.5 h-3.5 text-[#059669]" /> Password
                          </span>
                        </label>
                        <div className="relative">
                          <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#64748B]" />
                          <input
                            id="gov-signin-password"
                            type={showGovPassword ? 'text' : 'password'}
                            name="password"
                            required
                            autoComplete="current-password"
                            placeholder="••••••••••"
                            value={govData.password}
                            onChange={handleGovInputChange}
                            className={`${inputBaseClass} pl-10 pr-11`}
                          />
                          <button
                            type="button"
                            aria-label="Toggle password visibility"
                            onClick={() => setShowGovPassword((prev) => !prev)}
                            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A] transition-colors"
                          >
                            {showGovPassword ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <label
                          htmlFor="gov-remember-me"
                          className="inline-flex items-center gap-2 cursor-pointer text-xs sm:text-sm font-medium text-[#0F172A]"
                        >
                          <input
                            id="gov-remember-me"
                            type="checkbox"
                            checked={rememberGovEmail}
                            onChange={(e) => setRememberGovEmail(e.target.checked)}
                            className="w-4 h-4 rounded border-[#E2E8F0] text-[#059669] accent-[#059669] cursor-pointer"
                          />
                          <span>Remember me</span>
                        </label>

                        <button
                          type="button"
                          onClick={() => openForgotPassword(govData.officialEmail)}
                          className="text-xs sm:text-sm font-semibold text-[#059669] hover:text-[#0F172A] transition-colors"
                        >
                          Forgot password?
                        </button>
                      </div>

                      <button
                        type="submit"
                        id="gov-signin-btn"
                        disabled={authLoading}
                        className="w-full py-3.5 px-6 rounded-xl bg-gradient-to-r from-[#059669] via-[#059669] to-[#047857] text-white font-semibold text-sm shadow-[0_10px_24px_rgba(5,150,105,0.28)] hover:shadow-[0_14px_28px_rgba(5,150,105,0.36)] active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed mt-2"
                      >
                        {authLoading ? (
                          <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        ) : (
                          <>
                            <span>Continue</span>
                            <ArrowRight className="w-4 h-4" />
                          </>
                        )}
                      </button>
                    </form>
                  ) : (
                    /* Gov / Operator 3-Step Invitation Registration */
                    <div className="space-y-4">
                      <div className="flex items-center gap-2">
                        {[
                          { step: 1, label: 'Organization' },
                          { step: 2, label: 'Official' },
                          { step: 3, label: 'Role Scope' },
                        ].map((item, idx) => (
                          <div key={item.step} className="flex-1 flex items-center gap-2">
                            <div
                              className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold transition-all ${
                                govStep >= item.step
                                  ? 'bg-[#059669] text-white shadow-sm'
                                  : 'bg-[#F1F5F9] border border-[#E2E8F0] text-[#64748B]'
                              }`}
                            >
                              {item.step}
                            </div>
                            <span
                              className={`text-[11px] font-semibold hidden sm:inline ${
                                govStep >= item.step ? 'text-[#0F172A]' : 'text-[#64748B]'
                              }`}
                            >
                              {item.label}
                            </span>
                            {idx < 2 && (
                              <div
                                className={`flex-1 h-0.5 rounded-full ${
                                  govStep > item.step ? 'bg-[#059669]' : 'bg-[#E2E8F0]'
                                }`}
                              />
                            )}
                          </div>
                        ))}
                      </div>

                      <form
                        ref={govFormRef}
                        onSubmit={handleGovSubmit}
                        className="max-h-[310px] overflow-y-auto overflow-x-hidden pr-1.5 custom-scrollbar-light space-y-3.5"
                      >
                        {govStep === 1 && (
                          <div className="space-y-3.5">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-[#059669] flex items-center gap-1.5">
                              <Building2 className="w-4 h-4" />
                              <span>Organization Information</span>
                            </h3>
                            <div>
                              <label className={labelBaseClass}>Organization Name</label>
                              <input
                                type="text"
                                name="orgName"
                                required
                                placeholder="Ministry of Transit / ChargeCorp"
                                value={govData.orgName}
                                onChange={handleGovInputChange}
                                className={inputBaseClass}
                              />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                              <div>
                                <label className={labelBaseClass}>Org Type</label>
                                <select
                                  name="orgType"
                                  value={govData.orgType}
                                  onChange={handleGovInputChange}
                                  className={selectBaseClass}
                                >
                                  <option>Government</option>
                                  <option>Charging Operator</option>
                                  <option>Admin</option>
                                </select>
                              </div>
                              <div>
                                <label className={labelBaseClass}>GST Number</label>
                                <input
                                  type="text"
                                  name="gstNumber"
                                  placeholder="22AAAAA0000A1Z5"
                                  disabled={govData.orgType !== 'Charging Operator'}
                                  value={govData.gstNumber}
                                  onChange={handleGovInputChange}
                                  className={`${inputBaseClass} ${
                                    govData.orgType !== 'Charging Operator'
                                      ? 'opacity-50 cursor-not-allowed'
                                      : ''
                                  }`}
                                />
                              </div>
                            </div>
                            <div>
                              <label className={labelBaseClass}>Contact Number</label>
                              <input
                                type="tel"
                                name="orgContact"
                                required
                                placeholder="+91 11-2345-6789"
                                value={govData.orgContact}
                                onChange={handleGovInputChange}
                                className={inputBaseClass}
                              />
                            </div>
                            <div>
                              <label className={labelBaseClass}>Office Address</label>
                              <textarea
                                name="orgAddress"
                                required
                                rows={2}
                                placeholder="100 Transit Way, Metro City"
                                value={govData.orgAddress}
                                onChange={handleGovInputChange}
                                className={`${inputBaseClass} resize-none`}
                              />
                            </div>
                          </div>
                        )}

                        {govStep === 2 && (
                          <div className="space-y-3.5">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-[#059669] flex items-center gap-1.5">
                              <Briefcase className="w-4 h-4" />
                              <span>User Information</span>
                            </h3>
                            <div className="grid grid-cols-2 gap-3">
                              <div>
                                <label className={labelBaseClass}>Full Name</label>
                                <input
                                  type="text"
                                  name="fullName"
                                  required
                                  placeholder="Dr. Sarah Jenkins"
                                  value={govData.fullName}
                                  onChange={handleGovInputChange}
                                  className={inputBaseClass}
                                />
                              </div>
                              <div>
                                <label className={labelBaseClass}>Designation</label>
                                <input
                                  type="text"
                                  name="designation"
                                  required
                                  placeholder="Senior Infrastructure Officer"
                                  value={govData.designation}
                                  onChange={handleGovInputChange}
                                  className={inputBaseClass}
                                />
                              </div>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                              <div>
                                <label className={labelBaseClass}>Employee ID</label>
                                <input
                                  type="text"
                                  name="employeeId"
                                  required
                                  placeholder="EMP-88219"
                                  value={govData.employeeId}
                                  onChange={handleGovInputChange}
                                  className={inputBaseClass}
                                />
                              </div>
                              <div>
                                <label className={labelBaseClass}>Contact Number</label>
                                <input
                                  type="tel"
                                  name="contactNumber"
                                  required
                                  placeholder="+91 98765 01550"
                                  value={govData.contactNumber}
                                  onChange={handleGovInputChange}
                                  className={inputBaseClass}
                                />
                              </div>
                            </div>
                            <div>
                              <label className={labelBaseClass}>Official Email ID</label>
                              <input
                                type="email"
                                name="officialEmail"
                                required
                                placeholder="officer@government.gov"
                                value={govData.officialEmail}
                                onChange={handleGovInputChange}
                                className={inputBaseClass}
                              />
                            </div>
                            <div>
                              <label className={labelBaseClass}>Password</label>
                              <div className="relative">
                                <input
                                  type={showGovSignupPassword ? 'text' : 'password'}
                                  name="password"
                                  required
                                  minLength={6}
                                  placeholder="••••••••"
                                  value={govData.password}
                                  onChange={handleGovInputChange}
                                  className={`${inputBaseClass} pr-10`}
                                />
                                <button
                                  type="button"
                                  aria-label="Toggle password visibility"
                                  onClick={() => setShowGovSignupPassword((p) => !p)}
                                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A]"
                                >
                                  {showGovSignupPassword ? (
                                    <EyeOff className="w-4 h-4" />
                                  ) : (
                                    <Eye className="w-4 h-4" />
                                  )}
                                </button>
                              </div>
                            </div>
                          </div>
                        )}

                        {govStep === 3 && (
                          <div className="space-y-3.5">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-[#059669] flex items-center gap-1.5">
                              <Award className="w-4 h-4" />
                              <span>Role &amp; Scope Access</span>
                            </h3>
                            <div>
                              <label className={`${labelBaseClass} flex items-center gap-1.5`}>
                                <KeyRound className="w-3.5 h-3.5 text-[#059669]" /> Invitation Code
                              </label>
                              <input
                                type="text"
                                name="inviteCode"
                                required
                                placeholder="EV-GOV-XXXX"
                                value={govData.inviteCode}
                                onChange={handleGovInputChange}
                                className={`${inputBaseClass} font-mono uppercase tracking-wider border-[#059669]/50`}
                              />
                            </div>
                            <div>
                              <label className={labelBaseClass}>
                                Requested Role (Requires Admin Approval)
                              </label>
                              <select
                                name="role"
                                value={govData.role}
                                onChange={handleGovInputChange}
                                className={selectBaseClass}
                              >
                                <option>Government User</option>
                                <option>Operator User</option>
                                <option>Super Admin</option>
                              </select>
                            </div>

                            {govData.role === 'Government User' && (
                              <div className="grid grid-cols-2 gap-3">
                                <div>
                                  <label className={labelBaseClass}>State / Jurisdiction</label>
                                  <input
                                    type="text"
                                    name="state"
                                    required
                                    placeholder="Madhya Pradesh"
                                    value={govData.state}
                                    onChange={handleGovInputChange}
                                    className={inputBaseClass}
                                  />
                                </div>
                                <div>
                                  <label className={labelBaseClass}>Department Name</label>
                                  <input
                                    type="text"
                                    name="departmentName"
                                    required
                                    placeholder="DOT / Energy Board"
                                    value={govData.departmentName}
                                    onChange={handleGovInputChange}
                                    className={inputBaseClass}
                                  />
                                </div>
                              </div>
                            )}

                            {govData.role === 'Operator User' && (
                              <div className="space-y-3">
                                <div className="grid grid-cols-2 gap-3">
                                  <div>
                                    <label className={labelBaseClass}>Region</label>
                                    <input
                                      type="text"
                                      name="region"
                                      required
                                      placeholder="Central India"
                                      value={govData.region}
                                      onChange={handleGovInputChange}
                                      className={inputBaseClass}
                                    />
                                  </div>
                                  <div>
                                    <label className={labelBaseClass}>Operator Name</label>
                                    <input
                                      type="text"
                                      name="operatorName"
                                      required
                                      placeholder="ChargeCorp Ltd"
                                      value={govData.operatorName}
                                      onChange={handleGovInputChange}
                                      className={inputBaseClass}
                                    />
                                  </div>
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                  <div>
                                    <label className={labelBaseClass}>No. of Stations</label>
                                    <input
                                      type="number"
                                      name="numChargingStations"
                                      required
                                      placeholder="45"
                                      value={govData.numChargingStations}
                                      onChange={handleGovInputChange}
                                      className={inputBaseClass}
                                    />
                                  </div>
                                  <div>
                                    <label className={labelBaseClass}>Assigned Station IDs</label>
                                    <input
                                      type="text"
                                      name="stationIds"
                                      required
                                      placeholder="ST-102, ST-109"
                                      value={govData.stationIds}
                                      onChange={handleGovInputChange}
                                      className={inputBaseClass}
                                    />
                                  </div>
                                </div>

                                <div>
                                  <label className={labelBaseClass}>Service Areas</label>
                                  <input
                                    type="text"
                                    name="serviceAreas"
                                    required
                                    placeholder="Indore, Bhopal"
                                    value={govData.serviceAreas}
                                    onChange={handleGovInputChange}
                                    className={inputBaseClass}
                                  />
                                </div>
                              </div>
                            )}

                            {govData.role === 'Super Admin' && (
                              <div>
                                <label className={labelBaseClass}>Access Clearance Level</label>
                                <select
                                  name="accessLevel"
                                  value={govData.accessLevel}
                                  onChange={handleGovInputChange}
                                  className={selectBaseClass}
                                >
                                  <option>L1 - Read Only</option>
                                  <option>L2 - Operator Operations</option>
                                  <option>L3 - Fully Unrestricted Security root</option>
                                </select>
                              </div>
                            )}
                          </div>
                        )}
                      </form>

                      <div className="flex justify-between items-center pt-3 border-t border-[#E2E8F0]">
                        {govStep > 1 ? (
                          <button
                            type="button"
                            onClick={() => setGovStep((prev) => prev - 1)}
                            className="px-4 py-2 rounded-xl text-xs font-bold text-[#64748B] hover:text-[#0F172A] flex items-center gap-1.5 transition-colors"
                          >
                            <ArrowLeft className="w-3.5 h-3.5" />
                            <span>Back</span>
                          </button>
                        ) : (
                          <div />
                        )}

                        <button
                          type="button"
                          onClick={handleGovSubmit}
                          disabled={authLoading}
                          className="px-6 py-2.5 bg-gradient-to-r from-[#059669] to-[#047857] text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-[0_6px_18px_rgba(5,150,105,0.25)] hover:opacity-95 transition-all disabled:opacity-60"
                        >
                          {authLoading && govStep === 3 ? (
                            <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin mr-1" />
                          ) : null}
                          <span>{govStep === 3 ? 'Submit Application' : 'Continue'}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Honest Auth Security Footer (no unconfigured OAuth providers) */}
                  <div className="pt-3 border-t border-[#E2E8F0]/80 flex items-center justify-center gap-2 text-[11px] font-medium text-[#64748B]">
                    <Shield className="w-3.5 h-3.5 text-[#059669]" />
                    <span>Secured by Supabase Auth &amp; Role-Based Access Control</span>
                  </div>
                </div>
              )}
            </div>
    </div>
  );
}
