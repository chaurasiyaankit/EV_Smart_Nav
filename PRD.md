# Product Requirements Document (PRD) — EV SmartNav

## 1. Product Overview
**EV SmartNav** bridges the gap between everyday Electric Vehicle (EV) drivers and charging network planners/operators through two interconnected web applications backed by a shared Supabase database and FastAPI ML backend.

## 2. Target Personas
| Persona | Portal | Primary Goals |
| :--- | :--- | :--- |
| **Civilian EV Driver** | Driver Portal (`:5173/dashboard`) | Plan trips without range anxiety, track battery SoC & vehicle health, discover nearby chargers, earn eco-points. |
| **Government Official** | Infrastructure AI Portal (`:5174/admin`) | Identify charger deserts, forecast regional grid demand, approve/deploy high-impact public stations. |
| **Charging Network Operator** | Infrastructure AI Portal (`:5174/admin`) | Monitor station telemetry, simulate grid throttling/outages, schedule maintenance, optimize ROI for new sites. |

## 3. Feature Requirements

### 3.1 Unified Authentication (`:5173/auth`)
- **Flip-Card Dual Auth**: Front card for Drivers (`Sign In` / 3-step `Sign Up` with vehicle & preference setup); back card for Government & Operators (`Sign In` / 3-step `Sign Up` with organization, employee, and jurisdiction/station scope).
- **Cross-Origin Handoff**: Redirect authenticated Gov/Operator sessions to `http://localhost:5174/admin?...` with organization, role, region, and assigned station parameters.
- **Unified Sign-Out**: Redirect from `:5174/admin` to `:5173/logout` to clear origin-scoped Supabase sessions.

### 3.2 Part 1 — Driver Portal (`EV-SmartNav-Driver/frontend`)
- **AI Journey Planner (`JourneyPlanner.tsx`, `UserDashboard.tsx`, `RouteMap.tsx`)**: Origin/destination search, current battery %, fear/buffer threshold, GraphHopper + ML route calculation (`POST /route`), automatic charging pit-stop insertion, nearby station pins, and trip saving to `trips`.
- **Charging Stations Explorer (`ChargingStationsPage.tsx`)**: Browse live/seeded stations (Supabase + OpenChargeMap), filter by operator/name, inspect connector types, pricing, and slot availability.
- **Analytics & Trip History (`AnalyticsPage.tsx`, `TripHistoryPage.tsx`)**: Track total distance driven, historical trips, and eco-points (`profiles.eco_points`).
- **AI Prediction & Emergency Mode (`AIPredictionPage.tsx`, `EmergencyModePage.tsx`)**: Battery drain projections and low-charge emergency nearest-charger routing.
- **Profile & Vehicle Settings (`SettingsPage.tsx`)**: Manage driver profile, route preferences, and vehicle specs (`vehicles`).

### 3.3 Part 2 — Infrastructure AI Portal (`EVSmartnav_part2/EV-Infrastructure-AI/frontend`)
- **Dashboard Overview & Heatmap (`AdminDashboard.tsx`, `AdminHeatmap.tsx`)**: KPI summary cards (total stations, active chargers, daily sessions, energy delivered, CO2 saved, revenue) and interactive Leaflet heatmap with EV density, charger density, forecast trend, and gap-score layers.
- **Station Placement AI (`PlacementMap.tsx`)**: Interactive map scanning existing stations (Supabase `ev_charging_stations` + OSM Overpass), scoring candidate sites, adding custom candidate pins, and persisting recommendations (`ev_placement_recommendations`).
- **Demand Forecasting (`ForecastChart.tsx`)**: Prophet time-series demand forecast chart (`GET /forecast`) with configurable forecast horizon (weeks), confidence interval, and simulated model retraining logs.
- **Charging Stations & Emergency Simulations (`ChargingStationsSim.tsx`, `EmergencyModeSim.tsx`)**: Grid load capacity throttling slider, port outage toggling, and emergency load-shedding simulation.
- **Energy, Maintenance, Alerts & AI Assistant (`EnergyManagementView.tsx`, `MaintenanceManagementView.tsx`, `AlertsView.tsx`, `ChatbotWidget.tsx`)**: Diurnal load profiles, diagnostics/task scheduling, maintenance reminders, and OSM-aware AI assistant.
- **System Configurations (`SettingsView.tsx`)**: Toggle data source mode (`memory` vs `supabase`) and inspect jurisdiction/operator metadata.
