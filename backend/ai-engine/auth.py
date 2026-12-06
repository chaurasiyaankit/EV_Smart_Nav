"""Shared Supabase JWT verification, RBAC, and profile resolution for FastAPI."""

from dataclasses import dataclass
import logging
import os
from typing import Callable, Optional
from fastapi import Depends, Header, HTTPException
import requests

logger = logging.getLogger("ev_smartnav.auth")

CANONICAL_ROLES = frozenset({"driver", "operator", "government", "admin"})
ELEVATED_ROLES = ("operator", "government", "admin")


def normalize_role(raw_role: Optional[str]) -> str:
    """Map canonical roles and UI/legacy role aliases onto canonical roles."""
    value = str(raw_role or "driver").strip().lower()
    if value in ("gov", "government", "government user", "gov_user", "gov official"):
        return "government"
    if value in ("operator", "operator user", "charging operator", "station operator"):
        return "operator"
    if value in ("admin", "super admin", "super_admin", "gov_admin"):
        return "admin"
    if value in CANONICAL_ROLES:
        return value
    return "driver"


def supabase_config() -> tuple[str, str]:
    url = os.environ.get("VITE_SUPABASE_URL", "").rstrip("/")
    anon_key = os.environ.get("VITE_SUPABASE_ANON_KEY", "")
    if not url or not anon_key:
        raise HTTPException(
            status_code=503,
            detail="Supabase credentials are not configured on the backend.",
        )
    return url, anon_key


def supabase_service_key() -> str:
    return os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "").strip()


def supabase_headers(
    api_key: str,
    user_token: Optional[str] = None,
    prefer: Optional[str] = None,
) -> dict[str, str]:
    headers = {
        "apikey": api_key,
        "Authorization": f"Bearer {user_token or api_key}",
        "Content-Type": "application/json",
    }
    if prefer:
        headers["Prefer"] = prefer
    return headers


@dataclass
class AuthenticatedUser:
    id: str
    email: str
    role: str
    account_status: str
    token: str
    profile: dict
    gov_profile: Optional[dict] = None


def extract_bearer_token(authorization: Optional[str]) -> str:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Missing or invalid Bearer token.")
    token = authorization.split(" ", 1)[1].strip()
    if not token:
        raise HTTPException(status_code=401, detail="Empty Bearer token.")
    return token


def _verify_supabase_jwt(url: str, anon_key: str, token: str) -> dict:
    try:
        resp = requests.get(
            f"{url}/auth/v1/user",
            headers={"apikey": anon_key, "Authorization": f"Bearer {token}"},
            timeout=10,
        )
    except requests.RequestException as exc:
        logger.warning("Supabase JWT verification request failed: %s", exc)
        raise HTTPException(status_code=503, detail="Authentication service temporarily unavailable.")

    if resp.status_code != 200:
        raise HTTPException(status_code=401, detail="Invalid or expired user session.")

    user = resp.json()
    if not isinstance(user, dict) or not user.get("id"):
        raise HTTPException(status_code=401, detail="Unable to resolve authenticated user.")
    return user


def _fetch_profile_row(url: str, anon_key: str, token: str, user_id: str) -> dict:
    service_key = supabase_service_key()
    api_key = service_key or anon_key
    bearer = service_key or token
    try:
        resp = requests.get(
            f"{url}/rest/v1/profiles",
            params={"id": f"eq.{user_id}", "select": "*"},
            headers=supabase_headers(api_key, bearer),
            timeout=10,
        )
    except requests.RequestException as exc:
        logger.warning("Failed to load profile from Supabase: %s", exc)
        raise HTTPException(status_code=503, detail="Profile service temporarily unavailable.")

    if resp.status_code != 200:
        logger.warning("Profile lookup returned HTTP %s", resp.status_code)
        raise HTTPException(status_code=503, detail="Unable to verify account role.")

    rows = resp.json()
    return rows[0] if isinstance(rows, list) and rows else {}


def _fetch_gov_profile_row(url: str, anon_key: str, token: str, user_id: str) -> Optional[dict]:
    service_key = supabase_service_key()
    api_key = service_key or anon_key
    bearer = service_key or token
    try:
        resp = requests.get(
            f"{url}/rest/v1/gov_profiles",
            params={"id": f"eq.{user_id}", "select": "*"},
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


def get_current_user(authorization: Optional[str] = Header(default=None)) -> AuthenticatedUser:
    token = extract_bearer_token(authorization)
    url, anon_key = supabase_config()
    auth_user = _verify_supabase_jwt(url, anon_key, token)
    user_id = str(auth_user["id"])
    profile = _fetch_profile_row(url, anon_key, token, user_id)

    # DB profile role is authoritative; allow server-controlled Supabase app_metadata
    # or approved gov_profiles only when profiles.role was not yet elevated.
    role = normalize_role(profile.get("role"))
    account_status = str(profile.get("account_status") or "active").strip().lower()
    gov_profile = _fetch_gov_profile_row(url, anon_key, token, user_id)

    app_meta = auth_user.get("app_metadata")
    if role == "driver" and isinstance(app_meta, dict) and app_meta.get("role"):
        app_role = normalize_role(app_meta.get("role"))
        if app_role in ELEVATED_ROLES:
            role = app_role

    if (
        role == "driver"
        and isinstance(gov_profile, dict)
        and str(gov_profile.get("approval_status") or "").strip().lower() == "approved"
        and gov_profile.get("requested_role")
    ):
        approved_role = normalize_role(gov_profile.get("requested_role"))
        if approved_role in ELEVATED_ROLES:
            role = approved_role

    return AuthenticatedUser(
        id=user_id,
        email=str(auth_user.get("email") or ""),
        role=role,
        account_status=account_status,
        token=token,
        profile=profile,
        gov_profile=gov_profile,
    )


def optional_current_user(
    authorization: Optional[str] = Header(default=None),
) -> Optional[AuthenticatedUser]:
    if not authorization:
        return None
    return get_current_user(authorization)


def require_roles(*allowed_roles: str) -> Callable[[AuthenticatedUser], AuthenticatedUser]:
    normalized_allowed = {normalize_role(r) for r in allowed_roles}

    def _dependency(user: AuthenticatedUser = Depends(get_current_user)) -> AuthenticatedUser:
        if user.account_status != "active":
            raise HTTPException(
                status_code=403,
                detail=f"Account status '{user.account_status}' is not authorized for this resource.",
            )
        if user.role not in normalized_allowed:
            raise HTTPException(
                status_code=403,
                detail="Insufficient role permissions for this operation.",
            )
        return user

    return _dependency

