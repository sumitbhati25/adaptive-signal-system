# Adaptive Signal System (ASS)

An AI-powered Smart Traffic Management System built with **YOLOv8**, **OpenCV**, **Python**, **FastAPI**, **Firebase Realtime Database**, and **React**.

## Key Capabilities

1. **YOLOv8 Vehicle Classification**: Detects and classifies `cars`, `bikes`, `buses`, `trucks`, and emergency vehicles (`fire_truck`, `ambulance`, `police`).
2. **Lane-Wise Counting & Traffic Density**: Maps bounding-box centers into 4-way intersection lane ROIs (`North`, `East`, `South`, `West`) and computes Passenger-Car-Equivalent (PCE) density scores (`cars: 1.0`, `bikes: 0.7`, `buses: 2.0`, `trucks: 2.0`) plus congestion levels (`LOW`, `MODERATE`, `HIGH`, `CRITICAL`).
3. **Waiting & Idling Emission Estimation**: Estimates idling CO₂ emissions in grams per lane using category emission factors (`cars: 2.3 g/s`, `bikes: 0.9 g/s`, `buses: 7.4 g/s`, `trucks: 8.8 g/s`) multiplied by accumulated waiting/idling time, plus normalized `emissionPressure`.
4. **Dynamic Green Signal Allocation**: Allocates green durations (`10s–60s` across a `120s` cycle budget) by weighting traffic density, emission pressure, and waiting time. Falls back safely to `30s` fixed timing if `CameraHealthMonitor` detects `FOG`, `GLARE`, `FROZEN`, or `OFFLINE`.
5. **Emergency Vehicle Priority Preemption**: Enforces strict preemption order:
   **`Fire Truck` (Priority 3) > `Ambulance` (Priority 2) > `Police` (Priority 1)**
   Ties are broken by waiting time and density, immediately granting a `60s` green corridor and logging an emergency alert.
6. **FastAPI + Firebase Real-Time Sync**: FastAPI ingests vision telemetry via REST, computes/validates signal plans, broadcasts live updates over WebSocket (`/ws/traffic`), and pushes live state, emergency alerts, and snapshots to Firebase Realtime Database.
7. **Live Traffic Dashboard**: React + Tailwind dashboard displaying per-lane vehicle counts, density scores, estimated CO₂ emissions, signal phases/countdowns, camera health, and emergency alerts.

---

## Project Structure

```text
adaptive-signal-system/
├── vision-engine/               # YOLOv8 + OpenCV detection, camera health, & optimizer
│   ├── config.py                # Weights, emission factors, emergency priority, lane ROIs
│   ├── detector.py              # YOLOv8 pipeline + --simulate mode
│   ├── optimizer.py             # Density, CO2 emissions, dynamic timing, emergency preemption
│   ├── camera_health.py         # Fog, glare, frozen-frame, and offline detection
│   ├── requirements.txt
│   └── tests/test_optimizer.py
├── fastapi-backend/             # FastAPI REST + WebSocket API & Firebase RTDB sync
│   ├── app/
│   │   ├── main.py              # FastAPI app, REST endpoints, WS /ws/traffic
│   │   ├── models.py            # Pydantic request/response schemas
│   │   └── services/
│   │       ├── signal_engine.py # State manager, metrics, & preemption logic
│   │       └── firebase_service.py # Firebase Admin RTDB client (with local fallback)
│   ├── .env.example
│   ├── requirements.txt
│   └── tests/test_signal_engine.py
└── frontend/                    # React + Vite + Tailwind live dashboard
    ├── src/
    │   ├── components/LiveDemoSection.jsx
    │   ├── hooks/useTrafficStream.js
    │   └── data/projectData.js
    ├── .env.example
    └── package.json
```

---

## Step-by-Step Implementation & Setup

### 1. Configure Firebase Realtime Database (Optional for Local Mode)

The FastAPI backend automatically runs in local in-memory + WebSocket mode if Firebase credentials are not provided. To enable Firebase cloud sync:

1. Create a project in the Firebase Console and enable **Realtime Database**.
2. Go to **Project Settings → Service Accounts → Generate new private key** and save the JSON file as `fastapi-backend/firebase-service-account.json`.
3. Copy `fastapi-backend/.env.example` to `fastapi-backend/.env` and update `FIREBASE_DATABASE_URL`:
   ```env
   FIREBASE_CREDENTIALS_PATH=./firebase-service-account.json
   FIREBASE_DATABASE_URL=https://<your-project-id>-default-rtdb.firebaseio.com
   ```
4. Data is synced to:
   - `/intersection/live` — latest intersection state and lane metrics
   - `/intersection/alerts` — timestamped emergency preemption alerts
   - `/intersection/history` — periodic telemetry snapshots

---

### 2. Start the FastAPI Backend

```bash
cd fastapi-backend
python3 -m venv .venv
source .venv/bin/activate        # On Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env             # Optional: add Firebase credentials
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Verify the API docs at `http://localhost:8000/docs` and health at `http://localhost:8000/health`.

---

### 3. Run the YOLOv8 Vision Engine

In a new terminal:

```bash
cd vision-engine
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

- **Option A — Run with a live camera (laptop webcam, phone Continuity Camera, USB) or traffic video file:**
  ```bash
  # Check which camera indices are available (0, 1, ...)
  python3 detector.py --list-cameras

  # Stream live webcam/phone camera with YOLOv8 detection to both OpenCV & React dashboard:
  python3 detector.py --source 0 --model yolov8n.pt --show

  # Or pass a video file / RTSP / HTTP stream:
  python3 detector.py --source path/to/intersection.mp4 --model yolov8n.pt --show
  ```
  > Annotated frames are automatically streamed to `POST /api/camera/frame` and rendered live in the dashboard's **Cam** view via `GET /api/camera/stream` (MJPEG). Pass `--no-stream` to disable video streaming, or `--stream-fps 10` to adjust frame rate.
  > Note: Standard COCO `yolov8n.pt` detects `car`, `motorcycle`, `bus`, and `truck`. To detect `fire_truck`, `ambulance`, and `police` directly from video, pass your fine-tuned YOLOv8 weights via `--model path/to/emergency_yolov8.pt`.

- **Option B — Run in multi-lane simulation mode (no camera required):**
  ```bash
  python3 detector.py --simulate
  ```

---

### 4. Start the React Dashboard

In a third terminal:

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

`VITE_API_URL` is optional—when left blank, the frontend automatically uses the current origin (`window.location.origin`), and Vite proxies `/api`, `/health`, and `/ws` to `http://127.0.0.1:8000` (override with `VITE_DEV_PROXY_TARGET`).

In the **Cam** view you can choose:
- **Device Cam**: Streams directly from the visitor's own phone/laptop browser via `getUserMedia()` to `POST /api/camera/detect` (no Python setup needed on each device). To enable server-side YOLOv8 detection on uploaded frames, install `fastapi-backend/requirements-vision.txt` in `fastapi-backend/.venv`.
- **Server Feed**: Displays the MJPEG stream pushed by `vision-engine/detector.py` (for RTSP/CCTV/MP4 or local OpenCV).

### 5. Single-Origin Production Deployment (No Hardcoded Ports)

When `frontend/dist` is built, FastAPI automatically serves both the React app and the API/WebSocket from one origin:

```bash
npm --prefix frontend run build
cd fastapi-backend && .venv/bin/uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}
```

Or deploy the included root `Dockerfile` to Railway / Render / Fly.io / Cloud Run for one automatic `https://` URL (required by browsers for `getUserMedia()` camera access on phones and remote devices). Pass `--build-arg INSTALL_YOLO=false` for a lightweight image without PyTorch/Ultralytics.

---

## API Endpoints

| Method / Protocol | Path | Description |
| --- | --- | --- |
| `GET` | `/health` | Health check, YOLO availability, & Firebase/WebSocket status |
| `GET` | `/api/traffic/live` | Fetch current intersection state |
| `POST` | `/api/traffic/ingest` | Ingest frame telemetry from YOLOv8 vision engine |
| `POST` | `/api/traffic/override` | Override vehicle counts, emergency triggers, camera fault, or emission weight |
| `POST` | `/api/traffic/tick` | Advance phase countdown by 1 second |
| `GET` | `/api/traffic/alerts` | Fetch recent emergency alerts |
| `GET` | `/api/traffic/history` | Fetch recent telemetry history snapshots |
| `POST` | `/api/camera/frame` | Upload annotated JPEG frame from YOLOv8 vision engine |
| `POST` | `/api/camera/detect` | Upload JPEG frame from any browser camera (runs YOLOv8 when installed) |
| `GET` | `/api/camera/status` | Check live camera stream liveness, FPS, frame age, and YOLO availability |
| `GET` | `/api/camera/stream` | Live MJPEG stream of annotated camera frames |
| `WS` | `/ws/traffic` | Real-time WebSocket state stream |

---

## Running Verification Tests

```bash
# Vision engine optimizer & emergency priority unit tests
python3 -m unittest discover -s vision-engine/tests -v

# FastAPI backend signal engine & Firebase fallback unit tests
python3 -m unittest discover -s fastapi-backend/tests -v

# Frontend production build check
npm --prefix frontend run build
```
