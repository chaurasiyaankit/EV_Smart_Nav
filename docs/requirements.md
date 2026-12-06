# EV SmartNav — Project Requirements

## 1. Project Purpose
EV SmartNav is a unified dual-platform ecosystem designed to:
1. **Optimize EV Navigation for Civilian Drivers (Part 1 — Driver Portal)**: Provide intelligent route planning, ML-based battery depletion forecasting, range-anxiety mitigation with automatic charging pit-stop selection, vehicle telemetry management, and eco-driving gamification.
2. **Empower Government Authorities & Charging Operators (Part 2 — Infrastructure AI Portal)**: Provide geospatial demand heatmaps, AI-driven charging station placement (K-Means clustering & weighted multi-factor scoring), Prophet time-series demand forecasting, grid load simulation, energy management, and maintenance tracking.

## 2. Core Objectives
- **Unified Single Sign-On Entry**: Authenticate all roles (`driver`, `gov`, `operator`, `admin`) from a single portal (`http://localhost:5173/auth`) and route Driver users to `/dashboard` (port `5173`) and Gov/Operator users to `/admin` (port `5174`) with cross-origin logout support (`/logout`).
- **Predictive Energy & Routing**: Calculate optimal EV routes using GraphHopper + XGBoost/Scikit-learn (`ev_energy_model.joblib`) and insert reachable charging stops when arrival battery drops below the user's buffer threshold.
- **Infrastructure Intelligence**: Forecast regional EV demand via Prophet, cluster high-demand zones via K-Means, and combine Supabase datasets with OpenStreetMap (Overpass API) station discovery.
- **Resilient Local & Cloud Execution**: Operate seamlessly via [Start_EVSmartNav.bat](Start_EVSmartNav.bat) with Supabase persistence and local fallback datasets when external APIs or optional tables are unavailable.
