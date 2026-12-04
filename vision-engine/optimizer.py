WEIGHTS = {"cars": 1.0, "bikes": 0.7, "buses": 2.0, "trucks": 2.0}
EMISSION_FACTORS = {"cars": 1.0, "bikes": 0.4, "buses": 3.2, "trucks": 3.8}

def compute_signal_plan(lanes, camera_status="NORMAL", emission_weight=0.3, cycle_budget=120):
    results = {}
    total_combined = 0.0

    for direction, counts in lanes.items():
        density = (
            counts["cars"] * WEIGHTS["cars"]
            + counts["bikes"] * WEIGHTS["bikes"]
            + counts["buses"] * WEIGHTS["buses"]
            + counts["trucks"] * WEIGHTS["trucks"]
        )

        raw_emission = (
            counts["cars"] * EMISSION_FACTORS["cars"]
            + counts["bikes"] * EMISSION_FACTORS["bikes"]
            + counts["buses"] * EMISSION_FACTORS["buses"]
            + counts["trucks"] * EMISSION_FACTORS["trucks"]
        )
        emission_pressure = round((raw_emission * (counts["wait"] / 60.0)) / 10.0, 1)

        combined = (1.0 - emission_weight) * density + emission_weight * emission_pressure
        results[direction] = {
            **counts,
            "density": round(density, 2),
            "emissionPressure": emission_pressure,
            "combined": combined,
        }
        total_combined += combined

    for direction, data in results.items():
        if camera_status != "NORMAL":
            data["green"] = 30
        elif data.get("emergency"):
            data["green"] = 60
        else:
            share = (data["combined"] / total_combined) if total_combined > 0 else 0.25
            data["green"] = max(10, min(60, round(share * cycle_budget)))

    return results
