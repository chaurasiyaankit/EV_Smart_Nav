"""Phase A + Phase B regression tests: JWT RBAC, Gov Registration Approval, ML Metrics, Validation & Security."""

from datetime import datetime, timezone
import os
from pathlib import Path
import re
import sys
import unittest
from unittest.mock import patch
from fastapi.testclient import TestClient

import main

REPO_ROOT = Path(__file__).resolve().parents[2]
ML_SERVICE_DIR = REPO_ROOT / "backend" / "ml-service"


class _FakeResponse:
    def __init__(self, status_code: int, payload, text: str = ""):
        self.status_code = status_code
        self._payload = payload
        self.text = text or str(payload)
        self.content = self.text.encode("utf-8") if payload is not None else b""

    def json(self):
        return self._payload


class _PhaseABMockBackend:
    """In-memory mock of Supabase Auth, Profiles, Gov Approvals, Invitations, and Stations."""

    def __init__(self):
        self.users = {
            "tok-driver": {"id": "00000000-0000-4000-8000-000000000011", "email": "driver@test.com"},
            "tok-pending": {"id": "00000000-0000-4000-8000-000000000012", "email": "pending@test.com"},
            "tok-gov-legacy": {"id": "00000000-0000-4000-8000-000000000013", "email": "gov@test.com"},
            "tok-admin": {"id": "00000000-0000-4000-8000-000000000014", "email": "admin@test.com"},
        }
        self.profiles = {
            "00000000-0000-4000-8000-000000000011": {
                "id": "00000000-0000-4000-8000-000000000011",
                "full_name": "Test Driver",
                "role": "driver",
                "account_status": "active",
            },
            "00000000-0000-4000-8000-000000000012": {
                "id": "00000000-0000-4000-8000-000000000012",
                "full_name": "Pending Applicant",
                "role": "driver",
                "requested_role": "government",
                "account_status": "pending_approval",
            },
            "00000000-0000-4000-8000-000000000013": {
                "id": "00000000-0000-4000-8000-000000000013",
                "full_name": "Legacy Gov Official",
                "role": "gov",
                "account_status": "active",
            },
            "00000000-0000-4000-8000-000000000014": {
                "id": "00000000-0000-4000-8000-000000000014",
                "full_name": "Platform Admin",
                "role": "admin",
                "account_status": "active",
            },
        }
        self.gov_profiles = {}
        self.invitations = [
            {
                "id": "00000000-0000-4000-8000-000000000901",
                "code": "EV-GOV-2026",
                "allowed_role": "government",
                "org_name": "Ministry Authority",
                "max_uses": 5,
                "uses_count": 0,
                "is_active": True,
            }
        ]
        self.stations = [
            {
                "id": "00000000-0000-4000-8000-000000000201",
                "name": "Indore Highway Supercharger",
                "latitude": 22.82,
                "longitude": 75.95,
                "address": "AB Road, MP",
                "power_kw": 100,
                "station_type": "Fast",
                "connector_types": ["CCS2", "Type 2"],
                "available_slots": 4,
                "total_slots": 4,
                "price_per_kwh": 18,
                "rating": 4.7,
                "operator_name": "EESL",
                "is_active": True,
            }
        ]

    def _token_user(self, headers):
        auth_h = (headers or {}).get("Authorization", "")
        token = auth_h.split(" ", 1)[1] if auth_h.startswith("Bearer ") else ""
        if token == "super-secret-service-role-should-never-leak":
            return token, {"id": "service-role", "is_service_role": True}
        return token, self.users.get(token)

    def handle_get(self, url: str, params=None, headers=None, timeout=10):
        params = params or {}
        base_url = url.split("?", 1)[0]
        token, user = self._token_user(headers)

        if base_url.endswith("/auth/v1/user"):
            return _FakeResponse(200, user) if (user and not user.get("is_service_role")) else _FakeResponse(401, {"message": "Invalid JWT"})

        if base_url.endswith("/rest/v1/profiles"):
            if not user:
                return _FakeResponse(401, {"message": "Unauthorized"})
            uid = params.get("id", "")[3:] if str(params.get("id", "")).startswith("eq.") else user["id"]
            row = self.profiles.get(uid)
            return _FakeResponse(200, [row] if row else [])

        if base_url.endswith("/rest/v1/gov_profiles"):
            if "id" in params and str(params["id"]).startswith("eq."):
                uid = params["id"][3:]
                gp = self.gov_profiles.get(uid)
                return _FakeResponse(200, [gp] if gp else [])
            all_gp = list(self.gov_profiles.values())
            for item in all_gp:
                item["profiles"] = self.profiles.get(item["id"])
            return _FakeResponse(200, all_gp)

        if base_url.endswith("/rest/v1/gov_invitations"):
            return _FakeResponse(200, self.invitations)

        if base_url.endswith("/rest/v1/charging_stations"):
            return _FakeResponse(200, self.stations)

        if base_url.endswith("/rest/v1/slot_bookings"):
            return _FakeResponse(200, [])

        return _FakeResponse(404, {"message": "Not found"})

    def handle_post(self, url: str, json=None, headers=None, timeout=10):
        payload = json or {}
        _, user = self._token_user(headers)

        if url.endswith("/rest/v1/rpc/submit_gov_registration"):
            if not user:
                return _FakeResponse(401, {"message": "Unauthorized"})
            code = str(payload.get("p_invite_code", "")).strip().upper()
            matched = next((i for i in self.invitations if i["code"] == code and i["is_active"]), None)
            if not matched:
                return _FakeResponse(404, {"code": "P0002", "message": "Invalid invitation code"})
            req_role = payload.get("p_requested_role", "operator")
            if matched["allowed_role"] != "admin" and matched["allowed_role"] != req_role:
                return _FakeResponse(403, {"code": "42501", "message": f"Invitation code is not valid for role {req_role}"})

            prof = self.profiles[user["id"]]
            prof["role"] = "driver"
            prof["requested_role"] = req_role
            prof["account_status"] = "pending_approval"
            row = {
                "id": user["id"],
                "org_name": payload.get("p_org_name"),
                "org_type": payload.get("p_org_type"),
                "requested_role": req_role,
                "approval_status": "pending",
                "invite_code_used": code,
            }
            self.gov_profiles[user["id"]] = row
            return _FakeResponse(200, row)

        if url.endswith("/rest/v1/rpc/review_gov_registration"):
            target_id = payload.get("p_target_user_id")
            if target_id not in self.gov_profiles:
                return _FakeResponse(404, {"code": "P0002", "message": "Application not found"})
            approved = bool(payload.get("p_approved"))
            final_role = payload.get("p_assigned_role") or self.gov_profiles[target_id]["requested_role"]
            if approved:
                self.profiles[target_id]["role"] = final_role
                self.profiles[target_id]["account_status"] = "active"
                self.gov_profiles[target_id]["approval_status"] = "approved"
            else:
                self.profiles[target_id]["role"] = "driver"
                self.profiles[target_id]["account_status"] = "rejected"
                self.gov_profiles[target_id]["approval_status"] = "rejected"
            return _FakeResponse(200, self.gov_profiles[target_id])

        if url.endswith("/rest/v1/gov_invitations"):
            new_inv = dict(payload)
            new_inv["id"] = f"00000000-0000-4000-8000-0000000009{len(self.invitations) + 2:02d}"
            new_inv["uses_count"] = 0
            new_inv["is_active"] = True
            self.invitations.append(new_inv)
            return _FakeResponse(201, [new_inv])

        if url.endswith("/rest/v1/charging_stations"):
            created = dict(payload)
            created["id"] = f"00000000-0000-4000-8000-0000000002{len(self.stations) + 2:02d}"
            self.stations.append(created)
            return _FakeResponse(201, [created])

        if url.endswith("/rest/v1/rpc/nearby_stations"):
            return _FakeResponse(200, [])

        return _FakeResponse(404, {"message": "Not found"})


class PhaseABTests(unittest.TestCase):
    def setUp(self):
        main.reset_runtime_caches()
        self.backend = _PhaseABMockBackend()
        self.client = TestClient(main.app)

    def _with_mocks(self, fn):
        with (
            patch.dict(
                os.environ,
                {
                    "VITE_SUPABASE_URL": "https://mock.supabase.co",
                    "VITE_SUPABASE_ANON_KEY": "mock-anon-key",
                    "GRAPHHOPPER_API_KEY": "mock-gh-key",
                    "SUPABASE_SERVICE_ROLE_KEY": "super-secret-service-role-should-never-leak",
                },
            ),
            patch("auth.requests.get", side_effect=self.backend.handle_get),
            patch("auth_routes.requests.get", side_effect=self.backend.handle_get),
            patch("auth_routes.requests.post", side_effect=self.backend.handle_post),
            patch("main.requests.get", side_effect=self.backend.handle_get),
            patch("main.requests.post", side_effect=self.backend.handle_post),
        ):
            return fn()

    def test_health_and_secret_hygiene(self):
        def _run():
            health = self.client.get("/api/health")
            self.assertEqual(health.status_code, 200)
            body = health.json()
            self.assertEqual(body["status"], "ok")
            self.assertTrue(body["energy_model_loaded"])
            self.assertTrue(body["graphhopper_configured"])

            env_public = main._get_public_frontend_env()
            self.assertNotIn("GRAPHHOPPER_API_KEY", env_public)
            self.assertNotIn("SUPABASE_SERVICE_ROLE_KEY", env_public)
            self.assertNotIn("OPENCHARGEMAP_API_KEY", env_public)

            # SPA index injection must serve HTML on React Router routes and never expose server secrets
            for portal_route in ("/", "/auth", "/dashboard", "/logout", "/admin", "/admin/unauthorized"):
                page = self.client.get(portal_route)
                self.assertEqual(page.status_code, 200, f"Expected 200 HTML for SPA route {portal_route}")
                self.assertIn("text/html", page.headers.get("content-type", ""))
                self.assertIn("__EV_ENV__", page.text)
                self.assertNotIn("super-secret-service-role", page.text)
                self.assertNotIn("mock-gh-key", page.text)

            # Static asset check (logo.png)
            logo_resp = self.client.get("/logo.png")
            self.assertEqual(logo_resp.status_code, 200)

            # Unknown API routes must return JSON 404, not index.html
            for missing in ("/api/does-not-exist", "/api/auth/unknown-endpoint", "/stations/unknown"):
                resp = self.client.get(missing)
                self.assertEqual(resp.status_code, 404)

        self._with_mocks(_run)

    def test_rbac_enforcement_and_legacy_role_normalization(self):
        def _run():
            # Unauthenticated -> 401
            for method, path, kwargs in (
                ("get", "/api/auth/me", {}),
                ("post", "/api/route", {"json": {"source_lat": 22.7, "source_lng": 75.8, "dest_lat": 23.2, "dest_lng": 77.4, "current_battery_pct": 80}}),
                ("get", "/api/forecast", {}),
                ("post", "/api/placement/cluster", {"json": {"zones": [{"lat": 22.7, "lng": 75.8}], "num_clusters": 1}}),
                ("post", "/api/placement/score", {"json": {"candidates": [{"name": "A", "lat": 22.7, "lng": 75.8, "traffic": 80, "ev_density": 70, "population": 60, "competitor_dist": 50}]}}),
                ("get", "/api/admin/gov-requests", {}),
            ):
                resp = getattr(self.client, method)(path, **kwargs)
                self.assertEqual(resp.status_code, 401, f"Expected 401 on {path}")

            # Driver blocked from Government/Operator & Admin APIs -> 403
            driver_headers = {"Authorization": "Bearer tok-driver"}
            me_driver = self.client.get("/api/auth/me", headers=driver_headers)
            self.assertEqual(me_driver.status_code, 200)
            self.assertEqual(me_driver.json()["role"], "driver")

            self.assertEqual(self.client.get("/api/forecast?weeks=8", headers=driver_headers).status_code, 403)
            self.assertEqual(
                self.client.post(
                    "/api/placement/cluster",
                    headers=driver_headers,
                    json={"zones": [{"lat": 22.7, "lng": 75.8}], "num_clusters": 1},
                ).status_code,
                403,
            )
            self.assertEqual(
                self.client.post(
                    "/api/stations",
                    headers=driver_headers,
                    json={"name": "Unauthorized Station", "latitude": 22.7, "longitude": 75.8},
                ).status_code,
                403,
            )
            self.assertEqual(self.client.get("/api/admin/gov-requests", headers=driver_headers).status_code, 403)

            # Pending approval account blocked from Gov/Operator APIs -> 403
            pending_headers = {"Authorization": "Bearer tok-pending"}
            self.assertEqual(self.client.get("/api/forecast?weeks=8", headers=pending_headers).status_code, 403)

            # Legacy DB 'gov' role normalizes cleanly to 'government' and accesses Gov APIs, blocked from Admin-only
            gov_headers = {"Authorization": "Bearer tok-gov-legacy"}
            me_gov = self.client.get("/api/auth/me", headers=gov_headers)
            self.assertEqual(me_gov.status_code, 200)
            self.assertEqual(me_gov.json()["role"], "government")
            self.assertEqual(self.client.get("/api/admin/gov-requests", headers=gov_headers).status_code, 403)

        self._with_mocks(_run)

    def test_invitation_registration_and_manual_admin_approval(self):
        def _run():
            driver_headers = {"Authorization": "Bearer tok-driver"}
            admin_headers = {"Authorization": "Bearer tok-admin"}

            # 1. Invalid invitation code rejected
            bad_reg = self.client.post(
                "/api/auth/gov-registration",
                headers=driver_headers,
                json={"invite_code": "INVALID-CODE", "requested_role": "government", "org_name": "Fake Org"},
            )
            self.assertIn(bad_reg.status_code, (403, 404))

            # 2. Valid invitation code creates PENDING application without escalating role
            good_reg = self.client.post(
                "/api/auth/gov-registration",
                headers=driver_headers,
                json={
                    "invite_code": "EV-GOV-2026",
                    "requested_role": "government",
                    "org_name": "MP Transport Dept",
                    "org_type": "State Government",
                },
            )
            self.assertEqual(good_reg.status_code, 201)
            self.assertEqual(good_reg.json()["approval_status"], "pending")

            # Verify applicant still blocked from gov endpoints before manual admin approval
            self.assertEqual(self.client.get("/api/forecast?weeks=6", headers=driver_headers).status_code, 403)

            # 3. Admin views queue & approves applicant
            queue_resp = self.client.get("/api/admin/gov-requests", headers=admin_headers)
            self.assertEqual(queue_resp.status_code, 200)
            self.assertTrue(any(r["id"] == "00000000-0000-4000-8000-000000000011" for r in queue_resp.json()["requests"]))

            review_resp = self.client.post(
                "/api/admin/gov-requests/00000000-0000-4000-8000-000000000011/review",
                headers=admin_headers,
                json={"approved": True, "assigned_role": "government", "review_notes": "Verified ID"},
            )
            self.assertEqual(review_resp.status_code, 200)
            self.assertEqual(review_resp.json()["gov_profile"]["approval_status"], "approved")

            # 4. Now applicant can access government endpoints cleanly
            me_after = self.client.get("/api/auth/me", headers=driver_headers)
            self.assertEqual(me_after.status_code, 200)
            self.assertEqual(me_after.json()["role"], "government")
            self.assertEqual(me_after.json()["account_status"], "active")

        self._with_mocks(_run)

    def test_ml_metrics_prophet_forecast_clustering_and_route(self):
        def _run():
            gov_headers = {"Authorization": "Bearer tok-gov-legacy"}
            driver_headers = {"Authorization": "Bearer tok-driver"}

            # 1. Model metrics & standalone prediction endpoint
            metrics_resp = self.client.get("/api/ai/model-metrics", headers=driver_headers)
            self.assertEqual(metrics_resp.status_code, 200)
            energy_metrics = metrics_resp.json()["energy_model"]["metrics"]
            self.assertIsNotNone(energy_metrics)
            self.assertLess(energy_metrics["rmse_kwh"], 3.0)
            self.assertLess(energy_metrics["mae_kwh"], 2.5)
            self.assertGreater(energy_metrics["r2"], 0.99)

            pred_resp = self.client.post(
                "/api/ai/predict-energy",
                headers=driver_headers,
                json={
                    "distance_km": 180,
                    "avg_speed_kmh": 75,
                    "elevation_change_m": 250,
                    "traffic_factor": 1.25,
                    "battery_capacity_kwh": 60,
                    "battery_health_pct": 95,
                },
            )
            self.assertEqual(pred_resp.status_code, 200)
            self.assertGreater(pred_resp.json()["predicted_drain_kwh"], 15.0)
            self.assertEqual(pred_resp.json()["prediction_mode"], "xgboost_v1.1")

            # 2. Forecast week index [1..N] regression check & holdout metrics
            fc = self.client.get("/api/forecast?zone=Indore&weeks=12&confidence=0.9", headers=gov_headers)
            self.assertEqual(fc.status_code, 200)
            fc_data = fc.json()
            self.assertEqual([item["week"] for item in fc_data["forecast"]], list(range(1, 13)))
            self.assertEqual(fc_data["confidence"], 0.9)
            self.assertEqual(fc_data["data_source"], "synthetic_demo_baseline")
            self.assertIsNotNone(fc_data["metrics"]["mae"])
            self.assertIsNotNone(fc_data["metrics"]["rmse"])
            self.assertIsNotNone(fc_data["metrics"]["mape_pct"])

            # 3. K-Means clustering with cosine scaling & dynamic scoring
            cl = self.client.post(
                "/api/placement/cluster",
                headers=gov_headers,
                json={
                    "zones": [
                        {"lat": 22.71, "lng": 75.85},
                        {"lat": 22.73, "lng": 75.88},
                        {"lat": 23.25, "lng": 77.41},
                        {"lat": 23.27, "lng": 77.43},
                    ],
                    "num_clusters": 2,
                },
            )
            self.assertEqual(cl.status_code, 200)
            self.assertEqual(cl.json()["coordinate_scaling"], "cosine_latitude")
            self.assertEqual(sum(c["zone_count"] for c in cl.json()["clusters"]), 4)

            scored = self.client.post(
                "/api/placement/score",
                headers=gov_headers,
                json={
                    "candidates": [
                        {"name": "Alpha", "lat": 22.7, "lng": 75.8, "traffic": 90, "ev_density": 40, "population": 50, "competitor_dist": 50},
                        {"name": "Beta", "lat": 22.8, "lng": 75.9, "traffic": 40, "ev_density": 95, "population": 50, "competitor_dist": 50},
                    ],
                    "weights": {"traffic": 0.05, "ev_density": 0.85, "competitor_dist": 0.05, "population": 0.05, "grid_readiness": 0.0},
                },
            )
            self.assertEqual(scored.status_code, 200)
            self.assertEqual(scored.json()["scored_candidates"][0]["name"], "Beta")

            # 4. Optimal route with elevation + dynamic traffic + pitstop insertion
            fake_gh_long = {
                "paths": [
                    {
                        "distance": 420000.0,
                        "time": 21600000.0,  # 6h -> 70 km/h
                        "ascend": 650.0,
                        "descend": 150.0,
                        "points": {
                            "type": "LineString",
                            "coordinates": [[75.8577, 22.7196], [75.95, 22.82], [77.4126, 23.2599]],
                        },
                    }
                ]
            }
            with patch("main.get_graphhopper_route", return_value=fake_gh_long):
                route_resp = self.client.post(
                    "/api/route",
                    headers=driver_headers,
                    json={
                        "source_lat": 22.7196,
                        "source_lng": 75.8577,
                        "dest_lat": 23.2599,
                        "dest_lng": 77.4126,
                        "current_battery_pct": 35.0,
                        "battery_capacity_kwh": 45.0,
                        "fear_threshold_pct": 15.0,
                        "battery_health_pct": 92.0,
                    },
                )
            self.assertEqual(route_resp.status_code, 200)
            rdata = route_resp.json()
            self.assertFalse(rdata["direct_route_possible"])
            self.assertEqual(len(rdata["pitstops"]), 1)
            self.assertEqual(rdata["elevation_source"], "graphhopper_elevation")
            self.assertGreater(rdata["elevation_change_m"], 0)
            self.assertGreater(rdata["estimated_charge_time_mins"], 0)

        self._with_mocks(_run)

    def test_validation_overpass_and_legacy_ml_service_fix(self):
        def _run():
            driver_headers = {"Authorization": "Bearer tok-driver"}
            gov_headers = {"Authorization": "Bearer tok-gov-legacy"}

            self.assertEqual(
                self.client.post(
                    "/api/route",
                    headers=driver_headers,
                    json={
                        "source_lat": 22.7,
                        "source_lng": 75.8,
                        "dest_lat": 23.2,
                        "dest_lng": 77.4,
                        "current_battery_pct": 150.0,
                    },
                ).status_code,
                422,
            )
            self.assertEqual(self.client.get("/api/forecast?weeks=0", headers=gov_headers).status_code, 422)

            # Overpass size guard & invalid query guard
            huge = b"[out:json];node(22,75,23,76);" + b"x" * 17000
            self.assertEqual(
                self.client.post("/api/overpass", headers=driver_headers, content=huge).status_code,
                413,
            )
            self.assertEqual(
                self.client.post("/api/overpass", headers=driver_headers, content=b"not an overpass query").status_code,
                400,
            )

            # Legacy ml-service week-index & CORS verification
            if str(ML_SERVICE_DIR) not in sys.path:
                sys.path.insert(0, str(ML_SERVICE_DIR))
            import importlib.util

            spec = importlib.util.spec_from_file_location("ml_legacy_main", ML_SERVICE_DIR / "main.py")
            ml_mod = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(ml_mod)
            ml_client = TestClient(ml_mod.app)
            ml_fc = ml_client.get("/forecast?weeks=4")
            self.assertEqual(ml_fc.status_code, 200)
            self.assertEqual([x["week"] for x in ml_fc.json()["forecast"]], [1, 2, 3, 4])

        self._with_mocks(_run)

    def test_schema_and_repo_security_invariants(self):
        schema_sql = (REPO_ROOT / "database" / "schema.sql").read_text(encoding="utf-8")
        migration_sql = (REPO_ROOT / "database" / "migrations" / "001_phase_a_security_and_unification.sql").read_text(encoding="utf-8")

        for content in (schema_sql, migration_sql):
            self.assertIn("is_active_admin()", content)
            self.assertIn("has_active_elevated_role()", content)
            self.assertIn("prevent_profile_privilege_escalation", content)
            self.assertIn("submit_gov_registration", content)
            self.assertIn("review_gov_registration", content)
            # handle_new_user must never read role from raw_user_meta_data
            handle_fn = re.search(r"create or replace function public\.handle_new_user\(\).*?\$\$;", content, re.DOTALL | re.IGNORECASE)
            self.assertIsNotNone(handle_fn)
            self.assertNotIn("raw_user_meta_data->>'role'", handle_fn.group(0))

        # No hardcoded JWTs in backend Python source
        jwt_prefix = "eyJhbGci" + "OiJIUzI1Ni"
        for py_file in (REPO_ROOT / "backend" / "ai-engine").glob("*.py"):
            txt = py_file.read_text(encoding="utf-8")
            self.assertNotIn(jwt_prefix, txt, f"Hardcoded JWT found in {py_file.name}")


if __name__ == "__main__":
    unittest.main()
