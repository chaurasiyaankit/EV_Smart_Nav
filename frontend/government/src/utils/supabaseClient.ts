import { createClient } from '@supabase/supabase-js';

const runtimeEnv = (window as { __EV_ENV__?: Record<string, string | undefined> }).__EV_ENV__ || {};
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || runtimeEnv.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || runtimeEnv.VITE_SUPABASE_ANON_KEY || '';

if (!supabaseUrl || !supabaseAnonKey) {
  console.error(
    'Supabase credentials missing in Government Portal. Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.'
  );
}

export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder-key'
);

export type CanonicalRole = 'driver' | 'operator' | 'government' | 'admin';

export function normalizeRole(rawRole?: string | null): CanonicalRole {
  const val = String(rawRole || 'driver').trim().toLowerCase();
  if (val === 'gov' || val === 'government' || val === 'government user' || val === 'gov_user' || val === 'gov official') {
    return 'government';
  }
  if (val === 'operator' || val === 'operator user' || val === 'charging operator' || val === 'station operator') {
    return 'operator';
  }
  if (val === 'admin' || val === 'super admin' || val === 'super_admin' || val === 'gov_admin') {
    return 'admin';
  }
  return 'driver';
}

export async function authFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const buildHeaders = (token?: string) => {
    const headers = new Headers(init.headers || {});
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    return headers;
  };

  const { data: sessionData } = await supabase.auth.getSession();
  let token = sessionData.session?.access_token;
  let resp = await fetch(input, { ...init, headers: buildHeaders(token) });

  if (resp.status === 401) {
    const { data: refreshed } = await supabase.auth.refreshSession();
    token = refreshed.session?.access_token;
    if (token) {
      resp = await fetch(input, { ...init, headers: buildHeaders(token) });
    }
  }
  return resp;
}
