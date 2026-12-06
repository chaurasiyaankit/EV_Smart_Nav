-- ============================================
-- EV SmartNav — Unified Supabase Database Schema
-- Run this in: Supabase Dashboard -> SQL Editor
-- ============================================

-- 1. Enable PostGIS and btree_gist extensions (for geospatial & overlap-exclusion constraints)
create extension if not exists postgis;
create extension if not exists btree_gist;

-- ============================================
-- 2. Profiles Table (extends Supabase auth.users)
-- ============================================
create table if not exists profiles (
  id uuid references auth.users on delete cascade primary key,
  full_name text,
  phone text,
  role text check (role in ('driver', 'operator', 'government', 'admin')) default 'driver',
  account_status text check (account_status in ('active', 'pending_approval', 'rejected', 'suspended')) default 'active',
  requested_role text,
  avatar_url text,
  preferred_route text default 'Fastest',
  min_battery_buffer integer default 20,
  eco_points integer default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table profiles enable row level security;

create or replace function public.is_active_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and account_status = 'active'
  );
$$;

create or replace function public.has_active_elevated_role()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('operator', 'government', 'admin') and account_status = 'active'
  );
$$;

drop policy if exists "Users can view own profile" on profiles;
create policy "Users can view own profile"
  on profiles for select
  using (auth.uid() = id);

drop policy if exists "Admins can view all profiles" on profiles;
create policy "Admins can view all profiles"
  on profiles for select
  using (public.is_active_admin());

drop policy if exists "Users can insert own profile" on profiles;
create policy "Users can insert own profile"
  on profiles for insert
  with check (auth.uid() = id);

drop policy if exists "Users can update own profile" on profiles;
create policy "Users can update own profile"
  on profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Prevent clients from escalating role, account_status, or eco_points directly
create or replace function public.prevent_profile_privilege_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_jwt_role text := current_setting('request.jwt.claim.role', true);
  v_bypass text := current_setting('app.bypass_profile_guard', true);
begin
  if auth.uid() is not null
     and v_jwt_role is distinct from 'service_role'
     and v_bypass is distinct from 'on' then
    if new.role is distinct from old.role then
      raise exception 'Insufficient privileges to modify profile role' using errcode = '42501';
    end if;
    if new.account_status is distinct from old.account_status then
      raise exception 'Insufficient privileges to modify account_status' using errcode = '42501';
    end if;
    if new.eco_points is distinct from old.eco_points then
      raise exception 'Insufficient privileges to modify eco_points directly' using errcode = '42501';
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_prevent_profile_privilege_escalation on public.profiles;
create trigger trg_prevent_profile_privilege_escalation
  before update on public.profiles
  for each row execute function public.prevent_profile_privilege_escalation();

-- Auto-create a profile row when a new user signs up (never trusts client role metadata)
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, full_name, phone, role, account_status)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    coalesce(new.raw_user_meta_data->>'phone', ''),
    'driver',
    'active'
  )
  on conflict (id) do nothing;
  return new;
end;
$$ language plpgsql security definer set search_path = public;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================
-- 3. Vehicles Table (Part 1 Driver Portal)
-- ============================================
create table if not exists vehicles (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references profiles(id) on delete cascade not null,
  company text not null,
  model_name text not null,
  variant text,
  manufacturing_year integer,
  battery_capacity_kwh numeric,
  battery_health_pct numeric default 100,
  total_range_km numeric,
  connector_type text default 'Type 2',
  created_at timestamptz default now()
);

alter table vehicles enable row level security;

create policy "Users can view own vehicles"
  on vehicles for select
  using (auth.uid() = user_id);

create policy "Users can insert own vehicles"
  on vehicles for insert
  with check (auth.uid() = user_id);

create policy "Users can update own vehicles"
  on vehicles for update
  using (auth.uid() = user_id);

create policy "Users can delete own vehicles"
  on vehicles for delete
  using (auth.uid() = user_id);

-- ============================================
-- 4. Charging Stations Table (Part 1 Driver Portal)
-- ============================================
create table if not exists charging_stations (
  id uuid default gen_random_uuid() primary key,
  name text not null,
  latitude double precision not null,
  longitude double precision not null,
  address text,
  connector_types text[] default '{"Type 2"}',
  power_kw numeric default 50,
  total_slots integer default 4,
  available_slots integer default 4,
  price_per_kwh numeric default 18,
  rating numeric default 4.0,
  station_type text check (station_type in ('Fast', 'Slow', 'Ultra-Fast')) default 'Fast',
  operator_name text,
  is_active boolean default true,
  location geography(Point, 4326),
  created_at timestamptz default now()
);

create or replace function public.sync_charging_station_location()
returns trigger
language plpgsql
as $$
begin
  if new.longitude is not null and new.latitude is not null then
    new.location := ST_SetSRID(ST_MakePoint(new.longitude, new.latitude), 4326)::geography;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_sync_charging_station_location on charging_stations;
create trigger trg_sync_charging_station_location
  before insert or update of latitude, longitude on charging_stations
  for each row execute function public.sync_charging_station_location();

create index if not exists idx_charging_stations_location_gist
  on charging_stations using gist (location);

create index if not exists idx_vehicles_user_id on vehicles (user_id);

alter table charging_stations enable row level security;

drop policy if exists "Anyone can view active stations" on charging_stations;
create policy "Anyone can view active stations"
  on charging_stations for select
  using (true);

drop policy if exists "Gov users can insert stations" on charging_stations;
create policy "Gov users can insert stations"
  on charging_stations for insert
  with check (public.has_active_elevated_role());

drop policy if exists "Gov users can update stations" on charging_stations;
create policy "Gov users can update stations"
  on charging_stations for update
  using (public.has_active_elevated_role());

drop policy if exists "Gov users can delete stations" on charging_stations;
create policy "Gov users can delete stations"
  on charging_stations for delete
  using (
    exists (
      select 1 from profiles
      where id = auth.uid() and account_status = 'active' and role in ('government', 'admin')
    )
  );

-- ============================================
-- 5. Trips Table (Part 1 Driver Portal)
-- ============================================
create table if not exists trips (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references profiles(id) on delete cascade not null,
  source_name text,
  destination_name text,
  source_lat double precision,
  source_lng double precision,
  destination_lat double precision,
  destination_lng double precision,
  distance_km numeric,
  duration_minutes integer,
  battery_start_pct numeric,
  battery_end_pct numeric,
  charging_stops integer default 0,
  estimated_cost numeric,
  route_geojson jsonb,
  created_at timestamptz default now()
);

create index if not exists idx_trips_user_created on trips (user_id, created_at desc);

alter table trips enable row level security;

create policy "Users can view own trips"
  on trips for select
  using (auth.uid() = user_id);

create policy "Users can insert own trips"
  on trips for insert
  with check (auth.uid() = user_id);

create policy "Users can delete own trips"
  on trips for delete
  using (auth.uid() = user_id);

-- ============================================
-- 6. Invitations & Gov Profiles Table (Unified Auth -> Part 2)
-- ============================================
create table if not exists gov_invitations (
  id uuid default gen_random_uuid() primary key,
  code text unique not null,
  allowed_role text not null check (allowed_role in ('operator', 'government', 'admin')),
  org_name text,
  max_uses integer not null default 1 check (max_uses >= 1),
  uses_count integer not null default 0 check (uses_count >= 0),
  is_active boolean not null default true,
  expires_at timestamptz,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz default now()
);

alter table gov_invitations enable row level security;

drop policy if exists "Admins can manage gov invitations" on gov_invitations;
create policy "Admins can manage gov invitations"
  on gov_invitations for all
  using (public.is_active_admin())
  with check (public.is_active_admin());

create table if not exists gov_profiles (
  id uuid references profiles(id) on delete cascade primary key,
  org_name text,
  org_type text,
  gst_number text,
  org_contact text,
  org_address text,
  designation text,
  employee_id text,
  department_name text,
  state text,
  region text,
  assigned_stations text,
  access_level text default 'L1',
  num_charging_stations integer default 0,
  service_areas text,
  requested_role text check (requested_role is null or requested_role in ('operator', 'government', 'admin')),
  approval_status text not null default 'pending' check (approval_status in ('pending', 'approved', 'rejected')),
  invitation_id uuid references gov_invitations(id) on delete set null,
  invite_code_used text,
  reviewed_by uuid references profiles(id) on delete set null,
  reviewed_at timestamptz,
  review_notes text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table gov_profiles enable row level security;

drop policy if exists "Gov users can view own gov profile" on gov_profiles;
create policy "Gov users can view own gov profile"
  on gov_profiles for select
  using (auth.uid() = id);

drop policy if exists "Admins can view all gov profiles" on gov_profiles;
create policy "Admins can view all gov profiles"
  on gov_profiles for select
  using (public.is_active_admin());

drop policy if exists "Gov users can insert own gov profile" on gov_profiles;
create policy "Gov users can insert own gov profile"
  on gov_profiles for insert
  with check (auth.uid() = id);

drop policy if exists "Gov users can update own gov profile" on gov_profiles;
create policy "Gov users can update own gov profile"
  on gov_profiles for update
  using (auth.uid() = id);

create or replace function public.prevent_gov_profile_self_approval()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_jwt_role text := current_setting('request.jwt.claim.role', true);
  v_bypass text := current_setting('app.bypass_profile_guard', true);
begin
  if auth.uid() is not null
     and v_jwt_role is distinct from 'service_role'
     and v_bypass is distinct from 'on' then
    if tg_op = 'INSERT' then
      new.approval_status := 'pending';
      new.reviewed_by := null;
      new.reviewed_at := null;
    elsif tg_op = 'UPDATE' then
      if new.approval_status is distinct from old.approval_status
         or new.reviewed_by is distinct from old.reviewed_by
         or new.reviewed_at is distinct from old.reviewed_at
         or new.invitation_id is distinct from old.invitation_id then
        raise exception 'Insufficient privileges to modify gov_profiles approval state' using errcode = '42501';
      end if;
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_prevent_gov_profile_self_approval on public.gov_profiles;
create trigger trg_prevent_gov_profile_self_approval
  before insert or update on public.gov_profiles
  for each row execute function public.prevent_gov_profile_self_approval();

create or replace function public.submit_gov_registration(
  p_invite_code text,
  p_requested_role text,
  p_org_name text,
  p_org_type text default 'Government',
  p_gst_number text default null,
  p_org_contact text default null,
  p_org_address text default null,
  p_designation text default null,
  p_employee_id text default null,
  p_department_name text default null,
  p_state text default null,
  p_region text default null,
  p_assigned_stations text default null,
  p_access_level text default 'L1',
  p_num_charging_stations integer default 0,
  p_service_areas text default null
)
returns public.gov_profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_inv public.gov_invitations;
  v_row public.gov_profiles;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_requested_role not in ('operator', 'government', 'admin') then
    raise exception 'Invalid requested role' using errcode = '22023';
  end if;

  select * into v_inv
    from public.gov_invitations
    where upper(trim(code)) = upper(trim(coalesce(p_invite_code, '')))
    for update;

  if not found then
    raise exception 'Invalid invitation code' using errcode = 'P0002';
  end if;
  if not v_inv.is_active or (v_inv.expires_at is not null and v_inv.expires_at <= now()) then
    raise exception 'Invitation code is inactive or expired' using errcode = 'P0001';
  end if;
  if v_inv.uses_count >= v_inv.max_uses then
    raise exception 'Invitation code usage limit reached' using errcode = 'P0001';
  end if;
  if v_inv.allowed_role <> 'admin' and v_inv.allowed_role <> p_requested_role then
    raise exception 'Invitation code is not valid for role %', p_requested_role using errcode = '42501';
  end if;

  update public.gov_invitations set uses_count = uses_count + 1 where id = v_inv.id;
  perform set_config('app.bypass_profile_guard', 'on', true);

  update public.profiles
    set role = 'driver',
        requested_role = p_requested_role,
        account_status = 'pending_approval',
        updated_at = now()
    where id = v_user_id;

  insert into public.gov_profiles (
    id, org_name, org_type, gst_number, org_contact, org_address,
    designation, employee_id, department_name, state, region,
    assigned_stations, access_level, num_charging_stations, service_areas,
    requested_role, approval_status, invitation_id, invite_code_used
  )
  values (
    v_user_id, p_org_name, coalesce(nullif(p_org_type, ''), 'Government'), p_gst_number, p_org_contact, p_org_address,
    p_designation, p_employee_id, p_department_name, p_state, p_region,
    p_assigned_stations, coalesce(nullif(p_access_level, ''), 'L1'), coalesce(p_num_charging_stations, 0), p_service_areas,
    p_requested_role, 'pending', v_inv.id, upper(trim(p_invite_code))
  )
  on conflict (id) do update set
    org_name = excluded.org_name, org_type = excluded.org_type, gst_number = excluded.gst_number,
    org_contact = excluded.org_contact, org_address = excluded.org_address, designation = excluded.designation,
    employee_id = excluded.employee_id, department_name = excluded.department_name, state = excluded.state,
    region = excluded.region, assigned_stations = excluded.assigned_stations, access_level = excluded.access_level,
    num_charging_stations = excluded.num_charging_stations, service_areas = excluded.service_areas,
    requested_role = excluded.requested_role, approval_status = 'pending',
    invitation_id = excluded.invitation_id, invite_code_used = excluded.invite_code_used,
    reviewed_by = null, reviewed_at = null, review_notes = null, updated_at = now()
  returning * into v_row;
  return v_row;
end;
$$;

grant execute on function public.submit_gov_registration(text, text, text, text, text, text, text, text, text, text, text, text, text, text, integer, text) to authenticated;

create or replace function public.review_gov_registration(
  p_target_user_id uuid,
  p_approved boolean,
  p_assigned_role text default null,
  p_review_notes text default null
)
returns public.gov_profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_req_role text;
  v_final_role text;
  v_row public.gov_profiles;
begin
  if not public.is_active_admin() then
    raise exception 'Admin privileges required for manual registration approval' using errcode = '42501';
  end if;

  select requested_role into v_req_role from public.gov_profiles where id = p_target_user_id;
  if not found then
    raise exception 'Government/Operator application not found' using errcode = 'P0002';
  end if;

  v_final_role := coalesce(nullif(p_assigned_role, ''), v_req_role, 'operator');
  if v_final_role not in ('operator', 'government', 'admin') then
    raise exception 'Invalid assigned role' using errcode = '22023';
  end if;

  perform set_config('app.bypass_profile_guard', 'on', true);

  if p_approved then
    update public.profiles set role = v_final_role, account_status = 'active', updated_at = now() where id = p_target_user_id;
    update public.gov_profiles set approval_status = 'approved', requested_role = v_final_role, reviewed_by = v_admin_id, reviewed_at = now(), review_notes = p_review_notes, updated_at = now() where id = p_target_user_id returning * into v_row;
  else
    update public.profiles set role = 'driver', account_status = 'rejected', updated_at = now() where id = p_target_user_id;
    update public.gov_profiles set approval_status = 'rejected', reviewed_by = v_admin_id, reviewed_at = now(), review_notes = p_review_notes, updated_at = now() where id = p_target_user_id returning * into v_row;
  end if;
  return v_row;
end;
$$;

grant execute on function public.review_gov_registration(uuid, boolean, text, text) to authenticated;

-- ============================================
-- 7. Part 2 Infrastructure AI Tables
-- ============================================

-- 7a. Regional EV Demand Heatmap Data
create table if not exists ev_zone_demand (
  id bigserial primary key,
  zone_name text not null,
  ev_registrations integer not null default 0,
  charger_count integer not null default 0,
  created_at timestamptz default now()
);

alter table ev_zone_demand enable row level security;

create policy "Anyone can view zone demand"
  on ev_zone_demand for select
  using (true);

-- 7b. Legacy Infrastructure Charging Stations (Deprecated — unified onto charging_stations)
create table if not exists ev_charging_stations (
  id uuid default gen_random_uuid() primary key,
  name text not null,
  latitude double precision not null,
  longitude double precision not null,
  address text,
  connector_types text[] default '{"CCS2","Type 2"}',
  power_kw numeric default 50,
  total_slots integer default 4,
  available_slots integer default 4,
  price_per_kwh numeric default 18,
  rating numeric default 4.5,
  station_type text check (station_type in ('Fast', 'Slow', 'Ultra-Fast')) default 'Fast',
  operator_name text,
  is_active boolean default true,
  created_at timestamptz default now()
);

alter table ev_charging_stations enable row level security;

drop policy if exists "Anyone can view infrastructure stations" on ev_charging_stations;
create policy "Anyone can view infrastructure stations"
  on ev_charging_stations for select
  using (true);

drop policy if exists "Anyone can insert infrastructure stations in demo mode" on ev_charging_stations;
drop policy if exists "Verified gov users can insert legacy infrastructure stations" on ev_charging_stations;
create policy "Verified gov users can insert legacy infrastructure stations"
  on ev_charging_stations for insert
  with check (public.has_active_elevated_role());

-- 7c. AI Placement Recommendations
create table if not exists ev_placement_recommendations (
  id bigserial primary key,
  location_name text not null,
  lat double precision not null,
  lng double precision not null,
  estimated_cost_lakhs numeric,
  projected_roi_pct numeric,
  ai_score numeric,
  created_at timestamptz default now()
);

alter table ev_placement_recommendations enable row level security;

drop policy if exists "Anyone can manage placement recommendations in demo mode" on ev_placement_recommendations;
drop policy if exists "Anyone can view placement recommendations" on ev_placement_recommendations;
create policy "Anyone can view placement recommendations"
  on ev_placement_recommendations for select
  using (true);

drop policy if exists "Verified gov users can manage placement recommendations" on ev_placement_recommendations;
create policy "Verified gov users can manage placement recommendations"
  on ev_placement_recommendations for all
  using (public.has_active_elevated_role())
  with check (public.has_active_elevated_role());

-- ============================================
-- 8. Seed Data: Sample Charging Stations (India)
-- ============================================
insert into charging_stations (name, latitude, longitude, address, connector_types, power_kw, total_slots, available_slots, price_per_kwh, rating, station_type, operator_name) values
  ('Tata Power EZ Charge - Indore', 22.7196, 75.8577, 'AB Road, Indore, MP', '{"CCS2","Type 2"}', 50, 6, 4, 18, 4.6, 'Fast', 'Tata Power'),
  ('Shell Recharge - Vijay Nagar', 22.7533, 75.8937, 'Vijay Nagar, Indore, MP', '{"CCS2"}', 150, 4, 2, 21, 4.8, 'Ultra-Fast', 'Shell Recharge'),
  ('Statiq Charger - Palasia', 22.7236, 75.8775, 'Palasia Square, Indore, MP', '{"Type 2"}', 22, 2, 0, 15, 4.1, 'Slow', 'Statiq'),
  ('EESL ChargeGrid - Bhopal', 23.2599, 77.4126, 'New Market, Bhopal, MP', '{"CCS2","CHAdeMO"}', 50, 4, 3, 16, 4.3, 'Fast', 'EESL'),
  ('Ather Grid - Bhopal', 23.2332, 77.4343, 'DB Mall, Bhopal, MP', '{"Ather"}', 22, 3, 2, 12, 4.5, 'Slow', 'Ather Energy'),
  ('ChargeZone - Dewas', 22.9623, 76.0508, 'AB Road, Dewas, MP', '{"CCS2","Type 2"}', 60, 4, 4, 17, 4.2, 'Fast', 'ChargeZone'),
  ('Tata Power - Ujjain', 23.1793, 75.7849, 'Freeganj, Ujjain, MP', '{"CCS2"}', 50, 4, 3, 18, 4.4, 'Fast', 'Tata Power'),
  ('HPCL Charge Hub - Mumbai', 19.0760, 72.8777, 'Andheri East, Mumbai, MH', '{"CCS2","CHAdeMO","Type 2"}', 150, 8, 5, 22, 4.7, 'Ultra-Fast', 'HPCL'),
  ('Fortum Charge - Delhi', 28.6139, 77.2090, 'Connaught Place, Delhi', '{"CCS2","Type 2"}', 50, 6, 4, 19, 4.5, 'Fast', 'Fortum'),
  ('MG ZS Station - Bangalore', 12.9716, 77.5946, 'MG Road, Bangalore, KA', '{"CCS2"}', 60, 4, 2, 20, 4.6, 'Fast', 'MG Motor'),
  ('ElectricPe Hub - Pune', 18.5204, 73.8567, 'Hinjewadi, Pune, MH', '{"CCS2","Type 2"}', 120, 6, 5, 19, 4.4, 'Ultra-Fast', 'ElectricPe'),
  ('Glida Charge - Hyderabad', 17.3850, 78.4867, 'HITEC City, Hyderabad, TS', '{"CCS2","CHAdeMO"}', 50, 4, 3, 17, 4.3, 'Fast', 'Glida')
on conflict do nothing;

-- ============================================
-- 9. Helper Function: Find nearby stations
-- ============================================
create or replace function nearby_stations(
  user_lat double precision,
  user_lng double precision,
  radius_km double precision default 50
)
returns table (
  id uuid,
  name text,
  latitude double precision,
  longitude double precision,
  address text,
  connector_types text[],
  power_kw numeric,
  total_slots integer,
  available_slots integer,
  price_per_kwh numeric,
  rating numeric,
  station_type text,
  operator_name text,
  distance_km double precision
)
language sql
stable
as $$
  with user_pt as (
    select ST_SetSRID(ST_MakePoint(user_lng, user_lat), 4326)::geography as geog
  )
  select
    cs.id,
    cs.name,
    cs.latitude,
    cs.longitude,
    cs.address,
    cs.connector_types,
    cs.power_kw,
    cs.total_slots,
    cs.available_slots,
    cs.price_per_kwh,
    cs.rating,
    cs.station_type,
    cs.operator_name,
    coalesce(
      ST_Distance(cs.location, up.geog) / 1000.0,
      6371 * acos(
        least(1.0, greatest(-1.0,
          cos(radians(user_lat)) * cos(radians(cs.latitude))
          * cos(radians(cs.longitude) - radians(user_lng))
          + sin(radians(user_lat)) * sin(radians(cs.latitude))
        ))
      )
    ) as distance_km
  from charging_stations cs
  cross join user_pt up
  where cs.is_active = true
    and (
      (cs.location is not null and ST_DWithin(cs.location, up.geog, greatest(radius_km, 0.1) * 1000.0))
      or cs.location is null
    )
  order by distance_km
  limit 20;
$$;

-- ============================================
-- 10. Slot Booking System (Part 1 Driver & Part 2 Operator)
-- ============================================
create extension if not exists btree_gist;

create table if not exists slot_bookings (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references profiles(id) on delete cascade not null,
  station_id uuid references charging_stations(id) on delete cascade not null,
  slot_number integer not null check (slot_number >= 1),
  connector_type text default 'Type 2',
  start_time timestamptz not null,
  end_time timestamptz not null,
  time_range tstzrange generated always as (tstzrange(start_time, end_time, '[)')) stored,
  status text not null check (status in ('confirmed', 'cancelled', 'completed')) default 'confirmed',
  estimated_kwh numeric,
  estimated_cost numeric,
  booking_code text unique not null,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  constraint chk_booking_time_order check (end_time > start_time),
  -- Database-level double-booking prevention:
  -- 1) Prevent two confirmed bookings on the same station bay for overlapping times
  constraint excl_no_slot_overlap
    exclude using gist (
      station_id with =,
      slot_number with =,
      time_range with &&
    ) where (status = 'confirmed'),
  -- 2) Prevent the same driver from holding overlapping confirmed bookings
  constraint excl_no_user_overlap
    exclude using gist (
      user_id with =,
      time_range with &&
    ) where (status = 'confirmed')
);

create index if not exists idx_slot_bookings_station_window
  on slot_bookings (station_id, status, start_time, end_time);

create index if not exists idx_slot_bookings_user_start
  on slot_bookings (user_id, start_time desc);

alter table slot_bookings enable row level security;

drop policy if exists "Users can view own slot bookings" on slot_bookings;
create policy "Users can view own slot bookings"
  on slot_bookings for select
  using (auth.uid() = user_id);

drop policy if exists "Gov/Operator can view all slot bookings" on slot_bookings;
create policy "Gov/Operator can view all slot bookings"
  on slot_bookings for select
  using (public.has_active_elevated_role());

drop policy if exists "Users can create own slot bookings" on slot_bookings;
create policy "Users can create own slot bookings"
  on slot_bookings for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can cancel own slot bookings" on slot_bookings;
create policy "Users can cancel own slot bookings"
  on slot_bookings for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id and status in ('confirmed', 'cancelled'));

drop policy if exists "Gov/Operator can update station slot bookings" on slot_bookings;
create policy "Gov/Operator can update station slot bookings"
  on slot_bookings for update
  using (public.has_active_elevated_role());

-- Privacy-safe availability lookup: returns only booked bay numbers and intervals
create or replace function get_station_booked_slots(
  p_station_id uuid,
  p_start_time timestamptz,
  p_end_time timestamptz
)
returns table (
  slot_number integer,
  start_time timestamptz,
  end_time timestamptz
)
language sql
security definer
set search_path = public
as $$
  select
    sb.slot_number,
    sb.start_time,
    sb.end_time
  from slot_bookings sb
  where sb.station_id = p_station_id
    and sb.status = 'confirmed'
    and sb.time_range && tstzrange(p_start_time, p_end_time, '[)');
$$;

grant execute on function get_station_booked_slots(uuid, timestamptz, timestamptz) to anon, authenticated;

-- Atomic server-side slot reservation with row locking + exclusion constraint protection
create or replace function create_slot_booking(
  p_station_id uuid,
  p_start_time timestamptz,
  p_end_time timestamptz,
  p_connector_type text default 'Type 2',
  p_slot_number integer default null,
  p_estimated_kwh numeric default null,
  p_estimated_cost numeric default null
)
returns slot_bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_total_slots integer;
  v_is_active boolean;
  v_chosen_slot integer;
  v_code text;
  v_booking slot_bookings;
begin
  if v_user_id is null then
    raise exception 'Authentication required to book a slot' using errcode = '42501';
  end if;

  if p_end_time <= p_start_time then
    raise exception 'End time must be after start time' using errcode = '22023';
  end if;

  if p_start_time < now() - interval '5 minutes' then
    raise exception 'Start time cannot be in the past' using errcode = '22023';
  end if;

  -- Serialize reservations per station row
  select total_slots, is_active
    into v_total_slots, v_is_active
    from charging_stations
    where id = p_station_id
    for update;

  if not found then
    raise exception 'Charging station not found' using errcode = 'P0002';
  end if;

  if not v_is_active or coalesce(v_total_slots, 0) < 1 then
    raise exception 'Charging station is currently unavailable for booking' using errcode = 'P0001';
  end if;

  if p_slot_number is not null then
    if p_slot_number < 1 or p_slot_number > v_total_slots then
      raise exception 'Requested slot_number % is out of bounds (1..%)', p_slot_number, v_total_slots using errcode = '22023';
    end if;

    if exists (
      select 1 from slot_bookings sb
      where sb.station_id = p_station_id
        and sb.slot_number = p_slot_number
        and sb.status = 'confirmed'
        and sb.time_range && tstzrange(p_start_time, p_end_time, '[)')
    ) then
      raise exception 'Slot % is already booked for the selected time window', p_slot_number using errcode = '23P01';
    end if;

    v_chosen_slot := p_slot_number;
  else
    select s.slot_num
      into v_chosen_slot
      from generate_series(1, v_total_slots) as s(slot_num)
      where not exists (
        select 1 from slot_bookings sb
        where sb.station_id = p_station_id
          and sb.slot_number = s.slot_num
          and sb.status = 'confirmed'
          and sb.time_range && tstzrange(p_start_time, p_end_time, '[)')
      )
      order by s.slot_num
      limit 1;

    if v_chosen_slot is null then
      raise exception 'All % slots are booked for the selected time window', v_total_slots using errcode = '23P01';
    end if;
  end if;

  v_code := 'EVB-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  insert into slot_bookings (
    user_id, station_id, slot_number, connector_type,
    start_time, end_time, status, estimated_kwh, estimated_cost, booking_code
  )
  values (
    v_user_id, p_station_id, v_chosen_slot, coalesce(nullif(p_connector_type, ''), 'Type 2'),
    p_start_time, p_end_time, 'confirmed', p_estimated_kwh, p_estimated_cost, v_code
  )
  returning * into v_booking;

  return v_booking;
end;
$$;

grant execute on function create_slot_booking(uuid, timestamptz, timestamptz, text, integer, numeric, numeric) to authenticated;
