"""FastAPI application entrypoint with REST endpoints, WebSocket stream, and Firebase sync."""

import asyncio
from contextlib import asynccontextmanager
import os
from pathlib import Path
from typing import Set

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles

from app.models import TrafficIngestRequest, TrafficOverrideRequest
from app.services.camera_stream import CameraFrameStore
from app.services.firebase_service import FirebaseService
from app.services.signal_engine import SignalEngine
from app.services.vision_service import VisionInferenceService

load_dotenv()


class ConnectionManager:
    """Tracks connected WebSocket dashboard clients and broadcasts state updates."""

    def __init__(self) -> None:
        self.active_connections: Set[WebSocket] = set()

    async def connect(self, websocket: WebSocket) -> None:
        await websocket.accept()
        self.active_connections.add(websocket)

    def disconnect(self, websocket: WebSocket) -> None:
        self.active_connections.discard(websocket)

    async def broadcast(self, payload: dict) -> None:
        stale: Set[WebSocket] = set()
        for connection in list(self.active_connections):
            try:
                await connection.send_json(payload)
            except Exception:
                stale.add(connection)
        for conn in stale:
            self.disconnect(conn)


engine = SignalEngine()
firebase_service = FirebaseService()
ws_manager = ConnectionManager()
camera_store = CameraFrameStore()
vision_service = VisionInferenceService()


def _attach_runtime_flags(state: dict) -> dict:
    cam_status = camera_store.get_status()
    state["firebaseConnected"] = firebase_service.enabled
    state["cameraStreamActive"] = cam_status["active"]
    state["cameraStreamFps"] = cam_status["fps"]
    state["yoloAvailable"] = vision_service.available
    return state


async def _publish_state(state: dict, new_alert: dict | None = None, record_history: bool = False) -> None:
    """Sync live state to Firebase Realtime Database and all connected WebSocket clients."""
    _attach_runtime_flags(state)
    firebase_service.sync_live_state(state)
    if new_alert:
        firebase_service.push_emergency_alert(new_alert)
    if record_history and engine.history:
        firebase_service.push_history_snapshot(engine.history[0])
    await ws_manager.broadcast(state)


async def _auto_tick_loop() -> None:
    """Advance signal timings every 1s when not paused and no external YOLO stream is active."""
    while True:
        await asyncio.sleep(1.0)
        try:
            if engine.should_auto_tick():
                state = engine.tick()
                await _publish_state(state)
        except asyncio.CancelledError:
            raise
        except Exception:
            pass


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Push initial state to Firebase and run background adaptive signal ticker."""
    initial = engine.get_state(firebase_connected=firebase_service.enabled)
    firebase_service.sync_live_state(initial)
    ticker_task = asyncio.create_task(_auto_tick_loop())
    try:
        yield
    finally:
        ticker_task.cancel()
        try:
            await ticker_task
        except asyncio.CancelledError:
            pass


app = FastAPI(
    title="Adaptive Signal System API",
    description="AI-powered Smart Traffic Management backend using YOLOv8, FastAPI, and Firebase.",
    version="2.0.0",
    lifespan=lifespan,
)

raw_cors_origins = os.getenv(
    "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
)
cors_origins = [origin.strip() for origin in raw_cors_origins.split(",") if origin.strip()]
allow_all_origins = not cors_origins or "*" in cors_origins
cors_origin_regex = os.getenv("CORS_ORIGIN_REGEX", "").strip() or None

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"] if allow_all_origins else cors_origins,
    allow_origin_regex=None if allow_all_origins else cors_origin_regex,
    allow_credentials=not allow_all_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health_check() -> dict:
    cam_status = camera_store.get_status()
    return {
        "status": "ok",
        "firebaseConnected": firebase_service.enabled,
        "cameraStreamActive": cam_status["active"],
        "cameraStreamFps": cam_status["fps"],
        "yoloAvailable": vision_service.available,
        "activeConnections": len(ws_manager.active_connections),
    }


@app.get("/api/traffic/live")
async def get_live_state() -> dict:
    return _attach_runtime_flags(engine.get_state(firebase_connected=firebase_service.enabled))


@app.post("/api/traffic/ingest")
async def ingest_telemetry(payload: TrafficIngestRequest) -> dict:
    state, new_alert = engine.ingest(payload.model_dump())
    await _publish_state(state, new_alert=new_alert, record_history=True)
    return {"success": True, "state": state}


@app.post("/api/traffic/override")
async def override_traffic(payload: TrafficOverrideRequest) -> dict:
    state, new_alert = engine.apply_override(payload.model_dump(exclude_none=True))
    await _publish_state(state, new_alert=new_alert, record_history=True)
    return {"success": True, "state": state}


@app.post("/api/traffic/tick")
async def tick_intersection() -> dict:
    state = engine.tick()
    await _publish_state(state)
    return {"success": True, "state": state}


@app.get("/api/traffic/alerts")
async def get_alerts() -> dict:
    alerts = engine.recent_alerts or firebase_service.get_recent_alerts()
    return {
        "priorityOrder": "Fire Truck > Ambulance > Police",
        "alerts": alerts,
    }


@app.get("/api/traffic/history")
async def get_history() -> dict:
    return {"history": engine.history}


@app.post("/api/camera/frame")
async def upload_camera_frame(request: Request) -> dict:
    """Receive an annotated JPEG frame from the YOLOv8 vision engine."""
    body = await request.body()
    try:
        status = camera_store.update(body)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"success": True, **status}


@app.post("/api/camera/detect")
async def detect_camera_frame(
    request: Request,
    updateSignal: bool = True,
    updateStream: bool = True,
    annotate: bool = False,
) -> dict:
    """Analyze a JPEG frame uploaded from any browser camera and optionally run YOLOv8."""
    body = await request.body()
    try:
        camera_store.validate_jpeg(body)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    if not vision_service.available:
        status = camera_store.update(body) if updateStream else camera_store.get_status()
        return {
            "success": True,
            "detected": False,
            "yoloAvailable": False,
            "reason": vision_service.status_reason,
            "detections": [],
            "cameraStream": status,
        }

    current_state = engine.get_state()
    try:
        result = await asyncio.to_thread(
            vision_service.detect_jpeg,
            body,
            current_state.get("activePhase", "North"),
            current_state.get("signalState", "GREEN"),
            annotate,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        status = camera_store.update(body) if updateStream else camera_store.get_status()
        return {
            "success": True,
            "detected": False,
            "yoloAvailable": False,
            "reason": str(exc),
            "detections": [],
            "cameraStream": status,
        }

    frame_to_store = result["annotatedJpeg"] if annotate and result.get("annotatedJpeg") else body
    status = camera_store.update(frame_to_store) if updateStream else camera_store.get_status()

    updated_state = None
    if updateSignal:
        ingest_payload = {
            "activePhase": current_state.get("activePhase", "North"),
            "signalState": current_state.get("signalState", "GREEN"),
            "remainingSeconds": current_state.get("remainingSeconds", 30),
            "cameraHealth": result["cameraHealth"],
            "lanes": result["lanes"],
        }
        updated_state, new_alert = engine.ingest(ingest_payload)
        await _publish_state(updated_state, new_alert=new_alert, record_history=True)

    return {
        "success": True,
        "detected": True,
        "yoloAvailable": True,
        "frameWidth": result["frameWidth"],
        "frameHeight": result["frameHeight"],
        "cameraHealth": result["cameraHealth"],
        "lanes": result["lanes"],
        "detections": result["detections"],
        "cameraStream": status,
        "state": updated_state,
    }


@app.get("/api/camera/status")
async def get_camera_status() -> dict:
    return {
        **camera_store.get_status(),
        "yoloAvailable": vision_service.available,
        "yoloReason": vision_service.status_reason,
    }


@app.get("/api/camera/stream")
async def stream_camera_frames(request: Request) -> StreamingResponse:
    """Stream the latest annotated YOLOv8 frames to the dashboard via MJPEG."""

    async def frame_generator():
        last_seq = -1
        while True:
            if await request.is_disconnected():
                break
            frame, seq = camera_store.get_latest()
            if frame is not None and seq != last_seq and camera_store.is_active():
                last_seq = seq
                header = (
                    b"--frame\r\n"
                    b"Content-Type: image/jpeg\r\n"
                    + f"Content-Length: {len(frame)}\r\n\r\n".encode("ascii")
                )
                yield header + frame + b"\r\n"
            await asyncio.sleep(0.05)

    return StreamingResponse(
        frame_generator(),
        media_type="multipart/x-mixed-replace; boundary=frame",
        headers={
            "Cache-Control": "no-cache, no-store, must-revalidate",
            "Pragma": "no-cache",
            "Connection": "keep-alive",
        },
    )


@app.websocket("/ws/traffic")
async def traffic_websocket(websocket: WebSocket) -> None:
    await ws_manager.connect(websocket)
    try:
        await websocket.send_json(_attach_runtime_flags(engine.get_state(firebase_connected=firebase_service.enabled)))
        while True:
            # Keep socket alive; allow optional client ping/tick commands
            message = await websocket.receive_text()
            if message == "tick":
                state = engine.tick()
                await _publish_state(state)
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket)
    except asyncio.CancelledError:
        ws_manager.disconnect(websocket)


def _resolve_frontend_dist() -> Path | None:
    """Locate a built React frontend bundle so FastAPI can serve UI + API from one origin."""
    candidates = []
    env_dir = os.getenv("FRONTEND_DIST_DIR", "").strip()
    if env_dir:
        candidates.append(Path(env_dir))
    app_root = Path(__file__).resolve().parents[2]
    candidates.extend([app_root / "frontend" / "dist", Path.cwd() / "frontend" / "dist"])
    for candidate in candidates:
        if (candidate / "index.html").is_file():
            return candidate.resolve()
    return None


FRONTEND_DIST = _resolve_frontend_dist()
if FRONTEND_DIST is not None:
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="frontend-assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    async def serve_spa(full_path: str):
        if full_path.startswith(("api/", "ws/", "docs", "redoc", "openapi.json")):
            raise HTTPException(status_code=404, detail="Not found")
        if full_path:
            target = (FRONTEND_DIST / full_path).resolve()
            if target.is_file() and str(target).startswith(str(FRONTEND_DIST)):
                return FileResponse(str(target))
        return FileResponse(str(FRONTEND_DIST / "index.html"))
