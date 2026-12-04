import time
import cv2
import requests
from ultralytics import YOLO
from camera_health import CameraHealthMonitor
from optimizer import compute_signal_plan

BACKEND_URL = "http://localhost:5001/api/traffic/ingest"
VIDEO_SOURCE = 0

COCO_MAP = {2: "cars", 3: "bikes", 5: "buses", 7: "trucks"}

def run_pipeline():
    model = YOLO("yolov8n.pt")
    health_monitor = CameraHealthMonitor()
    cap = cv2.VideoCapture(VIDEO_SOURCE)

    wait_timers = {"North": 120, "East": 80, "South": 210, "West": 300}
    directions = ["North", "East", "South", "West"]
    phase_idx = 0
    remaining_sec = 45

    while cap.isOpened():
        ret, frame = cap.read()
        if not ret:
            cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
            continue

        health = health_monitor.evaluate(frame)

        detections = {"cars": 0, "bikes": 0, "buses": 0, "trucks": 0, "emergency": False}
        if health["status"] == "NORMAL":
            results = model(frame, verbose=False)[0]
            for box in results.boxes:
                cls_id = int(box.cls[0])
                if cls_id in COCO_MAP:
                    detections[COCO_MAP[cls_id]] += 1

        lanes_input = {
            "North": {**detections, "wait": wait_timers["North"]},
            "East":  {"cars": 7, "bikes": 7, "buses": 2, "trucks": 3, "emergency": False, "wait": wait_timers["East"]},
            "South": {"cars": 14, "bikes": 16, "buses": 6, "trucks": 1, "emergency": False, "wait": wait_timers["South"]},
            "West":  {"cars": 2, "bikes": 6, "buses": 9, "trucks": 6, "emergency": False, "wait": wait_timers["West"]},
        }

        optimized_lanes = compute_signal_plan(lanes_input, camera_status=health["status"])

        active_phase = directions[phase_idx]
        payload = {
            "activePhase": active_phase,
            "remainingSeconds": remaining_sec,
            "cameraHealth": health,
            "lanes": optimized_lanes,
        }

        try:
            requests.post(BACKEND_URL, json=payload, timeout=1.5)
        except requests.RequestException as e:
            print(f"[Warn] Backend unreachable: {e}")

        remaining_sec -= 1
        if remaining_sec <= 0:
            phase_idx = (phase_idx + 1) % len(directions)
            next_dir = directions[phase_idx]
            remaining_sec = optimized_lanes[next_dir]["green"]
            wait_timers[next_dir] = 0

        time.sleep(1)

if __name__ == "__main__":
    run_pipeline()
