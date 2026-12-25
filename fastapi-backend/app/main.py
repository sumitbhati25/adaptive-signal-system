"""FastAPI application entrypoint with REST endpoints, WebSocket stream, and Firebase sync."""

import asyncio
from contextlib import asynccontextmanager
import os
from typing import Set

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from app.models import TrafficIngestRequest, TrafficOverrideRequest
from app.services.camera_stream import CameraFrameStore
from app.services.firebase_service import FirebaseService
from app.services.signal_engine import SignalEngine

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


def _attach_runtime_flags(state: dict) -> dict:
    cam_status = camera_store.get_status()
    state["firebaseConnected"] = firebase_service.enabled
    state["cameraStreamActive"] = cam_status["active"]
    state["cameraStreamFps"] = cam_status["fps"]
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

cors_origins = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins or ["*"],
    allow_credentials=True,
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


@app.get("/api/camera/status")
async def get_camera_status() -> dict:
    return camera_store.get_status()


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
