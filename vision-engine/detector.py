"""YOLOv8 + OpenCV real-time vehicle detection, lane-wise counting, and MJPEG streaming pipeline."""

import argparse
import os
import random
import time
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urlparse, urlunparse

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


def _derive_camera_url(backend_ingest_url: str) -> str:
    """Derive the FastAPI /api/camera/frame URL from the configured ingest URL."""
    parsed = urlparse(backend_ingest_url)
    if not parsed.scheme or not parsed.netloc:
        return "http://localhost:8000/api/camera/frame"
    return urlunparse((parsed.scheme, parsed.netloc, "/api/camera/frame", "", "", ""))


def _is_live_source(source: str) -> bool:
    """Return True if source is a camera index or network stream rather than a video file."""
    src = str(source).strip()
    if src.isdigit():
        return True
    lowered = src.lower()
    return lowered.startswith(("rtsp://", "rtsps://", "http://", "https://"))


def _resolve_model_path(model_path: str) -> str:
    """Guard against empty 0-byte placeholder weight files."""
    if os.path.exists(model_path) and os.path.getsize(model_path) == 0:
        if os.path.basename(model_path) == "yolov8n.pt":
            print(f"[VisionEngine] Removing empty placeholder weights file: {model_path}")
            os.remove(model_path)
            return "yolov8n.pt"
        raise RuntimeError(
            f"Model weights file is empty (0 bytes): {model_path}. "
            "Pass a valid YOLOv8 .pt file with --model."
        )
    return model_path


def _open_capture(source: str) -> cv2.VideoCapture:
    """Open a webcam, RTSP/HTTP stream, or local video file with minimal buffering."""
    video_arg: Any = int(source) if str(source).strip().isdigit() else source
    cap = cv2.VideoCapture(video_arg)
    if not cap.isOpened():
        raise RuntimeError(
            f"Unable to open video source: {source}. "
            "Tip: run `python3 detector.py --list-cameras` to check available camera indices, "
            "and ensure macOS Camera permission is granted to your terminal."
        )
    cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
    return cap


def list_cameras(max_index: int = 5) -> List[int]:
    """Probe local camera indices and print which ones can be opened."""
    available: List[int] = []
    for idx in range(max_index + 1):
        cap = cv2.VideoCapture(idx)
        if cap.isOpened():
            ret, frame = cap.read()
            if ret and frame is not None:
                h, w = frame.shape[:2]
                print(f"[Camera {idx}] AVAILABLE ({w}x{h})")
                available.append(idx)
            else:
                print(f"[Camera {idx}] OPENED (no frame returned)")
            cap.release()
    if not available:
        print("No working cameras detected. Check USB/Continuity Camera connection and OS permissions.")
    return available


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


def _encode_jpeg(frame: np.ndarray, max_width: int = 960, quality: int = 75) -> Optional[bytes]:
    """Resize large frames and encode to JPEG bytes for low-latency dashboard streaming."""
    height, width = frame.shape[:2]
    if width > max_width:
        scale = max_width / float(width)
        frame = cv2.resize(frame, (max_width, max(1, int(height * scale))), interpolation=cv2.INTER_AREA)
    ok, buf = cv2.imencode(".jpg", frame, [int(cv2.IMWRITE_JPEG_QUALITY), int(quality)])
    if not ok:
        return None
    return buf.tobytes()


def _draw_hud(
    annotated: np.ndarray,
    active_phase: str,
    signal_state: str,
    remaining_sec: int,
    health: Dict[str, Any],
    lane_counts: Dict[str, Dict[str, Any]],
) -> np.ndarray:
    """Overlay signal state, camera health, and per-lane counts on the video frame."""
    height, width = annotated.shape[:2]
    overlay = annotated.copy()
    bar_h = min(44, max(34, int(height * 0.08)))
    cv2.rectangle(overlay, (0, 0), (width, bar_h), (15, 23, 42), -1)
    cv2.addWeighted(overlay, 0.72, annotated, 0.28, 0, annotated)

    status = health.get("status", "NORMAL")
    state_color = (
        (129, 185, 16)
        if signal_state == "GREEN"
        else (36, 191, 251)
        if signal_state == "YELLOW"
        else (68, 68, 239)
    )
    cv2.circle(annotated, (18, bar_h // 2), 6, state_color, -1)
    cv2.putText(
        annotated,
        f"{active_phase.upper()} {signal_state} ({remaining_sec}s)",
        (32, bar_h // 2 + 5),
        cv2.FONT_HERSHEY_SIMPLEX,
        0.55,
        (248, 250, 252),
        2,
    )

    counts_summary = "  ".join(
        f"{lane[0]}:{lane_counts[lane]['cars'] + lane_counts[lane]['bikes'] + lane_counts[lane]['buses'] + lane_counts[lane]['trucks']}"
        for lane in LANES
    )
    health_color = (153, 211, 52) if status == "NORMAL" else (60, 146, 251)
    cv2.putText(
        annotated,
        f"{counts_summary}  |  CAM:{status}",
        (max(240, width - 340), bar_h // 2 + 5),
        cv2.FONT_HERSHEY_SIMPLEX,
        0.48,
        health_color,
        1,
    )
    return annotated


class VehicleDetector:
    """Encapsulates YOLOv8 vehicle & emergency detection with lane-wise ROI aggregation."""

    def __init__(self, model_path: str = YOLO_MODEL_PATH, conf_threshold: float = 0.35, imgsz: int = 640):
        from ultralytics import YOLO

        resolved = _resolve_model_path(model_path)
        self.model = YOLO(resolved)
        self.conf_threshold = conf_threshold
        self.imgsz = imgsz

    def detect_lanes(
        self,
        frame: np.ndarray,
        draw: bool = False,
        active_phase: Optional[str] = None,
        signal_state: str = "GREEN",
    ) -> Tuple[Dict[str, Dict[str, Any]], np.ndarray]:
        """Run YOLOv8 inference on a frame and aggregate counts per 4-way lane ROI."""
        height, width = frame.shape[:2]
        rois = _scale_rois(width, height)
        lane_counts: Dict[str, Dict[str, Any]] = {lane: _empty_lane_detection() for lane in LANES}

        results = self.model(frame, conf=self.conf_threshold, imgsz=self.imgsz, verbose=False)[0]
        names = getattr(results, "names", None) or getattr(self.model, "names", {})
        annotated = frame.copy() if draw else frame

        if draw:
            for lane, poly in rois.items():
                if lane == active_phase:
                    roi_color = (129, 185, 16) if signal_state == "GREEN" else (36, 191, 251)
                    thickness = 3
                else:
                    roi_color = (148, 163, 184)
                    thickness = 2
                cv2.polylines(annotated, [poly], isClosed=True, color=roi_color, thickness=thickness)
                cx, cy = poly.mean(axis=0).astype(int)
                cv2.putText(
                    annotated,
                    lane.upper(),
                    (max(10, cx - 28), max(55, cy)),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.55,
                    roi_color,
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
                color = (0, 0, 255) if mapped_key in ("fire_truck", "ambulance", "police") else (153, 211, 52)
                cv2.rectangle(annotated, (int(x1), int(y1)), (int(x2), int(y2)), color, 2)
                cv2.putText(
                    annotated,
                    f"{mapped_key} ({lane[0]})",
                    (int(x1), max(52, int(y1) - 6)),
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
    camera_url: Optional[str] = None,
    model_path: str = YOLO_MODEL_PATH,
    simulate: bool = False,
    show: bool = False,
    stream: bool = True,
    tick_seconds: float = 1.0,
    stream_fps: float = 8.0,
    conf_threshold: float = 0.35,
    imgsz: int = 640,
) -> None:
    """Continuously detect vehicles, compute adaptive plans, and stream video + telemetry to FastAPI."""
    detector = None if simulate else VehicleDetector(model_path=model_path, conf_threshold=conf_threshold, imgsz=imgsz)
    health_monitor = CameraHealthMonitor()
    resolved_camera_url = camera_url or _derive_camera_url(backend_url)
    live_source = _is_live_source(source)
    should_draw = (show or stream) and not simulate

    cap = None
    if not simulate:
        cap = _open_capture(source)

    session = requests.Session()
    wait_timers = {"North": 40, "East": 75, "South": 110, "West": 60}
    directions: List[str] = list(LANES)
    phase_idx = 0
    remaining_sec = 30
    signal_state = "GREEN"
    step = 0
    consecutive_read_failures = 0

    min_frame_interval = 1.0 / max(1.0, stream_fps)
    last_tick_ts = 0.0
    last_stream_ts = 0.0
    last_warn_ts = 0.0
    last_health: Dict[str, Any] = {"status": "NORMAL", "brightness": 128.0, "blur": 140.0}
    last_lane_detections: Dict[str, Dict[str, Any]] = {lane: _empty_lane_detection() for lane in LANES}
    last_annotated: Optional[np.ndarray] = None

    mode_label = "SIMULATE" if simulate else f"YOLOv8 (source={source})"
    print(f"[VisionEngine] Starting {mode_label} -> telemetry: {backend_url}")
    if stream and not simulate:
        print(f"[VisionEngine] Streaming annotated frames (~{stream_fps:.0f} FPS) -> {resolved_camera_url}")

    try:
        while True:
            now = time.monotonic()

            if simulate:
                step += 1
                last_health = {"status": "NORMAL", "brightness": 128.0, "blur": 140.0}
                last_lane_detections = _generate_simulated_detections(step)
                should_tick = True
            else:
                assert cap is not None and detector is not None
                ret, frame = cap.read()
                if not ret or frame is None:
                    if not live_source:
                        cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
                        time.sleep(0.05)
                        continue

                    consecutive_read_failures += 1
                    if now - last_warn_ts > 3.0:
                        print(f"[Warn] Lost frame from camera source '{source}' (retry #{consecutive_read_failures})")
                        last_warn_ts = now
                    if consecutive_read_failures >= 30:
                        cap.release()
                        time.sleep(1.0)
                        try:
                            cap = _open_capture(source)
                            consecutive_read_failures = 0
                            print(f"[VisionEngine] Reconnected to camera source: {source}")
                        except RuntimeError:
                            pass
                    else:
                        time.sleep(0.1)
                    continue

                consecutive_read_failures = 0
                active_phase = directions[phase_idx]
                should_tick = (now - last_tick_ts) >= tick_seconds
                should_infer = (now - last_stream_ts) >= min_frame_interval or should_tick

                if should_infer:
                    last_health = health_monitor.evaluate(frame)
                    if last_health["status"] == "NORMAL":
                        last_lane_detections, annotated_frame = detector.detect_lanes(
                            frame,
                            draw=should_draw,
                            active_phase=active_phase,
                            signal_state=signal_state,
                        )
                    else:
                        last_lane_detections = {lane: _empty_lane_detection() for lane in LANES}
                        annotated_frame = frame.copy() if should_draw else frame

                    if should_draw and annotated_frame is not None:
                        _draw_hud(
                            annotated_frame,
                            active_phase=active_phase,
                            signal_state=signal_state,
                            remaining_sec=remaining_sec,
                            health=last_health,
                            lane_counts=last_lane_detections,
                        )
                    last_annotated = annotated_frame

                    if stream and annotated_frame is not None and (now - last_stream_ts) >= min_frame_interval:
                        jpeg_bytes = _encode_jpeg(annotated_frame)
                        if jpeg_bytes:
                            try:
                                session.post(
                                    resolved_camera_url,
                                    data=jpeg_bytes,
                                    headers={"Content-Type": "image/jpeg"},
                                    timeout=0.75,
                                )
                            except requests.RequestException as exc:
                                if now - last_warn_ts > 5.0:
                                    print(f"[Warn] Camera stream endpoint unreachable ({resolved_camera_url}): {exc}")
                                    last_warn_ts = now
                        last_stream_ts = now

                if show and last_annotated is not None:
                    cv2.imshow("Adaptive Signal System - YOLOv8", last_annotated)
                    if cv2.waitKey(1) & 0xFF == ord("q"):
                        break

            if should_tick:
                last_tick_ts = now
                lanes_input = {
                    lane: {**last_lane_detections[lane], "wait": wait_timers[lane]} for lane in LANES
                }
                plan = compute_signal_plan(lanes_input, camera_status=last_health["status"])
                optimized_lanes = plan["lanes"]

                priority_dir = plan["priorityDirection"]
                active_phase = directions[phase_idx]
                if (
                    last_health["status"] == "NORMAL"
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
                    "cameraHealth": last_health,
                    "lanes": optimized_lanes,
                    "emergencyAlert": plan["emergencyAlert"],
                    "totalEstimatedEmissionsGrams": plan["totalEstimatedEmissionsGrams"],
                }

                try:
                    session.post(backend_url, json=payload, timeout=1.5)
                except requests.RequestException as exc:
                    if now - last_warn_ts > 5.0:
                        print(f"[Warn] FastAPI backend unreachable ({backend_url}): {exc}")
                        last_warn_ts = now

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

            if simulate:
                time.sleep(tick_seconds)
            else:
                time.sleep(0.01)
    finally:
        session.close()
        if cap is not None:
            cap.release()
        if show:
            cv2.destroyAllWindows()


def main() -> None:
    parser = argparse.ArgumentParser(description="Adaptive Signal System YOLOv8 Vision Pipeline")
    parser.add_argument("--source", default=VIDEO_SOURCE, help="Camera index (0, 1, ...) or video/RTSP/HTTP path")
    parser.add_argument("--model", default=YOLO_MODEL_PATH, help="Path to YOLOv8 weights (.pt)")
    parser.add_argument("--backend-url", default=BACKEND_INGEST_URL, help="FastAPI ingest URL")
    parser.add_argument(
        "--camera-url",
        default=None,
        help="Optional override for FastAPI camera frame upload URL (defaults to <backend>/api/camera/frame)",
    )
    parser.add_argument(
        "--simulate",
        action="store_true",
        help="Run with synthetic multi-lane traffic instead of a camera feed",
    )
    parser.add_argument("--show", action="store_true", help="Display annotated OpenCV desktop window")
    parser.add_argument(
        "--no-stream",
        action="store_true",
        help="Disable streaming annotated JPEG frames to the FastAPI dashboard endpoint",
    )
    parser.add_argument("--stream-fps", type=float, default=8.0, help="Target FPS for dashboard video stream")
    parser.add_argument("--conf", type=float, default=0.35, help="YOLO confidence threshold")
    parser.add_argument("--imgsz", type=int, default=640, help="YOLO inference image size")
    parser.add_argument("--interval", type=float, default=1.0, help="Telemetry & signal tick interval in seconds")
    parser.add_argument("--list-cameras", action="store_true", help="List available local camera indices and exit")
    args = parser.parse_args()

    if args.list_cameras:
        list_cameras()
        return

    run_pipeline(
        source=args.source,
        backend_url=args.backend_url,
        camera_url=args.camera_url,
        model_path=args.model,
        simulate=args.simulate,
        show=args.show,
        stream=not args.no_stream,
        tick_seconds=args.interval,
        stream_fps=args.stream_fps,
        conf_threshold=args.conf,
        imgsz=args.imgsz,
    )


if __name__ == "__main__":
    main()
