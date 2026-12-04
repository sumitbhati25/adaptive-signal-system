"""YOLOv8 + OpenCV real-time vehicle detection, lane-wise counting, and telemetry pipeline."""

import argparse
import random
import time
from typing import Any, Dict, List, Optional, Tuple

import cv2
import numpy as np
import requests

from camera_health import CameraHealthMonitor
from config import (
    BACKEND_INGEST_URL,
    COCO_VEHICLE_MAP,
    CUSTOM_CLASS_MAP,
    DEFAULT_LANE_ROIS_NORM,
    LANES,
    VIDEO_SOURCE,
    YELLOW_SEC,
    YOLO_MODEL_PATH,
)
from optimizer import compute_signal_plan


def _scale_rois(width: int, height: int) -> Dict[str, np.ndarray]:
    """Scale normalized [0, 1] lane polygons to frame pixel coordinates."""
    scaled: Dict[str, np.ndarray] = {}
    for lane, pts in DEFAULT_LANE_ROIS_NORM.items():
        poly = np.array([[int(x * width), int(y * height)] for x, y in pts], dtype=np.int32)
        scaled[lane] = poly
    return scaled


def _assign_lane(cx: float, cy: float, rois: Dict[str, np.ndarray]) -> str:
    """Assign a detection center (cx, cy) to the matching lane ROI or nearest quadrant."""
    for lane, poly in rois.items():
        if cv2.pointPolygonTest(poly, (float(cx), float(cy)), False) >= 0:
            return lane

    # Fallback: assign by closest polygon centroid
    best_lane = "North"
    best_dist = float("inf")
    for lane, poly in rois.items():
        centroid = poly.mean(axis=0)
        dist = float((cx - centroid[0]) ** 2 + (cy - centroid[1]) ** 2)
        if dist < best_dist:
            best_dist = dist
            best_lane = lane
    return best_lane


def _empty_lane_detection() -> Dict[str, Any]:
    return {
        "cars": 0,
        "bikes": 0,
        "buses": 0,
        "trucks": 0,
        "emergency": False,
        "emergencyType": None,
        "emergencyCounts": {"fire_truck": 0, "ambulance": 0, "police": 0},
    }


class VehicleDetector:
    """Encapsulates YOLOv8 vehicle & emergency detection with lane-wise ROI aggregation."""

    def __init__(self, model_path: str = YOLO_MODEL_PATH, conf_threshold: float = 0.35):
        from ultralytics import YOLO

        self.model = YOLO(model_path)
        self.conf_threshold = conf_threshold

    def detect_lanes(
        self, frame: np.ndarray, draw: bool = False
    ) -> Tuple[Dict[str, Dict[str, Any]], np.ndarray]:
        """Run YOLOv8 inference on a frame and aggregate counts per lane ROI."""
        height, width = frame.shape[:2]
        rois = _scale_rois(width, height)
        lane_counts: Dict[str, Dict[str, Any]] = {lane: _empty_lane_detection() for lane in LANES}

        results = self.model(frame, conf=self.conf_threshold, verbose=False)[0]
        names = getattr(results, "names", None) or getattr(self.model, "names", {})
        annotated = frame.copy() if draw else frame

        if draw:
            for lane, poly in rois.items():
                cv2.polylines(annotated, [poly], isClosed=True, color=(16, 185, 129), thickness=2)
                cx, cy = poly.mean(axis=0).astype(int)
                cv2.putText(
                    annotated,
                    lane.upper(),
                    (max(10, cx - 30), max(25, cy)),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.55,
                    (16, 185, 129),
                    2,
                )

        for box in results.boxes:
            cls_id = int(box.cls[0])
            raw_name = str(names.get(cls_id, "")).strip().lower()
            mapped_key = CUSTOM_CLASS_MAP.get(raw_name) or COCO_VEHICLE_MAP.get(cls_id)
            if not mapped_key:
                continue

            x1, y1, x2, y2 = box.xyxy[0].tolist()
            cx = (x1 + x2) / 2.0
            cy = (y1 + y2) / 2.0
            lane = _assign_lane(cx, cy, rois)

            if mapped_key in ("fire_truck", "ambulance", "police"):
                lane_counts[lane]["emergency"] = True
                lane_counts[lane]["emergencyCounts"][mapped_key] += 1
            else:
                lane_counts[lane][mapped_key] += 1

            if draw:
                color = (0, 0, 255) if mapped_key in ("fire_truck", "ambulance", "police") else (52, 211, 153)
                cv2.rectangle(annotated, (int(x1), int(y1)), (int(x2), int(y2)), color, 2)
                cv2.putText(
                    annotated,
                    f"{mapped_key} ({lane})",
                    (int(x1), max(15, int(y1) - 6)),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.45,
                    color,
                    1,
                )

        return lane_counts, annotated


def _generate_simulated_detections(step: int) -> Dict[str, Dict[str, Any]]:
    """Generate realistic multi-lane vehicle counts (including periodic emergencies) for demo/testing."""
    rng = random.Random(step // 3)
    simulated: Dict[str, Dict[str, Any]] = {}
    for lane in LANES:
        simulated[lane] = {
            "cars": rng.randint(3, 18),
            "bikes": rng.randint(2, 16),
            "buses": rng.randint(0, 5),
            "trucks": rng.randint(0, 6),
            "emergency": False,
            "emergencyType": None,
            "emergencyCounts": {"fire_truck": 0, "ambulance": 0, "police": 0},
        }

    # Periodically simulate competing emergencies to validate Fire Truck > Ambulance > Police
    cycle_pos = step % 45
    if 10 <= cycle_pos < 18:
        simulated["East"]["emergency"] = True
        simulated["East"]["emergencyType"] = "ambulance"
    elif 22 <= cycle_pos < 30:
        simulated["South"]["emergency"] = True
        simulated["South"]["emergencyType"] = "ambulance"
        simulated["West"]["emergency"] = True
        simulated["West"]["emergencyType"] = "fire_truck"
    elif 34 <= cycle_pos < 40:
        simulated["North"]["emergency"] = True
        simulated["North"]["emergencyType"] = "police"

    return simulated


def run_pipeline(
    source: str = VIDEO_SOURCE,
    backend_url: str = BACKEND_INGEST_URL,
    model_path: str = YOLO_MODEL_PATH,
    simulate: bool = False,
    show: bool = False,
    tick_seconds: float = 1.0,
) -> None:
    """Continuously detect vehicles, compute adaptive plans, and stream telemetry to FastAPI."""
    detector = None if simulate else VehicleDetector(model_path=model_path)
    health_monitor = CameraHealthMonitor()

    cap = None
    if not simulate:
        video_arg: Any = int(source) if str(source).isdigit() else source
        cap = cv2.VideoCapture(video_arg)
        if not cap.isOpened():
            raise RuntimeError(f"Unable to open video source: {source}")

    wait_timers = {"North": 40, "East": 75, "South": 110, "West": 60}
    directions: List[str] = list(LANES)
    phase_idx = 0
    remaining_sec = 30
    signal_state = "GREEN"
    step = 0

    print(
        f"[VisionEngine] Starting in {'SIMULATE' if simulate else 'YOLOv8'} mode -> {backend_url}"
    )

    try:
        while True:
            step += 1
            annotated_frame = None

            if simulate:
                health = {"status": "NORMAL", "brightness": 128.0, "blur": 140.0}
                lane_detections = _generate_simulated_detections(step)
            else:
                assert cap is not None and detector is not None
                ret, frame = cap.read()
                if not ret:
                    cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
                    time.sleep(0.1)
                    continue

                health = health_monitor.evaluate(frame)
                if health["status"] == "NORMAL":
                    lane_detections, annotated_frame = detector.detect_lanes(frame, draw=show)
                else:
                    lane_detections = {lane: _empty_lane_detection() for lane in LANES}
                    annotated_frame = frame

            lanes_input = {
                lane: {**lane_detections[lane], "wait": wait_timers[lane]} for lane in LANES
            }
            plan = compute_signal_plan(lanes_input, camera_status=health["status"])
            optimized_lanes = plan["lanes"]

            # Immediate emergency preemption if a higher-priority emergency arrives on another lane
            priority_dir = plan["priorityDirection"]
            active_phase = directions[phase_idx]
            if (
                health["status"] == "NORMAL"
                and priority_dir is not None
                and priority_dir != active_phase
            ):
                phase_idx = directions.index(priority_dir)
                active_phase = priority_dir
                signal_state = "GREEN"
                remaining_sec = optimized_lanes[active_phase]["green"]
                wait_timers[active_phase] = 0

            payload = {
                "activePhase": active_phase,
                "signalState": signal_state,
                "remainingSeconds": remaining_sec,
                "cameraHealth": health,
                "lanes": optimized_lanes,
                "emergencyAlert": plan["emergencyAlert"],
                "totalEstimatedEmissionsGrams": plan["totalEstimatedEmissionsGrams"],
            }

            try:
                requests.post(backend_url, json=payload, timeout=1.5)
            except requests.RequestException as exc:
                print(f"[Warn] FastAPI backend unreachable ({backend_url}): {exc}")

            if show and annotated_frame is not None:
                cv2.putText(
                    annotated_frame,
                    f"Phase: {active_phase} {signal_state} ({remaining_sec}s)",
                    (15, 30),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.7,
                    (52, 211, 153),
                    2,
                )
                cv2.imshow("Adaptive Signal System - YOLOv8", annotated_frame)
                if cv2.waitKey(1) & 0xFF == ord("q"):
                    break

            # Advance timers
            for lane in directions:
                if lane == active_phase and signal_state == "GREEN":
                    wait_timers[lane] = 0
                else:
                    wait_timers[lane] += 1

            remaining_sec -= 1
            if remaining_sec <= 0:
                if signal_state == "GREEN":
                    signal_state = "YELLOW"
                    remaining_sec = YELLOW_SEC
                else:
                    signal_state = "GREEN"
                    phase_idx = (phase_idx + 1) % len(directions)
                    next_dir = directions[phase_idx]
                    remaining_sec = optimized_lanes[next_dir]["green"]
                    wait_timers[next_dir] = 0

            time.sleep(tick_seconds)
    finally:
        if cap is not None:
            cap.release()
        if show:
            cv2.destroyAllWindows()


def main() -> None:
    parser = argparse.ArgumentParser(description="Adaptive Signal System YOLOv8 Vision Pipeline")
    parser.add_argument("--source", default=VIDEO_SOURCE, help="Camera index or video/RTSP path")
    parser.add_argument("--model", default=YOLO_MODEL_PATH, help="Path to YOLOv8 weights (.pt)")
    parser.add_argument("--backend-url", default=BACKEND_INGEST_URL, help="FastAPI ingest URL")
    parser.add_argument(
        "--simulate",
        action="store_true",
        help="Run with synthetic multi-lane traffic instead of a camera feed",
    )
    parser.add_argument("--show", action="store_true", help="Display annotated OpenCV window")
    parser.add_argument("--interval", type=float, default=1.0, help="Tick interval in seconds")
    args = parser.parse_args()

    run_pipeline(
        source=args.source,
        backend_url=args.backend_url,
        model_path=args.model,
        simulate=args.simulate,
        show=args.show,
        tick_seconds=args.interval,
    )


if __name__ == "__main__":
    main()
