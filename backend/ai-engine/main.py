from collections import defaultdict, deque
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse
from pydantic import BaseModel, Field
from typing import Any, List, Literal, Optional
import asyncio
import json
import logging
import math
import mimetypes
import os
from pathlib import Path
import sys
import threading
import time
import joblib
import numpy as np
import pandas as pd
import requests
from sklearn.cluster import KMeans
from sklearn.metrics import mean_absolute_error, mean_squared_error

mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("text/css", ".css")
mimetypes.add_type("image/svg+xml", ".svg")

BASE_DIR = Path(__file__).resolve().parent
BACKEND_DIR = BASE_DIR.parent
REPO_ROOT = BACKEND_DIR.parent
PART1_DIST = REPO_ROOT / "frontend" / "driver" / "dist"
PART2_DIST = REPO_ROOT / "frontend" / "government" / "dist"

if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

logger = logging.getLogger("ev_smartnav.api")
_ENV_LOADED = False


def load_env(force: bool = False) -> None:
    """Load environment defaults once from project .env files without clobbering runtime env vars."""
    global _ENV_LOADED
    if _ENV_LOADED and not force:
        return
    env_candidates = [
        REPO_ROOT / ".env",
        BASE_DIR / ".env",
        REPO_ROOT / "frontend" / "driver" / ".env",
        REPO_ROOT / "frontend" / "government" / ".env",
    ]
    for env_path in env_candidates:
        if env_path.is_file():
            with open(env_path, "r", encoding="utf-8") as f:
                for line in f:
                    stripped = line.strip()
                    if stripped and not stripped.startswith("#") and "=" in stripped:
                        key, val = stripped.split("=", 1)
                        key = key.strip()
                        val = val.strip().strip('"').strip("'")
                        if key and val:
                            os.environ.setdefault(key, val)
    _ENV_LOADED = True


load_env()

from auth import (
    AuthenticatedUser,
    ELEVATED_ROLES,
    get_current_user,
    require_roles,
    supabase_headers,
)
from auth_routes import router as auth_router
from bookings import router as bookings_router


def _get_allowed_origins() -> list[str]:
    origins = [
        "http://localhost:8000",
        "http://127.0.0.1:8000",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5174",
    ]
    extra = os.environ.get("EV_ALLOWED_ORIGINS", "")
    for item in extra.split(","):
        cleaned = item.strip()
        if cleaned and cleaned not in origins:
            origins.append(cleaned)
    return origins


app = FastAPI(title="EV SmartNav Unified Platform & AI Engine")
api_router = APIRouter()

app.add_middleware(
    CORSMiddleware,
    allow_origins=_get_allowed_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class _SlidingWindowRateLimiter:
    """Thread-safe in-memory per-IP sliding-window rate limiter."""

    def __init__(self) -> None:
        self._hits: dict[tuple[str, str], deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def check(self, bucket: str, client_ip: str, limit: int, window_seconds: float = 60.0) -> None:
        now = time.monotonic()
        cutoff = now - window_seconds
        key = (bucket, client_ip)
        with self._lock:
            q = self._hits[key]
            while q and q[0] < cutoff:
                q.popleft()
            if len(q) >= limit:
                raise HTTPException(
                    status_code=429,
                    detail="Rate limit exceeded. Please wait briefly and try again.",
                )
            q.append(now)

    def clear(self) -> None:
        with self._lock:
            self._hits.clear()


_rate_limiter = _SlidingWindowRateLimiter()


def rate_limit(bucket: str, max_requests: int = 90, window_seconds: float = 60.0):
    def _dep(request: Request) -> None:
        client_ip = request.client.host if request.client and request.client.host else "unknown"
        _rate_limiter.check(bucket, client_ip, max_requests, window_seconds)

    return _dep


def _cache_put(cache: dict, key: Any, value: Any, max_entries: int = 256) -> None:
    if len(cache) >= max_entries and key not in cache:
        oldest_key = next(iter(cache))
        cache.pop(oldest_key, None)
    cache[key] = (time.monotonic(), value)


_STATION_CACHE: dict[str, tuple[float, list[dict]]] = {}
_STATION_TTL_SECONDS = 120.0
_FORECAST_CACHE: dict[tuple[str, int, float], tuple[float, dict]] = {}
_FORECAST_TTL_SECONDS = 300.0
_OVERPASS_CACHE: dict[str, tuple[float, dict]] = {}
_OVERPASS_TTL_SECONDS = 600.0
_OVERPASS_FALLBACK_TTL_SECONDS = 60.0
_GEO_CACHE: dict[tuple[str, str], tuple[float, Any]] = {}
_GEO_TTL_SECONDS = 3600.0
_OCM_CACHE: dict[tuple[float, float, float], tuple[float, dict]] = {}
_OCM_TTL_SECONDS = 300.0
_overpass_lock = asyncio.Lock()
_OVERPASS_ENDPOINTS = (
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
)
_MAX_OVERPASS_BODY_BYTES = 16384


def reset_runtime_caches() -> None:
    """Clear in-memory caches and rate-limiter buckets (used by mutations and automated tests)."""
    _STATION_CACHE.clear()
    _FORECAST_CACHE.clear()
    _OVERPASS_CACHE.clear()
    _GEO_CACHE.clear()
    _OCM_CACHE.clear()
    _rate_limiter.clear()


MODEL_JSON_PATH = BASE_DIR / "ev_energy_model.json"
MODEL_PATH = BASE_DIR / "ev_energy_model.joblib"
MODEL_META_PATH = BASE_DIR / "ev_energy_model.meta.json"

try:
    if MODEL_JSON_PATH.is_file():
        from xgboost import XGBRegressor

        energy_model = XGBRegressor()
        energy_model.load_model(str(MODEL_JSON_PATH))
    else:
        energy_model = joblib.load(str(MODEL_PATH))
    logger.info("Loaded ML Energy Model successfully.")
except Exception as exc:
    energy_model = None
    logger.warning("ML Energy Model not found (%s). Falling back to physics heuristic.", exc)


def _load_energy_model_metadata() -> dict:
    if MODEL_META_PATH.is_file():
        try:
            with open(MODEL_META_PATH, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception as exc:
            logger.warning("Failed to read model metadata: %s", exc)
    return {
        "model_name": "XGBoost Energy Consumption Regressor",
        "model_version": "unknown",
        "data_source": "synthetic_telemetry",
        "metrics": None,
        "trained_at": None,
    }


def _get_graphhopper_api_key() -> str:
    return os.environ.get("GRAPHHOPPER_API_KEY", "").strip()


def _get_openchargemap_api_key() -> str:
    return (
        os.environ.get("OPENCHARGEMAP_API_KEY", "").strip()
        or os.environ.get("VITE_OPENCHARGEMAP_API_KEY", "").strip()
    )


def _get_supabase_url_and_anon() -> tuple[str, str]:
    url = os.environ.get("VITE_SUPABASE_URL", "").rstrip("/")
    anon_key = os.environ.get("VITE_SUPABASE_ANON_KEY", "").strip()
    return url, anon_key


class Location(BaseModel):
    lat: float = Field(..., ge=-90.0, le=90.0)
    lng: float = Field(..., ge=-180.0, le=180.0)


class RouteRequest(BaseModel):
    source_lat: float = Field(..., ge=-90.0, le=90.0)
    source_lng: float = Field(..., ge=-180.0, le=180.0)
    dest_lat: float = Field(..., ge=-90.0, le=90.0)
    dest_lng: float = Field(..., ge=-180.0, le=180.0)
    current_battery_pct: float = Field(..., ge=0.0, le=100.0)
    battery_capacity_kwh: float = Field(default=60.0, gt=0.0, le=500.0)
    fear_threshold_pct: float = Field(default=15.0, ge=0.0, le=90.0)
    battery_health_pct: float = Field(default=100.0, gt=10.0, le=100.0)
    stops: List[Location] = Field(default_factory=list, max_length=10)
    preferred_connector: Optional[str] = Field(default=None, max_length=40)
    max_charge_power_kw: Optional[float] = Field(default=None, gt=0.0, le=1000.0)


class PredictEnergyRequest(BaseModel):
    distance_km: float = Field(..., gt=0.0, le=2000.0)
    avg_speed_kmh: float = Field(default=60.0, gt=0.0, le=200.0)
    elevation_change_m: float = Field(default=0.0, ge=-3000.0, le=3000.0)
    traffic_factor: float = Field(default=1.1, ge=1.0, le=2.5)
    battery_capacity_kwh: float = Field(default=60.0, gt=0.0, le=500.0)
    battery_health_pct: float = Field(default=100.0, gt=10.0, le=100.0)


class PlacementRequest(BaseModel):
    zones: List[Location] = Field(..., min_length=1, max_length=5000)
    num_clusters: int = Field(default=5, ge=1, le=50)


class Candidate(BaseModel):
    name: str = Field(..., min_length=1, max_length=150)
    lat: float = Field(..., ge=-90.0, le=90.0)
    lng: float = Field(..., ge=-180.0, le=180.0)
    traffic: float = Field(..., ge=0.0, le=1000.0)
    ev_density: float = Field(..., ge=0.0, le=1000.0)
    population: float = Field(..., ge=0.0, le=1000.0)
    competitor_dist: float = Field(..., ge=0.0, le=1000.0)
    grid_readiness: float = Field(default=80.0, ge=0.0, le=100.0)


class ScoreRequest(BaseModel):
    candidates: List[Candidate] = Field(..., min_length=1, max_length=2000)
    weights: Optional[dict[str, float]] = None


class RecommendationCreateRequest(BaseModel):
    location_name: str = Field(..., min_length=1, max_length=160)
    lat: float = Field(..., ge=-90.0, le=90.0)
    lng: float = Field(..., ge=-180.0, le=180.0)
    estimated_cost_lakhs: float = Field(default=0.0, ge=0.0, le=10000.0)
    projected_roi_pct: float = Field(default=0.0, ge=0.0, le=500.0)
    ai_score: float = Field(..., ge=0.0, le=100.0)


class StationCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=160)
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    address: str = Field(default="", max_length=300)
    power_kw: float = Field(default=50.0, gt=0.0, le=1000.0)
    station_type: Literal["Fast", "Slow", "Ultra-Fast"] = "Fast"
    connector_types: List[str] = Field(default_factory=lambda: ["CCS2", "Type 2"], max_length=10)
    total_slots: int = Field(default=4, ge=1, le=200)
    available_slots: Optional[int] = Field(default=None, ge=0, le=200)
    price_per_kwh: float = Field(default=15.0, ge=0.0, le=200.0)
    operator_name: Optional[str] = Field(default=None, max_length=120)
    is_active: bool = True


def get_graphhopper_route(
    source: tuple[float, float],
    dest: tuple[float, float],
    extra_waypoints: Optional[List[tuple[float, float]]] = None,
) -> Optional[dict]:
    """Query GraphHopper route API using a server-side key and elevation profiles."""
    api_key = _get_graphhopper_api_key()
    if not api_key:
        logger.warning("GRAPHHOPPER_API_KEY is not configured; cannot query external GraphHopper API.")
        return None

    waypoints = [source]
    if extra_waypoints:
        waypoints.extend(extra_waypoints)
    waypoints.append(dest)

    params: list[tuple[str, str]] = [("point", f"{lat},{lng}") for lat, lng in waypoints]
    params.extend([
        ("profile", "car"),
        ("locale", "en"),
        ("calc_points", "true"),
        ("instructions", "true"),
        ("points_encoded", "false"),
        ("elevation", "true"),
        ("key", api_key),
    ])

    try:
        resp = requests.get("https://graphhopper.com/api/1/route", params=params, timeout=15)
        if resp.status_code == 200:
            return resp.json()
        # Some GraphHopper plan tiers reject elevation=true; retry once without elevation
        if resp.status_code == 400:
            fallback_params = [(k, v) for k, v in params if k != "elevation"]
            retry = requests.get("https://graphhopper.com/api/1/route", params=fallback_params, timeout=15)
            if retry.status_code == 200:
                return retry.json()
        logger.warning("GraphHopper returned HTTP %s", resp.status_code)
    except requests.RequestException as exc:
        logger.warning("GraphHopper request failed: %s", exc)
    return None


def fetch_charging_stations(use_cache: bool = True) -> list[dict]:
    now = time.monotonic()
    if use_cache:
        cached = _STATION_CACHE.get("all")
        if cached and (now - cached[0]) < _STATION_TTL_SECONDS:
            return cached[1]

    url_base, anon_key = _get_supabase_url_and_anon()
    if not url_base or not anon_key:
        return []
    url = f"{url_base}/rest/v1/charging_stations?select=*&limit=5000"
    try:
        resp = requests.get(url, headers=supabase_headers(anon_key), timeout=10)
        if resp.status_code == 200:
            rows = resp.json()
            _cache_put(_STATION_CACHE, "all", rows, max_entries=8)
            return rows
    except Exception as exc:
        logger.warning("Error fetching stations from Supabase: %s", exc)
    return []


def extract_path_elevation_gain_m(path: dict) -> tuple[float, str]:
    """Derive net elevation change in meters from GraphHopper path ascent/descent or 3D points."""
    if "ascend" in path or "descend" in path:
        try:
            ascend = float(path.get("ascend") or 0.0)
            descend = float(path.get("descend") or 0.0)
            # Net effective climb accounting for partial regenerative recovery (~40%)
            net_m = ascend - (descend * 0.4)
            return max(-1000.0, min(1000.0, round(net_m, 1))), "graphhopper_elevation"
        except (TypeError, ValueError):
            pass

    coords = (path.get("points") or {}).get("coordinates") or []
    if len(coords) >= 2 and isinstance(coords[0], list) and len(coords[0]) >= 3 and len(coords[-1]) >= 3:
        try:
            net_m = float(coords[-1][2]) - float(coords[0][2])
            return max(-1000.0, min(1000.0, round(net_m, 1))), "graphhopper_3d_points"
        except (TypeError, ValueError):
            pass

    return 0.0, "flat_default"


def estimate_traffic_factor(distance_km: float, time_ms: float) -> float:
    """Infer urban congestion factor [1.0..2.0] from GraphHopper route average speed."""
    if time_ms <= 0 or distance_km <= 0:
        return 1.1
    avg_speed_kmh = distance_km / (time_ms / 3600000.0)
    if avg_speed_kmh < 25.0:
        return 1.65
    if avg_speed_kmh < 40.0:
        return 1.40
    if avg_speed_kmh < 60.0:
        return 1.20
    return 1.05


def predict_energy_details(
    distance_km: float,
    time_ms: float,
    elevation_change_m: float = 0.0,
    traffic_factor: Optional[float] = None,
) -> dict[str, Any]:
    time_hours = time_ms / 3600000.0 if time_ms > 0 else 0.0
    raw_speed = distance_km / time_hours if time_hours > 0 else 50.0
    avg_speed_kmh = max(10.0, min(140.0, raw_speed))
    clamped_elev = max(-1000.0, min(1000.0, float(elevation_change_m)))
    resolved_traffic = (
        max(1.0, min(2.0, float(traffic_factor)))
        if traffic_factor is not None
        else estimate_traffic_factor(distance_km, time_ms)
    )

    if not energy_model:
        # Physics heuristic aligned with train_model.py formulas
        base_drain = distance_km * 0.15
        speed_modifier = 1.0 + ((avg_speed_kmh - 60.0) / 60.0) ** 2 * 0.5
        fallback_kwh = (base_drain * speed_modifier * (resolved_traffic * 1.1)) + (clamped_elev * 0.002)
        return {
            "drain_kwh": float(max(fallback_kwh, 0.0)),
            "avg_speed_kmh": round(avg_speed_kmh, 1),
            "elevation_change_m": round(clamped_elev, 1),
            "traffic_factor": round(resolved_traffic, 2),
            "prediction_mode": "physics_fallback",
        }

    features = np.array([[distance_km, avg_speed_kmh, clamped_elev, resolved_traffic]])
    predicted_drain = float(energy_model.predict(features)[0])
    return {
        "drain_kwh": float(max(predicted_drain, 0.0)),
        "avg_speed_kmh": round(avg_speed_kmh, 1),
        "elevation_change_m": round(clamped_elev, 1),
        "traffic_factor": round(resolved_traffic, 2),
        "prediction_mode": "xgboost_v1.1",
    }


def predict_energy_drain(
    distance_km: float,
    time_ms: float,
    elevation_change_m: float = 0.0,
    traffic_factor: Optional[float] = None,
) -> float:
    return predict_energy_details(distance_km, time_ms, elevation_change_m, traffic_factor)["drain_kwh"]


def haversine_distance(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    earth_r_km = 6371.0
    d_lat = math.radians(lat2 - lat1)
    d_lon = math.radians(lon2 - lon1)
    a = (
        math.sin(d_lat / 2.0) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(d_lon / 2.0) ** 2
    )
    a = min(1.0, max(0.0, a))
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))
    return earth_r_km * c


def _station_matches_connector(station: dict, preferred_connector: Optional[str]) -> bool:
    if not preferred_connector:
        return True
    target = preferred_connector.strip().lower()
    connectors = station.get("connector_types") or []
    return any(target in str(c).lower() for c in connectors)


def _station_is_active(station: dict) -> bool:
    raw = station.get("is_active")
    if raw is None:
        return str(station.get("status", "active")).lower() == "active"
    return bool(raw)


def _format_station_payload(station: dict, dist_from_start_km: Optional[float] = None, extra: Optional[dict] = None) -> dict:
    payload = {
        "id": station.get("id", "station"),
        "name": station.get("name", "Charging Station"),
        "latitude": float(station["latitude"]),
        "longitude": float(station["longitude"]),
        "address": station.get("address", ""),
        "power_kw": float(station.get("power_kw") or 50.0),
        "station_type": station.get("station_type", "Fast"),
        "connector_types": station.get("connector_types") or ["Type 2"],
        "available_slots": int(station.get("available_slots") if station.get("available_slots") is not None else 1),
        "total_slots": int(station.get("total_slots") if station.get("total_slots") is not None else 4),
        "price_per_kwh": float(station.get("price_per_kwh") if station.get("price_per_kwh") is not None else 15.0),
        "rating": float(station.get("rating") if station.get("rating") is not None else 4.5),
        "operator_name": station.get("operator_name", ""),
        "is_active": _station_is_active(station),
    }
    if dist_from_start_km is not None:
        payload["distance_from_start_km"] = round(dist_from_start_km, 1)
    if extra:
        payload.update(extra)
    return payload


def find_best_station(target_lat: float, target_lng: float, preferred_connector: Optional[str] = None) -> Optional[dict]:
    stations = [s for s in fetch_charging_stations() if _station_is_active(s)]
    if not stations:
        return None

    filtered = [s for s in stations if _station_matches_connector(s, preferred_connector)] if preferred_connector else []
    pool = filtered or stations

    best_station = None
    min_dist = float("inf")
    for s in pool:
        try:
            s_lat = float(s["latitude"])
            s_lng = float(s["longitude"])
        except (TypeError, ValueError, KeyError):
            continue
        dist = haversine_distance(target_lat, target_lng, s_lat, s_lng)
        if dist < min_dist:
            min_dist = dist
            best_station = s
    return best_station


def get_nearby_stations(route_coords: list, req_source_lat: float, req_source_lng: float, max_dist_km: float = 10.0) -> list[dict]:
    stations = [s for s in fetch_charging_stations() if _station_is_active(s)]
    if not route_coords or not stations:
        return []

    check_coords = route_coords[::20]
    if route_coords[-1] not in check_coords:
        check_coords.append(route_coords[-1])

    nearby = []
    for s in stations:
        try:
            s_lat = float(s["latitude"])
            s_lng = float(s["longitude"])
        except (ValueError, TypeError, KeyError):
            continue

        is_near = False
        for coord in check_coords:
            if len(coord) < 2:
                continue
            lng, lat = coord[0], coord[1]
            if abs(s_lat - lat) < 0.18 and abs(s_lng - lng) < 0.18:
                if haversine_distance(lat, lng, s_lat, s_lng) <= max_dist_km:
                    is_near = True
                    break

        if is_near:
            dist_from_start = haversine_distance(req_source_lat, req_source_lng, s_lat, s_lng)
            nearby.append(_format_station_payload(s, dist_from_start_km=dist_from_start))

    return nearby


@api_router.get("/health")
def health_check():
    url_base, anon_key = _get_supabase_url_and_anon()
    meta = _load_energy_model_metadata()
    return {
        "status": "ok",
        "part1_ready": (PART1_DIST / "index.html").is_file(),
        "part2_ready": (PART2_DIST / "index.html").is_file(),
        "energy_model_loaded": energy_model is not None,
        "model_version": meta.get("model_version"),
        "graphhopper_configured": bool(_get_graphhopper_api_key()),
        "supabase_configured": bool(url_base and anon_key),
    }


@api_router.get("/ai/model-metrics")
def get_model_metrics(user: AuthenticatedUser = Depends(get_current_user)):
    """Return actual model evaluation metadata without exposing fabricated live telemetry."""
    energy_meta = _load_energy_model_metadata()
    return {
        "energy_model": energy_meta,
        "demand_forecast": {
            "model_name": "Prophet Weekly Demand Forecaster",
            "backtest_method": "trailing_holdout_split",
            "note": (
                "Evaluated live against historical DB demand series when available, "
                "or labeled synthetic_demo_baseline otherwise."
            ),
        },
        "station_clustering": {
            "model_name": "Cosine-Scaled K-Means Spatial Clustering",
            "scoring_model": "Weighted Multi-Factor Infrastructure Scorer",
        },
    }


@api_router.post("/ai/predict-energy", dependencies=[Depends(rate_limit("ai", 90))])
def predict_energy_endpoint(
    req: PredictEnergyRequest,
    user: AuthenticatedUser = Depends(require_roles("driver", *ELEVATED_ROLES)),
):
    time_ms = (req.distance_km / req.avg_speed_kmh) * 3600000.0
    details = predict_energy_details(
        distance_km=req.distance_km,
        time_ms=time_ms,
        elevation_change_m=req.elevation_change_m,
        traffic_factor=req.traffic_factor,
    )
    usable_kwh = req.battery_capacity_kwh * (req.battery_health_pct / 100.0)
    drain_kwh = details["drain_kwh"]
    drain_pct = min(100.0, (drain_kwh / usable_kwh) * 100.0) if usable_kwh > 0 else 0.0
    efficiency = (req.distance_km / drain_kwh) if drain_kwh > 0 else 0.0
    return {
        "predicted_drain_kwh": round(drain_kwh, 2),
        "drain_pct_of_usable": round(drain_pct, 1),
        "usable_capacity_kwh": round(usable_kwh, 1),
        "efficiency_km_per_kwh": round(efficiency, 2),
        "prediction_mode": details["prediction_mode"],
        "elevation_change_m": details["elevation_change_m"],
        "traffic_factor": details["traffic_factor"],
        "model_metrics": _load_energy_model_metadata().get("metrics"),
    }


@api_router.post("/route", dependencies=[Depends(rate_limit("route", 90))])
async def calculate_optimal_route(
    req: RouteRequest,
    user: AuthenticatedUser = Depends(require_roles("driver", *ELEVATED_ROLES)),
):
    source = (req.source_lat, req.source_lng)
    dest = (req.dest_lat, req.dest_lng)
    manual_stops = [(s.lat, s.lng) for s in req.stops]

    gh_data = get_graphhopper_route(source, dest, extra_waypoints=manual_stops or None)
    if not gh_data or not gh_data.get("paths"):
        detail = (
            "GraphHopper API key is not configured on the backend."
            if not _get_graphhopper_api_key()
            else "Could not calculate direct route from routing engine."
        )
        raise HTTPException(status_code=503 if not _get_graphhopper_api_key() else 400, detail=detail)

    path = gh_data["paths"][0]
    distance_km = float(path["distance"]) / 1000.0
    usable_capacity_kwh = req.battery_capacity_kwh * (req.battery_health_pct / 100.0)
    elevation_m, elevation_source = extract_path_elevation_gain_m(path)

    energy_details = predict_energy_details(
        distance_km=distance_km,
        time_ms=float(path["time"]),
        elevation_change_m=elevation_m,
    )
    predicted_drain_kwh = energy_details["drain_kwh"]
    drain_pct = (predicted_drain_kwh / usable_capacity_kwh) * 100.0 if usable_capacity_kwh > 0 else 100.0
    projected_arrival_battery = req.current_battery_pct - drain_pct

    pitstops: list[dict] = []
    final_geojson = path.get("points") or {"type": "LineString", "coordinates": []}
    total_time_ms = float(path["time"])
    total_distance = float(path["distance"])
    total_charge_mins = 0

    if projected_arrival_battery < req.fear_threshold_pct and not manual_stops:
        max_drain_pct = req.current_battery_pct - req.fear_threshold_pct
        if max_drain_pct <= 0:
            max_drain_pct = 1.0

        max_distance_km = distance_km * (max_drain_pct / drain_pct) if drain_pct > 0 else 0.0
        coords = final_geojson.get("coordinates", [])
        station = None
        best_reach = -1.0

        all_stations = [s for s in fetch_charging_stations() if _station_is_active(s)]
        connector_matches = (
            [s for s in all_stations if _station_matches_connector(s, req.preferred_connector)]
            if req.preferred_connector
            else []
        )
        candidate_pool = connector_matches or all_stations

        for s in candidate_pool:
            try:
                s_lat = float(s["latitude"])
                s_lng = float(s["longitude"])
            except (TypeError, ValueError, KeyError):
                continue

            min_dist_to_route = float("inf")
            closest_accum = 0.0
            accum = 0.0

            for i in range(0, len(coords), 5):
                coord = coords[i]
                if len(coord) < 2:
                    continue
                lng, lat = coord[0], coord[1]
                if i > 0:
                    prev_coord = coords[i - 5] if i >= 5 else coords[0]
                    accum += haversine_distance(prev_coord[1], prev_coord[0], lat, lng)

                if accum > max_distance_km + 30.0:
                    break

                if abs(s_lat - lat) < 0.25 and abs(s_lng - lng) < 0.25:
                    dist = haversine_distance(lat, lng, s_lat, s_lng)
                    if dist < min_dist_to_route:
                        min_dist_to_route = dist
                        closest_accum = accum

            estimated_drive_dist = closest_accum + min_dist_to_route
            if min_dist_to_route <= 15.0 and estimated_drive_dist <= max_distance_km:
                if estimated_drive_dist > best_reach:
                    best_reach = estimated_drive_dist
                    station = s

        if not station:
            station = find_best_station(req.source_lat, req.source_lng, preferred_connector=req.preferred_connector)

        if station:
            st_lat, st_lng = float(station["latitude"]), float(station["longitude"])
            route1 = get_graphhopper_route(source, (st_lat, st_lng))
            route2 = get_graphhopper_route((st_lat, st_lng), dest)

            if route1 and route1.get("paths") and route2 and route2.get("paths"):
                path1 = route1["paths"][0]
                path2 = route2["paths"][0]

                coords1 = (path1.get("points") or {}).get("coordinates") or []
                coords2 = (path2.get("points") or {}).get("coordinates") or []
                if coords1 and coords2 and coords1[-1][:2] == coords2[0][:2]:
                    combined_coords = coords1 + coords2[1:]
                else:
                    combined_coords = coords1 + coords2
                final_geojson = {"type": "LineString", "coordinates": combined_coords}

                leg1_elev, _ = extract_path_elevation_gain_m(path1)
                leg2_elev, _ = extract_path_elevation_gain_m(path2)
                drain_leg1_kwh = predict_energy_drain(float(path1["distance"]) / 1000.0, float(path1["time"]), leg1_elev)
                drain_leg2_kwh = predict_energy_drain(float(path2["distance"]) / 1000.0, float(path2["time"]), leg2_elev)
                predicted_drain_kwh = drain_leg1_kwh + drain_leg2_kwh

                arrival_at_stop_pct = max(
                    0.0,
                    req.current_battery_pct - ((drain_leg1_kwh / usable_capacity_kwh) * 100.0),
                )
                target_stop_pct = max(arrival_at_stop_pct, 80.0)
                needed_kwh = max(0.0, ((target_stop_pct - arrival_at_stop_pct) / 100.0) * usable_capacity_kwh)
                station_power = max(7.0, float(station.get("power_kw") or 50.0))
                effective_power = min(station_power, req.max_charge_power_kw or station_power)
                charge_time_mins = max(10, min(120, round((needed_kwh / (effective_power * 0.85)) * 60.0)))
                total_charge_mins = charge_time_mins

                total_time_ms = float(path1["time"]) + float(path2["time"])
                total_distance = float(path1["distance"]) + float(path2["distance"])
                dist_from_start = haversine_distance(req.source_lat, req.source_lng, st_lat, st_lng)

                pitstops.append(
                    _format_station_payload(
                        station,
                        dist_from_start_km=dist_from_start,
                        extra={
                            "charge_time_mins": charge_time_mins,
                            "arrival_battery_pct": round(arrival_at_stop_pct, 1),
                            "departure_battery_pct": round(target_stop_pct, 1),
                        },
                    )
                )
                projected_arrival_battery = target_stop_pct - ((drain_leg2_kwh / usable_capacity_kwh) * 100.0)

    nearby_stations = get_nearby_stations(
        final_geojson.get("coordinates", []),
        req.source_lat,
        req.source_lng,
        max_dist_km=15.0,
    )
    pitstop_ids = {p["id"] for p in pitstops}
    nearby_stations = [ns for ns in nearby_stations if ns["id"] not in pitstop_ids]

    return {
        "success": True,
        "direct_route_possible": len(pitstops) == 0,
        "predicted_arrival_battery_pct": round(projected_arrival_battery, 1),
        "predicted_drain_kwh": round(predicted_drain_kwh, 2),
        "usable_battery_capacity_kwh": round(usable_capacity_kwh, 1),
        "total_distance_km": round(total_distance / 1000.0, 1),
        "total_drive_time_mins": math.floor(total_time_ms / 60000.0),
        "estimated_charge_time_mins": total_charge_mins,
        "elevation_change_m": energy_details["elevation_change_m"],
        "elevation_source": elevation_source,
        "traffic_factor": energy_details["traffic_factor"],
        "prediction_mode": energy_details["prediction_mode"],
        "pitstops": pitstops,
        "nearby_stations": nearby_stations,
        "route_geojson": final_geojson,
    }


@api_router.get("/geocode", dependencies=[Depends(rate_limit("geocode", 90))])
def geocode_address(
    q: str = Query(..., min_length=2, max_length=200),
    countrycodes: Optional[str] = Query(default=None, max_length=20),
    limit: int = Query(default=5, ge=1, le=15),
    user: AuthenticatedUser = Depends(get_current_user),
):
    cleaned_q = q.strip()
    cc = (countrycodes or "").strip().lower()
    cache_key = ("fwd", f"{cleaned_q.lower()}|{cc}|{limit}")
    cached = _GEO_CACHE.get(cache_key)
    if cached and (time.monotonic() - cached[0]) < _GEO_TTL_SECONDS:
        return {"results": cached[1], "cached": True}

    params: dict[str, Any] = {"format": "json", "q": cleaned_q, "limit": limit, "addressdetails": 1}
    if cc:
        params["countrycodes"] = cc

    try:
        resp = requests.get(
            "https://nominatim.openstreetmap.org/search",
            params=params,
            headers={"User-Agent": "EV-SmartNav/1.0 (https://localhost:8000)"},
            timeout=10,
        )
        if resp.status_code != 200:
            raise HTTPException(status_code=502, detail="Geocoding service temporarily unavailable.")
        raw = resp.json()
        results = [
            {
                "display_name": item.get("display_name", ""),
                "lat": float(item["lat"]),
                "lng": float(item["lon"]),
                "lon": float(item["lon"]),
                "type": item.get("type", ""),
            }
            for item in raw
            if "lat" in item and "lon" in item
        ]
        _cache_put(_GEO_CACHE, cache_key, results, max_entries=256)
        return {"results": results, "cached": False}
    except HTTPException:
        raise
    except requests.RequestException as exc:
        logger.warning("Nominatim geocode failed: %s", exc)
        raise HTTPException(status_code=502, detail="Geocoding upstream unreachable.")


@api_router.get("/reverse-geocode", dependencies=[Depends(rate_limit("geocode", 90))])
def reverse_geocode_coords(
    lat: float = Query(..., ge=-90.0, le=90.0),
    lng: float = Query(..., ge=-180.0, le=180.0),
    user: AuthenticatedUser = Depends(get_current_user),
):
    cache_key = ("rev", f"{round(lat, 4)},{round(lng, 4)}")
    cached = _GEO_CACHE.get(cache_key)
    if cached and (time.monotonic() - cached[0]) < _GEO_TTL_SECONDS:
        return cached[1]

    try:
        resp = requests.get(
            "https://nominatim.openstreetmap.org/reverse",
            params={"format": "json", "lat": lat, "lon": lng, "zoom": 14},
            headers={"User-Agent": "EV-SmartNav/1.0 (https://localhost:8000)"},
            timeout=10,
        )
        if resp.status_code != 200:
            raise HTTPException(status_code=502, detail="Reverse geocoding temporarily unavailable.")
        data = resp.json()
        payload = {
            "display_name": data.get("display_name") or f"{round(lat, 4)}, {round(lng, 4)}",
            "lat": lat,
            "lng": lng,
            "address": data.get("address") or {},
        }
        _cache_put(_GEO_CACHE, cache_key, payload, max_entries=256)
        return payload
    except HTTPException:
        raise
    except requests.RequestException as exc:
        logger.warning("Reverse geocode failed: %s", exc)
        raise HTTPException(status_code=502, detail="Reverse geocoding service unreachable.")


@api_router.get("/stations")
def list_stations(
    search: Optional[str] = Query(default=None, max_length=100),
    station_type: Optional[str] = Query(default=None, max_length=32),
    active_only: bool = Query(default=True),
    limit: int = Query(default=500, ge=1, le=5000),
    user: AuthenticatedUser = Depends(get_current_user),
):
    rows = fetch_charging_stations()
    search_q = (search or "").strip().lower()
    type_q = (station_type or "").strip().lower()

    filtered = []
    for row in rows:
        if active_only and not _station_is_active(row):
            continue
        if type_q and str(row.get("station_type") or "").lower() != type_q:
            continue
        if search_q:
            hay = f"{row.get('name', '')} {row.get('address', '')} {row.get('operator_name', '')}".lower()
            if search_q not in hay:
                continue
        filtered.append(row)
        if len(filtered) >= limit:
            break

    return {"stations": filtered, "count": len(filtered)}


@api_router.post("/stations", status_code=201)
def create_station(
    body: StationCreateRequest,
    user: AuthenticatedUser = Depends(require_roles(*ELEVATED_ROLES)),
):
    url_base, anon_key = _get_supabase_url_and_anon()
    if not url_base or not anon_key:
        raise HTTPException(status_code=503, detail="Supabase credentials are not configured.")

    available = body.available_slots if body.available_slots is not None else body.total_slots
    available = min(available, body.total_slots)

    insert_payload = {
        "name": body.name.strip(),
        "latitude": body.latitude,
        "longitude": body.longitude,
        "address": body.address.strip(),
        "power_kw": body.power_kw,
        "station_type": body.station_type,
        "connector_types": body.connector_types,
        "total_slots": body.total_slots,
        "available_slots": available,
        "price_per_kwh": body.price_per_kwh,
        "operator_name": body.operator_name.strip() if body.operator_name else "Government Grid Authority",
        "is_active": body.is_active,
    }

    try:
        resp = requests.post(
            f"{url_base}/rest/v1/charging_stations",
            headers=supabase_headers(anon_key, user.token, prefer="return=representation"),
            json=insert_payload,
            timeout=10,
        )
    except requests.RequestException as exc:
        raise HTTPException(status_code=502, detail=f"Database request failed: {exc}")

    if resp.status_code >= 400:
        logger.warning("Failed to create station: %s", resp.text)
        raise HTTPException(status_code=400, detail="Could not create charging station record.")

    _STATION_CACHE.clear()
    rows = resp.json() if resp.content else []
    created = rows[0] if isinstance(rows, list) and rows else insert_payload
    return {"success": True, "station": created}


@api_router.get("/stations/nearby")
def nearby_stations_endpoint(
    lat: float = Query(..., ge=-90.0, le=90.0),
    lng: float = Query(..., ge=-180.0, le=180.0),
    radius_km: float = Query(default=25.0, gt=0.0, le=500.0),
    limit: int = Query(default=50, ge=1, le=200),
    user: AuthenticatedUser = Depends(get_current_user),
):
    url_base, anon_key = _get_supabase_url_and_anon()
    if url_base and anon_key:
        try:
            rpc_resp = requests.post(
                f"{url_base}/rest/v1/rpc/nearby_stations",
                headers=supabase_headers(anon_key, user.token),
                json={"user_lat": lat, "user_lng": lng, "radius_km": radius_km},
                timeout=10,
            )
            if rpc_resp.status_code == 200:
                rows = rpc_resp.json() or []
                return {"stations": rows[:limit], "count": min(len(rows), limit), "source": "postgis_rpc"}
        except requests.RequestException as exc:
            logger.warning("nearby_stations RPC fallback triggered: %s", exc)

    results = []
    for s in fetch_charging_stations():
        if not _station_is_active(s):
            continue
        try:
            s_lat = float(s["latitude"])
            s_lng = float(s["longitude"])
        except (TypeError, ValueError, KeyError):
            continue
        dist = haversine_distance(lat, lng, s_lat, s_lng)
        if dist <= radius_km:
            results.append(_format_station_payload(s, dist_from_start_km=dist, extra={"distance_km": round(dist, 2)}))
    results.sort(key=lambda item: item["distance_km"])
    trimmed = results[:limit]
    return {"stations": trimmed, "count": len(trimmed), "source": "haversine_fallback"}


@api_router.get("/stations/openchargemap", dependencies=[Depends(rate_limit("geocode", 60))])
def proxy_openchargemap(
    lat: float = Query(..., ge=-90.0, le=90.0),
    lng: float = Query(..., ge=-180.0, le=180.0),
    distance_km: float = Query(default=50.0, gt=0.0, le=250.0),
    maxresults: int = Query(default=40, ge=1, le=100),
    user: AuthenticatedUser = Depends(get_current_user),
):
    api_key = _get_openchargemap_api_key()
    if not api_key:
        return {"stations": [], "configured": False, "fallback": True}

    cache_key = (round(lat, 2), round(lng, 2), round(distance_km, 0))
    cached = _OCM_CACHE.get(cache_key)
    if cached and (time.monotonic() - cached[0]) < _OCM_TTL_SECONDS:
        return cached[1]

    try:
        resp = requests.get(
            "https://api.openchargemap.io/v3/poi",
            params={
                "output": "json",
                "latitude": lat,
                "longitude": lng,
                "distance": distance_km,
                "distanceunit": "KM",
                "maxresults": maxresults,
                "compact": "true",
                "verbose": "false",
                "key": api_key,
            },
            timeout=10,
        )
        if resp.status_code != 200:
            return {"stations": [], "configured": True, "fallback": True}
        payload = {"stations": resp.json() or [], "configured": True, "fallback": False}
        _cache_put(_OCM_CACHE, cache_key, payload, max_entries=128)
        return payload
    except requests.RequestException as exc:
        logger.warning("OpenChargeMap upstream error: %s", exc)
        return {"stations": [], "configured": True, "fallback": True}


# ---------------------------------------------------------------------------
# Government / Operator Infrastructure AI Endpoints
# ---------------------------------------------------------------------------


@api_router.post("/placement/cluster", dependencies=[Depends(rate_limit("ai", 90))])
def cluster_zones(
    request: PlacementRequest,
    user: AuthenticatedUser = Depends(require_roles(*ELEVATED_ROLES)),
):
    coords_deg = np.array([[z.lat, z.lng] for z in request.zones], dtype=float)
    mean_lat = float(np.mean(coords_deg[:, 0]))
    lon_scale = max(0.1, math.cos(math.radians(mean_lat)))

    scaled_coords = np.column_stack([coords_deg[:, 1] * lon_scale, coords_deg[:, 0]])
    n_clusters = min(len(scaled_coords), request.num_clusters)
    kmeans = KMeans(n_clusters=n_clusters, random_state=42, n_init=10)
    labels = kmeans.fit_predict(scaled_coords)

    centroids = kmeans.cluster_centers_
    counts = np.bincount(labels, minlength=n_clusters)
    clusters = [
        {
            "cluster_id": idx,
            "lat": round(float(c[1]), 6),
            "lng": round(float(c[0] / lon_scale), 6),
            "zone_count": int(counts[idx]),
        }
        for idx, c in enumerate(centroids)
    ]
    return {
        "clusters": clusters,
        "inertia": round(float(kmeans.inertia_), 4),
        "coordinate_scaling": "cosine_latitude",
    }


@api_router.post("/placement/score", dependencies=[Depends(rate_limit("ai", 90))])
def score_candidates(
    request: ScoreRequest,
    user: AuthenticatedUser = Depends(require_roles(*ELEVATED_ROLES)),
):
    default_weights = {
        "traffic": 0.30,
        "ev_density": 0.25,
        "competitor_dist": 0.25,
        "population": 0.15,
        "grid_readiness": 0.05,
    }
    weights = dict(default_weights)
    if request.weights:
        for k in default_weights:
            if k in request.weights and isinstance(request.weights[k], (int, float)) and request.weights[k] >= 0:
                weights[k] = float(request.weights[k])
    total_w = sum(weights.values()) or 1.0
    norm_w = {k: v / total_w for k, v in weights.items()}

    results = []
    for c in request.candidates:
        score = (
            norm_w["traffic"] * c.traffic
            + norm_w["ev_density"] * c.ev_density
            + norm_w["competitor_dist"] * c.competitor_dist
            + norm_w["population"] * c.population
            + norm_w["grid_readiness"] * c.grid_readiness
        )
        results.append({
            "name": c.name,
            "lat": c.lat,
            "lng": c.lng,
            "score": round(score, 1),
            "roi_pct": round(score * 0.25, 1),
            "cost_lakhs": round((c.population * 2.0 + c.competitor_dist) * 0.5 + 15.0, 1),
        })
    results.sort(key=lambda x: x["score"], reverse=True)
    return {"scored_candidates": results, "weights_applied": {k: round(v, 3) for k, v in norm_w.items()}}


@api_router.post("/placement/recommendations", status_code=201)
def save_placement_recommendations(
    items: List[RecommendationCreateRequest],
    replace_existing: bool = Query(default=False),
    user: AuthenticatedUser = Depends(require_roles(*ELEVATED_ROLES)),
):
    if not items or len(items) > 200:
        raise HTTPException(status_code=400, detail="Provide between 1 and 200 recommendations.")
    url_base, anon_key = _get_supabase_url_and_anon()
    if not url_base or not anon_key:
        raise HTTPException(status_code=503, detail="Supabase credentials are not configured.")

    if replace_existing:
        try:
            requests.delete(
                f"{url_base}/rest/v1/ev_placement_recommendations",
                params={"id": "gt.0"},
                headers=supabase_headers(anon_key, user.token),
                timeout=10,
            )
        except requests.RequestException as exc:
            logger.warning("Failed to clear old recommendations: %s", exc)

    payload = [item.model_dump() for item in items]
    try:
        resp = requests.post(
            f"{url_base}/rest/v1/ev_placement_recommendations",
            headers=supabase_headers(anon_key, user.token, prefer="return=representation"),
            json=payload,
            timeout=10,
        )
    except requests.RequestException as exc:
        raise HTTPException(status_code=502, detail=f"Failed to store recommendations: {exc}")

    if resp.status_code >= 400:
        logger.warning("Recommendation insert error: %s", resp.text)
        raise HTTPException(status_code=400, detail="Could not persist placement recommendations.")

    rows = resp.json() if resp.content else payload
    return {"success": True, "saved_count": len(rows) if isinstance(rows, list) else len(payload)}


def _fetch_zone_historical_series(zone: str, user_token: str) -> Optional[pd.DataFrame]:
    """Try aggregating weekly historical demand from Supabase slot_bookings when sufficient history exists."""
    url_base, anon_key = _get_supabase_url_and_anon()
    if not url_base or not anon_key:
        return None

    try:
        resp = requests.get(
            f"{url_base}/rest/v1/slot_bookings",
            headers=supabase_headers(anon_key, user_token),
            params={
                "select": "created_at,estimated_kwh",
                "order": "created_at.asc",
                "limit": "2000",
            },
            timeout=8,
        )
        if resp.status_code == 200:
            rows = resp.json() or []
            if len(rows) >= 20:
                df = pd.DataFrame(rows)
                df["ds"] = pd.to_datetime(df["created_at"], utc=True, errors="coerce").dt.tz_localize(None)
                df["y"] = pd.to_numeric(df["estimated_kwh"], errors="coerce").fillna(25.0)
                df = df.dropna(subset=["ds"]).groupby(pd.Grouper(key="ds", freq="W"))["y"].sum().reset_index()
                if len(df) >= 20:
                    return df
    except requests.RequestException as exc:
        logger.warning("Historical DB demand lookup skipped: %s", exc)
    return None


@api_router.get("/forecast", dependencies=[Depends(rate_limit("ai", 60))])
def get_forecast(
    zone: str = Query(default="default", min_length=1, max_length=80),
    weeks: int = Query(default=26, ge=1, le=104),
    confidence: float = Query(default=0.85, ge=0.50, le=0.99),
    user: AuthenticatedUser = Depends(require_roles(*ELEVATED_ROLES)),
):
    conf_rounded = round(float(confidence), 2)
    cache_key = (zone.strip().lower(), weeks, conf_rounded)
    now = time.monotonic()
    cached = _FORECAST_CACHE.get(cache_key)
    if cached and (now - cached[0]) < _FORECAST_TTL_SECONDS:
        return cached[1]

    try:
        from prophet import Prophet
    except ImportError as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Prophet forecasting dependency is not installed: {exc}",
        )

    historical_df = _fetch_zone_historical_series(zone, user.token)
    if historical_df is not None:
        df = historical_df
        data_source = "historical_db"
    else:
        rng = np.random.default_rng(42)
        dates = pd.date_range(start=pd.Timestamp.today().normalize() - pd.Timedelta(weeks=52), periods=52, freq="W")
        y = np.linspace(1000, 2500, 52) + rng.normal(0, 100, 52)
        df = pd.DataFrame({"ds": dates, "y": y})
        data_source = "synthetic_demo_baseline"

    # Trailing holdout backtest to measure MAE, RMSE, MAPE
    mae_val = rmse_val = mape_val = None
    holdout_n = min(12, len(df) // 4)
    if holdout_n >= 4 and len(df) - holdout_n >= 12:
        train_df = df.iloc[:-holdout_n].copy()
        test_df = df.iloc[-holdout_n:].copy()
        bt_model = Prophet(weekly_seasonality=True, interval_width=conf_rounded)
        bt_model.fit(train_df)
        bt_future = bt_model.make_future_dataframe(periods=holdout_n, freq="W")
        bt_preds = bt_model.predict(bt_future).tail(holdout_n)["yhat"].to_numpy()
        actuals = test_df["y"].to_numpy()
        mae_val = round(float(mean_absolute_error(actuals, bt_preds)), 2)
        rmse_val = round(float(np.sqrt(mean_squared_error(actuals, bt_preds))), 2)
        non_zero = actuals != 0
        if np.any(non_zero):
            mape_val = round(float(np.mean(np.abs((actuals[non_zero] - bt_preds[non_zero]) / actuals[non_zero])) * 100.0), 2)

    model = Prophet(weekly_seasonality=True, interval_width=conf_rounded)
    model.fit(df)

    future = model.make_future_dataframe(periods=weeks, freq="W")
    forecast = model.predict(future)
    results = forecast[["ds", "yhat", "yhat_lower", "yhat_upper"]].tail(weeks).reset_index(drop=True)

    payload = {
        "zone": zone,
        "forecast": [
            {
                "week": i + 1,
                "timestamp": str(row["ds"]),
                "yhat": round(float(row["yhat"]), 2),
                "yhat_lower": round(float(row["yhat_lower"]), 2),
                "yhat_upper": round(float(row["yhat_upper"]), 2),
            }
            for i, row in results.iterrows()
        ],
        "trend": "increasing" if results.iloc[-1]["yhat"] > results.iloc[0]["yhat"] else "decreasing",
        "confidence": conf_rounded,
        "data_source": data_source,
        "historical_points": int(len(df)),
        "metrics": {
            "mae": mae_val,
            "rmse": rmse_val,
            "mape_pct": mape_val,
            "holdout_weeks": int(holdout_n),
        },
        "trained_at": datetime.now(timezone.utc).isoformat(),
    }
    _cache_put(_FORECAST_CACHE, cache_key, payload, max_entries=64)
    return payload


def _query_overpass_upstream(query: str) -> dict:
    for endpoint in _OVERPASS_ENDPOINTS:
        try:
            resp = requests.post(endpoint, data=query.encode("utf-8"), timeout=15)
            if resp.status_code == 200:
                data = resp.json()
                return {"elements": data.get("elements", []), "fallback": False}
        except Exception:
            continue
    return {"elements": [], "fallback": True}


@api_router.post("/overpass", dependencies=[Depends(rate_limit("overpass", 60))])
async def proxy_overpass(
    request: Request,
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Authenticated, bounded, cached Overpass proxy."""
    raw_body = await request.body()
    if len(raw_body) > _MAX_OVERPASS_BODY_BYTES:
        raise HTTPException(status_code=413, detail="Overpass query payload exceeds maximum allowed size.")

    query = raw_body.decode("utf-8", errors="ignore").strip()
    if not query:
        return {"elements": [], "fallback": True}

    lowered = query.lower()
    if not any(token in lowered for token in ("node", "way", "rel", "nwr", "[out:json")):
        raise HTTPException(status_code=400, detail="Invalid Overpass QL query.")

    now = time.monotonic()
    cached = _OVERPASS_CACHE.get(query)
    if cached:
        ttl = _OVERPASS_FALLBACK_TTL_SECONDS if cached[1].get("fallback") else _OVERPASS_TTL_SECONDS
        if (now - cached[0]) < ttl:
            return cached[1]

    async with _overpass_lock:
        now = time.monotonic()
        cached = _OVERPASS_CACHE.get(query)
        if cached:
            ttl = _OVERPASS_FALLBACK_TTL_SECONDS if cached[1].get("fallback") else _OVERPASS_TTL_SECONDS
            if (now - cached[0]) < ttl:
                return cached[1]

        payload = await asyncio.to_thread(_query_overpass_upstream, query)
        _cache_put(_OVERPASS_CACHE, query, payload, max_entries=128)
        return payload


# Expose API routes both at root (backward compatibility) and under /api/*
# Mounted strictly BEFORE the /admin/* and /* SPA catch-alls.
app.include_router(api_router)
app.include_router(api_router, prefix="/api")
app.include_router(auth_router)
app.include_router(auth_router, prefix="/api")
app.include_router(bookings_router)
app.include_router(bookings_router, prefix="/api")


# ---------------------------------------------------------------------------
# Unified Single-Port React / Vite Frontend Serving (Port 8000)
# ---------------------------------------------------------------------------


def _get_public_frontend_env() -> dict[str, str]:
    load_env()
    url_base, anon_key = _get_supabase_url_and_anon()
    return {
        "VITE_SUPABASE_URL": url_base,
        "VITE_SUPABASE_ANON_KEY": anon_key,
    }


def _resolve_safe_file(dist_dir: Path, rel_path: str) -> Optional[Path]:
    clean_rel = rel_path.lstrip("/").strip()
    if not clean_rel:
        return None
    dist_root = dist_dir.resolve()
    candidate = (dist_root / clean_rel).resolve()
    if dist_root not in candidate.parents:
        return None
    if candidate.is_file():
        return candidate
    return None


def _file_response(file_path: Path, rel_path: str) -> FileResponse:
    headers = {}
    if rel_path.lstrip("/").startswith("assets/"):
        headers["Cache-Control"] = "public, max-age=31536000, immutable"
    return FileResponse(file_path, headers=headers)


def _serve_spa_index(dist_dir: Path, portal_name: str, build_hint: str) -> HTMLResponse:
    index_path = dist_dir / "index.html"
    if not index_path.is_file():
        return HTMLResponse(
            content=(
                f"<html><body style='font-family:sans-serif;background:#09090b;color:#f4f4f5;padding:2rem;'>"
                f"<h2>{portal_name} frontend build not found</h2>"
                f"<p>Run <code>{build_hint}</code> to build the production bundle.</p>"
                f"</body></html>"
            ),
            status_code=503,
        )

    html = index_path.read_text(encoding="utf-8")
    env_json = json.dumps(_get_public_frontend_env()).replace("</", "<\\/")
    inject = f"<script>window.__EV_ENV__ = {env_json};</script>"
    if "</head>" in html:
        html = html.replace("</head>", f"  {inject}\n  </head>", 1)
    else:
        html = inject + html
    return HTMLResponse(content=html, headers={"Cache-Control": "no-store"})


@app.get("/admin", include_in_schema=False)
@app.get("/admin/{full_path:path}", include_in_schema=False)
async def serve_admin_portal(full_path: str = ""):
    if full_path:
        static_file = _resolve_safe_file(PART2_DIST, full_path)
        if static_file is not None:
            return _file_response(static_file, full_path)
        if full_path.startswith("assets/"):
            raise HTTPException(status_code=404, detail="Admin static asset not found")

    return _serve_spa_index(
        PART2_DIST,
        "Government / Infrastructure AI Portal",
        "cd frontend/government && npm run build",
    )


@app.get("/", include_in_schema=False)
@app.get("/{full_path:path}", include_in_schema=False)
async def serve_driver_portal(full_path: str = ""):
    normalized = full_path.strip("/")
    if (
        normalized == "api"
        or normalized.startswith("api/")
        or normalized.startswith("bookings/")
        or normalized == "bookings"
        or normalized.startswith("stations/")
        or normalized == "stations"
        or normalized.startswith("ai/")
        or normalized == "ai"
        or normalized.startswith("placement/")
        or normalized in {"route", "forecast", "overpass", "health", "geocode", "reverse-geocode"}
    ):
        raise HTTPException(status_code=404, detail="API endpoint not found")

    if normalized:
        static_file = _resolve_safe_file(PART1_DIST, normalized)
        if static_file is not None:
            return _file_response(static_file, normalized)
        if normalized.startswith("assets/"):
            raise HTTPException(status_code=404, detail="Driver static asset not found")

    return _serve_spa_index(
        PART1_DIST,
        "Driver Portal",
        "cd frontend/driver && npm run build",
    )


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True, app_dir=str(BASE_DIR))
