"""In-memory JPEG frame buffer for live YOLOv8 camera streaming over MJPEG."""

import time
from typing import Any, Dict, Optional, Tuple


class CameraFrameStore:
    """Stores the latest annotated camera JPEG frame and tracks live stream liveness."""

    def __init__(self, max_age_sec: float = 5.0, max_frame_bytes: int = 4 * 1024 * 1024) -> None:
        self.max_age_sec = max_age_sec
        self.max_frame_bytes = max_frame_bytes
        self._frame: Optional[bytes] = None
        self._seq: int = 0
        self._updated_at: float = 0.0
        self._fps: float = 0.0

    def validate_jpeg(self, jpeg_bytes: bytes) -> None:
        """Validate JPEG frame size and header/trailer markers."""
        if not jpeg_bytes:
            raise ValueError("Empty frame payload")
        if len(jpeg_bytes) > self.max_frame_bytes:
            raise ValueError(f"Frame exceeds maximum size of {self.max_frame_bytes} bytes")
        if not (jpeg_bytes.startswith(b"\xff\xd8") and jpeg_bytes.endswith(b"\xff\xd9")):
            raise ValueError("Payload is not a valid JPEG image")

    def update(self, jpeg_bytes: bytes) -> Dict[str, Any]:
        """Store a new JPEG frame and update rolling FPS metrics."""
        self.validate_jpeg(jpeg_bytes)

        now = time.monotonic()
        if self._updated_at > 0:
            delta = now - self._updated_at
            if delta > 0.001:
                instant_fps = min(60.0, 1.0 / delta)
                self._fps = instant_fps if self._fps == 0.0 else (0.75 * self._fps + 0.25 * instant_fps)

        self._frame = jpeg_bytes
        self._seq += 1
        self._updated_at = now
        return self.get_status()

    def get_latest(self) -> Tuple[Optional[bytes], int]:
        return self._frame, self._seq

    def is_active(self) -> bool:
        if self._frame is None or self._updated_at <= 0:
            return False
        return (time.monotonic() - self._updated_at) <= self.max_age_sec

    def get_status(self) -> Dict[str, Any]:
        age = round(time.monotonic() - self._updated_at, 2) if self._updated_at > 0 else None
        active = self.is_active()
        return {
            "active": active,
            "ageSeconds": age,
            "fps": round(self._fps, 1) if active else 0.0,
            "frameCount": self._seq,
            "sizeBytes": len(self._frame) if self._frame is not None else 0,
        }
