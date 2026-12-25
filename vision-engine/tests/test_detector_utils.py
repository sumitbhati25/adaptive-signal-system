"""Unit tests for detector helper utilities (camera URL derivation, source detection, JPEG encoding)."""

import os
import sys
import tempfile
import unittest

import numpy as np

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

import detector  # noqa: E402


class TestDetectorUtils(unittest.TestCase):
    def test_derive_camera_url(self):
        self.assertEqual(
            detector._derive_camera_url("http://localhost:8000/api/traffic/ingest"),
            "http://localhost:8000/api/camera/frame",
        )
        self.assertEqual(
            detector._derive_camera_url("https://demo.example.com:8443/api/traffic/ingest"),
            "https://demo.example.com:8443/api/camera/frame",
        )

    def test_is_live_source(self):
        self.assertTrue(detector._is_live_source("0"))
        self.assertTrue(detector._is_live_source("1"))
        self.assertTrue(detector._is_live_source("rtsp://192.168.1.5:554/stream"))
        self.assertTrue(detector._is_live_source("http://192.168.1.5:8080/video"))
        self.assertFalse(detector._is_live_source("traffic.mp4"))
        self.assertFalse(detector._is_live_source("/tmp/junction.mov"))

    def test_encode_jpeg_resizes_wide_frames(self):
        frame = np.zeros((720, 1280, 3), dtype=np.uint8)
        jpeg_bytes = detector._encode_jpeg(frame, max_width=640, quality=75)
        self.assertIsNotNone(jpeg_bytes)
        self.assertTrue(jpeg_bytes.startswith(b"\xff\xd8"))
        self.assertTrue(jpeg_bytes.endswith(b"\xff\xd9"))

    def test_resolve_model_path_rejects_empty_custom_model(self):
        with tempfile.TemporaryDirectory() as tmp:
            empty_custom = os.path.join(tmp, "custom.pt")
            with open(empty_custom, "wb"):
                pass
            with self.assertRaises(RuntimeError):
                detector._resolve_model_path(empty_custom)


if __name__ == "__main__":
    unittest.main()
