"""Authentication inspection, invitation-based Gov/Operator registration, and Admin approval endpoints."""

import logging
import os
import secrets
from typing import Literal, Optional
import uuid
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
import requests

from auth import (
    AuthenticatedUser,
    ELEVATED_ROLES,
    get_current_user,
    normalize_role,
    require_roles,
    supabase_config,
    supabase_headers,
    supabase_service_key,
)

logger = logging.getLogger("ev_smartnav.auth_routes")

router = APIRouter(tags=["Authentication & Approvals"])


class GovRegistrationRequest(BaseModel):
    invite_code: str = Field(..., min_length=4, max_length=64)
    requested_role: Literal["operator", "government", "admin"] = "operator"
    org_name: str = Field(..., min_length=2, max_length=200)
    org_type: str = Field(default="Government", min_length=2, max_length=80)
    gst_number: Optional[str] = Field(default=None, max_length=64)
    org_contact: Optional[str] = Field(default=None, max_length=64)
    org_address: Optional[str] = Field(default=None, max_length=300)
    designation: Optional[str] = Field(default=None, max_length=120)
    employee_id: Optional[str] = Field(default=None, max_length=80)
    department_name: Optional[str] = Field(default=None, max_length=120)
    state: Optional[str] = Field(default=None, max_length=80)
    region: Optional[str] = Field(default=None, max_length=120)
    assigned_stations: Optional[str] = Field(default=None, max_length=300)
    access_level: str = Field(default="L1", max_length=40)
    num_charging_stations: int = Field(default=0, ge=0, le=100000)
    service_areas: Optional[str] = Field(default=None, max_length=300)


class GovReviewRequest(BaseModel):
    approved: bool
    assigned_role: Optional[Literal["operator", "government", "admin"]] = None
    review_notes: Optional[str] = Field(default=None, max_length=500)


class CreateInvitationRequest(BaseModel):
    allowed_role: Literal["operator", "government", "admin"] = "operator"
    org_name: Optional[str] = Field(default=None, max_length=200)
    max_uses: int = Field(default=1, ge=1, le=500)
    expires_days: int = Field(default=14, ge=1, le=365)
    custom_code: Optional[str] = Field(default=None, min_length=6, max_length=32)


def _fetch_vehicle_for_user(url: str, api_key: str, bearer: str, user_id: str) -> Optional[dict]:
    try:
        resp = requests.get(
            f"{url}/rest/v1/vehicles",
            params={"user_id": f"eq.{user_id}", "order": "created_at.desc", "limit": 1},
            headers=supabase_headers(api_key, bearer),
            timeout=10,
        )
        if resp.status_code == 200:
            rows = resp.json()
            if isinstance(rows, list) and rows:
                return rows[0]
    except requests.RequestException:
        pass
    return None


@router.get("/auth/me")
def get_me(user: AuthenticatedUser = Depends(get_current_user)):
    url, anon_key = supabase_config()
    service_key = supabase_service_key()
    api_key = service_key or anon_key
    bearer = service_key or user.token
    vehicle = _fetch_vehicle_for_user(url, api_key, bearer, user.id) if user.role == "driver" else None
    return {
        "user_id": user.id,
        "email": user.email,
        "role": user.role,
        "account_status": user.account_status,
        "elevated_access": user.role in ELEVATED_ROLES and user.account_status == "active",
        "profile": user.profile,
        "vehicle": vehicle,
        "gov_profile": user.gov_profile,
    }


@router.post("/auth/gov-registration", status_code=201)
def submit_gov_registration(
    req: GovRegistrationRequest,
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Redeem an invitation code and create a pending Gov/Operator application for manual admin approval."""
    url, anon_key = supabase_config()
    clean_code = req.invite_code.strip().upper()

    # Try DB-backed invitation RPC first (enforces lock, expiry, role scope, and pending status atomically)
    rpc_payload = {
        "p_invite_code": clean_code,
        "p_requested_role": req.requested_role,
        "p_org_name": req.org_name.strip(),
        "p_org_type": req.org_type.strip(),
        "p_gst_number": req.gst_number,
        "p_org_contact": req.org_contact,
        "p_org_address": req.org_address,
        "p_designation": req.designation,
        "p_employee_id": req.employee_id,
        "p_department_name": req.department_name,
        "p_state": req.state,
        "p_region": req.region,
        "p_assigned_stations": req.assigned_stations,
        "p_access_level": req.access_level,
        "p_num_charging_stations": req.num_charging_stations,
        "p_service_areas": req.service_areas,
    }

    try:
        rpc_resp = requests.post(
            f"{url}/rest/v1/rpc/submit_gov_registration",
            json=rpc_payload,
            headers=supabase_headers(anon_key, user.token),
            timeout=10,
        )
    except requests.RequestException as exc:
        logger.warning("submit_gov_registration request failed: %s", exc)
        raise HTTPException(status_code=503, detail="Registration service temporarily unavailable.")

    if rpc_resp.status_code in (200, 201):
        row = rpc_resp.json()
        if isinstance(row, list):
            row = row[0] if row else {}
        return {
            "success": True,
            "approval_status": "pending",
            "account_status": "pending_approval",
            "effective_role": "driver",
            "requested_role": req.requested_role,
            "gov_profile": row,
            "message": "Invitation accepted. Your Government/Operator account is awaiting manual administrator approval.",
        }

    # Optional server env bootstrap fallback when DB invitation table is unseeded & service_role is available
    env_code = os.environ.get("EV_GOV_INVITE_CODE", "").strip().upper()
    service_key = supabase_service_key()
    if env_code and clean_code == env_code and service_key:
        try:
            patch_resp = requests.patch(
                f"{url}/rest/v1/profiles",
                params={"id": f"eq.{user.id}"},
                json={"role": "driver", "requested_role": req.requested_role, "account_status": "pending_approval"},
                headers=supabase_headers(service_key, service_key, prefer="return=minimal"),
                timeout=10,
            )
            if patch_resp.status_code == 400 and "42703" in patch_resp.text:
                requests.patch(
                    f"{url}/rest/v1/profiles",
                    params={"id": f"eq.{user.id}"},
                    json={"role": "driver"},
                    headers=supabase_headers(service_key, service_key, prefer="return=minimal"),
                    timeout=10,
                )

            base_gov_payload = {
                "id": user.id,
                "org_name": req.org_name.strip(),
                "org_type": req.org_type.strip(),
                "gst_number": req.gst_number,
                "org_contact": req.org_contact,
                "org_address": req.org_address,
                "designation": req.designation,
                "employee_id": req.employee_id,
                "department_name": req.department_name,
                "state": req.state,
                "region": req.region,
                "assigned_stations": req.assigned_stations,
                "access_level": req.access_level,
                "num_charging_stations": req.num_charging_stations,
                "service_areas": req.service_areas,
            }
            full_gov_payload = {
                **base_gov_payload,
                "requested_role": req.requested_role,
                "approval_status": "pending",
                "invite_code_used": clean_code,
            }
            gp_resp = requests.post(
                f"{url}/rest/v1/gov_profiles",
                json=full_gov_payload,
                headers=supabase_headers(service_key, service_key, prefer="resolution=merge-duplicates,return=representation"),
                timeout=10,
            )
            if gp_resp.status_code == 400 and "42703" in gp_resp.text:
                gp_resp = requests.post(
                    f"{url}/rest/v1/gov_profiles",
                    json=base_gov_payload,
                    headers=supabase_headers(service_key, service_key, prefer="resolution=merge-duplicates,return=representation"),
                    timeout=10,
                )
            if gp_resp.status_code in (200, 201):
                rows = gp_resp.json()
                return {
                    "success": True,
                    "approval_status": "pending",
                    "account_status": "pending_approval",
                    "effective_role": "driver",
                    "requested_role": req.requested_role,
                    "gov_profile": rows[0] if isinstance(rows, list) and rows else {},
                    "message": "Invitation accepted. Your Government/Operator account is awaiting manual administrator approval.",
                }
        except requests.RequestException as exc:
            logger.warning("Bootstrap env invite fallback failed: %s", exc)

    if rpc_resp.status_code == 404 or "PGRST202" in rpc_resp.text or "PGRST205" in rpc_resp.text:
        raise HTTPException(
            status_code=503,
            detail="Invitation-code database migration is not initialized on Supabase. Apply database/migrations/001_phase_a_security_and_unification.sql.",
        )

    try:
        err_msg = str(rpc_resp.json().get("message") or "Invalid or expired invitation code.")
    except ValueError:
        err_msg = "Invalid or expired invitation code."

    lowered = err_msg.lower()
    if "invalid invitation code" in lowered or "inactive" in lowered or "expired" in lowered or "limit" in lowered or "not valid for role" in lowered:
        raise HTTPException(status_code=403, detail=err_msg)
    if rpc_resp.status_code in (400, 404, 409):
        raise HTTPException(status_code=rpc_resp.status_code, detail=err_msg)
    raise HTTPException(status_code=503, detail="Unable to submit Government/Operator registration.")


@router.get("/admin/gov-requests")
def list_gov_requests(
    status: str = Query(default="pending", pattern="^(pending|approved|rejected|all)$"),
    admin: AuthenticatedUser = Depends(require_roles("admin")),
):
    url, anon_key = supabase_config()
    service_key = supabase_service_key()
    api_key = service_key or anon_key
    bearer = service_key or admin.token

    params: dict[str, str] = {
        "select": "*,profiles!gov_profiles_id_fkey(id,full_name,phone,role,account_status,requested_role,created_at)",
        "order": "created_at.desc",
    }
    if status != "all":
        params["approval_status"] = f"eq.{status}"

    try:
        resp = requests.get(
            f"{url}/rest/v1/gov_profiles",
            params=params,
            headers=supabase_headers(api_key, bearer),
            timeout=10,
        )
    except requests.RequestException as exc:
        logger.warning("list_gov_requests failed: %s", exc)
        raise HTTPException(status_code=503, detail="Unable to query registration requests.")

    if resp.status_code != 200:
        raise HTTPException(status_code=503, detail="Failed to load Government/Operator registration queue.")

    return {"requests": resp.json()}


@router.post("/admin/gov-requests/{target_user_id}/review")
def review_gov_request(
    target_user_id: uuid.UUID,
    req: GovReviewRequest,
    admin: AuthenticatedUser = Depends(require_roles("admin")),
):
    url, anon_key = supabase_config()
    try:
        resp = requests.post(
            f"{url}/rest/v1/rpc/review_gov_registration",
            json={
                "p_target_user_id": str(target_user_id),
                "p_approved": req.approved,
                "p_assigned_role": req.assigned_role,
                "p_review_notes": req.review_notes,
            },
            headers=supabase_headers(anon_key, admin.token),
            timeout=10,
        )
    except requests.RequestException as exc:
        logger.warning("review_gov_request failed: %s", exc)
        raise HTTPException(status_code=503, detail="Approval service temporarily unavailable.")

    if resp.status_code not in (200, 201):
        try:
            msg = str(resp.json().get("message") or "Unable to review application.")
        except ValueError:
            msg = "Unable to review application."
        if "not found" in msg.lower():
            raise HTTPException(status_code=404, detail=msg)
        if resp.status_code in (400, 401, 403):
            raise HTTPException(status_code=resp.status_code, detail=msg)
        raise HTTPException(status_code=503, detail="Approval review failed.")

    row = resp.json()
    if isinstance(row, list):
        row = row[0] if row else {}
    return {
        "success": True,
        "approved": req.approved,
        "assigned_role": normalize_role(row.get("requested_role")) if req.approved else "driver",
        "gov_profile": row,
    }


@router.get("/admin/invitations")
def list_invitations(admin: AuthenticatedUser = Depends(require_roles("admin"))):
    url, anon_key = supabase_config()
    service_key = supabase_service_key()
    api_key = service_key or anon_key
    bearer = service_key or admin.token
    try:
        resp = requests.get(
            f"{url}/rest/v1/gov_invitations",
            params={"select": "*", "order": "created_at.desc"},
            headers=supabase_headers(api_key, bearer),
            timeout=10,
        )
    except requests.RequestException as exc:
        logger.warning("list_invitations failed: %s", exc)
        raise HTTPException(status_code=503, detail="Unable to load invitations.")

    if resp.status_code != 200:
        raise HTTPException(status_code=503, detail="Failed to fetch invitations.")
    return {"invitations": resp.json()}


@router.post("/admin/invitations", status_code=201)
def create_invitation(
    req: CreateInvitationRequest,
    admin: AuthenticatedUser = Depends(require_roles("admin")),
):
    from datetime import datetime, timedelta, timezone

    url, anon_key = supabase_config()
    code = (req.custom_code or f"EVGOV-{secrets.token_hex(4).upper()}").strip().upper()
    expires_at = (datetime.now(timezone.utc) + timedelta(days=req.expires_days)).isoformat()

    try:
        resp = requests.post(
            f"{url}/rest/v1/gov_invitations",
            json={
                "code": code,
                "allowed_role": req.allowed_role,
                "org_name": req.org_name,
                "max_uses": req.max_uses,
                "is_active": True,
                "expires_at": expires_at,
                "created_by": admin.id,
            },
            headers=supabase_headers(anon_key, admin.token, prefer="return=representation"),
            timeout=10,
        )
    except requests.RequestException as exc:
        logger.warning("create_invitation failed: %s", exc)
        raise HTTPException(status_code=503, detail="Unable to create invitation.")

    if resp.status_code not in (200, 201):
        try:
            msg = str(resp.json().get("message") or "Could not create invitation.")
        except ValueError:
            msg = "Could not create invitation."
        if "duplicate" in msg.lower() or resp.status_code == 409:
            raise HTTPException(status_code=409, detail="Invitation code already exists.")
        raise HTTPException(status_code=400 if resp.status_code == 400 else 503, detail=msg)

    rows = resp.json()
    return {"success": True, "invitation": rows[0] if isinstance(rows, list) and rows else rows}

