"""Core adaptive signal optimization, emission estimation, and emergency preemption service."""

from copy import deepcopy
from datetime import datetime, timezone
import time
from typing import Any, Dict, List, Optional, Tuple
import uuid

DIRECTIONS: Tuple[str, ...] = ("North", "East", "South", "West")

VEHICLE_WEIGHTS = {"cars": 1.0, "bikes": 0.7, "buses": 2.0, "trucks": 2.0}
EMISSION_FACTORS_GPS = {"cars": 2.3, "bikes": 0.9, "buses": 7.4, "trucks": 8.8}
EMISSION_PRESSURE_FACTORS = {"cars": 1.0, "bikes": 0.4, "buses": 3.2, "trucks": 3.8}

# Strict priority order: Fire Truck > Ambulance > Police
EMERGENCY_PRIORITY = {
    "fire_truck": 3,
    "ambulance": 2,
    "police": 1,
}
EMERGENCY_LABELS = {
    "fire_truck": "Fire Truck",
    "ambulance": "Ambulance",
    "police": "Police",
}

MIN_GREEN_SEC = 10
MAX_GREEN_SEC = 60
YELLOW_SEC = 3
FALLBACK_GREEN_SEC = 30
CYCLE_BUDGET_SEC = 120

DEFAULT_LANES: Dict[str, Dict[str, Any]] = {
    "North": {"cars": 14, "bikes": 18, "buses": 4, "trucks": 5, "wait": 95, "emergency": False, "emergencyType": None},
    "East": {"cars": 7, "bikes": 7, "buses": 2, "trucks": 3, "wait": 70, "emergency": False, "emergencyType": None},
    "South": {"cars": 12, "bikes": 14, "buses": 6, "trucks": 2, "wait": 140, "emergency": False, "emergencyType": None},
    "West": {"cars": 4, "bikes": 6, "buses": 7, "trucks": 6, "wait": 185, "emergency": False, "emergencyType": None},
}


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _classify_density(density: float) -> str:
    if density >= 45:
        return "CRITICAL"
    if density >= 25:
        return "HIGH"
    if density >= 12:
        return "MODERATE"
    return "LOW"


def _normalize_emergency_type(lane: Dict[str, Any]) -> Optional[str]:
    raw_type = lane.get("emergencyType")
    if isinstance(raw_type, str):
        normalized = raw_type.strip().lower().replace(" ", "_")
        if normalized in EMERGENCY_PRIORITY:
            return normalized
    if lane.get("emergency"):
        return "ambulance"
    counts = lane.get("emergencyCounts") or {}
    best_type: Optional[str] = None
    best_rank = 0
    for em_type, rank in EMERGENCY_PRIORITY.items():
        if counts.get(em_type, 0) > 0 and rank > best_rank:
            best_type = em_type
            best_rank = rank
    return best_type


class SignalEngine:
    """Maintains intersection state, calculates timings & emissions, and tracks emergency alerts."""

    def __init__(self) -> None:
        self.recent_alerts: List[Dict[str, Any]] = []
        self.history: List[Dict[str, Any]] = []
        self._last_alert_signature: Optional[Tuple[str, str]] = None
        self.last_external_ingest_ts: float = 0.0
        self.state: Dict[str, Any] = self._build_initial_state()

    def _build_initial_state(self) -> Dict[str, Any]:
        state: Dict[str, Any] = {
            "mode": "ADAPTIVE MODE",
            "activePhase": "North",
            "signalState": "GREEN",
            "remainingSeconds": 38,
            "paused": False,
            "cameraFault": "NORMAL",
            "emissionWeight": 0.3,
            "totalEstimatedEmissionsGrams": 0.0,
            "firebaseConnected": False,
            "wsSupported": True,
            "updatedAt": _utc_now_iso(),
            "emergencyAlert": None,
            "lanes": deepcopy(DEFAULT_LANES),
            "recentAlerts": [],
        }
        self._recompute_metrics(state)
        state["remainingSeconds"] = state["lanes"][state["activePhase"]]["green"]
        return state

    def _recompute_metrics(self, state: Dict[str, Any]) -> None:
        emission_weight = max(0.0, min(1.0, float(state.get("emissionWeight", 0.3))))
        wait_weight = 0.2 if emission_weight <= 0.8 else max(0.0, 1.0 - emission_weight)
        density_weight = max(0.0, 1.0 - emission_weight - wait_weight)

        scores: Dict[str, float] = {}
        total_score = 0.0
        total_emissions_g = 0.0

        winner_dir: Optional[str] = None
        winner_type: Optional[str] = None
        winner_rank = 0
        winner_tie = (-1.0, -1.0)

        for direction, lane in state["lanes"].items():
            cars = int(lane.get("cars", 0) or 0)
            bikes = int(lane.get("bikes", 0) or 0)
            buses = int(lane.get("buses", 0) or 0)
            trucks = int(lane.get("trucks", 0) or 0)
            wait_sec = max(0, int(lane.get("wait", 0) or 0))

            density = round(
                cars * VEHICLE_WEIGHTS["cars"]
                + bikes * VEHICLE_WEIGHTS["bikes"]
                + buses * VEHICLE_WEIGHTS["buses"]
                + trucks * VEHICLE_WEIGHTS["trucks"],
                2,
            )

            idle_gps = (
                cars * EMISSION_FACTORS_GPS["cars"]
                + bikes * EMISSION_FACTORS_GPS["bikes"]
                + buses * EMISSION_FACTORS_GPS["buses"]
                + trucks * EMISSION_FACTORS_GPS["trucks"]
            )
            estimated_emissions_g = round(idle_gps * max(1, wait_sec), 1)

            raw_pressure = (
                cars * EMISSION_PRESSURE_FACTORS["cars"]
                + bikes * EMISSION_PRESSURE_FACTORS["bikes"]
                + buses * EMISSION_PRESSURE_FACTORS["buses"]
                + trucks * EMISSION_PRESSURE_FACTORS["trucks"]
            )
            emission_pressure = round((raw_pressure * (wait_sec / 60.0)) / 10.0, 1)

            em_type = _normalize_emergency_type(lane)
            lane["cars"] = cars
            lane["bikes"] = bikes
            lane["buses"] = buses
            lane["trucks"] = trucks
            lane["wait"] = wait_sec
            lane["totalVehicles"] = cars + bikes + buses + trucks + (1 if em_type else 0)
            lane["density"] = density
            lane["densityLevel"] = _classify_density(density)
            lane["idleEmissionRateGps"] = round(idle_gps, 2)
            lane["estimatedEmissionsGrams"] = estimated_emissions_g
            lane["emissionPressure"] = emission_pressure
            lane["emergency"] = em_type is not None
            lane["emergencyType"] = em_type
            lane["emergencyLabel"] = EMERGENCY_LABELS.get(em_type) if em_type else None
            lane["emergencyPriority"] = EMERGENCY_PRIORITY.get(em_type, 0) if em_type else 0

            combined = (
                density_weight * density
                + emission_weight * emission_pressure
                + wait_weight * (wait_sec / 30.0) * 10.0
            )
            lane["combinedScore"] = round(combined, 2)
            scores[direction] = combined
            total_score += combined
            total_emissions_g += estimated_emissions_g

            if em_type:
                rank = EMERGENCY_PRIORITY[em_type]
                tie = (float(wait_sec), float(density))
                if rank > winner_rank or (rank == winner_rank and tie > winner_tie):
                    winner_dir = direction
                    winner_type = em_type
                    winner_rank = rank
                    winner_tie = tie

        competing_emergencies: List[Dict[str, Any]] = []
        camera_fault = state.get("cameraFault", "NORMAL")

        for direction, lane in state["lanes"].items():
            if lane["emergency"]:
                competing_emergencies.append(
                    {
                        "direction": direction,
                        "type": lane["emergencyType"],
                        "label": lane["emergencyLabel"],
                        "priority": lane["emergencyPriority"],
                        "preempted": direction == winner_dir,
                    }
                )

            if camera_fault != "NORMAL":
                lane["green"] = FALLBACK_GREEN_SEC
            elif winner_dir is not None:
                if direction == winner_dir:
                    lane["green"] = MAX_GREEN_SEC
                else:
                    share = (scores[direction] / total_score) if total_score > 0 else 0.25
                    lane["green"] = max(MIN_GREEN_SEC, min(35, round(share * (CYCLE_BUDGET_SEC * 0.6))))
            else:
                share = (scores[direction] / total_score) if total_score > 0 else 0.25
                lane["green"] = max(MIN_GREEN_SEC, min(MAX_GREEN_SEC, round(share * CYCLE_BUDGET_SEC)))

        competing_emergencies.sort(key=lambda item: item["priority"], reverse=True)
        state["totalEstimatedEmissionsGrams"] = round(total_emissions_g, 1)
        state["updatedAt"] = _utc_now_iso()

        if winner_dir and winner_type and camera_fault == "NORMAL":
            alert_payload = {
                "id": str(uuid.uuid4())[:8],
                "timestamp": state["updatedAt"],
                "active": True,
                "direction": winner_dir,
                "vehicleType": winner_type,
                "label": EMERGENCY_LABELS[winner_type],
                "priority": winner_rank,
                "priorityOrder": "Fire Truck > Ambulance > Police",
                "message": (
                    f"{EMERGENCY_LABELS[winner_type]} in {winner_dir} lane "
                    f"(Priority {winner_rank}/3) — Immediate green corridor granted"
                ),
                "competingEmergencies": competing_emergencies,
            }
            state["emergencyAlert"] = alert_payload
            state["mode"] = f"EMERGENCY PREEMPTION ({EMERGENCY_LABELS[winner_type].upper()})"
            if state["activePhase"] != winner_dir:
                state["activePhase"] = winner_dir
                state["signalState"] = "GREEN"
                state["remainingSeconds"] = MAX_GREEN_SEC
                state["lanes"][winner_dir]["wait"] = 0

            signature = (winner_dir, winner_type)
            if self._last_alert_signature != signature:
                self._last_alert_signature = signature
                self.recent_alerts.insert(0, alert_payload)
                self.recent_alerts = self.recent_alerts[:25]
        else:
            state["emergencyAlert"] = None
            self._last_alert_signature = None
            state["mode"] = (
                "ADAPTIVE MODE" if camera_fault == "NORMAL" else f"FALLBACK ({camera_fault})"
            )

        state["recentAlerts"] = list(self.recent_alerts)

    def ingest(self, payload: Dict[str, Any]) -> Tuple[Dict[str, Any], Optional[Dict[str, Any]]]:
        """Update intersection state from YOLOv8 vision engine telemetry."""
        self.last_external_ingest_ts = time.monotonic()
        prev_alert_id = (self.state.get("emergencyAlert") or {}).get("id")

        camera_health = payload.get("cameraHealth") or {}
        camera_status = camera_health.get("status", "NORMAL")

        self.state["cameraFault"] = camera_status
        self.state["activePhase"] = payload.get("activePhase", self.state["activePhase"])
        self.state["signalState"] = payload.get("signalState", "GREEN")
        self.state["remainingSeconds"] = int(
            payload.get("remainingSeconds", self.state["remainingSeconds"])
        )

        incoming_lanes = payload.get("lanes") or {}
        for direction in DIRECTIONS:
            if direction in incoming_lanes:
                self.state["lanes"][direction] = {
                    **self.state["lanes"].get(direction, {}),
                    **incoming_lanes[direction],
                }

        self._recompute_metrics(self.state)
        self._record_history_snapshot()

        new_alert = self.state.get("emergencyAlert")
        emitted_alert = (
            new_alert if new_alert and new_alert.get("id") != prev_alert_id else None
        )
        return self.get_state(), emitted_alert

    def apply_override(
        self, payload: Dict[str, Any]
    ) -> Tuple[Dict[str, Any], Optional[Dict[str, Any]]]:
        """Apply manual dashboard overrides, emergency triggers, or simulation resets."""
        prev_alert_id = (self.state.get("emergencyAlert") or {}).get("id")

        if payload.get("reset"):
            self.recent_alerts = []
            self._last_alert_signature = None
            self.state = self._build_initial_state()
            return self.get_state(), None

        lanes_patch = payload.get("lanes")
        if isinstance(lanes_patch, dict):
            for direction, patch in lanes_patch.items():
                if direction in self.state["lanes"] and isinstance(patch, dict):
                    self.state["lanes"][direction] = {
                        **self.state["lanes"][direction],
                        **patch,
                    }

        direction = payload.get("direction")
        if direction in self.state["lanes"]:
            for key in ("cars", "bikes", "buses", "trucks", "wait"):
                if payload.get(key) is not None:
                    self.state["lanes"][direction][key] = int(payload[key])

        clear_dir = payload.get("clearEmergencyDirection")
        if clear_dir in self.state["lanes"]:
            self.state["lanes"][clear_dir]["emergency"] = False
            self.state["lanes"][clear_dir]["emergencyType"] = None

        em_dir = payload.get("emergencyDirection")
        if em_dir in self.state["lanes"]:
            em_type = payload.get("emergencyType") or "ambulance"
            lane = self.state["lanes"][em_dir]
            # Toggle off if clicking the same emergency type on the same lane
            if lane.get("emergency") and lane.get("emergencyType") == em_type:
                lane["emergency"] = False
                lane["emergencyType"] = None
            else:
                lane["emergency"] = True
                lane["emergencyType"] = em_type

        if payload.get("cameraFault"):
            self.state["cameraFault"] = payload["cameraFault"]

        if payload.get("emissionWeight") is not None:
            self.state["emissionWeight"] = float(payload["emissionWeight"])

        if payload.get("paused") is not None:
            self.state["paused"] = bool(payload["paused"])

        self._recompute_metrics(self.state)
        self._record_history_snapshot()

        new_alert = self.state.get("emergencyAlert")
        emitted_alert = (
            new_alert if new_alert and new_alert.get("id") != prev_alert_id else None
        )
        return self.get_state(), emitted_alert

    def should_auto_tick(self, external_grace_sec: float = 3.0) -> bool:
        """Return True when the backend should advance the signal phase automatically."""
        if self.state.get("paused"):
            return False
        if self.last_external_ingest_ts > 0 and (
            time.monotonic() - self.last_external_ingest_ts
        ) < external_grace_sec:
            return False
        return True

    def tick(self) -> Dict[str, Any]:
        """Advance the intersection signal state by 1 second and recalculate timings."""
        active = self.state["activePhase"]
        signal_state = self.state.get("signalState", "GREEN")

        for direction in DIRECTIONS:
            lane = self.state["lanes"][direction]
            if direction == active and signal_state == "GREEN":
                lane["wait"] = 0
                # Gradually clear queued vehicles while green is active
                if lane.get("cars", 0) > 0:
                    lane["cars"] = max(0, int(lane["cars"]) - 1)
            else:
                lane["wait"] = int(lane.get("wait", 0)) + 1

        remaining = int(self.state["remainingSeconds"]) - 1
        if remaining <= 0:
            if signal_state == "GREEN":
                self.state["signalState"] = "YELLOW"
                self.state["remainingSeconds"] = YELLOW_SEC
            else:
                self.state["signalState"] = "GREEN"
                next_idx = (DIRECTIONS.index(active) + 1) % len(DIRECTIONS)
                next_dir = DIRECTIONS[next_idx]
                self.state["activePhase"] = next_dir
                self.state["lanes"][next_dir]["wait"] = 0
                self._recompute_metrics(self.state)
                self.state["remainingSeconds"] = self.state["lanes"][next_dir]["green"]
                return self.get_state()
        else:
            self.state["remainingSeconds"] = remaining

        self._recompute_metrics(self.state)
        return self.get_state()

    def _record_history_snapshot(self) -> None:
        snapshot = {
            "timestamp": self.state["updatedAt"],
            "activePhase": self.state["activePhase"],
            "mode": self.state["mode"],
            "totalEstimatedEmissionsGrams": self.state["totalEstimatedEmissionsGrams"],
            "lanes": {
                d: {
                    "totalVehicles": l["totalVehicles"],
                    "density": l["density"],
                    "estimatedEmissionsGrams": l["estimatedEmissionsGrams"],
                    "green": l["green"],
                }
                for d, l in self.state["lanes"].items()
            },
        }
        self.history.insert(0, snapshot)
        self.history = self.history[:50]

    def get_state(self, firebase_connected: Optional[bool] = None) -> Dict[str, Any]:
        if firebase_connected is not None:
            self.state["firebaseConnected"] = firebase_connected
        return deepcopy(self.state)
