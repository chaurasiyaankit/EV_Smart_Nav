# System Architecture — EV SmartNav

## 1. High-Level Overview
EV SmartNav uses a unified **single-port local architecture** launched via `npm run dev` (or [Start_EVSmartNav.bat](../Start_EVSmartNav.bat)):

1. **Unified FastAPI Server (`backend/ai-engine/main.py`, Uvicorn on port `8000`)**:
   * Serves the **Driver Portal** React/Vite bundle (`frontend/driver/dist`) at `/`, `/auth`, `/dashboard`, and `/logout`.
   * Serves the **Government / Infrastructure AI Portal** React/Vite bundle (`frontend/government/dist`, built with `base: '/admin/'`) at `/admin` and `/admin/*`.
   * Exposes all ML, routing, Overpass proxy, and slot-booking APIs under `/api/*` (plus root aliases for backward compatibility) on the **same origin** (`http://localhost:8000`), avoiding CORS issues.
2. **Supabase Cloud Backend**: PostgreSQL + PostGIS + `btree_gist` + GoTrue Auth + Row Level Security ([database/schema.sql](../database/schema.sql)).

## 2. Architecture Diagram

```mermaid
flowchart LR
    subgraph Origin["Single Origin (http://localhost:8000 — FastAPI + Uvicorn)"]
        D["Driver Portal (/)\n/auth, /dashboard, /logout"]
        G["Gov & Operator Portal (/admin)\n/admin/*"]
        API["FastAPI APIs (/api/*)\n/api/route, /api/forecast,\n/api/placement/*, /api/overpass,\n/api/bookings/*"]
        D -- "Same-Origin Redirect (/admin?...)" --> G
        G -- "Same-Origin Logout (/logout)" --> D
        D --> API
        G --> API
    end

    subgraph Cloud["Supabase & External APIs"]
        SB[("Supabase PostgreSQL\n+ PostGIS + btree_gist + RLS")]
        SA["Supabase Auth (GoTrue)"]
        GH["GraphHopper Routing API"]
        OSM["OpenStreetMap / Overpass API"]
        OCM["OpenChargeMap API"]
    end

    D <--> SA
    D <--> SB
    D --> OCM
    G <--> SB
    API --> GH
    API --> SB
    API --> OSM
```

## 3. Directory Structure

```text
EV_Smart_Nav/
├── package.json                  # Unified scripts (`npm run dev`, `npm run build`, `npm run test:backend`)
├── scripts/start.mjs             # Dependency/build check + graceful uvicorn runner
├── Start_EVSmartNav.bat          # Windows launcher delegating to `npm run dev`
├── .env.example                  # Root environment variable template
├── database/
│   └── schema.sql                # Supabase PostgreSQL + PostGIS + RLS + Slot Booking RPCs
├── docs/                         # Architecture, PRD, SRS, Test Plan, Requirements
├── frontend/
│   ├── driver/                   # Part 1: Civilian Driver React + Vite + Tailwind v4 app
│   │   ├── vite.config.ts        # `base: '/'` + `/api` dev proxy to :8000
│   │   └── src/
│   └── government/               # Part 2: Gov / Operator React + Vite + Tailwind v3 app
│       ├── vite.config.ts        # `base: '/admin/'` + `/api` dev proxy to :8000
│       └── src/
└── backend/
    ├── ai-engine/                # Active FastAPI server (:8000) serving APIs + both SPAs
    │   ├── main.py
    │   ├── bookings.py
    │   ├── ev_energy_model.joblib
    │   ├── train_model.py
    │   └── requirements.txt
    └── ml-service/               # Standalone Part 2 ML reference modules
```

## 4. Key Data Flows
1. **Authentication Flow**: All users sign in at `http://localhost:8000/auth`. Driver accounts navigate to `/dashboard`. Gov/Operator accounts fetch `gov_profiles` + `profiles` and navigate to `/admin?...` on the same origin (`http://localhost:8000`), sharing Supabase session state and returning to `/logout` on sign-out.
2. **Route & Pit-Stop Flow**: `UserDashboard.tsx` posts trip origin/destination and battery telemetry to `/api/route`, which combines GraphHopper routing, `ev_energy_model.joblib` energy estimation, and Supabase `charging_stations` lookup.
3. **Slot Booking Flow**: `SlotBookingModal.tsx` and `BookingsPage.tsx` query `/api/bookings/availability`, `/api/bookings`, `/api/bookings/my`, and `/api/bookings/{id}/cancel`, backed by PostgreSQL GiST exclusion constraints (`slot_bookings`).
4. **Infrastructure Intelligence Flow**: `ForecastChart.tsx` queries `/api/forecast`, `ChargingStationsSim.tsx` queries `/api/bookings/operator/overview`, and map/simulation panels query `/api/overpass` (via `fetchOverpassElements`) and Supabase (`ev_charging_stations`, `ev_zone_demand`, `ev_placement_recommendations`).
