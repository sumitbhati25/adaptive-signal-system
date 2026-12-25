"""Configuration constants for the Adaptive Signal System vision engine."""

import os

BACKEND_INGEST_URL = os.getenv(
    "ASS_BACKEND_URL", "http://localhost:8000/api/traffic/ingest"
)
BACKEND_CAMERA_FRAME_URL = os.getenv(
    "ASS_CAMERA_FRAME_URL", "http://localhost:8000/api/camera/frame"
)
VIDEO_SOURCE = os.getenv("ASS_VIDEO_SOURCE", "0")
YOLO_MODEL_PATH = os.getenv("ASS_YOLO_MODEL", "yolov8n.pt")

LANES = ("North", "East", "South", "West")

# Standard COCO class IDs used by yolov8n.pt
COCO_VEHICLE_MAP = {
    2: "cars",
    3: "bikes",
    5: "buses",
    7: "trucks",
}

# Custom class-name mapping when using a fine-tuned emergency-aware YOLO model
CUSTOM_CLASS_MAP = {
    "car": "cars",
    "cars": "cars",
    "bike": "bikes",
    "motorcycle": "bikes",
    "motorbike": "bikes",
    "bicycle": "bikes",
    "bus": "buses",
    "buses": "buses",
    "truck": "trucks",
    "trucks": "trucks",
    "fire_truck": "fire_truck",
    "firetruck": "fire_truck",
    "fire truck": "fire_truck",
    "ambulance": "ambulance",
    "police": "police",
    "police_car": "police",
}

# Strict emergency priority order: Fire Truck > Ambulance > Police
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

# Passenger-car-equivalent (PCE) weights for lane density calculation
VEHICLE_WEIGHTS = {
    "cars": 1.0,
    "bikes": 0.7,
    "buses": 2.0,
    "trucks": 2.0,
}

# Idling CO2 emission factors (grams CO2 per second per idling vehicle)
EMISSION_FACTORS_GPS = {
    "cars": 2.3,
    "bikes": 0.9,
    "buses": 7.4,
    "trucks": 8.8,
}

# Relative emission pressure multipliers used in green-time scoring
EMISSION_PRESSURE_FACTORS = {
    "cars": 1.0,
    "bikes": 0.4,
    "buses": 3.2,
    "trucks": 3.8,
}

MIN_GREEN_SEC = 10
MAX_GREEN_SEC = 60
YELLOW_SEC = 3
FALLBACK_GREEN_SEC = 30
CYCLE_BUDGET_SEC = 120

# Normalized 4-way intersection ROI polygons (x_norm, y_norm in [0, 1])
# Used when a single top-down / wide-angle camera covers all four approaches.
DEFAULT_LANE_ROIS_NORM = {
    "North": [(0.35, 0.0), (0.65, 0.0), (0.65, 0.40), (0.35, 0.40)],
    "East": [(0.60, 0.35), (1.0, 0.35), (1.0, 0.65), (0.60, 0.65)],
    "South": [(0.35, 0.60), (0.65, 0.60), (0.65, 1.0), (0.35, 1.0)],
    "West": [(0.0, 0.35), (0.40, 0.35), (0.40, 0.65), (0.0, 0.65)],
}
