# Software Requirements Specification (SRS) — EV SmartNav

## 1. System Scope
This specification defines the functional and non-functional requirements for the EV SmartNav dual-portal platform:
- **Part 1 Frontend**: `EV-SmartNav-Driver/frontend` (React 19, TypeScript, Vite, Tailwind CSS, Leaflet) on port `5173`.
- **Part 2 Frontend**: `EVSmartnav_part2/EV-Infrastructure-AI/frontend` (React 19, TypeScript, Vite, Tailwind CSS, Leaflet) on port `5174`.
- **ML & Proxy Backend**: `EV-SmartNav-Driver/ai-engine/main.py` (FastAPI + Uvicorn) on port `8000` (with standalone Part 2 reference in `EVSmartnav_part2/EV-Infrastructure-AI/ml-service/main.py`).
- **Database & Auth**: Supabase (PostgreSQL + PostGIS + GoTrue).

## 2. Functional Requirements

### FR-1: Authentication & Access Control
- **FR-1.1**: Users shall sign in or sign up via Supabase Auth (`signInWithPassword`, `signUp`) in `AuthContext.tsx`.
- **FR-1.2**: `/dashboard` shall be protected by `ProtectedRoute.tsx` (Part 1), redirecting unauthenticated requests to `/auth`.
- **FR-1.3**: `/admin/*` on port `5174` shall require `officialEmail` or `role` query parameters from `:5173/auth`; otherwise `App.tsx` shall redirect to `http://localhost:5173/auth`.
- **FR-1.4**: `:5173/logout` shall clear the Supabase session and return to `/auth`.

### FR-2: AI Route & Pit-Stop Calculation (`POST /route`)
- **FR-2.1**: Accept `source_lat`, `source_lng`, `dest_lat`, `dest_lng`, `current_battery_pct`, `battery_capacity_kwh`, and `fear_threshold_pct`.
- **FR-2.2**: Query GraphHopper Routing API (`profile=car`, GeoJSON points).
- **FR-2.3**: Predict kWh drain via `ev_energy_model.joblib` (with `distance_km * 0.15` fallback).
- **FR-2.4**: If `projected_arrival_battery < fear_threshold_pct`, select an optimal reachable station from Supabase `charging_stations`, split the trip into two legs (`origin -> station -> destination`), and return `pitstops`, `nearby_stations`, and combined `route_geojson`.

### FR-3: Demand Forecasting & Placement AI
- **FR-3.1**: `GET /forecast?zone=default&weeks=26` shall fit/cache a Prophet model with weekly seasonality and return `forecast` (`week`, `timestamp`, `yhat`, `yhat_lower`, `yhat_upper`), `trend`, and `confidence`.
- **FR-3.2**: `POST /placement/cluster` shall run Scikit-learn `KMeans` on candidate zone coordinates and return cluster centroids.
- **FR-3.3**: `POST /placement/score` shall compute weighted viability scores (`traffic`, `ev_density`, `competitor_dist`, `population`), `roi_pct`, and `cost_lakhs`.

### FR-4: Resilient OSM Overpass Proxy (`POST /overpass`)
- **FR-4.1**: Proxy Overpass QL queries through FastAPI with an `asyncio.Lock` and TTL cache (10 min normal / 60s fallback) across primary and mirror endpoints (`overpass-api.de`, `overpass.kumi.systems`).
- **FR-4.2**: Frontend components shall use `src/utils/overpass.ts` (`fetchOverpassElements`) with in-memory caching and in-flight deduplication to avoid HTTP `429`/`502` browser console errors.

### FR-5: Persistence & Fallback Behavior
- **FR-5.1**: Part 1 shall read/write `profiles`, `vehicles`, `charging_stations`, `trips`, and `gov_profiles` via Supabase RLS.
- **FR-5.2**: Part 2 shall support both `memory` (local fallback datasets) and `supabase` (`ev_zone_demand`, `ev_charging_stations`, `ev_placement_recommendations`) modes configured in `SettingsView.tsx`.

## 3. Non-Functional Requirements
- **CORS**: FastAPI shall allow cross-origin requests from both `http://localhost:5173` and `http://localhost:5174`.
- **Security**: Secrets shall never be committed; `.env` files are git-ignored and documented via `.env.example`.
- **Performance**: Forecast and Overpass proxy responses are cached in memory to prevent redundant model fits and external API rate limits under React `StrictMode`.
- **Compatibility**: Node.js + npm (Vite 8 / React 19) and Python 3.10+ (FastAPI, Uvicorn, Prophet, Scikit-learn, XGBoost, Pandas, Joblib).
