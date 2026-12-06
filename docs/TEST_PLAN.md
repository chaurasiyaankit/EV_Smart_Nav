# Test Plan — EV SmartNav

## 1. Scope
This test plan covers verification of the unified single-port EV SmartNav platform (`http://localhost:8000`):
- **Backend & ML Engine (`backend/ai-engine`)**: ML energy prediction, routing with pit-stops, slot bookings lifecycle, Prophet forecasting, K-Means placement, Overpass proxy, and SPA/static asset serving.
- **Driver Frontend (`frontend/driver`)**: Unified auth (`/` and `/auth`), driver dashboard (`/dashboard`), journey planning, slot bookings, and logout (`/logout`).
- **Government / Infrastructure AI Frontend (`frontend/government`)**: Gov/Operator dashboard (`/admin`), heatmap, placement AI, demand forecasting, simulations, and Overpass caching.

## 2. Automated & Scripted Checks

### 2.1 Backend & Booking Tests (`backend/ai-engine`)
| Script / Check | Command | Expected Outcome |
| :--- | :--- | :--- |
| Slot booking lifecycle tests | `npm run test:backend` | Passes all unit tests for availability, booking creation, overlap prevention, cancellation, and operator overview. |
| Haversine distance utility | `python backend/ai-engine/test_dist.py` | Prints positive distance in km between Delhi and Lucknow coordinates. |
| ML energy model inference | `python backend/ai-engine/test_ml.py` | Loads `ev_energy_model.joblib` and prints predicted kWh drain > 0. |
| Route & pit-stop API (`:8000`) | `python backend/ai-engine/test_route.py` | Calls `POST http://localhost:8000/route` with low battery (`10%`) and returns pit-stop JSON. |

### 2.2 Frontend TypeScript & Bundle Verification
- **Both Frontends**: `npm run build` (runs `tsc -b && vite build` in `frontend/driver` and `frontend/government`)
- **Individual Frontends**: `npm run build:driver` and `npm run build:gov`

## 3. End-to-End Manual / Integration Test Cases

| ID | Area | Steps | Expected Result |
| :--- | :--- | :--- | :--- |
| **TC-01** | Single-Command Startup | Run `npm run dev` from repo root | Ensures builds, starts FastAPI on `:8000`, serves `/`, `/admin`, `/api/*`, and opens `http://localhost:8000`. |
| **TC-02** | Driver Sign-In | Open `http://localhost:8000/auth`, enter Driver credentials | Navigates to `http://localhost:8000/dashboard`; profile, vehicle, and charging stations load. |
| **TC-03** | Driver AI Routing & Booking | Enter origin & destination in Journey Planner; open booking modal | Calls `POST /api/route` and `/api/bookings/*` with zero CORS errors, renders polyline & confirmed bay code. |
| **TC-04** | Gov/Operator Same-Origin SSO | Flip card on `/auth`, sign in with Gov credentials | Navigates to `http://localhost:8000/admin?...` with role/org query parameters and loads `/admin/assets/*`. |
| **TC-05** | Admin Guard | Visit `http://localhost:8000/admin` directly with no query params | Displays redirect screen and routes to `http://localhost:8000/auth`. |
| **TC-06** | Unified Logout | Click logout in `/admin` | Navigates to `http://localhost:8000/logout`, clears Supabase session, and lands on `/auth`. |
| **TC-07** | Demand Forecasting | Open **Demand Forecasting** tab on `/admin` | Calls `GET /api/forecast?zone=default&weeks=26` cleanly and renders chart. |
| **TC-08** | Graceful Shutdown | Press `Ctrl+C` in terminal running `npm run dev` | FastAPI/Uvicorn exits cleanly with port `8000` released. |
