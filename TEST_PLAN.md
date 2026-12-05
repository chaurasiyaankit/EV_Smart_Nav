# Test Plan — EV SmartNav

## 1. Scope
This test plan covers verification of:
- **Part 1 Backend (`EV-SmartNav-Driver/ai-engine`)**: ML energy prediction, routing with pit-stops, Prophet forecasting, K-Means placement, and Overpass proxy.
- **Part 1 Frontend (`EV-SmartNav-Driver/frontend`)**: Unified auth, driver dashboard, journey planning, and logout handoff.
- **Part 2 Frontend (`EVSmartnav_part2/EV-Infrastructure-AI/frontend`)**: Gov/Operator dashboard, heatmap, placement AI, demand forecasting, simulations, and Overpass caching.

## 2. Automated & Scripted Checks

### 2.1 Python ML & Backend Scripts (`EV-SmartNav-Driver/ai-engine`)
| Script / Check | Command | Expected Outcome |
| :--- | :--- | :--- |
| Haversine distance utility | `python test_dist.py` | Prints positive distance in km between Delhi and Lucknow coordinates. |
| ML energy model inference | `python test_ml.py` | Loads `ev_energy_model.joblib` and prints predicted kWh drain > 0. |
| Nearest charging station query | `python test_closest.py` | Fetches stations from Supabase and prints nearest station name + distance. |
| Route & pit-stop API (`:8000`) | `python test_route.py` | Calls `POST http://localhost:8000/route` with low battery (`10%`) and returns pit-stop JSON. |
| Prophet forecast & K-Means | `python -c "import main; ..."` | `main.get_forecast(weeks=26)` returns 26 forecast points; `main.cluster_zones(...)` returns centroids. |

### 2.2 Frontend TypeScript & Bundle Verification
- **Part 1 Frontend**: `cd EV-SmartNav-Driver/frontend && npm run build`
- **Part 2 Frontend**: `cd EVSmartnav_part2/EV-Infrastructure-AI/frontend && npx vite build` (and `npm run lint` / `tsc -b`)

## 3. End-to-End Manual / Integration Test Cases

| ID | Area | Steps | Expected Result |
| :--- | :--- | :--- | :--- |
| **TC-01** | Startup Launcher | Run `Start_EVSmartNav.bat` | Starts Uvicorn (`:8000`), Driver frontend (`:5173`), Gov frontend (`:5174`), and opens `/auth`. |
| **TC-02** | Driver Sign-In | Open `:5173/auth`, enter `evdriver@gmail.com` / `1234567890` | Redirects to `:5173/dashboard`; profile, vehicle, and charging stations load. |
| **TC-03** | Driver AI Routing | Enter origin & destination with low battery % in Journey Planner | Calls `POST /route`, renders polyline, predicted arrival SoC, and charging pit-stops. |
| **TC-04** | Gov/Operator SSO | Flip card on `:5173/auth`, sign in with `evgov@gmail.com` / `1234567890` | Redirects to `http://localhost:5174/admin?...` with role/org query parameters. |
| **TC-05** | Cross-Origin Guard | Visit `http://localhost:5174/admin` directly with no query params | Displays redirect screen and routes to `http://localhost:5173/auth`. |
| **TC-06** | Unified Logout | Click logout in `:5174/admin` | Redirects to `:5173/logout`, clears Supabase session, and lands on `/auth`. |
| **TC-07** | Demand Forecasting | Open **Demand Forecasting** tab on `:5174/admin` | `GET http://localhost:8000/forecast?zone=default&weeks=26` returns `200 OK` and renders chart. |
| **TC-08** | Console Cleanliness | Navigate across all tabs in `:5174/admin` with DevTools open | Zero `404` on `/forecast`, zero `ERR_CONNECTION_REFUSED` on `:8080`, zero Overpass `429`/`502` console errors. |
