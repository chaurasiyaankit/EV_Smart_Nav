import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { Session, User, AuthError } from '@supabase/supabase-js';
import { authFetch, normalizeRole, supabase } from '../lib/supabase';
import type { Profile, Vehicle, GovProfile } from '../lib/supabase';

export interface GovRegistrationPayload {
  invite_code: string;
  requested_role: 'operator' | 'government' | 'admin';
  org_name: string;
  org_type: string;
  gst_number?: string;
  org_contact?: string;
  org_address?: string;
  designation?: string;
  employee_id?: string;
  department_name?: string;
  state?: string;
  region?: string;
  assigned_stations?: string;
  access_level?: string;
  num_charging_stations?: number;
  service_areas?: string;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  vehicle: Vehicle | null;
  govProfile: GovProfile | null;
  loading: boolean;

  signIn: (email: string, password: string) => Promise<{ error: AuthError | null; user?: User | null }>;
  signUp: (
    email: string,
    password: string,
    metadata?: Record<string, any>
  ) => Promise<{ error: AuthError | null; needsConfirmation?: boolean }>;
  signOut: () => Promise<void>;

  updateProfile: (data: Partial<Profile>) => Promise<{ error: any }>;
  upsertVehicle: (data: Partial<Vehicle>) => Promise<{ error: any }>;
  upsertGovProfile: (data: Partial<GovProfile>) => Promise<{ error: any }>;
  submitGovRegistration: (
    payload: GovRegistrationPayload
  ) => Promise<{ error: string | null; registration?: any }>;

  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [govProfile, setGovProfile] = useState<GovProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const inFlightFetchRef = useRef<{ userId: string; promise: Promise<void> } | null>(null);

  const fetchUserData = useCallback(async (userId: string) => {
    if (inFlightFetchRef.current && inFlightFetchRef.current.userId === userId) {
      return inFlightFetchRef.current.promise;
    }

    const work = (async () => {
      try {
        const {
          data: { user: currentUser },
        } = await supabase.auth.getUser();
        const metadata = currentUser?.user_metadata || {};

        let { data: profileData, error: profileReadErr } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', userId)
          .maybeSingle();

        if (!profileData && !profileReadErr) {
          // Only provision default 'driver' profile if trigger hasn't created it; never escalate role from metadata
          const { data: newProfile, error: profileErr } = await supabase
            .from('profiles')
            .upsert({
              id: userId,
              full_name: metadata.full_name || null,
              phone: metadata.phone || null,
              role: 'driver',
              preferred_route: metadata.preferred_route || 'Fastest',
              min_battery_buffer: metadata.min_battery_buffer || 20,
              eco_points: 0,
            })
            .select()
            .maybeSingle();

          if (profileErr) {
            console.error('Error provisioning profile:', profileErr);
          } else {
            profileData = newProfile;
          }
        }

        if (profileData) {
          let normalizedRole = normalizeRole(profileData.role);
          const appRole = normalizeRole((currentUser?.app_metadata as Record<string, any> | undefined)?.role);
          if (normalizedRole === 'driver' && ['operator', 'government', 'admin'].includes(appRole)) {
            normalizedRole = appRole;
          }
          const resolvedProfile: Profile = {
            ...(profileData as Profile),
            role: normalizedRole,
            account_status: (profileData as any).account_status || 'active',
          };
          setProfile(resolvedProfile);

          if (normalizedRole === 'driver') {
            let { data: vehicleData } = await supabase
              .from('vehicles')
              .select('*')
              .eq('user_id', userId)
              .order('created_at', { ascending: false })
              .limit(1)
              .maybeSingle();

            if (!vehicleData && metadata.vehicle_company) {
              const { data: newVehicle, error: vehicleErr } = await supabase
                .from('vehicles')
                .insert({
                  user_id: userId,
                  company: metadata.vehicle_company,
                  model_name: metadata.vehicle_model || '',
                  variant: metadata.vehicle_variant || null,
                  manufacturing_year: metadata.manufacturing_year || null,
                  battery_capacity_kwh: metadata.battery_capacity || null,
                  battery_health_pct: metadata.battery_health || null,
                  total_range_km: metadata.total_range || null,
                  connector_type: metadata.connector_type || 'Type 2',
                })
                .select()
                .maybeSingle();

              if (vehicleErr) {
                console.error('Error provisioning vehicle:', vehicleErr);
              } else {
                vehicleData = newVehicle;
              }
            }

            if (vehicleData) setVehicle(vehicleData as Vehicle);
          }

          if (
            ['operator', 'government', 'admin'].includes(normalizedRole) ||
            resolvedProfile.requested_role ||
            resolvedProfile.account_status !== 'active'
          ) {
            const { data: govData } = await supabase
              .from('gov_profiles')
              .select('*')
              .eq('id', userId)
              .maybeSingle();

            if (govData) {
              setGovProfile(govData as GovProfile);
            } else {
              setGovProfile(null);
            }
          } else {
            setGovProfile(null);
          }
        }
      } catch (err) {
        console.error('Error fetching user data:', err);
      } finally {
        if (inFlightFetchRef.current?.userId === userId) {
          inFlightFetchRef.current = null;
        }
      }
    })();

    inFlightFetchRef.current = { userId, promise: work };
    return work;
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data: { session: existingSession } }) => {
      setSession(existingSession);
      setUser(existingSession?.user ?? null);

      if (existingSession?.user) {
        await fetchUserData(existingSession.user.id);
      }
      setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, newSession) => {
      setSession(newSession);
      setUser(newSession?.user ?? null);

      if (newSession?.user) {
        await fetchUserData(newSession.user.id);
      } else {
        setProfile(null);
        setVehicle(null);
        setGovProfile(null);
      }
      setLoading(false);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [fetchUserData]);

  const signIn = async (email: string, password: string) => {
    setLoading(true);
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (!error && data.session) {
      setSession(data.session);
      setUser(data.session.user);
      await fetchUserData(data.session.user.id);
    }
    setLoading(false);
    return { error, user: data?.user ?? null };
  };

  const signUp = async (email: string, password: string, metadata?: Record<string, any>) => {
    setLoading(true);
    // Strip any client-supplied role key so signup metadata can never imply privilege
    const safeMetadata = { ...(metadata || {}) };
    delete safeMetadata.role;

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: safeMetadata,
      },
    });

    if (!error && data.user) {
      if (data.session && safeMetadata.vehicle_company) {
        try {
          await supabase.from('vehicles').insert({
            user_id: data.user.id,
            company: safeMetadata.vehicle_company,
            model_name: safeMetadata.vehicle_model || '',
            variant: safeMetadata.vehicle_variant || null,
            manufacturing_year: safeMetadata.manufacturing_year || null,
            battery_capacity_kwh: safeMetadata.battery_capacity || null,
            battery_health_pct: safeMetadata.battery_health || null,
            total_range_km: safeMetadata.total_range || null,
            connector_type: safeMetadata.connector_type || 'Type 2',
          });
        } catch (dbErr) {
          console.warn('Initial vehicle insert deferred:', dbErr);
        }
      }

      const needsConfirmation = !data.session;
      if (data.session) {
        setSession(data.session);
        setUser(data.session.user);
        await fetchUserData(data.session.user.id);
      }

      setLoading(false);
      return { error: null, needsConfirmation };
    }

    setLoading(false);
    return { error };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setSession(null);
    setProfile(null);
    setVehicle(null);
    setGovProfile(null);
  };

  const updateProfile = async (data: Partial<Profile>) => {
    if (!user) return { error: 'Not authenticated' };
    // Never allow client code to mutate role, account_status, or eco_points directly
    const { role: _r, account_status: _s, eco_points: _e, ...safeUpdates } = data as any;
    const { error } = await supabase
      .from('profiles')
      .update({ ...safeUpdates, updated_at: new Date().toISOString() })
      .eq('id', user.id);

    if (!error) await fetchUserData(user.id);
    return { error };
  };

  const upsertVehicle = async (data: Partial<Vehicle>) => {
    if (!user) return { error: 'Not authenticated' };
    const { error } = await supabase
      .from('vehicles')
      .upsert({ ...data, user_id: user.id });

    if (!error) await fetchUserData(user.id);
    return { error };
  };

  const upsertGovProfile = async (data: Partial<GovProfile>) => {
    if (!user) return { error: 'Not authenticated' };
    const { approval_status: _a, reviewed_by: _rb, reviewed_at: _ra, ...safeData } = data as any;
    const { error } = await supabase
      .from('gov_profiles')
      .upsert({ ...safeData, id: user.id });

    if (!error) await fetchUserData(user.id);
    return { error };
  };

  const submitGovRegistration = async (payload: GovRegistrationPayload) => {
    if (!user) return { error: 'You must be signed in to submit an elevated registration.' };
    try {
      const resp = await authFetch('/api/auth/gov-registration', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        return { error: String(body?.detail || 'Failed to submit registration request.') };
      }
      await fetchUserData(user.id);
      return { error: null, registration: body };
    } catch (err: any) {
      return { error: err?.message || 'Network error submitting registration.' };
    }
  };

  const refreshProfile = async () => {
    if (user) await fetchUserData(user.id);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        vehicle,
        govProfile,
        loading,
        signIn,
        signUp,
        signOut,
        updateProfile,
        upsertVehicle,
        upsertGovProfile,
        submitGovRegistration,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
