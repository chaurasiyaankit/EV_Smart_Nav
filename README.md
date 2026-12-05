# ⚡ EV SmartNav — Unified Intelligent Navigation & Infrastructure Platform

An advanced, dual-platform ecosystem designed to optimize Electric Vehicle (EV) navigation for civilian drivers and empower government authorities with AI-driven infrastructure intelligence. 

EV SmartNav consists of two distinct web applications connected by a shared unified authentication system, powered by a Python Machine Learning backend for predictive route planning, demand forecasting, and automated charging station placement.

---

## 🚀 Key Features

### 🚙 Driver Portal (Civilian)
* **AI Journey Planner**: Dynamically calculates routes via GraphHopper API, rendering total distance, ETA, and optimal charging pitstops.
* **Predictive Battery Depletion**: AI models predict energy consumption based on weather, elevation, and vehicle telemetry.
* **Gamification**: Eco-points system rewarding efficient driving behavior.

### 🏛️ Infrastructure AI Portal (Gov / Operator)
* **Station Placement AI**: Uses K-Means clustering to recommend optimal geographic coordinates for new charging infrastructure.
* **Demand Forecasting**: Time-series Prophet forecasting to predict grid load requirements.
* **Live Telemetry Dashboard**: Real-time revenue, active sessions, and energy delivery metrics.

---

## 🛠️ Architecture & Tech Stack

This platform utilizes a decoupled, modern web stack. For a complete deep-dive into the technical stack, packages, UI/UX philosophy, and database schema, please see the [Complete Technical Documentation](ev_smartnav_documentation.md).

*   **Frontends**: React 18, Vite, TypeScript, Tailwind CSS, Leaflet.
*   **Machine Learning Backend**: FastAPI, Uvicorn, Pandas, Prophet, Scikit-learn.
*   **Database & Auth**: Supabase (PostgreSQL + GoTrue).

---

## 🔑 Test Credentials

Use the following pre-configured test accounts to access the different portals. All logins occur via the unified login page.

| Role | Email | Password | Landing Portal |
| :--- | :--- | :--- | :--- |
| **Civilian Driver** | `evdriver@gmail.com` | `1234567890` | `http://localhost:5173/dashboard` |
| **Government Admin** | `evgov@gmail.com` | `1234567890` | `http://localhost:5174/admin` |

*(Note: To login as Gov, flip the login card to the "Government Official" side).*

---

## 🏁 How to Start the Platform

Starting the platform is entirely automated via a unified batch script.

### 1. Environment Configuration
Ensure you have the required `.env` file populated in **both** frontend directories (`EV-SmartNav-Driver/frontend/.env` & `EVSmartnav_part2/EV-Infrastructure-AI/frontend/.env`):
```env
VITE_SUPABASE_URL=https://[YOUR-PROJECT].supabase.co
VITE_SUPABASE_ANON_KEY=[YOUR-ANON-KEY]
VITE_OPENCHARGEMAP_API_KEY=[API-KEY]
```

### 2. Launching
1. Double click the **`Start_EVSmartNav.bat`** file located in the root of the project.
2. The script will open 3 separate terminal windows:
   - 🟢 ML Backend Engine (Port 8000)
   - 🔵 Driver Portal Frontend (Port 5173)
   - 🟣 Gov Portal Frontend (Port 5174)
3. After a 5-second initialization sequence, your default web browser will automatically open the Unified Authentication Portal at `http://localhost:5173/auth`.

**You're all set!** Use the test credentials above to explore the platforms.
