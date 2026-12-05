"""End-to-end lifecycle tests for the FastAPI slot booking router."""

from datetime import datetime, timedelta, timezone
import unittest
from unittest.mock import patch
from fastapi.testclient import TestClient

import main


class _FakeResponse:
    def __init__(self, status_code: int, payload):
        self.status_code = status_code
        self._payload = payload
        self.text = str(payload)

    def json(self):
        return self._payload


class _FakeSupabaseState:
    """Stateful in-memory simulator matching Supabase auth, RLS, and RPC constraints."""

    def __init__(self):
        self.stations = {
            "st-1": {
                "id": "st-1",
                "name": "EESL ChargeGrid - Bhopal",
                "address": "New Market, Bhopal, MP",
                "power_kw": 50,
                "total_slots": 2,
                "available_slots": 2,
                "price_per_kwh": 16,
                "connector_types": ["CCS2", "CHAdeMO"],
                "station_type": "Fast",
                "operator_name": "EESL",
                "is_active": True,
            },
            "st-inactive": {
                "id": "st-inactive",
                "name": "Offline Station",
                "address": "Closed Rd",
                "power_kw": 22,
                "total_slots": 2,
                "available_slots": 0,
                "price_per_kwh": 15,
                "connector_types": ["Type 2"],
                "station_type": "Slow",
                "operator_name": "Test",
                "is_active": False,
            },
        }
        self.users = {
            "tok-driver-1": {"id": "user-1", "email": "driver1@test.com"},
            "tok-driver-2": {"id": "user-2", "email": "driver2@test.com"},
        }
        self.bookings = []
        self._seq = 1

    @staticmethod
    def _overlaps(a_start: str, a_end: str, b_start: str, b_end: str) -> bool:
        sa = datetime.fromisoformat(a_start.replace("Z", "+00:00"))
        ea = datetime.fromisoformat(a_end.replace("Z", "+00:00"))
        sb = datetime.fromisoformat(b_start.replace("Z", "+00:00"))
        eb = datetime.fromisoformat(b_end.replace("Z", "+00:00"))
        return sa < eb and sb < ea

    def handle_get(self, url: str, params=None, headers=None, timeout=10):
        headers = headers or {}
        params = params or {}
        auth = headers.get("Authorization", "")
        token = auth.split(" ", 1)[1] if auth.startswith("Bearer ") else ""

        if url.endswith("/auth/v1/user"):
            user = self.users.get(token)
            if not user:
                return _FakeResponse(401, {"message": "Invalid JWT"})
            return _FakeResponse(200, user)

        if url.endswith("/rest/v1/charging_stations"):
            if "id" in params and params["id"].startswith("eq."):
                st_id = params["id"][3:]
                st = self.stations.get(st_id)
                return _FakeResponse(200, [st] if st else [])
            return _FakeResponse(200, [s for s in self.stations.values() if s["is_active"]])

        if url.endswith("/rest/v1/slot_bookings"):
            user = self.users.get(token)
            if not user:
                return _FakeResponse(401, {"message": "Unauthorized"})
            rows = [b for b in self.bookings if b["user_id"] == user["id"]]
            if "id" in params and params["id"].startswith("eq."):
                target_id = params["id"][3:]
                rows = [b for b in rows if b["id"] == target_id]
            enriched = []
            for row in rows:
                copy = dict(row)
                copy["charging_stations"] = self.stations.get(row["station_id"])
                enriched.append(copy)
            return _FakeResponse(200, enriched)

        return _FakeResponse(404, {"message": "Not found"})

    def handle_post(self, url: str, json=None, headers=None, timeout=10):
        headers = headers or {}
        payload = json or {}
        auth = headers.get("Authorization", "")
        token = auth.split(" ", 1)[1] if auth.startswith("Bearer ") else ""

        if url.endswith("/rest/v1/rpc/get_station_booked_slots"):
            st_id = payload["p_station_id"]
            p_start = payload["p_start_time"]
            p_end = payload["p_end_time"]
            matches = [
                {
                    "slot_number": b["slot_number"],
                    "start_time": b["start_time"],
                    "end_time": b["end_time"],
                }
                for b in self.bookings
                if b["station_id"] == st_id
                and b["status"] == "confirmed"
                and self._overlaps(b["start_time"], b["end_time"], p_start, p_end)
            ]
            return _FakeResponse(200, matches)

        if url.endswith("/rest/v1/rpc/create_slot_booking"):
            user = self.users.get(token)
            if not user:
                return _FakeResponse(401, {"code": "42501", "message": "Authentication required"})

            st_id = payload["p_station_id"]
            st = self.stations.get(st_id)
            if not st:
                return _FakeResponse(404, {"code": "P0002", "message": "Charging station not found"})
            if not st["is_active"]:
                return _FakeResponse(400, {"code": "P0001", "message": "Charging station is inactive"})

            p_start = payload["p_start_time"]
            p_end = payload["p_end_time"]
            req_slot = payload.get("p_slot_number")

            # Enforce excl_no_user_overlap
            if any(
                b["user_id"] == user["id"]
                and b["status"] == "confirmed"
                and self._overlaps(b["start_time"], b["end_time"], p_start, p_end)
                for b in self.bookings
            ):
                return _FakeResponse(
                    409,
                    {"code": "23P01", "message": "conflicting key value violates exclusion constraint excl_no_user_overlap"},
                )

            if req_slot is not None:
                if req_slot < 1 or req_slot > st["total_slots"]:
                    return _FakeResponse(400, {"code": "22023", "message": "slot_number out of bounds"})
                if any(
                    b["station_id"] == st_id
                    and b["slot_number"] == req_slot
                    and b["status"] == "confirmed"
                    and self._overlaps(b["start_time"], b["end_time"], p_start, p_end)
                    for b in self.bookings
                ):
                    return _FakeResponse(
                        409,
                        {"code": "23P01", "message": f"Slot {req_slot} is already booked for the selected time window"},
                    )
                chosen = req_slot
            else:
                busy = {
                    b["slot_number"]
                    for b in self.bookings
                    if b["station_id"] == st_id
                    and b["status"] == "confirmed"
                    and self._overlaps(b["start_time"], b["end_time"], p_start, p_end)
                }
                free = [i for i in range(1, st["total_slots"] + 1) if i not in busy]
                if not free:
                    return _FakeResponse(
                        409,
                        {"code": "23P01", "message": f"All {st['total_slots']} slots are booked for the selected time window"},
                    )
                chosen = free[0]

            booking = {
                "id": f"bk-{self._seq}",
                "user_id": user["id"],
                "station_id": st_id,
                "slot_number": chosen,
                "connector_type": payload.get("p_connector_type", "Type 2"),
                "start_time": p_start,
                "end_time": p_end,
                "status": "confirmed",
                "estimated_kwh": payload.get("p_estimated_kwh"),
                "estimated_cost": payload.get("p_estimated_cost"),
                "booking_code": f"EVB-TEST{self._seq:02d}",
                "created_at": datetime.now(timezone.utc).isoformat(),
            }
            self._seq += 1
            self.bookings.append(booking)
            return _FakeResponse(201, booking)

        return _FakeResponse(404, {"message": "Not found"})

    def handle_patch(self, url: str, params=None, json=None, headers=None, timeout=10):
        headers = headers or {}
        params = params or {}
        auth = headers.get("Authorization", "")
        token = auth.split(" ", 1)[1] if auth.startswith("Bearer ") else ""
        user = self.users.get(token)
        if not user:
            return _FakeResponse(401, {"message": "Unauthorized"})

        target_id = (params.get("id") or "")[3:]
        for b in self.bookings:
            if b["id"] == target_id and b["user_id"] == user["id"] and b["status"] == "confirmed":
                b["status"] = (json or {}).get("status", "cancelled")
                b["updated_at"] = (json or {}).get("updated_at")
                return _FakeResponse(200, [b])
        return _FakeResponse(200, [])


class SlotBookingLifecycleTests(unittest.TestCase):
    def setUp(self):
        self.state = _FakeSupabaseState()
        self.client = TestClient(main.app)
        self.start = (datetime.now(timezone.utc) + timedelta(hours=1)).replace(microsecond=0)
        self.end = self.start + timedelta(hours=1)

    def _run_with_mock(self, fn):
        with (
            patch("bookings.requests.get", side_effect=self.state.handle_get),
            patch("bookings.requests.post", side_effect=self.state.handle_post),
            patch("bookings.requests.patch", side_effect=self.state.handle_patch),
        ):
            return fn()

    def test_unauthenticated_booking_rejected(self):
        def _run():
            resp = self.client.post(
                "/bookings",
                json={
                    "station_id": "st-1",
                    "start_time": self.start.isoformat(),
                    "end_time": self.end.isoformat(),
                    "connector_type": "CCS2",
                },
            )
            self.assertEqual(resp.status_code, 401)

        self._run_with_mock(_run)

    def test_full_booking_double_booking_and_cancellation_lifecycle(self):
        def _run():
            # 1. Initial availability: 2 of 2 slots free
            avail1 = self.client.get(
                "/bookings/availability",
                params={
                    "station_id": "st-1",
                    "start_time": self.start.isoformat(),
                    "end_time": self.end.isoformat(),
                },
            )
            self.assertEqual(avail1.status_code, 200)
            self.assertEqual(avail1.json()["available_slots_count"], 2)

            # 2. Driver 1 books Bay #1
            create1 = self.client.post(
                "/bookings",
                headers={"Authorization": "Bearer tok-driver-1"},
                json={
                    "station_id": "st-1",
                    "start_time": self.start.isoformat(),
                    "end_time": self.end.isoformat(),
                    "connector_type": "CCS2",
                    "slot_number": 1,
                },
            )
            self.assertEqual(create1.status_code, 201)
            bk1 = create1.json()["booking"]
            self.assertEqual(bk1["slot_number"], 1)
            self.assertEqual(bk1["status"], "confirmed")

            # 3. Driver 2 tries overlapping Bay #1 -> 409 Conflict (double-booking prevented)
            conflict = self.client.post(
                "/bookings",
                headers={"Authorization": "Bearer tok-driver-2"},
                json={
                    "station_id": "st-1",
                    "start_time": (self.start + timedelta(minutes=15)).isoformat(),
                    "end_time": (self.end + timedelta(minutes=15)).isoformat(),
                    "connector_type": "CCS2",
                    "slot_number": 1,
                },
            )
            self.assertEqual(conflict.status_code, 409)

            # 4. Driver 1 tries booking another overlapping slot on Bay #2 -> 409 user overlap prevented
            user_overlap = self.client.post(
                "/bookings",
                headers={"Authorization": "Bearer tok-driver-1"},
                json={
                    "station_id": "st-1",
                    "start_time": self.start.isoformat(),
                    "end_time": self.end.isoformat(),
                    "connector_type": "CCS2",
                    "slot_number": 2,
                },
            )
            self.assertEqual(user_overlap.status_code, 409)

            # 5. Availability now shows 1 free (Bay #2)
            avail2 = self.client.get(
                "/bookings/availability",
                params={
                    "station_id": "st-1",
                    "start_time": self.start.isoformat(),
                    "end_time": self.end.isoformat(),
                },
            )
            self.assertEqual(avail2.status_code, 200)
            self.assertEqual(avail2.json()["available_slots_count"], 1)

            # 6. Driver 2 auto-assigns remaining Bay #2
            create2 = self.client.post(
                "/bookings",
                headers={"Authorization": "Bearer tok-driver-2"},
                json={
                    "station_id": "st-1",
                    "start_time": self.start.isoformat(),
                    "end_time": self.end.isoformat(),
                    "connector_type": "CHAdeMO",
                },
            )
            self.assertEqual(create2.status_code, 201)
            self.assertEqual(create2.json()["booking"]["slot_number"], 2)

            # 7. Driver 1 checks /bookings/my
            my_resp = self.client.get("/bookings/my", headers={"Authorization": "Bearer tok-driver-1"})
            self.assertEqual(my_resp.status_code, 200)
            self.assertEqual(len(my_resp.json()["bookings"]), 1)

            # 8. Driver 2 cannot cancel Driver 1's booking (404 via RLS user_id filter)
            wrong_cancel = self.client.post(
                f"/bookings/{bk1['id']}/cancel",
                headers={"Authorization": "Bearer tok-driver-2"},
            )
            self.assertEqual(wrong_cancel.status_code, 404)

            # 9. Driver 1 cancels Bay #1 booking
            cancel_resp = self.client.post(
                f"/bookings/{bk1['id']}/cancel",
                headers={"Authorization": "Bearer tok-driver-1"},
            )
            self.assertEqual(cancel_resp.status_code, 200)
            self.assertEqual(cancel_resp.json()["booking"]["status"], "cancelled")

            # 10. Bay #1 is available again & can be booked by Driver 1
            avail3 = self.client.get(
                "/bookings/availability",
                params={
                    "station_id": "st-1",
                    "start_time": self.start.isoformat(),
                    "end_time": self.end.isoformat(),
                },
            )
            self.assertEqual(avail3.json()["available_slots_count"], 1)

            rebook = self.client.post(
                "/bookings",
                headers={"Authorization": "Bearer tok-driver-1"},
                json={
                    "station_id": "st-1",
                    "start_time": self.start.isoformat(),
                    "end_time": self.end.isoformat(),
                    "connector_type": "CCS2",
                    "slot_number": 1,
                },
            )
            self.assertEqual(rebook.status_code, 201)

            # 11. Part 2 Operator overview returns privacy-safe reservation counts
            op = self.client.get("/bookings/operator/overview?hours=24")
            self.assertEqual(op.status_code, 200)
            self.assertTrue(op.json()["schema_ready"])
            self.assertEqual(op.json()["total_upcoming"], 2)

        self._run_with_mock(_run)

    def test_invalid_time_and_inactive_station_rejected(self):
        def _run():
            bad_window = self.client.post(
                "/bookings",
                headers={"Authorization": "Bearer tok-driver-1"},
                json={
                    "station_id": "st-1",
                    "start_time": self.end.isoformat(),
                    "end_time": self.start.isoformat(),
                    "connector_type": "CCS2",
                },
            )
            self.assertEqual(bad_window.status_code, 400)

            inactive = self.client.post(
                "/bookings",
                headers={"Authorization": "Bearer tok-driver-1"},
                json={
                    "station_id": "st-inactive",
                    "start_time": self.start.isoformat(),
                    "end_time": self.end.isoformat(),
                    "connector_type": "Type 2",
                },
            )
            self.assertEqual(inactive.status_code, 400)

        self._run_with_mock(_run)


if __name__ == "__main__":
    unittest.main()
