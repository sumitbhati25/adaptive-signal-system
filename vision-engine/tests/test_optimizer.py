"""Unit tests for adaptive signal optimization, emissions estimation, and emergency priority."""

import os
import sys
import unittest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from optimizer import compute_signal_plan, estimate_lane_metrics  # noqa: E402


class TestOptimizer(unittest.TestCase):
    def test_density_and_emissions_increase_with_wait_time(self):
        short_wait = estimate_lane_metrics(
            {"cars": 5, "bikes": 2, "buses": 1, "trucks": 2, "wait": 10}
        )
        long_wait = estimate_lane_metrics(
            {"cars": 5, "bikes": 2, "buses": 1, "trucks": 2, "wait": 120}
        )
        self.assertEqual(short_wait["density"], long_wait["density"])
        self.assertGreater(long_wait["estimatedEmissionsGrams"], short_wait["estimatedEmissionsGrams"])
        self.assertGreater(long_wait["emissionPressure"], short_wait["emissionPressure"])

    def test_dynamic_green_allocation_favors_heavier_lane(self):
        lanes = {
            "North": {"cars": 20, "bikes": 10, "buses": 6, "trucks": 8, "wait": 180},
            "East": {"cars": 2, "bikes": 1, "buses": 0, "trucks": 0, "wait": 15},
            "South": {"cars": 8, "bikes": 4, "buses": 1, "trucks": 1, "wait": 60},
            "West": {"cars": 4, "bikes": 3, "buses": 1, "trucks": 0, "wait": 45},
        }
        plan = compute_signal_plan(lanes)
        self.assertGreater(plan["lanes"]["North"]["green"], plan["lanes"]["East"]["green"])
        self.assertGreaterEqual(plan["lanes"]["East"]["green"], 10)
        self.assertLessEqual(plan["lanes"]["North"]["green"], 60)

    def test_emergency_priority_fire_truck_beats_ambulance_beats_police(self):
        # All three present simultaneously
        lanes = {
            "North": {"cars": 10, "bikes": 5, "buses": 1, "trucks": 1, "wait": 200, "emergencyType": "police"},
            "East": {"cars": 5, "bikes": 2, "buses": 0, "trucks": 0, "wait": 50, "emergencyType": "ambulance"},
            "South": {"cars": 2, "bikes": 1, "buses": 0, "trucks": 0, "wait": 10, "emergencyType": "fire_truck"},
            "West": {"cars": 8, "bikes": 4, "buses": 2, "trucks": 2, "wait": 150},
        }
        plan = compute_signal_plan(lanes)
        self.assertEqual(plan["priorityDirection"], "South")
        self.assertEqual(plan["emergencyAlert"]["vehicleType"], "fire_truck")
        self.assertEqual(plan["lanes"]["South"]["green"], 60)

        # Remove fire_truck -> Ambulance in East must beat Police in North
        lanes["South"]["emergencyType"] = None
        plan_no_fire = compute_signal_plan(lanes)
        self.assertEqual(plan_no_fire["priorityDirection"], "East")
        self.assertEqual(plan_no_fire["emergencyAlert"]["vehicleType"], "ambulance")

        # Remove ambulance -> Police in North must win
        lanes["East"]["emergencyType"] = None
        plan_police = compute_signal_plan(lanes)
        self.assertEqual(plan_police["priorityDirection"], "North")
        self.assertEqual(plan_police["emergencyAlert"]["vehicleType"], "police")

    def test_camera_fault_triggers_fallback_timing(self):
        lanes = {
            "North": {"cars": 20, "bikes": 10, "buses": 5, "trucks": 5, "wait": 200},
            "East": {"cars": 1, "bikes": 0, "buses": 0, "trucks": 0, "wait": 10},
            "South": {"cars": 5, "bikes": 5, "buses": 0, "trucks": 0, "wait": 40},
            "West": {"cars": 5, "bikes": 5, "buses": 0, "trucks": 0, "wait": 40},
        }
        plan = compute_signal_plan(lanes, camera_status="FOG")
        for lane in plan["lanes"].values():
            self.assertEqual(lane["green"], 30)


if __name__ == "__main__":
    unittest.main()
