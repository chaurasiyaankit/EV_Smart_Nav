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
  role text check (role in ('driver', 'gov', 'operator', 'admin', 'government')) default 'driver',
  avatar_url text,
  preferred_route text default 'Fastest',
  min_battery_buffer integer default 20,
  eco_points integer default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table profiles enable row level security;

create policy "Users can view own profile"
  on profiles for select
  using (auth.uid() = id);

create policy "Users can insert own profile"
  on profiles for insert
  with check (auth.uid() = id);

create policy "Users can update own profile"
  on profiles for update
  using (auth.uid() = id);

-- Auto-create a profile row when a new user signs up
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, full_name, phone, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    coalesce(new.raw_user_meta_data->>'phone', ''),
    coalesce(new.raw_user_meta_data->>'role', 'driver')
  );
  return new;
end;
$$ language plpgsql security definer;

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
  created_at timestamptz default now()
);

alter table charging_stations enable row level security;

create policy "Anyone can view active stations"
  on charging_stations for select
  using (true);

create policy "Gov users can insert stations"
  on charging_stations for insert
  with check (
    exists (select 1 from profiles where id = auth.uid() and role in ('gov', 'operator', 'admin', 'government'))
  );

create policy "Gov users can update stations"
  on charging_stations for update
  using (
    exists (select 1 from profiles where id = auth.uid() and role in ('gov', 'operator', 'admin', 'government'))
  );

create policy "Gov users can delete stations"
  on charging_stations for delete
  using (
    exists (select 1 from profiles where id = auth.uid() and role in ('gov', 'operator', 'admin', 'government'))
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
-- 6. Gov Profiles Table (Unified Auth -> Part 2)
-- ============================================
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
  service_areas text
);

alter table gov_profiles enable row level security;

create policy "Gov users can view own gov profile"
  on gov_profiles for select
  using (auth.uid() = id);

create policy "Gov users can insert own gov profile"
  on gov_profiles for insert
  with check (auth.uid() = id);

create policy "Gov users can update own gov profile"
  on gov_profiles for update
  using (auth.uid() = id);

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

-- 7b. Infrastructure Charging Stations (Gov/Operator Portal)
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

create policy "Anyone can view infrastructure stations"
  on ev_charging_stations for select
  using (true);

create policy "Anyone can insert infrastructure stations in demo mode"
  on ev_charging_stations for insert
  with check (true);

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

create policy "Anyone can manage placement recommendations in demo mode"
  on ev_placement_recommendations for all
  using (true)
  with check (true);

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
    (
      6371 * acos(
        cos(radians(user_lat)) * cos(radians(cs.latitude))
        * cos(radians(cs.longitude) - radians(user_lng))
        + sin(radians(user_lat)) * sin(radians(cs.latitude))
      )
    ) as distance_km
  from charging_stations cs
  where cs.is_active = true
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
  using (
    exists (
      select 1 from profiles
      where id = auth.uid() and role in ('gov', 'operator', 'admin', 'government')
    )
  );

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
  using (
    exists (
      select 1 from profiles
      where id = auth.uid() and role in ('gov', 'operator', 'admin', 'government')
    )
  );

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
