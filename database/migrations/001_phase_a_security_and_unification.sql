-- ============================================
-- EV SmartNav — Phase A Non-Destructive Security & Unification Migration
-- Safe to run multiple times on existing Supabase projects.
-- Preserves all existing station IDs, bookings, trips, vehicles, and relationships.
-- ============================================

create extension if not exists postgis;
create extension if not exists btree_gist;

-- 1. Standardize canonical roles ('driver', 'operator', 'government', 'admin')
--    and prevent self-assigned role escalation
alter table public.profiles
  add column if not exists account_status text default 'active';

alter table public.profiles
  add column if not exists requested_role text;

-- Migrate legacy 'gov' role non-destructively to canonical 'government'
update public.profiles
  set role = 'government'
  where role = 'gov';

-- Normalize any unexpected status values before adding check constraint
update public.profiles
  set account_status = 'active'
  where account_status is null;

alter table public.profiles
  drop constraint if exists profiles_role_check;

alter table public.profiles
  add constraint profiles_role_check
  check (role in ('driver', 'operator', 'government', 'admin'));

alter table public.profiles
  drop constraint if exists profiles_account_status_check;

alter table public.profiles
  add constraint profiles_account_status_check
  check (account_status in ('active', 'pending_approval', 'rejected', 'suspended'));

-- Lock down signup trigger: NEVER trust client user_metadata.role
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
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
$$;

-- Prevent clients from mutating privileged columns (role, account_status, eco_points)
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

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "Admins can view all profiles" on public.profiles;
create policy "Admins can view all profiles"
  on public.profiles for select
  using (public.is_active_admin());

-- 2. Invitation-based Government / Operator registration + manual admin approval
create table if not exists public.gov_invitations (
  id uuid default gen_random_uuid() primary key,
  code text unique not null,
  allowed_role text not null check (allowed_role in ('operator', 'government', 'admin')),
  org_name text,
  max_uses integer not null default 1 check (max_uses >= 1),
  uses_count integer not null default 0 check (uses_count >= 0),
  is_active boolean not null default true,
  expires_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz default now()
);

alter table public.gov_invitations enable row level security;

drop policy if exists "Admins can manage gov invitations" on public.gov_invitations;
create policy "Admins can manage gov invitations"
  on public.gov_invitations for all
  using (public.is_active_admin())
  with check (public.is_active_admin());

alter table public.gov_profiles
  add column if not exists requested_role text,
  add column if not exists approval_status text default 'pending',
  add column if not exists invitation_id uuid references public.gov_invitations(id) on delete set null,
  add column if not exists invite_code_used text,
  add column if not exists reviewed_by uuid references public.profiles(id) on delete set null,
  add column if not exists reviewed_at timestamptz,
  add column if not exists review_notes text,
  add column if not exists created_at timestamptz default now(),
  add column if not exists updated_at timestamptz default now();

-- Backfill any pre-existing gov_profiles whose profile already holds an elevated role
update public.gov_profiles gp
  set approval_status = 'approved',
      requested_role = coalesce(gp.requested_role, p.role)
  from public.profiles p
  where gp.id = p.id
    and p.role in ('operator', 'government', 'admin')
    and (gp.approval_status is null or gp.approval_status = 'pending');

alter table public.gov_profiles
  drop constraint if exists gov_profiles_approval_status_check;

alter table public.gov_profiles
  add constraint gov_profiles_approval_status_check
  check (approval_status in ('pending', 'approved', 'rejected'));

alter table public.gov_profiles
  drop constraint if exists gov_profiles_requested_role_check;

alter table public.gov_profiles
  add constraint gov_profiles_requested_role_check
  check (requested_role is null or requested_role in ('operator', 'government', 'admin'));

-- Guard direct client tampering on gov_profiles approval fields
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

drop policy if exists "Admins can view all gov profiles" on public.gov_profiles;
create policy "Admins can view all gov profiles"
  on public.gov_profiles for select
  using (public.is_active_admin());

-- Server-side RPC to redeem an invitation code and register a pending Gov/Operator application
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

  select *
    into v_inv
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

  update public.gov_invitations
    set uses_count = uses_count + 1
    where id = v_inv.id;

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
    org_name = excluded.org_name,
    org_type = excluded.org_type,
    gst_number = excluded.gst_number,
    org_contact = excluded.org_contact,
    org_address = excluded.org_address,
    designation = excluded.designation,
    employee_id = excluded.employee_id,
    department_name = excluded.department_name,
    state = excluded.state,
    region = excluded.region,
    assigned_stations = excluded.assigned_stations,
    access_level = excluded.access_level,
    num_charging_stations = excluded.num_charging_stations,
    service_areas = excluded.service_areas,
    requested_role = excluded.requested_role,
    approval_status = 'pending',
    invitation_id = excluded.invitation_id,
    invite_code_used = excluded.invite_code_used,
    reviewed_by = null,
    reviewed_at = null,
    review_notes = null,
    updated_at = now()
  returning * into v_row;

  return v_row;
end;
$$;

grant execute on function public.submit_gov_registration(text, text, text, text, text, text, text, text, text, text, text, text, text, text, integer, text) to authenticated;

-- Admin-only manual approval RPC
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
  v_is_admin boolean;
  v_req_role text;
  v_final_role text;
  v_row public.gov_profiles;
begin
  if v_admin_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select exists (
    select 1 from public.profiles
    where id = v_admin_id and role = 'admin' and account_status = 'active'
  ) into v_is_admin;

  if not v_is_admin then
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
    update public.profiles
      set role = v_final_role,
          account_status = 'active',
          updated_at = now()
      where id = p_target_user_id;

    update public.gov_profiles
      set approval_status = 'approved',
          requested_role = v_final_role,
          reviewed_by = v_admin_id,
          reviewed_at = now(),
          review_notes = p_review_notes,
          updated_at = now()
      where id = p_target_user_id
      returning * into v_row;
  else
    update public.profiles
      set role = 'driver',
          account_status = 'rejected',
          updated_at = now()
      where id = p_target_user_id;

    update public.gov_profiles
      set approval_status = 'rejected',
          reviewed_by = v_admin_id,
          reviewed_at = now(),
          review_notes = p_review_notes,
          updated_at = now()
      where id = p_target_user_id
      returning * into v_row;
  end if;

  return v_row;
end;
$$;

grant execute on function public.review_gov_registration(uuid, boolean, text, text) to authenticated;

-- 3. Unify ev_charging_stations -> charging_stations non-destructively & add PostGIS geometry
alter table public.charging_stations
  add column if not exists location geography(Point, 4326);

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

drop trigger if exists trg_sync_charging_station_location on public.charging_stations;
create trigger trg_sync_charging_station_location
  before insert or update of latitude, longitude on public.charging_stations
  for each row execute function public.sync_charging_station_location();

update public.charging_stations
  set location = ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography
  where location is null and latitude is not null and longitude is not null;

create index if not exists idx_charging_stations_location_gist
  on public.charging_stations using gist (location);

create index if not exists idx_vehicles_user_id
  on public.vehicles (user_id);

create index if not exists idx_trips_user_created
  on public.trips (user_id, created_at desc);

-- Non-destructive data sync: preserve all IDs & relationships from legacy ev_charging_stations
do $$
begin
  if to_regclass('public.ev_charging_stations') is not null then
    insert into public.charging_stations (
      id, name, latitude, longitude, address, connector_types, power_kw,
      total_slots, available_slots, price_per_kwh, rating, station_type,
      operator_name, is_active, created_at
    )
    select
      e.id, e.name, e.latitude, e.longitude, e.address, e.connector_types, e.power_kw,
      e.total_slots, e.available_slots, e.price_per_kwh, e.rating, e.station_type,
      e.operator_name, e.is_active, e.created_at
    from public.ev_charging_stations e
    on conflict (id) do nothing;
  end if;
end $$;

-- Fix nearby_stations() to genuinely filter radius_km using PostGIS index & safe distance math
create or replace function public.nearby_stations(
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
  from public.charging_stations cs
  cross join user_pt up
  where cs.is_active = true
    and (
      (cs.location is not null and ST_DWithin(cs.location, up.geog, greatest(radius_km, 0.1) * 1000.0))
      or cs.location is null
    )
  order by distance_km
  limit 20;
$$;

-- 4. Lock down permissive RLS policies across charging_stations, ev_charging_stations,
--    ev_placement_recommendations, slot_bookings (removing legacy 'gov' ambiguity safely)
drop policy if exists "Gov users can insert stations" on public.charging_stations;
create policy "Gov users can insert stations"
  on public.charging_stations for insert
  with check (public.has_active_elevated_role());

drop policy if exists "Gov users can update stations" on public.charging_stations;
create policy "Gov users can update stations"
  on public.charging_stations for update
  using (public.has_active_elevated_role());

drop policy if exists "Gov users can delete stations" on public.charging_stations;
create policy "Gov users can delete stations"
  on public.charging_stations for delete
  using (
    exists (
      select 1 from public.profiles
      where id = auth.uid() and account_status = 'active' and role in ('government', 'admin')
    )
  );

-- Lock down legacy ev_charging_stations (if still present as a table)
drop policy if exists "Anyone can insert infrastructure stations in demo mode" on public.ev_charging_stations;
drop policy if exists "Verified gov users can insert legacy infrastructure stations" on public.ev_charging_stations;
create policy "Verified gov users can insert legacy infrastructure stations"
  on public.ev_charging_stations for insert
  with check (public.has_active_elevated_role());

-- Lock down ev_placement_recommendations
drop policy if exists "Anyone can manage placement recommendations in demo mode" on public.ev_placement_recommendations;
drop policy if exists "Anyone can view placement recommendations" on public.ev_placement_recommendations;
create policy "Anyone can view placement recommendations"
  on public.ev_placement_recommendations for select
  using (true);

drop policy if exists "Verified gov users can manage placement recommendations" on public.ev_placement_recommendations;
create policy "Verified gov users can manage placement recommendations"
  on public.ev_placement_recommendations for all
  using (public.has_active_elevated_role())
  with check (public.has_active_elevated_role());

-- Update slot_bookings policies to require active status
drop policy if exists "Gov/Operator can view all slot bookings" on public.slot_bookings;
create policy "Gov/Operator can view all slot bookings"
  on public.slot_bookings for select
  using (public.has_active_elevated_role());

drop policy if exists "Gov/Operator can update station slot bookings" on public.slot_bookings;
create policy "Gov/Operator can update station slot bookings"
  on public.slot_bookings for update
  using (public.has_active_elevated_role());
