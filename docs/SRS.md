# Software Requirements Specification (SRS) — EV SmartNav

## 1. System Scope
This specification defines the functional and non-functional requirements for the EV SmartNav dual-portal platform served on a single port (`http://localhost:8000`):
- **Driver Frontend (`frontend/driver`)**: React 19, TypeScript, Vite, Tailwind CSS v4, Leaflet — built with `base: '/'` and served at `/`, `/auth`, `/dashboard`, `/logout`.
- **Government / Infrastructure AI Frontend (`frontend/government`)**: React 19, TypeScript, Vite, Tailwind CSS v3, Leaflet — built with `base: '/admin/'` and served at `/admin` and `/admin/*`.
- **Backend & ML Engine (`backend/ai-engine/main.py`)**: FastAPI + Uvicorn on port `8000` (with standalone reference modules in `backend/ml-service`).
- **Database & Auth**: Supabase (PostgreSQL + PostGIS + `btree_gist` + GoTrue) defined in `database/schema.sql`.

## 2. Functional Requirements

### FR-1: Authentication & Access Control
- **FR-1.1**: Users shall sign in or sign up via Supabase Auth (`signInWithPassword`, `signUp`) in `AuthContext.tsx`.
- **FR-1.2**: `/dashboard` shall be protected by `ProtectedRoute.tsx` (Driver), redirecting unauthenticated requests to `/auth`.
- **FR-1.3**: `/admin/*` shall require `officialEmail` or `role` query parameters from `/auth`; otherwise `App.tsx` shall redirect to `/auth`.
- **FR-1.4**: `/logout` shall clear the Supabase session and return to `/auth`.

### FR-2: AI Route & Pit-Stop Calculation (`POST /api/route`, `POST /route`)
- **FR-2.1**: Accept `source_lat`, `source_lng`, `dest_lat`, `dest_lng`, `current_battery_pct`, `battery_capacity_kwh`, and `fear_threshold_pct`.
- **FR-2.2**: Query GraphHopper Routing API (`profile=car`, GeoJSON points).
- **FR-2.3**: Predict kWh drain via `ev_energy_model.joblib` (with `distance_km * 0.15` fallback).
- **FR-2.4**: If `projected_arrival_battery < fear_threshold_pct`, select an optimal reachable station from Supabase `charging_stations`, split the trip into two legs (`origin -> station -> destination`), and return `pitstops`, `nearby_stations`, and combined `route_geojson`.

### FR-3: Demand Forecasting & Placement AI
- **FR-3.1**: `GET /api/forecast?zone=default&weeks=26` shall fit/cache a Prophet model with weekly seasonality and return `forecast` (`week`, `timestamp`, `yhat`, `yhat_lower`, `yhat_upper`), `trend`, and `confidence`.
- **FR-3.2**: `POST /api/placement/cluster` shall run Scikit-learn `KMeans` on candidate zone coordinates and return cluster centroids.
- **FR-3.3**: `POST /api/placement/score` shall compute weighted viability scores (`traffic`, `ev_density`, `competitor_dist`, `population`), `roi_pct`, and `cost_lakhs`.

### FR-4: Slot Booking System (`/api/bookings/*`, `/bookings/*`)
- **FR-4.1**: `GET /api/bookings/availability` returns per-bay availability for a station and time window via `get_station_booked_slots`.
- **FR-4.2**: `POST /api/bookings` verifies the Supabase JWT and invokes `create_slot_booking`, enforcing GiST exclusion constraints against bay and driver double-booking.
- **FR-4.3**: `GET /api/bookings/my` and `POST /api/bookings/{booking_id}/cancel` manage user bookings; `GET /api/bookings/operator/overview` exposes privacy-safe occupancy counts for the Government/Operator portal.

### FR-5: Resilient OSM Overpass Proxy (`POST /api/overpass`, `POST /overpass`)
- **FR-5.1**: Proxy Overpass QL queries through FastAPI with an `asyncio.Lock` and TTL cache (10 min normal / 60s fallback) across primary and mirror endpoints (`overpass-api.de`, `overpass.kumi.systems`).
- **FR-5.2**: Frontend components shall use `src/utils/overpass.ts` (`fetchOverpassElements`) with in-memory caching and in-flight deduplication.

## 3. Non-Functional Requirements
- **Same-Origin / Zero CORS**: Serving both SPAs and all `/api/*` endpoints from `http://localhost:8000` eliminates CORS errors; Vite `server.proxy` mirrors this in local dev mode.
- **Security**: Secrets shall never be committed; `.env` is git-ignored and only public `VITE_*` variables are exposed to client HTML (`window.__EV_ENV__`).
- **Startup & Shutdown**: `npm run dev` shall manage frontend dependency/build readiness and handle `SIGINT`/`SIGTERM` cleanly to terminate the backend process.
