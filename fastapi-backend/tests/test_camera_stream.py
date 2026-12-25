"""Unit tests for the FastAPI CameraFrameStore and camera stream endpoints."""

import os
import sys
import time
import unittest
from unittest.mock import patch

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from fastapi.testclient import TestClient  # noqa: E402

import app.main as main_module  # noqa: E402
from app.main import app, camera_store  # noqa: E402
from app.services.camera_stream import CameraFrameStore  # noqa: E402

SAMPLE_JPEG = b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00\xff\xd9"


class TestCameraFrameStore(unittest.TestCase):
    def test_update_and_status_tracking(self):
        store = CameraFrameStore(max_age_sec=0.3)
        self.assertFalse(store.is_active())
        self.assertEqual(store.get_status()["frameCount"], 0)

        status = store.update(SAMPLE_JPEG)
        self.assertTrue(status["active"])
        self.assertEqual(status["frameCount"], 1)
        self.assertEqual(status["sizeBytes"], len(SAMPLE_JPEG))

        frame, seq = store.get_latest()
        self.assertEqual(frame, SAMPLE_JPEG)
        self.assertEqual(seq, 1)

        time.sleep(0.35)
        self.assertFalse(store.is_active())

    def test_rejects_empty_and_non_jpeg_payloads(self):
        store = CameraFrameStore()
        with self.assertRaises(ValueError):
            store.update(b"")
        with self.assertRaises(ValueError):
            store.update(b"not a jpeg image")

    def test_fastapi_camera_endpoints(self):
        camera_store._frame = None
        camera_store._seq = 0
        camera_store._updated_at = 0.0
        camera_store._fps = 0.0

        client = TestClient(app)

        bad_res = client.post(
            "/api/camera/frame",
            content=b"invalid",
            headers={"Content-Type": "image/jpeg"},
        )
        self.assertEqual(bad_res.status_code, 400)

        ok_res = client.post(
            "/api/camera/frame",
            content=SAMPLE_JPEG,
            headers={"Content-Type": "image/jpeg"},
        )
        self.assertEqual(ok_res.status_code, 200)
        body = ok_res.json()
        self.assertTrue(body["success"])
        self.assertTrue(body["active"])

        status_res = client.get("/api/camera/status")
        self.assertEqual(status_res.status_code, 200)
        self.assertTrue(status_res.json()["active"])

        live_res = client.get("/api/traffic/live")
        self.assertEqual(live_res.status_code, 200)
        self.assertTrue(live_res.json()["cameraStreamActive"])
        self.assertIn("yoloAvailable", live_res.json())

    def test_detect_endpoint_invalid_and_fallback(self):
        camera_store._frame = None
        camera_store._seq = 0
        camera_store._updated_at = 0.0
        camera_store._fps = 0.0

        client = TestClient(app)

        bad_res = client.post(
            "/api/camera/detect",
            content=b"not-a-jpeg",
            headers={"Content-Type": "image/jpeg"},
        )
        self.assertEqual(bad_res.status_code, 400)

        with patch.object(main_module.vision_service, "_available", False):
            res = client.post(
                "/api/camera/detect",
                content=SAMPLE_JPEG,
                headers={"Content-Type": "image/jpeg"},
            )
            self.assertEqual(res.status_code, 200)
            body = res.json()
            self.assertTrue(body["success"])
            self.assertFalse(body["detected"])
            self.assertFalse(body["yoloAvailable"])
            self.assertEqual(body["detections"], [])
            self.assertTrue(body["cameraStream"]["active"])

    def test_detect_endpoint_with_mocked_yolo(self):
        camera_store._frame = None
        camera_store._seq = 0
        camera_store._updated_at = 0.0
        camera_store._fps = 0.0

        fake_result = {
            "frameWidth": 640,
            "frameHeight": 480,
            "cameraHealth": {"status": "NORMAL", "brightness": 120.0, "blur": 180.0},
            "lanes": {
                "North": {"cars": 3, "bikes": 1, "buses": 0, "trucks": 0, "emergency": False, "emergencyType": None, "emergencyCounts": {"fire_truck": 0, "ambulance": 0, "police": 0}},
                "East": {"cars": 0, "bikes": 2, "buses": 1, "trucks": 0, "emergency": False, "emergencyType": None, "emergencyCounts": {"fire_truck": 0, "ambulance": 0, "police": 0}},
                "South": {"cars": 1, "bikes": 0, "buses": 0, "trucks": 1, "emergency": False, "emergencyType": None, "emergencyCounts": {"fire_truck": 0, "ambulance": 0, "police": 0}},
                "West": {"cars": 0, "bikes": 0, "buses": 0, "trucks": 0, "emergency": False, "emergencyType": None, "emergencyCounts": {"fire_truck": 0, "ambulance": 0, "police": 0}},
            },
            "detections": [
                {"label": "cars", "lane": "North", "conf": 0.91, "emergency": False, "x1": 0.4, "y1": 0.1, "x2": 0.5, "y2": 0.25}
            ],
            "annotatedJpeg": None,
        }

        client = TestClient(app)
        with patch.object(main_module.vision_service, "_available", True), patch.object(
            main_module.vision_service, "_load_error", None
        ), patch.object(main_module.vision_service, "detect_jpeg", return_value=fake_result):
            res = client.post(
                "/api/camera/detect",
                content=SAMPLE_JPEG,
                headers={"Content-Type": "image/jpeg"},
            )
            self.assertEqual(res.status_code, 200)
            body = res.json()
            self.assertTrue(body["success"])
            self.assertTrue(body["detected"])
            self.assertEqual(len(body["detections"]), 1)
            self.assertEqual(body["lanes"]["North"]["cars"], 3)
            self.assertEqual(body["state"]["lanes"]["North"]["cars"], 3)

    def test_single_origin_spa_serving_and_api_404(self):
        client = TestClient(app)
        index_res = client.get("/")
        if main_module.FRONTEND_DIST is not None:
            self.assertEqual(index_res.status_code, 200)
            self.assertIn("text/html", index_res.headers.get("content-type", ""))
            api_404 = client.get("/api/does-not-exist")
            self.assertEqual(api_404.status_code, 404)


if __name__ == "__main__":
    unittest.main()
