# ⚡ EV SmartNav — Unified Intelligent Navigation & Infrastructure Platform

An advanced, dual-platform ecosystem designed to optimize Electric Vehicle (EV) navigation for civilian drivers and empower government authorities with AI-driven infrastructure intelligence.

EV SmartNav serves **both** React portals and all FastAPI Machine Learning & Booking APIs through a **single localhost port (`http://localhost:8000`)**, eliminating CORS issues and unifying Supabase authentication.

---

## 📁 Project Structure

```text
EV_Smart_Nav/
├── package.json              # Root scripts (`npm run dev`, `npm run build`, `npm run test:backend`)
├── scripts/start.mjs         # Unified single-port launcher with graceful shutdown
├── Start_EVSmartNav.bat      # Windows double-click launcher
├── .env.example              # Shared environment variable template
├── database/
│   └── schema.sql            # Unified Supabase PostgreSQL + PostGIS + RLS + RPC schema
├── docs/
│   ├── ARCHITECTURE.md
│   ├── PRD.md
│   ├── SRS.md
│   ├── TEST_PLAN.md
│   └── requirements.md
├── frontend/
│   ├── driver/               # Driver Portal React/Vite app (served at `/`)
│   └── government/           # Gov & Operator Portal React/Vite app (served at `/admin`)
└── backend/
    ├── ai-engine/            # Unified FastAPI server + ML & Slot Bookings (`:8000`)
    └── ml-service/           # Standalone ML reference modules (K-Means, Prophet, Scoring)
```

---

## 🚀 Key Features

### 🚙 Driver Portal (`http://localhost:8000/`)
* **Unified Authentication (`/auth`)**: Flip-card Sign In / Sign Up for Civilian Drivers and Government/Operator officials.
* **AI Journey Planner (`/dashboard`)**: Calculates optimal routes via GraphHopper, predicts battery drain via XGBoost (`ev_energy_model.joblib`), inserts charging pitstops, and saves trips.
* **Slot Booking System**: Live per-bay slot reservation, double-booking prevention (PostgreSQL GiST exclusion constraints), and booking management.
* **Charging Stations Explorer**: Real-time charger lookup via OpenChargeMap + Nominatim.

### 🏛️ Government / Operator Portal (`http://localhost:8000/admin`)
* **Regional Demand Heatmap**: EV adoption density, charger coverage, and gap scoring with live GPS/OSM context.
* **Station Placement AI**: Interactive map scanning OSM POIs + Supabase stations with multi-factor scoring and deployment persistence.
* **Demand Forecasting**: Prophet time-series demand forecasting (`GET /api/forecast`).
* **Charging Stations & Reservation Telemetry**: Grid-load simulation, Supabase Realtime updates, and live driver slot reservation overview.

---

## 🛠️ Architecture & Tech Stack

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for full details.

* **Frontends**: React 19, Vite 8, TypeScript, Tailwind CSS (v4 for Driver, v3 for Government), Leaflet.
* **Backend & ML**: FastAPI, Uvicorn, Scikit-learn, XGBoost, Prophet, Pandas, Joblib.
* **Database & Auth**: Supabase (PostgreSQL + PostGIS + `btree_gist` + GoTrue + RLS).

---

## 🔑 Test Credentials

| Role | Email | Password | Landing URL |
| :--- | :--- | :--- | :--- |
| **Civilian Driver** | `evdriver@gmail.com` | `1234567890` | `http://localhost:8000/dashboard` |
| **Government Admin** | `evgov@gmail.com` | `1234567890` | `http://localhost:8000/admin` |

*(Flip the login card on `http://localhost:8000/auth` to sign in as a Government/Operator official.)*

---

## 🏁 Setup & One-Command Startup

### 1. Database Setup (Supabase)
Run [database/schema.sql](database/schema.sql) in **Supabase Dashboard → SQL Editor**.

### 2. Environment Configuration
Copy `.env.example` to `.env` at the repository root (`EV_Smart_Nav/.env`):
```env
VITE_SUPABASE_URL=https://[YOUR-PROJECT].supabase.co
VITE_SUPABASE_ANON_KEY=[YOUR-ANON-KEY]
VITE_OPENCHARGEMAP_API_KEY=[API-KEY]
```

### 3. Install Python Backend Dependencies
```powershell
cd backend/ai-engine
pip install -r requirements.txt
cd ../..
```

### 4. Start the Complete Platform (One Command)
```powershell
npm run dev
```
This installs/builds `frontend/driver` and `frontend/government` if needed, starts the unified FastAPI server on **port 8000**, and opens:
* **Application Entry (Auth / Driver Portal)**: `http://localhost:8000`
* **Government / Operator Portal**: `http://localhost:8000/admin`
* **Backend APIs & Swagger Docs**: `http://localhost:8000/docs`
