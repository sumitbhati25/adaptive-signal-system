"""Optional server-side YOLOv8 + OpenCV inference service for browser camera uploads."""

import importlib.util
import os
import threading
from typing import Any, Dict, List, Optional, Tuple

LANES: Tuple[str, ...] = ("North", "East", "South", "West")

COCO_VEHICLE_MAP = {
    2: "cars",
    3: "bikes",
    5: "buses",
    7: "trucks",
}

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

EMERGENCY_CLASSES = {"fire_truck", "ambulance", "police"}

DEFAULT_LANE_ROIS_NORM = {
    "North": [(0.35, 0.0), (0.65, 0.0), (0.65, 0.40), (0.35, 0.40)],
    "East": [(0.60, 0.35), (1.0, 0.35), (1.0, 0.65), (0.60, 0.65)],
    "South": [(0.35, 0.60), (0.65, 0.60), (0.65, 1.0), (0.35, 1.0)],
    "West": [(0.0, 0.35), (0.40, 0.35), (0.40, 0.65), (0.0, 0.65)],
}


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


def _packages_available() -> bool:
    return all(
        importlib.util.find_spec(pkg) is not None
        for pkg in ("cv2", "numpy", "ultralytics")
    )


class VisionInferenceService:
    """Lazily loads YOLOv8 to analyze JPEG frames uploaded directly from any browser."""

    def __init__(
        self,
        model_path: Optional[str] = None,
        conf_threshold: float = 0.35,
        imgsz: int = 640,
    ) -> None:
        self.model_path = model_path or os.getenv("ASS_YOLO_MODEL", "yolov8n.pt")
        self.conf_threshold = float(os.getenv("ASS_YOLO_CONF", str(conf_threshold)))
        self.imgsz = int(os.getenv("ASS_YOLO_IMGSZ", str(imgsz)))
        self._model = None
        self._lock = threading.Lock()
        self._load_error: Optional[str] = None
        self._available = _packages_available()

    @property
    def available(self) -> bool:
        return self._available and self._load_error is None

    @property
    def status_reason(self) -> Optional[str]:
        if not self._available:
            return "Install fastapi-backend/requirements-vision.txt to enable server-side YOLOv8 detection"
        return self._load_error

    def _ensure_model(self):
        if self._model is not None:
            return self._model
        with self._lock:
            if self._model is not None:
                return self._model
            try:
                from ultralytics import YOLO

                self._model = YOLO(self.model_path)
                self._load_error = None
                return self._model
            except Exception as exc:
                self._load_error = f"Failed to load YOLO model '{self.model_path}': {exc}"
                raise RuntimeError(self._load_error) from exc

    def _evaluate_health(self, cv2, np, frame) -> Dict[str, Any]:
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        brightness = float(np.mean(gray))
        blur = float(cv2.Laplacian(gray, cv2.CV_64F).var())
        if brightness > 235:
            status = "GLARE"
        elif brightness < 20:
            status = "OFFLINE"
        elif blur < 20 and brightness > 150:
            status = "FOG"
        else:
            status = "NORMAL"
        return {
            "status": status,
            "brightness": round(brightness, 1),
            "blur": round(blur, 1),
        }

    def _assign_lane(self, cv2, cx: float, cy: float, rois: Dict[str, Any]) -> str:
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

    def detect_jpeg(
        self,
        jpeg_bytes: bytes,
        active_phase: str = "North",
        signal_state: str = "GREEN",
        annotate: bool = False,
    ) -> Dict[str, Any]:
        """Decode a JPEG frame, run YOLOv8 vehicle detection, and map counts to 4-way lanes."""
        if not self._available:
            raise RuntimeError(self.status_reason or "YOLO dependencies unavailable")

        import cv2
        import numpy as np

        arr = np.frombuffer(jpeg_bytes, dtype=np.uint8)
        frame = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        if frame is None:
            raise ValueError("Unable to decode JPEG image")

        height, width = frame.shape[:2]
        rois = {
            lane: np.array([[int(x * width), int(y * height)] for x, y in pts], dtype=np.int32)
            for lane, pts in DEFAULT_LANE_ROIS_NORM.items()
        }

        health = self._evaluate_health(cv2, np, frame)
        lane_counts: Dict[str, Dict[str, Any]] = {lane: _empty_lane_detection() for lane in LANES}
        detections: List[Dict[str, Any]] = []
        annotated = frame.copy() if annotate else None

        if annotate and annotated is not None:
            for lane, poly in rois.items():
                if lane == active_phase:
                    color = (129, 185, 16) if signal_state == "GREEN" else (36, 191, 251)
                    thickness = 3
                else:
                    color = (148, 163, 184)
                    thickness = 2
                cv2.polylines(annotated, [poly], isClosed=True, color=color, thickness=thickness)
                cx, cy = poly.mean(axis=0).astype(int)
                cv2.putText(
                    annotated,
                    lane.upper(),
                    (max(10, cx - 28), max(24, cy)),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.55,
                    color,
                    2,
                )

        if health["status"] == "NORMAL":
            model = self._ensure_model()
            with self._lock:
                results = model(frame, conf=self.conf_threshold, imgsz=self.imgsz, verbose=False)[0]
            names = getattr(results, "names", None) or getattr(model, "names", {})

            for box in results.boxes:
                cls_id = int(box.cls[0])
                raw_name = str(names.get(cls_id, "")).strip().lower()
                mapped_key = CUSTOM_CLASS_MAP.get(raw_name) or COCO_VEHICLE_MAP.get(cls_id)
                if not mapped_key:
                    continue

                x1, y1, x2, y2 = box.xyxy[0].tolist()
                conf = float(box.conf[0]) if box.conf is not None else 0.0
                cx = (x1 + x2) / 2.0
                cy = (y1 + y2) / 2.0
                lane = self._assign_lane(cv2, cx, cy, rois)
                is_emergency = mapped_key in EMERGENCY_CLASSES

                if is_emergency:
                    lane_counts[lane]["emergency"] = True
                    lane_counts[lane]["emergencyCounts"][mapped_key] += 1
                    if not lane_counts[lane]["emergencyType"]:
                        lane_counts[lane]["emergencyType"] = mapped_key
                else:
                    lane_counts[lane][mapped_key] += 1

                detections.append(
                    {
                        "label": mapped_key,
                        "lane": lane,
                        "conf": round(conf, 2),
                        "emergency": is_emergency,
                        "x1": round(max(0.0, min(1.0, x1 / width)), 4),
                        "y1": round(max(0.0, min(1.0, y1 / height)), 4),
                        "x2": round(max(0.0, min(1.0, x2 / width)), 4),
                        "y2": round(max(0.0, min(1.0, y2 / height)), 4),
                    }
                )

                if annotated is not None:
                    box_color = (0, 0, 255) if is_emergency else (153, 211, 52)
                    cv2.rectangle(annotated, (int(x1), int(y1)), (int(x2), int(y2)), box_color, 2)
                    cv2.putText(
                        annotated,
                        f"{mapped_key} ({lane[0]})",
                        (int(x1), max(18, int(y1) - 6)),
                        cv2.FONT_HERSHEY_SIMPLEX,
                        0.45,
                        box_color,
                        1,
                    )

        annotated_jpeg: Optional[bytes] = None
        if annotated is not None:
            ok, buf = cv2.imencode(".jpg", annotated, [int(cv2.IMWRITE_JPEG_QUALITY), 75])
            if ok:
                annotated_jpeg = buf.tobytes()

        return {
            "frameWidth": width,
            "frameHeight": height,
            "cameraHealth": health,
            "lanes": lane_counts,
            "detections": detections,
            "annotatedJpeg": annotated_jpeg,
        }
