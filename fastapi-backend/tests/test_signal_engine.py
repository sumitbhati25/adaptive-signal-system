"""Unit tests for the FastAPI backend SignalEngine and Firebase fallback behavior."""

import os
import sys
import unittest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.services.firebase_service import FirebaseService  # noqa: E402
from app.services.signal_engine import SignalEngine  # noqa: E402


class TestSignalEngine(unittest.TestCase):
    def test_firebase_service_graceful_fallback_without_credentials(self):
        service = FirebaseService(credentials_path="", database_url="")
        self.assertFalse(service.enabled)
        service.sync_live_state({"ok": True})
        self.assertEqual(service.get_recent_alerts(), [])

    def test_emergency_priority_hierarchy_on_override(self):
        engine = SignalEngine()
        # Trigger Police in North
        state, alert1 = engine.apply_override({"emergencyDirection": "North", "emergencyType": "police"})
        self.assertEqual(state["activePhase"], "North")
        self.assertEqual(alert1["vehicleType"], "police")

        # Trigger Ambulance in East -> must preempt Police in North
        state, alert2 = engine.apply_override({"emergencyDirection": "East", "emergencyType": "ambulance"})
        self.assertEqual(state["activePhase"], "East")
        self.assertEqual(alert2["vehicleType"], "ambulance")

        # Trigger Fire Truck in West -> must preempt Ambulance in East
        state, alert3 = engine.apply_override({"emergencyDirection": "West", "emergencyType": "fire_truck"})
        self.assertEqual(state["activePhase"], "West")
        self.assertEqual(alert3["vehicleType"], "fire_truck")
        self.assertEqual(len(alert3["competingEmergencies"]), 3)

    def test_ingest_updates_density_emissions_and_green_timings(self):
        engine = SignalEngine()
        payload = {
            "activePhase": "South",
            "signalState": "GREEN",
            "remainingSeconds": 25,
            "cameraHealth": {"status": "NORMAL", "brightness": 120.0, "blur": 110.0},
            "lanes": {
                "North": {"cars": 3, "bikes": 2, "buses": 0, "trucks": 0, "wait": 20},
                "East": {"cars": 5, "bikes": 4, "buses": 1, "trucks": 1, "wait": 45},
                "South": {"cars": 18, "bikes": 10, "buses": 5, "trucks": 6, "wait": 150},
                "West": {"cars": 4, "bikes": 2, "buses": 1, "trucks": 0, "wait": 35},
            },
        }
        state, alert = engine.ingest(payload)
        self.assertIsNone(alert)
        self.assertGreater(state["totalEstimatedEmissionsGrams"], 0)
        self.assertGreater(state["lanes"]["South"]["green"], state["lanes"]["North"]["green"])
        self.assertEqual(state["lanes"]["South"]["densityLevel"], "CRITICAL")


if __name__ == "__main__":
    unittest.main()
