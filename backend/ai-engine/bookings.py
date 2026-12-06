from datetime import datetime, timedelta, timezone
import logging
from typing import Optional
import uuid
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
import requests

from auth import (
    AuthenticatedUser,
    ELEVATED_ROLES,
    get_current_user,
    optional_current_user,
    require_roles,
    supabase_config,
    supabase_headers,
)

logger = logging.getLogger("ev_smartnav.bookings")
router = APIRouter(prefix="/bookings", tags=["Slot Bookings"])


def _parse_iso_datetime(value: str, field_name: str) -> datetime:
    try:
        normalized = value.strip().replace("Z", "+00:00")
        dt = datetime.fromisoformat(normalized)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except ValueError:
        raise HTTPException(status_code=400, detail=f"Invalid ISO datetime for '{field_name}'.")


def _validate_window(start_dt: datetime, end_dt: datetime, allow_past: bool = False) -> None:
    if end_dt <= start_dt:
        raise HTTPException(status_code=400, detail="End time must be after start time.")
    duration_mins = (end_dt - start_dt).total_seconds() / 60.0
    if duration_mins < 15 or duration_mins > 480:
        raise HTTPException(status_code=400, detail="Booking duration must be between 15 and 480 minutes.")
    if not allow_past and start_dt < datetime.now(timezone.utc) - timedelta(minutes=5):
        raise HTTPException(status_code=400, detail="Start time cannot be in the past.")


def _map_supabase_error(resp: requests.Response, fallback_msg: str) -> HTTPException:
    try:
        err_json = resp.json()
    except ValueError:
        err_json = {"message": resp.text}

    code = str(err_json.get("code", ""))
    message = str(err_json.get("message") or err_json.get("hint") or err_json.get("details") or fallback_msg)
    lowered = message.lower()

    if code in {"42P01", "42883", "PGRST202", "PGRST205"} or "does not exist" in lowered or "could not find the function" in lowered:
        return HTTPException(
            status_code=503,
            detail="Slot booking schema/RPC is not deployed in Supabase yet. Run section 10 of database/schema.sql.",
        )
    if "excl_no_user_overlap" in lowered:
        return HTTPException(
            status_code=409,
            detail="You already have a confirmed booking during this time window.",
        )
    if "excl_no_slot_overlap" in lowered or code == "23P01" or "overlap" in lowered or "already booked" in lowered or ("all " in lowered and "booked" in lowered):
        return HTTPException(status_code=409, detail="Selected charging bay is already booked for this time window.")
    if code == "P0002":
        return HTTPException(status_code=404, detail="Requested booking or charging station was not found.")
    if code == "42501" or resp.status_code == 401:
        return HTTPException(status_code=401, detail="Authentication required or session expired.")
    if code in {"22023", "P0001"} or resp.status_code == 400:
        safe_msg = message if len(message) <= 140 and "constraint" not in lowered else fallback_msg
        return HTTPException(status_code=400, detail=safe_msg)

    logger.warning("Supabase error HTTP %s (%s): %s", resp.status_code, code, message)
    return HTTPException(status_code=503 if resp.status_code >= 500 else resp.status_code, detail=fallback_msg)


def _fetch_station(station_id: uuid.UUID, token: Optional[str] = None) -> dict:
    url, anon_key = supabase_config()
    try:
        resp = requests.get(
            f"{url}/rest/v1/charging_stations",
            params={
                "id": f"eq.{station_id}",
                "select": "id,name,address,power_kw,total_slots,available_slots,price_per_kwh,connector_types,station_type,operator_name,is_active",
            },
            headers=supabase_headers(anon_key, token),
            timeout=10,
        )
    except requests.RequestException as exc:
        logger.warning("Failed to query charging station %s: %s", station_id, exc)
        raise HTTPException(status_code=503, detail="Station service temporarily unavailable.")

    if resp.status_code != 200:
        raise _map_supabase_error(resp, "Failed to load charging station.")

    rows = resp.json()
    if not rows:
        raise HTTPException(status_code=404, detail="Charging station not found.")
    return rows[0]


def _fetch_booked_slots(station_id: uuid.UUID, start_iso: str, end_iso: str, token: Optional[str] = None) -> list[dict]:
    url, anon_key = supabase_config()
    try:
        resp = requests.post(
            f"{url}/rest/v1/rpc/get_station_booked_slots",
            json={
                "p_station_id": str(station_id),
                "p_start_time": start_iso,
                "p_end_time": end_iso,
            },
            headers=supabase_headers(anon_key, token),
            timeout=10,
        )
    except requests.RequestException as exc:
        logger.warning("Failed to check slot availability for %s: %s", station_id, exc)
        raise HTTPException(status_code=503, detail="Slot availability service temporarily unavailable.")

    if resp.status_code != 200:
        raise _map_supabase_error(resp, "Failed to query booked slots.")

    data = resp.json()
    return data if isinstance(data, list) else []


class BookingCreateRequest(BaseModel):
    station_id: uuid.UUID
    start_time: str
    end_time: str
    connector_type: str = Field(default="Type 2", min_length=1, max_length=60)
    slot_number: Optional[int] = Field(default=None, ge=1, le=100)
    estimated_kwh: Optional[float] = Field(default=None, gt=0, le=250)


@router.get("/availability")
def get_station_availability(
    station_id: uuid.UUID = Query(...),
    start_time: str = Query(...),
    end_time: str = Query(...),
    user: Optional[AuthenticatedUser] = Depends(optional_current_user),
):
    start_dt = _parse_iso_datetime(start_time, "start_time")
    end_dt = _parse_iso_datetime(end_time, "end_time")
    _validate_window(start_dt, end_dt, allow_past=True)

    token = user.token if user else None
    station = _fetch_station(station_id, token)
    booked_rows = _fetch_booked_slots(station_id, start_dt.isoformat(), end_dt.isoformat(), token)

    total_slots = max(int(station.get("total_slots") or 0), 0)
    booked_by_slot: dict[int, str] = {}
    for row in booked_rows:
        slot_num = int(row.get("slot_number", 0))
        if slot_num >= 1:
            booked_by_slot[slot_num] = str(row.get("end_time") or "")

    slots = []
    available_count = 0
    is_active = bool(station.get("is_active", True))
    for num in range(1, total_slots + 1):
        is_free = is_active and (num not in booked_by_slot)
        if is_free:
            available_count += 1
        slots.append({
            "slot_number": num,
            "available": is_free,
            "booked_until": booked_by_slot.get(num),
        })

    return {
        "station_id": station["id"],
        "station_name": station.get("name", "Charging Station"),
        "is_active": is_active,
        "total_slots": total_slots,
        "available_slots_count": available_count,
        "power_kw": float(station.get("power_kw") or 50),
        "price_per_kwh": float(station.get("price_per_kwh") or 18),
        "connector_types": station.get("connector_types") or ["Type 2"],
        "start_time": start_dt.isoformat(),
        "end_time": end_dt.isoformat(),
        "slots": slots,
    }


@router.post("", status_code=201)
def create_booking(
    req: BookingCreateRequest,
    user: AuthenticatedUser = Depends(require_roles("driver", *ELEVATED_ROLES)),
):
    start_dt = _parse_iso_datetime(req.start_time, "start_time")
    end_dt = _parse_iso_datetime(req.end_time, "end_time")
    _validate_window(start_dt, end_dt, allow_past=False)

    station = _fetch_station(req.station_id, user.token)
    if not station.get("is_active", True):
        raise HTTPException(status_code=400, detail="Charging station is currently inactive.")

    total_slots = max(int(station.get("total_slots") or 0), 0)
    if req.slot_number is not None and req.slot_number > total_slots:
        raise HTTPException(status_code=400, detail=f"Requested bay #{req.slot_number} does not exist at this station.")

    power_kw = float(station.get("power_kw") or 50)
    price_per_kwh = float(station.get("price_per_kwh") or 18)
    duration_hours = (end_dt - start_dt).total_seconds() / 3600.0
    # Derive physical energy upper bound from charger power & session duration (avoid client tampering)
    physical_max_kwh = round(min(power_kw * duration_hours, 120.0), 2)
    if req.estimated_kwh is not None:
        estimated_kwh = round(min(req.estimated_kwh, max(physical_max_kwh, 5.0)), 2)
    else:
        estimated_kwh = round(min(power_kw * duration_hours * 0.85, 75.0), 2)
    estimated_cost = round(estimated_kwh * price_per_kwh, 2)

    url, anon_key = supabase_config()
    try:
        resp = requests.post(
            f"{url}/rest/v1/rpc/create_slot_booking",
            json={
                "p_station_id": str(req.station_id),
                "p_start_time": start_dt.isoformat(),
                "p_end_time": end_dt.isoformat(),
                "p_connector_type": req.connector_type.strip() or "Type 2",
                "p_slot_number": req.slot_number,
                "p_estimated_kwh": estimated_kwh,
                "p_estimated_cost": estimated_cost,
            },
            headers=supabase_headers(anon_key, user.token),
            timeout=10,
        )
    except requests.RequestException as exc:
        logger.warning("Booking creation request failed: %s", exc)
        raise HTTPException(status_code=503, detail="Booking service temporarily unavailable.")

    if resp.status_code not in (200, 201):
        raise _map_supabase_error(resp, "Could not create slot booking.")

    booking = resp.json()
    if isinstance(booking, list):
        booking = booking[0] if booking else {}

    return {
        "success": True,
        "booking": booking,
        "station": {
            "id": station["id"],
            "name": station.get("name"),
            "address": station.get("address"),
            "power_kw": power_kw,
            "price_per_kwh": price_per_kwh,
            "station_type": station.get("station_type"),
            "operator_name": station.get("operator_name"),
        },
    }


@router.get("/my")
def get_my_bookings(user: AuthenticatedUser = Depends(get_current_user)):
    url, anon_key = supabase_config()
    try:
        resp = requests.get(
            f"{url}/rest/v1/slot_bookings",
            params={
                "user_id": f"eq.{user.id}",
                "select": "*,charging_stations(id,name,address,power_kw,price_per_kwh,station_type,operator_name,total_slots)",
                "order": "start_time.desc",
            },
            headers=supabase_headers(anon_key, user.token),
            timeout=10,
        )
    except requests.RequestException as exc:
        logger.warning("Failed to fetch bookings for user %s: %s", user.id, exc)
        raise HTTPException(status_code=503, detail="Unable to load bookings.")

    if resp.status_code != 200:
        raise _map_supabase_error(resp, "Failed to fetch user bookings.")

    return {"bookings": resp.json()}


@router.post("/{booking_id}/cancel")
def cancel_booking(
    booking_id: uuid.UUID,
    user: AuthenticatedUser = Depends(get_current_user),
):
    url, anon_key = supabase_config()
    try:
        existing_resp = requests.get(
            f"{url}/rest/v1/slot_bookings",
            params={"id": f"eq.{booking_id}", "user_id": f"eq.{user.id}", "select": "id,status"},
            headers=supabase_headers(anon_key, user.token),
            timeout=10,
        )
    except requests.RequestException as exc:
        logger.warning("Failed to fetch booking %s: %s", booking_id, exc)
        raise HTTPException(status_code=503, detail="Unable to verify booking.")

    if existing_resp.status_code != 200:
        raise _map_supabase_error(existing_resp, "Failed to look up booking.")

    rows = existing_resp.json()
    if not rows:
        raise HTTPException(status_code=404, detail="Booking not found.")

    current_status = rows[0].get("status")
    if current_status == "cancelled":
        raise HTTPException(status_code=409, detail="Booking is already cancelled.")
    if current_status != "confirmed":
        raise HTTPException(status_code=409, detail=f"Cannot cancel a booking with status '{current_status}'.")

    try:
        patch_resp = requests.patch(
            f"{url}/rest/v1/slot_bookings",
            params={"id": f"eq.{booking_id}", "user_id": f"eq.{user.id}", "status": "eq.confirmed"},
            json={"status": "cancelled", "updated_at": datetime.now(timezone.utc).isoformat()},
            headers=supabase_headers(anon_key, user.token, prefer="return=representation"),
            timeout=10,
        )
    except requests.RequestException as exc:
        logger.warning("Failed to cancel booking %s: %s", booking_id, exc)
        raise HTTPException(status_code=503, detail="Unable to cancel booking.")

    if patch_resp.status_code not in (200, 204):
        raise _map_supabase_error(patch_resp, "Failed to cancel booking.")

    updated = patch_resp.json() if patch_resp.text else []
    booking = updated[0] if isinstance(updated, list) and updated else {"id": str(booking_id), "status": "cancelled"}
    return {"success": True, "booking": booking}


@router.get("/operator/overview")
def get_operator_booking_overview(
    hours: int = Query(default=24, ge=1, le=168),
    operator: AuthenticatedUser = Depends(require_roles(*ELEVATED_ROLES)),
):
    """Role-protected bay reservation overview across active stations for Part 2 Portal."""
    url, anon_key = supabase_config()
    now = datetime.now(timezone.utc)
    window_end = now + timedelta(hours=hours)

    try:
        stations_resp = requests.get(
            f"{url}/rest/v1/charging_stations",
            params={
                "is_active": "eq.true",
                "select": "id,name,address,power_kw,total_slots,available_slots,operator_name,station_type",
                "order": "name.asc",
                "limit": 25,
            },
            headers=supabase_headers(anon_key, operator.token),
            timeout=10,
        )
    except requests.RequestException as exc:
        logger.warning("Failed to load stations for overview: %s", exc)
        raise HTTPException(status_code=503, detail="Station service temporarily unavailable.")

    if stations_resp.status_code != 200:
        raise _map_supabase_error(stations_resp, "Failed to fetch stations for operator overview.")

    stations = stations_resp.json()
    overview = []
    schema_ready = True
    total_upcoming = 0
    total_active_now = 0

    for st in stations:
        booked_rows: list[dict] = []
        if schema_ready:
            try:
                st_uuid = uuid.UUID(str(st["id"]))
                booked_rows = _fetch_booked_slots(st_uuid, now.isoformat(), window_end.isoformat(), operator.token)
            except (ValueError, TypeError):
                booked_rows = []
            except HTTPException as exc:
                if exc.status_code == 503:
                    schema_ready = False
                    booked_rows = []
                else:
                    raise

        active_now = 0
        for b in booked_rows:
            b_start = _parse_iso_datetime(str(b["start_time"]), "start_time")
            b_end = _parse_iso_datetime(str(b["end_time"]), "end_time")
            if b_start <= now < b_end:
                active_now += 1

        total_upcoming += len(booked_rows)
        total_active_now += active_now

        overview.append({
            "station_id": st["id"],
            "station_name": st.get("name"),
            "address": st.get("address"),
            "operator_name": st.get("operator_name"),
            "power_kw": st.get("power_kw"),
            "total_slots": int(st.get("total_slots") or 0),
            "active_bookings_now": active_now,
            "upcoming_bookings": len(booked_rows),
            "reserved_slots": booked_rows,
        })

    return {
        "schema_ready": schema_ready,
        "window_hours": hours,
        "total_active_now": total_active_now,
        "total_upcoming": total_upcoming,
        "stations": overview,
    }
