import { createClient } from '@supabase/supabase-js';

const runtimeEnv = (window as any).__EV_ENV__ || {};
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || runtimeEnv.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || runtimeEnv.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.error(
    '⚠️ Supabase credentials missing!\n' +
    'Please set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your .env file.\n' +
    'Get these from: Supabase Dashboard → Settings → API'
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
  const makeHeaders = (token?: string) => {
    const headers = new Headers(init.headers || {});
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    return headers;
  };

  const { data: sessionData } = await supabase.auth.getSession();
  let token = sessionData.session?.access_token;
  let resp = await fetch(input, { ...init, headers: makeHeaders(token) });

  if (resp.status === 401) {
    const { data: refreshed } = await supabase.auth.refreshSession();
    token = refreshed.session?.access_token;
    if (token) {
      resp = await fetch(input, { ...init, headers: makeHeaders(token) });
    }
  }
  return resp;
}

// ---------- Type Definitions ----------

export interface Profile {
  id: string;
  full_name: string | null;
  phone: string | null;
  role: CanonicalRole | 'gov';
  requested_role?: string | null;
  account_status?: 'active' | 'pending_approval' | 'rejected' | 'suspended' | string;
  avatar_url: string | null;
  preferred_route: string;
  min_battery_buffer: number;
  eco_points: number;
  created_at: string;
  updated_at: string;
}

export interface Vehicle {
  id: string;
  user_id: string;
  company: string;
  model_name: string;
  variant: string | null;
  manufacturing_year: number | null;
  battery_capacity_kwh: number | null;
  battery_health_pct: number | null;
  connector_type: string;
  total_range_km?: number | null;
  created_at: string;
}

export interface ChargingStation {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  address: string | null;
  connector_types: string[];
  power_kw: number;
  total_slots: number;
  available_slots: number;
  price_per_kwh: number;
  rating: number;
  station_type: 'Fast' | 'Slow' | 'Ultra-Fast';
  operator_name: string | null;
  is_active: boolean;
  created_at: string;
}

export interface Trip {
  id: string;
  user_id: string;
  source_name: string | null;
  destination_name: string | null;
  source_lat: number | null;
  source_lng: number | null;
  destination_lat: number | null;
  destination_lng: number | null;
  distance_km: number | null;
  duration_minutes: number | null;
  battery_start_pct: number | null;
  battery_end_pct: number | null;
  charging_stops: number;
  estimated_cost: number | null;
  route_geojson: any;
  created_at: string;
}

export interface GovProfile {
  id: string;
  org_name: string | null;
  org_type: string | null;
  gst_number: string | null;
  org_contact: string | null;
  org_address: string | null;
  designation: string | null;
  employee_id: string | null;
  department_name: string | null;
  state?: string | null;
  region: string | null;
  assigned_stations: string | null;
  access_level: string;
  num_charging_stations: number;
  service_areas: string | null;
  requested_role?: string | null;
  approval_status?: 'pending' | 'approved' | 'rejected' | string;
  invite_code_used?: string | null;
  review_notes?: string | null;
}

export interface SlotBayAvailability {
  slot_number: number;
  available: boolean;
  booked_until: string | null;
}

export interface StationAvailabilityResponse {
  station_id: string;
  station_name: string;
  is_active: boolean;
  total_slots: number;
  available_slots_count: number;
  power_kw: number;
  price_per_kwh: number;
  connector_types: string[];
  start_time: string;
  end_time: string;
  slots: SlotBayAvailability[];
}

export interface SlotBooking {
  id: string;
  user_id: string;
  station_id: string;
  slot_number: number;
  connector_type: string;
  start_time: string;
  end_time: string;
  status: 'confirmed' | 'cancelled' | 'completed';
  estimated_kwh: number | null;
  estimated_cost: number | null;
  booking_code: string;
  created_at: string;
  updated_at?: string;
  charging_stations?: {
    id: string;
    name: string;
    address: string | null;
    power_kw: number;
    price_per_kwh: number;
    station_type: string;
    operator_name: string | null;
    total_slots: number;
  };
}
