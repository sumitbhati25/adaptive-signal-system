"""Adaptive signal timing optimizer, emission estimator, and emergency preemptor."""

from typing import Any, Dict, List, Optional, Tuple

from config import (
    CYCLE_BUDGET_SEC,
    EMERGENCY_LABELS,
    EMERGENCY_PRIORITY,
    EMISSION_FACTORS_GPS,
    EMISSION_PRESSURE_FACTORS,
    FALLBACK_GREEN_SEC,
    MAX_GREEN_SEC,
    MIN_GREEN_SEC,
    VEHICLE_WEIGHTS,
)


def classify_density_level(density: float) -> str:
    """Map numeric weighted vehicle density to a human-readable congestion level."""
    if density >= 45:
        return "CRITICAL"
    if density >= 25:
        return "HIGH"
    if density >= 12:
        return "MODERATE"
    return "LOW"


def normalize_emergency_type(lane_data: Dict[str, Any]) -> Optional[str]:
    """Extract normalized emergency type ('fire_truck', 'ambulance', 'police') if present."""
    raw_type = lane_data.get("emergencyType")
    if isinstance(raw_type, str):
        key = raw_type.strip().lower().replace(" ", "_")
        if key in EMERGENCY_PRIORITY:
            return key

    # Backward compatibility with boolean `emergency` flag
    if lane_data.get("emergency"):
        return "ambulance"

    # Support per-class counts if provided (pick highest priority present)
    counts = lane_data.get("emergencyCounts") or {}
    best_type: Optional[str] = None
    best_rank = 0
    for em_type, rank in EMERGENCY_PRIORITY.items():
        if counts.get(em_type, 0) > 0 and rank > best_rank:
            best_type = em_type
            best_rank = rank
    return best_type


def select_highest_priority_emergency(
    lanes: Dict[str, Dict[str, Any]],
) -> Tuple[Optional[str], Optional[str], int]:
    """
    Determine which lane holds the highest-priority emergency vehicle.

    Strict order: Fire Truck (3) > Ambulance (2) > Police (1).
    Ties are broken by waiting time (higher wait wins), then density.
    """
    winner_dir: Optional[str] = None
    winner_type: Optional[str] = None
    winner_rank = 0
    winner_tie = (-1.0, -1.0)

    for direction, data in lanes.items():
        em_type = normalize_emergency_type(data)
        if not em_type:
            continue
        rank = EMERGENCY_PRIORITY[em_type]
        tie = (float(data.get("wait", 0)), float(data.get("density", 0)))
        if rank > winner_rank or (rank == winner_rank and tie > winner_tie):
            winner_dir = direction
            winner_type = em_type
            winner_rank = rank
            winner_tie = tie

    return winner_dir, winner_type, winner_rank


def estimate_lane_metrics(lane_data: Dict[str, Any]) -> Dict[str, Any]:
    """Calculate density, idling CO2 emissions (grams), and emission pressure for one lane."""
    cars = int(lane_data.get("cars", 0) or 0)
    bikes = int(lane_data.get("bikes", 0) or 0)
    buses = int(lane_data.get("buses", 0) or 0)
    trucks = int(lane_data.get("trucks", 0) or 0)
    wait_sec = max(0, int(lane_data.get("wait", 0) or 0))

    density = round(
        cars * VEHICLE_WEIGHTS["cars"]
        + bikes * VEHICLE_WEIGHTS["bikes"]
        + buses * VEHICLE_WEIGHTS["buses"]
        + trucks * VEHICLE_WEIGHTS["trucks"],
        2,
    )

    # Idling emission rate in grams CO2/sec across all queued vehicles
    idle_rate_gps = (
        cars * EMISSION_FACTORS_GPS["cars"]
        + bikes * EMISSION_FACTORS_GPS["bikes"]
        + buses * EMISSION_FACTORS_GPS["buses"]
        + trucks * EMISSION_FACTORS_GPS["trucks"]
    )
    # Effective idling window: at least 1s snapshot + accumulated wait time
    effective_idle_sec = max(1, wait_sec)
    estimated_emissions_g = round(idle_rate_gps * effective_idle_sec, 1)

    raw_pressure = (
        cars * EMISSION_PRESSURE_FACTORS["cars"]
        + bikes * EMISSION_PRESSURE_FACTORS["bikes"]
        + buses * EMISSION_PRESSURE_FACTORS["buses"]
        + trucks * EMISSION_PRESSURE_FACTORS["trucks"]
    )
    emission_pressure = round((raw_pressure * (wait_sec / 60.0)) / 10.0, 1)

    em_type = normalize_emergency_type(lane_data)
    total_vehicles = cars + bikes + buses + trucks + (1 if em_type else 0)

    return {
        "cars": cars,
        "bikes": bikes,
        "buses": buses,
        "trucks": trucks,
        "totalVehicles": total_vehicles,
        "wait": wait_sec,
        "density": density,
        "densityLevel": classify_density_level(density),
        "idleEmissionRateGps": round(idle_rate_gps, 2),
        "estimatedEmissionsGrams": estimated_emissions_g,
        "emissionPressure": emission_pressure,
        "emergency": em_type is not None,
        "emergencyType": em_type,
        "emergencyLabel": EMERGENCY_LABELS.get(em_type) if em_type else None,
        "emergencyPriority": EMERGENCY_PRIORITY.get(em_type, 0) if em_type else 0,
    }


def compute_signal_plan(
    lanes: Dict[str, Dict[str, Any]],
    camera_status: str = "NORMAL",
    emission_weight: float = 0.3,
    wait_weight: float = 0.2,
    cycle_budget: int = CYCLE_BUDGET_SEC,
) -> Dict[str, Any]:
    """
    Compute lane-wise metrics, dynamic green allocations, and emergency preemption.

    Returns a dictionary containing:
      - lanes: enriched per-lane metrics and allocated `green` seconds
      - priorityDirection: lane winning emergency preemption (or None)
      - emergencyAlert: structured alert payload if an emergency vehicle is present
      - totalEstimatedEmissionsGrams: total intersection idling CO2 estimate
    """
    emission_weight = max(0.0, min(1.0, float(emission_weight)))
    wait_weight = max(0.0, min(0.5, float(wait_weight)))
    density_weight = max(0.0, 1.0 - emission_weight - wait_weight)

    results: Dict[str, Dict[str, Any]] = {}
    scores: Dict[str, float] = {}
    total_score = 0.0
    total_emissions_g = 0.0

    for direction, raw_lane in lanes.items():
        metrics = estimate_lane_metrics(raw_lane)
        wait_factor = metrics["wait"] / 30.0
        combined = (
            density_weight * metrics["density"]
            + emission_weight * metrics["emissionPressure"]
            + wait_weight * wait_factor * 10.0
        )
        metrics["combinedScore"] = round(combined, 2)
        results[direction] = metrics
        scores[direction] = combined
        total_score += combined
        total_emissions_g += metrics["estimatedEmissionsGrams"]

    priority_dir, priority_type, priority_rank = select_highest_priority_emergency(results)

    active_emergencies: List[Dict[str, Any]] = []
    for direction, data in results.items():
        if data["emergency"]:
            active_emergencies.append(
                {
                    "direction": direction,
                    "type": data["emergencyType"],
                    "label": data["emergencyLabel"],
                    "priority": data["emergencyPriority"],
                    "preempted": direction == priority_dir,
                }
            )

        if camera_status != "NORMAL":
            data["green"] = FALLBACK_GREEN_SEC
        elif priority_dir is not None:
            if direction == priority_dir:
                data["green"] = MAX_GREEN_SEC
            else:
                share = (scores[direction] / total_score) if total_score > 0 else 0.25
                data["green"] = max(MIN_GREEN_SEC, min(35, round(share * (cycle_budget * 0.6))))
        else:
            share = (scores[direction] / total_score) if total_score > 0 else 0.25
            data["green"] = max(MIN_GREEN_SEC, min(MAX_GREEN_SEC, round(share * cycle_budget)))

    active_emergencies.sort(key=lambda item: item["priority"], reverse=True)

    emergency_alert = None
    if priority_dir and priority_type:
        emergency_alert = {
            "active": True,
            "direction": priority_dir,
            "vehicleType": priority_type,
            "label": EMERGENCY_LABELS[priority_type],
            "priority": priority_rank,
            "priorityOrder": "Fire Truck > Ambulance > Police",
            "message": (
                f"{EMERGENCY_LABELS[priority_type]} detected in {priority_dir} lane "
                f"(Priority {priority_rank}/3) — Immediate green corridor granted"
            ),
            "competingEmergencies": active_emergencies,
        }

    return {
        "lanes": results,
        "priorityDirection": priority_dir,
        "emergencyAlert": emergency_alert,
        "totalEstimatedEmissionsGrams": round(total_emissions_g, 1),
    }
