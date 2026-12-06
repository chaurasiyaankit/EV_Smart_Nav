# Product Requirements Document (PRD) — EV SmartNav

## 1. Product Overview
**EV SmartNav** bridges the gap between everyday Electric Vehicle (EV) drivers and charging network planners/operators through two interconnected web portals served from a unified FastAPI backend on `http://localhost:8000`, backed by Supabase PostgreSQL + PostGIS.

## 2. Target Personas
| Persona | Portal | Primary Goals |
| :--- | :--- | :--- |
| **Civilian EV Driver** | Driver Portal (`/dashboard`) | Plan trips without range anxiety, track battery SoC & vehicle health, discover nearby chargers, reserve charging bays, earn eco-points. |
| **Government Official** | Infrastructure AI Portal (`/admin`) | Identify charger deserts, forecast regional grid demand, approve/deploy high-impact public stations. |
| **Charging Network Operator** | Infrastructure AI Portal (`/admin`) | Monitor station telemetry & live slot reservations, simulate grid throttling/outages, optimize ROI for new sites. |

## 3. Feature Requirements

### 3.1 Unified Authentication (`/auth`)
- **Flip-Card Dual Auth**: Front card for Drivers (`Sign In` / 3-step `Sign Up` with vehicle & preference setup); back card for Government & Operators (`Sign In` / 3-step `Sign Up` with organization, employee, and jurisdiction/station scope).
- **Same-Origin Portal Handoff**: Redirect authenticated Gov/Operator sessions to `/admin?...` with organization, role, region, and assigned station parameters.
- **Unified Sign-Out**: Redirect from `/admin` to `/logout` to clear the Supabase session and return to `/auth`.

### 3.2 Part 1 — Driver Portal (`frontend/driver`)
- **AI Journey Planner (`JourneyPlanner.tsx`, `UserDashboard.tsx`, `RouteMap.tsx`)**: Origin/destination search, current battery %, fear/buffer threshold, GraphHopper + ML route calculation (`POST /api/route`), automatic charging pit-stop insertion, nearby station pins, and trip saving to `trips`.
- **Slot Reservations (`SlotBookingModal.tsx`, `BookingsPage.tsx`)**: Live bay availability lookup, atomic double-booking-safe reservation, booking codes, and cancellation.
- **Charging Stations Explorer (`ChargingStationsPage.tsx`)**: Browse live stations (OpenChargeMap + Nominatim), filter by speed/operator, inspect connector types.
- **Analytics & Trip History (`AnalyticsPage.tsx`, `TripHistoryPage.tsx`)**: Track distance driven, historical trips, and eco-points (`profiles.eco_points`).
- **AI Prediction, Emergency Mode & Settings (`AIPredictionPage.tsx`, `EmergencyModePage.tsx`, `SettingsPage.tsx`)**: Speed vs. range simulation, emergency guidance, profile & vehicle management.

### 3.3 Part 2 — Infrastructure AI Portal (`frontend/government`)
- **Dashboard Overview & Heatmap (`AdminDashboard.tsx`, `AdminHeatmap.tsx`)**: KPI summary cards and interactive Leaflet heatmap with EV density, charger density, forecast trend, and gap-score layers.
- **Station Placement AI (`PlacementMap.tsx`)**: Interactive map scanning existing stations (Supabase `ev_charging_stations` + OSM Overpass), scoring candidate sites, adding custom candidate pins, and persisting recommendations (`ev_placement_recommendations`).
- **Demand Forecasting (`ForecastChart.tsx`)**: Prophet time-series demand forecast chart (`GET /api/forecast`) with configurable forecast horizon (weeks), confidence interval, and simulated retraining logs.
- **Charging Stations & Live Reservations (`ChargingStationsSim.tsx`)**: Grid load capacity throttling slider, port outage toggling, Supabase Realtime updates, and live 24h driver bay reservations overview (`GET /api/bookings/operator/overview`).
- **Energy, Help & AI Assistant (`EnergyManagementView.tsx`, `HelpSupportView.tsx`, `ChatbotWidget.tsx`)**: Diurnal load profiles, phase balancing simulation, FAQs/dispatch form, and OSM-aware AI assistant.
- **System Configurations (`SettingsView.tsx`)**: Toggle data source mode (`memory` vs `supabase`) and inspect jurisdiction/operator metadata.
