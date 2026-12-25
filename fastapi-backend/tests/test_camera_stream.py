"""Unit tests for the FastAPI CameraFrameStore and camera stream endpoints."""

import os
import sys
import time
import unittest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from fastapi.testclient import TestClient  # noqa: E402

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


if __name__ == "__main__":
    unittest.main()
