# System Architecture — EV SmartNav

## 1. High-Level Overview
EV SmartNav uses a decoupled, three-runtime local/cloud architecture launched together via [Start_EVSmartNav.bat](Start_EVSmartNav.bat):

1. **Part 1 — Driver Portal Frontend** (`EV-SmartNav-Driver/frontend`, Vite on port `5173`)
2. **Part 2 — Infrastructure AI / Gov Portal Frontend** (`EVSmartnav_part2/EV-Infrastructure-AI/frontend`, Vite on port `5174`)
3. **Unified FastAPI ML & Proxy Engine** (`EV-SmartNav-Driver/ai-engine/main.py`, Uvicorn on port `8000`)
4. **Supabase Cloud Backend** (PostgreSQL + PostGIS + GoTrue Auth + Row Level Security)

## 2. Architecture Diagram

```mermaid
flowchart LR
    subgraph Clients["Frontend Apps (React 19 + TypeScript + Vite)"]
        D["Driver Portal (:5173)\n/auth, /dashboard, /logout"]
        G["Gov & Operator Portal (:5174)\n/admin"]
        D -- "Cross-Origin SSO Redirect\n(query params)" --> G
        G -- "Logout Redirect\n(:5173/logout)" --> D
    end

    subgraph ML["FastAPI ML & Proxy Engine (:8000)"]
        R["POST /route\n(GraphHopper + XGBoost/Joblib)"]
        F["GET /forecast\n(Prophet Time-Series + Cache)"]
        P["POST /placement/cluster & /score\n(KMeans + Multi-Factor Scoring)"]
        O["POST /overpass\n(Serialized + Cached OSM Proxy)"]
    end

    subgraph Cloud["Supabase & External APIs"]
        SB[("Supabase PostgreSQL\n+ PostGIS + RLS")]
        SA["Supabase Auth (GoTrue)"]
        GH["GraphHopper Routing API"]
        OSM["OpenStreetMap / Overpass API"]
        OCM["OpenChargeMap API"]
    end

    D <--> SA
    D <--> SB
    D --> OCM
    D --> R

    G <--> SB
    G --> F
    G --> P
    G --> O

    R --> GH
    R --> SB
    O --> OSM
```

## 3. Directory Structure

```text
EVSmartNav/
├── Start_EVSmartNav.bat              # Starts :8000, :5173, :5174 and opens /auth
├── README.md                         # Quick start and test credentials
├── EV-SmartNav-Driver/               # Part 1: Civilian Driver Platform & ML Engine
│   ├── ai-engine/
│   │   ├── main.py                   # FastAPI server (:8000) for routing, ML & Overpass proxy
│   │   ├── ev_energy_model.joblib    # Pre-trained EV energy consumption model
│   │   ├── train_model.py            # Synthetic dataset & model training script
│   │   ├── import_stations.py        # Station import helper
│   │   └── requirements.txt          # Python dependencies
│   └── frontend/                     # React + Vite Driver app (:5173)
│       ├── src/context/AuthContext.tsx
│       ├── src/pages/Auth.tsx        # Dual-sided Driver / Gov-Operator login card
│       ├── src/pages/UserDashboard.tsx
│       └── src/components/           # JourneyPlanner, RouteMap, ChargingStationsPage, etc.
└── EVSmartnav_part2/                 # Part 2: Gov & Operator Infrastructure AI
    └── EV-Infrastructure-AI/
        ├── frontend/                 # React + Vite Gov/Operator app (:5174)
        │   ├── src/utils/overpass.ts # Cached/deduplicated Overpass client
        │   ├── src/pages/AdminDashboard.tsx
        │   └── src/components/       # AdminHeatmap, PlacementMap, ForecastChart, etc.
        └── ml-service/               # Standalone Part 2 ML reference service
            ├── main.py
            ├── kmeans_cluster.py
            ├── prophet_forecast.py
            └── scoring_engine.py
```

## 4. Key Data Flows
1. **Authentication Flow**: All users sign in at `http://localhost:5173/auth`. Driver accounts stay on `:5173/dashboard`. Gov/Operator accounts fetch `gov_profiles` + `profiles` and redirect to `http://localhost:5174/admin?...` with session metadata in query parameters.
2. **Route & Pit-Stop Flow**: `UserDashboard.tsx` posts trip origin/destination and battery telemetry to `http://localhost:8000/route`, which combines GraphHopper routing, `ev_energy_model.joblib` energy estimation, and Supabase `charging_stations` lookup.
3. **Infrastructure Intelligence Flow**: `ForecastChart.tsx` queries `http://localhost:8000/forecast`, while map and simulation panels query `http://localhost:8000/overpass` (via `fetchOverpassElements`) and Supabase (`ev_charging_stations`, `ev_zone_demand`, `ev_placement_recommendations`).
