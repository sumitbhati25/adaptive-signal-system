cd ~/adaptive-signal-system 2>/dev/null || pwd

# 1. BACKEND FILES
cat << 'EOF' > backend/package.json
{
  "name": "adaptive-signal-backend",
  "version": "1.0.0",
  "description": "Node.js + Express + MySQL backend for Adaptive Signal System",
  "main": "server.js",
  "scripts": {
    "start": "node server.js"
  },
  "dependencies": {
    "cors": "^2.8.5",
    "dotenv": "^16.4.5",
    "express": "^4.19.2",
    "mysql2": "^3.11.0"
  }
}
EOF

cat << 'EOF' > backend/.env
PORT=5000
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=
DB_NAME=adaptive_signal_db
EOF

cat << 'EOF' > backend/schema.sql
CREATE DATABASE IF NOT EXISTS adaptive_signal_db;
USE adaptive_signal_db;

CREATE TABLE IF NOT EXISTS lane_telemetry (
    id INT AUTO_INCREMENT PRIMARY KEY,
    intersection_id VARCHAR(50) DEFAULT 'INT-01',
    direction ENUM('North', 'East', 'South', 'West') NOT NULL,
    cars INT DEFAULT 0,
    bikes INT DEFAULT 0,
    buses INT DEFAULT 0,
    trucks INT DEFAULT 0,
    emergency_detected BOOLEAN DEFAULT FALSE,
    wait_seconds INT DEFAULT 0,
    density_score FLOAT NOT NULL,
    emission_pressure FLOAT NOT NULL,
    allocated_green_sec INT NOT NULL,
    recorded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS camera_health_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    camera_id VARCHAR(50) DEFAULT 'CAM-01',
    status ENUM('NORMAL', 'FOG', 'GLARE', 'FROZEN', 'OFFLINE') NOT NULL,
    brightness_score FLOAT,
    blur_variance FLOAT,
    fallback_triggered BOOLEAN DEFAULT FALSE,
    logged_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
EOF

cat << 'EOF' > backend/config/db.js
const mysql = require('mysql2/promise');
require('dotenv').config();

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
});

module.exports = pool;
EOF

cat << 'EOF' > backend/routes/trafficRoutes.js
const express = require('express');
const router = express.Router();
const db = require('../config/db');

let latestState = {
  mode: 'ADAPTIVE MODE',
  activePhase: 'North',
  remainingSeconds: 44,
  cameraFault: 'NORMAL',
  emissionWeight: 0.3,
  lanes: {
    North: { cars: 14, bikes: 30, buses: 30, trucks: 30, wait: 126, green: 60, emissionPressure: 464.1, emergency: false },
    East:  { cars: 7,  bikes: 7,  buses: 2,  trucks: 3,  wait: 86,  green: 10, emissionPressure: 37.7,  emergency: false },
    South: { cars: 14, bikes: 16, buses: 6,  trucks: 1,  wait: 237, green: 19, emissionPressure: 165.5, emergency: false },
    West:  { cars: 2,  bikes: 6,  buses: 9,  trucks: 6,  wait: 355, green: 23, emissionPressure: 310.0, emergency: false },
  },
};

router.post('/ingest', async (req, res) => {
  try {
    const { activePhase, remainingSeconds, cameraHealth, lanes } = req.body;

    latestState = {
      ...latestState,
      mode: cameraHealth.status === 'NORMAL' ? 'ADAPTIVE MODE' : `FALLBACK (${cameraHealth.status})`,
      activePhase,
      remainingSeconds,
      cameraFault: cameraHealth.status,
      lanes,
    };

    const insertLaneSQL = `
      INSERT INTO lane_telemetry 
      (direction, cars, bikes, buses, trucks, emergency_detected, wait_seconds, density_score, emission_pressure, allocated_green_sec)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    for (const [dir, data] of Object.entries(lanes)) {
      await db.execute(insertLaneSQL, [
        dir,
        data.cars,
        data.bikes,
        data.buses,
        data.trucks,
        data.emergency || false,
        data.wait,
        data.density || 0,
        data.emissionPressure,
        data.green,
      ]);
    }

    if (cameraHealth.status !== 'NORMAL') {
      await db.execute(
        `INSERT INTO camera_health_logs (status, brightness_score, blur_variance, fallback_triggered) VALUES (?, ?, ?, ?)`,
        [cameraHealth.status, cameraHealth.brightness, cameraHealth.blur, true]
      );
    }

    res.status(200).json({ success: true, message: 'Telemetry ingested' });
  } catch (err) {
    console.error('Ingest error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/live', (req, res) => {
  res.json(latestState);
});

router.post('/override', (req, res) => {
  const { emergencyDirection, cameraFault, emissionWeight } = req.body;

  if (emergencyDirection) {
    Object.keys(latestState.lanes).forEach((dir) => {
      latestState.lanes[dir].emergency = dir === emergencyDirection;
    });
    latestState.activePhase = emergencyDirection;
    latestState.remainingSeconds = 60;
  }

  if (cameraFault) {
    latestState.cameraFault = cameraFault;
    latestState.mode = cameraFault === 'NORMAL' ? 'ADAPTIVE MODE' : `FALLBACK (${cameraFault})`;
  }

  if (typeof emissionWeight === 'number') {
    latestState.emissionWeight = emissionWeight;
  }

  res.json({ success: true, state: latestState });
});

module.exports = router;
EOF

cat << 'EOF' > backend/server.js
const express = require('express');
const cors = require('cors');
require('dotenv').config();

const trafficRoutes = require('./routes/trafficRoutes');

const app = express();
app.use(cors());
app.use(express.json());

app.use('/api/traffic', trafficRoutes);

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`ASS Backend API running on http://localhost:${PORT}`);
});
EOF

# 2. VISION ENGINE FILES
cat << 'EOF' > vision-engine/requirements.txt
ultralytics
opencv-python
numpy
requests
EOF

cat << 'EOF' > vision-engine/camera_health.py
import cv2
import numpy as np

class CameraHealthMonitor:
    def __init__(self):
        self.prev_gray = None
        self.frozen_counter = 0

    def evaluate(self, frame):
        if frame is None:
            return {"status": "OFFLINE", "brightness": 0.0, "blur": 0.0}

        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        brightness = float(np.mean(gray))
        blur_var = float(cv2.Laplacian(gray, cv2.CV_64F).var())

        if self.prev_gray is not None:
            diff = np.mean(cv2.absdiff(gray, self.prev_gray))
            if diff < 0.8:
                self.frozen_counter += 1
            else:
                self.frozen_counter = 0
        self.prev_gray = gray

        if self.frozen_counter >= 15:
            return {"status": "FROZEN", "brightness": brightness, "blur": blur_var}

        if brightness > 225 or brightness < 25:
            return {"status": "GLARE", "brightness": brightness, "blur": blur_var}

        if blur_var < 35.0:
            return {"status": "FOG", "brightness": brightness, "blur": blur_var}

        return {"status": "NORMAL", "brightness": brightness, "blur": blur_var}
EOF

cat << 'EOF' > vision-engine/optimizer.py
WEIGHTS = {"cars": 1.0, "bikes": 0.7, "buses": 2.0, "trucks": 2.0}
EMISSION_FACTORS = {"cars": 1.0, "bikes": 0.4, "buses": 3.2, "trucks": 3.8}

def compute_signal_plan(lanes, camera_status="NORMAL", emission_weight=0.3, cycle_budget=120):
    results = {}
    total_combined = 0.0

    for direction, counts in lanes.items():
        density = (
            counts["cars"] * WEIGHTS["cars"]
            + counts["bikes"] * WEIGHTS["bikes"]
            + counts["buses"] * WEIGHTS["buses"]
            + counts["trucks"] * WEIGHTS["trucks"]
        )

        raw_emission = (
            counts["cars"] * EMISSION_FACTORS["cars"]
            + counts["bikes"] * EMISSION_FACTORS["bikes"]
            + counts["buses"] * EMISSION_FACTORS["buses"]
            + counts["trucks"] * EMISSION_FACTORS["trucks"]
        )
        emission_pressure = round((raw_emission * (counts["wait"] / 60.0)) / 10.0, 1)

        combined = (1.0 - emission_weight) * density + emission_weight * emission_pressure
        results[direction] = {
            **counts,
            "density": round(density, 2),
            "emissionPressure": emission_pressure,
            "combined": combined,
        }
        total_combined += combined

    for direction, data in results.items():
        if camera_status != "NORMAL":
            data["green"] = 30
        elif data.get("emergency"):
            data["green"] = 60
        else:
            share = (data["combined"] / total_combined) if total_combined > 0 else 0.25
            data["green"] = max(10, min(60, round(share * cycle_budget)))

    return results
EOF

cat << 'EOF' > vision-engine/detector.py
import time
import cv2
import requests
from ultralytics import YOLO
from camera_health import CameraHealthMonitor
from optimizer import compute_signal_plan

BACKEND_URL = "http://localhost:5000/api/traffic/ingest"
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
EOF

# 3. FRONTEND FILES
cat << 'EOF' > frontend/package.json
{
  "name": "adaptive-signal-frontend",
  "private": true,
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "react": "^18.3.1",
    "react-dom": "^18.3.1"
  },
  "devDependencies": {
    "@vitejs/plugin-react": "^4.3.1",
    "autoprefixer": "^10.4.20",
    "postcss": "^8.4.47",
    "tailwindcss": "^3.4.14",
    "vite": "^5.4.8"
  }
}
EOF

cat << 'EOF' > frontend/src/data/projectData.js
export const METHODOLOGY_STEPS = [
  {
    id: "01",
    title: "Camera",
    tag: "INPUT",
    isNovel: false,
    description: "Ingests live RTSP/HTTP video streams directly from existing intersection CCTV/IP cameras without requiring extra roadside sensors."
  },
  {
    id: "02",
    title: "Camera Health Monitor",
    tag: "NOVEL",
    isNovel: true,
    description: "Continuously checks feed reliability—detecting fog, glare, covered lenses, or frozen frames—and triggers historical fallback timing with operator alerts."
  },
  {
    id: "03",
    title: "Video Processing",
    tag: "PREPROCESS",
    isNovel: false,
    description: "Extracts frames in real time using OpenCV, applies resizing, filtering, and Region of Interest (ROI) cropping per approach lane."
  },
  {
    id: "04",
    title: "YOLOv8 Detection",
    tag: "CORE",
    isNovel: false,
    description: "Detects cars, bikes, buses, trucks, ambulances, fire trucks and police vehicles in each frame."
  },
  {
    id: "05",
    title: "Traffic Analysis Engine",
    tag: "ANALYTICS",
    isNovel: false,
    description: "Counts vehicles per direction and computes weighted density scores (car: 1.0, bike: 0.7, bus: 2.0, truck: 2.0) alongside queue length."
  },
  {
    id: "06",
    title: "Emission Pressure Module",
    tag: "NOVEL",
    isNovel: true,
    description: "Multiplies each vehicle class's emission factor by its accumulated wait time so idling heavy polluters receive higher clearance priority."
  },
  {
    id: "07",
    title: "Signal Optimization Engine",
    tag: "DECISION",
    isNovel: false,
    description: "Combines density and emission-pressure scores to allocate green durations within min/max bounds, yellow intervals, and emergency overrides."
  },
  {
    id: "08",
    title: "Signal Controller",
    tag: "ACTUATION",
    isNovel: false,
    description: "Dispatches phase transitions (Green, Yellow, Red) safely to the traffic signal hardware controller in real time."
  },
  {
    id: "09",
    title: "Database & Dashboard",
    tag: "STORAGE & UI",
    isNovel: false,
    description: "Logs vehicle counts, timings, emission metrics, and camera health events to MySQL while streaming live telemetry to the React dashboard."
  }
];

export const LITERATURE_COMPARISON = [
  {
    year: "2016",
    title: "Signal optimization using traffic volume",
    howItWorks: "Measures volume, speed and peak-hour conditions to adjust cycle and green durations.",
    limitations: "Conventional timing methods; sensor costs; limited treatment of vehicle types and environmental impact."
  },
  {
    year: "2025",
    title: "AI-based traffic management for India",
    howItWorks: "Uses LSTM for traffic-flow forecasting and Deep Q-Networks (DQN) for selecting signal timings.",
    limitations: "Requires costly sensor/communication infrastructure; vulnerable to Indian traffic variability and data privacy issues."
  },
  {
    year: "2024",
    title: "AI-based traffic-flow optimization",
    howItWorks: "Applies machine learning and predictive computer vision models tested on city networks like Pittsburgh and Hangzhou.",
    limitations: "Heavily dependent on training data quality; simulation performance often fails to generalize to real-world edge cases."
  },
  {
    year: "2025",
    title: "Deep RL for signal control",
    howItWorks: "Trains DQN and PPO reinforcement learning agents inside SUMO traffic simulators.",
    limitations: "Sim-to-real transfer gap, low explainability, and lacks camera health or emission-pressure awareness."
  },
  {
    year: "2026",
    title: "AI-enabled Digital Twin traffic systems",
    howItWorks: "Integrates AI with cloud/edge Digital Twins and IoT networks for urban mobility planning.",
    limitations: "High implementation cost, heterogeneous integration complexity, and limited real-world validation."
  }
];

export const IMPACT_TABS = {
  Social: "Less time waiting at signals for commuters, and faster passage for ambulances and fire trucks — directly helping save lives in time-critical situations.",
  Economic: "Shorter queues and reduced idling translate directly into lower fuel consumption for commuters, reduced road wear, and zero new roadside sensor hardware costs.",
  Environmental: "Emission-pressure-aware optimization prioritizes heavy, high-polluting buses and trucks during idling, cutting urban carbon and particulate emissions.",
  Reliability: "Self-monitoring camera health detects fog, glare, or frozen frames and switches to safe fallback timing, preventing silent AI failures."
};

export const TECH_STACK = [
  {
    category: "AI / COMPUTER VISION",
    title: "Python · YOLO (Ultralytics) · OpenCV · NumPy",
    desc: "YOLOv8 vehicle and emergency detection, OpenCV video processing, NumPy data handling."
  },
  {
    category: "BACKEND",
    title: "Node.js · Express.js",
    desc: "RESTful services and business logic for video requests, traffic data and signal timing."
  },
  {
    category: "FRONTEND",
    title: "React.js",
    desc: "Real-time dashboard: vehicle count, lane density, signal status and alerts."
  },
  {
    category: "DATABASE",
    title: "MySQL",
    desc: "Traffic data, detections, signal timings and logs for historical analysis and reporting."
  },
  {
    category: "APIS / TESTING",
    title: "REST APIs · Postman",
    desc: "Expose and consume module APIs; validate them with Postman."
  },
  {
    category: "HARDWARE",
    title: "Existing CCTV / traffic cameras",
    desc: "No extra roadside hardware — camera health and emission modules run fully in software."
  }
];

export const TEAM_MEMBERS = [
  { initials: "SB", name: "Sumit Bhati", roll: "2301920100324" },
  { initials: "SC", name: "Sumit Chaubey", roll: "2301920100325" },
  { initials: "Y", name: "Yanshika", roll: "2301920100367" },
  { initials: "SM", name: "Siddhant Mishra", roll: "2301920100313" }
];
EOF

cat << 'EOF' > frontend/src/hooks/useTrafficStream.js
import { useState, useEffect } from 'react';

const API_BASE = 'http://localhost:5000/api/traffic';

export function useTrafficStream(isLiveBackend) {
  const [backendData, setBackendData] = useState(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!isLiveBackend) {
      setConnected(false);
      return;
    }

    const fetchLiveState = async () => {
      try {
        const res = await fetch(`${API_BASE}/live`);
        if (!res.ok) throw new Error('Network error');
        const data = await res.json();
        setBackendData(data);
        setConnected(true);
      } catch {
        setConnected(false);
      }
    };

    fetchLiveState();
    const interval = setInterval(fetchLiveState, 1000);
    return () => clearInterval(interval);
  }, [isLiveBackend]);

  const sendOverride = async (payload) => {
    try {
      const res = await fetch(`${API_BASE}/override`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (json.state) setBackendData(json.state);
    } catch (err) {
      console.error('Failed to send override:', err);
    }
  };

  return { backendData, connected, sendOverride };
}
EOF

cat << 'EOF' > frontend/src/components/Navbar.jsx
import React from 'react';

export default function Navbar() {
  const navLinks = [
    { label: 'Problem', href: '#problem' },
    { label: 'Objectives', href: '#objectives' },
    { label: 'How it works', href: '#methodology' },
    { label: 'Live demo', href: '#demo' },
    { label: 'Comparison', href: '#comparison' },
    { label: 'Impact', href: '#impact' },
    { label: 'Tech', href: '#tech' },
    { label: 'Team', href: '#team' },
  ];

  return (
    <header className="sticky top-0 z-50 bg-[#080c14]/90 backdrop-blur-md border-b border-slate-800/80">
      <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
        <div className="flex items-center gap-8">
          <a href="#" className="flex items-center gap-2.5 font-bold text-white text-lg tracking-tight">
            <span className="flex flex-col gap-0.5 bg-slate-900 p-1 rounded border border-slate-700">
              <span className="w-1.5 h-1.5 rounded-full bg-red-500"></span>
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400"></span>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
            </span>
            ASS
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm text-slate-400">
            {navLinks.map((link) => (
              <a key={link.label} href={link.href} className="hover:text-white transition-colors">
                {link.label}
              </a>
            ))}
          </nav>
        </div>

        <a
          href="#demo"
          className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm px-4 py-2 rounded-lg transition-colors"
        >
          Try the demo
        </a>
      </div>
    </header>
  );
}
EOF

cat << 'EOF' > frontend/src/components/Hero.jsx
import React from 'react';

export default function Hero() {
  const stats = [
    { value: 'YOLOv8', color: 'text-emerald-400', desc: 'real-time vehicle detection' },
    { value: '5 classes', color: 'text-purple-400', desc: 'car · bike · bus · truck · emergency' },
    { value: '0 new', color: 'text-emerald-400', desc: 'roadside hardware needed' },
    { value: '2 novel', color: 'text-emerald-400', desc: 'modules: emission + camera health' },
  ];

  return (
    <section className="max-w-7xl mx-auto px-6 pt-20 pb-24 border-b border-slate-800/80">
      <div className="grid lg:grid-cols-12 gap-12 items-center">
        <div className="lg:col-span-7">
          <p className="font-mono text-xs tracking-widest text-emerald-400 uppercase mb-6">
            B.TECH CSE · G.L. BAJAJ INSTITUTE · 2026-27
          </p>

          <h1 className="text-5xl sm:text-6xl font-bold tracking-tight leading-[1.1] text-white mb-6">
            Traffic lights that{' '}
            <span className="text-emerald-400">see</span>,{' '}
            <span className="text-purple-400">care about air</span>,{' '}
            and <span className="text-amber-400">check themselves</span>.
          </h1>

          <p className="text-slate-400 text-lg leading-relaxed max-w-2xl mb-9">
            The Adaptive Signal System replaces fixed timers with YOLO-powered, density- and
            emission-aware signal control — with emergency priority and a self-monitoring
            camera layer, running on existing CCTV.
          </p>

          <div className="flex flex-wrap gap-4">
            <a
              href="#demo"
              className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold px-6 py-3.5 rounded-lg transition-colors"
            >
              Run live simulation
            </a>
            <a
              href="#methodology"
              className="bg-[#0f1623] hover:bg-slate-800 text-white border border-slate-700/80 font-medium px-6 py-3.5 rounded-lg transition-colors"
            >
              See the pipeline
            </a>
          </div>
        </div>

        <div className="lg:col-span-5 grid grid-cols-2 gap-4">
          {stats.map((item) => (
            <div
              key={item.value}
              className="bg-[#0d131f]/90 border border-slate-800 rounded-xl p-6 flex flex-col justify-between"
            >
              <div className={`font-mono text-2xl sm:text-3xl font-bold ${item.color} mb-3`}>
                {item.value}
              </div>
              <p className="text-slate-400 text-sm leading-snug">{item.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
EOF

cat << 'EOF' > frontend/src/components/MethodologySection.jsx
import React, { useState } from 'react';
import { METHODOLOGY_STEPS } from '../data/projectData';

export default function MethodologySection() {
  const [activeIndex, setActiveIndex] = useState(3);
  const current = METHODOLOGY_STEPS[activeIndex];

  return (
    <section id="methodology" className="max-w-7xl mx-auto px-6 py-24 border-b border-slate-800/80">
      <p className="font-mono text-xs tracking-widest text-emerald-400 uppercase mb-3">
        03 · METHODOLOGY
      </p>
      <h2 className="text-3xl sm:text-4xl font-bold text-white mb-12">
        From camera frame to green light
      </h2>

      <div className="grid lg:grid-cols-12 gap-8 items-start mb-12">
        <div className="lg:col-span-7 space-y-2.5">
          {METHODOLOGY_STEPS.map((step, idx) => {
            const isSelected = idx === activeIndex;
            return (
              <button
                key={step.id}
                onClick={() => setActiveIndex(idx)}
                className={`w-full text-left px-5 py-3.5 rounded-xl border transition-all flex items-center justify-between ${
                  isSelected
                    ? 'bg-[#101929] border-emerald-500 text-white shadow-[0_0_20px_rgba(16,185,129,0.12)]'
                    : 'bg-[#0d131f]/80 border-slate-800/90 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-4">
                  <span className="font-mono text-xs text-slate-500">{step.id}</span>
                  <span className="font-semibold text-sm sm:text-base">{step.title}</span>
                </div>
                {step.isNovel && (
                  <span className="font-mono text-[10px] tracking-wider uppercase px-2.5 py-0.5 rounded-full bg-purple-500/15 text-purple-300 border border-purple-500/30">
                    NOVEL
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="lg:col-span-5 bg-[#0d131f] border border-slate-800 rounded-2xl p-8">
          <p className="font-mono text-xs tracking-wider text-emerald-400 uppercase mb-3">
            STEP {activeIndex + 1} OF {METHODOLOGY_STEPS.length} · {current.tag}
          </p>
          <h3 className="text-2xl font-bold text-white mb-4">{current.title}</h3>
          <p className="text-slate-300 leading-relaxed mb-8">{current.description}</p>

          <div className="flex items-center gap-3 mb-8">
            <button
              onClick={() => setActiveIndex((prev) => Math.max(0, prev - 1))}
              disabled={activeIndex === 0}
              className="px-4 py-2 rounded-lg border border-slate-700 text-sm text-slate-300 hover:bg-slate-800 disabled:opacity-40"
            >
              ← Prev
            </button>
            <button
              onClick={() =>
                setActiveIndex((prev) => Math.min(METHODOLOGY_STEPS.length - 1, prev + 1))
              }
              disabled={activeIndex === METHODOLOGY_STEPS.length - 1}
              className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm disabled:opacity-40"
            >
              Next →
            </button>
          </div>

          <div className="pt-5 border-t border-slate-800/80 font-mono text-xs text-slate-400">
            Capture → Detect → Analyze → Optimize → Control → Dashboard & Store
          </div>
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-5">
        <div className="bg-[#0d131f] border border-slate-800 rounded-xl p-6">
          <p className="text-xs text-slate-400 mb-2">Density score</p>
          <p className="font-mono text-lg text-emerald-400 font-semibold mb-2">
            D = Σ count × weight
          </p>
          <p className="text-xs text-slate-500">car 1 · bike 0.7 · bus 2 · truck 2</p>
        </div>

        <div className="bg-[#0d131f] border border-slate-800 rounded-xl p-6">
          <p className="text-xs text-slate-400 mb-2">Emission pressure</p>
          <p className="font-mono text-lg text-emerald-400 font-semibold mb-2">
            E = Σ count × emission × wait
          </p>
          <p className="text-xs text-slate-500">heavier queues score higher</p>
        </div>

        <div className="bg-[#0d131f] border border-slate-800 rounded-xl p-6">
          <p className="text-xs text-slate-400 mb-2">Green time</p>
          <p className="font-mono text-lg text-emerald-400 font-semibold mb-2">
            G = clamp(share(D,E) × cycle, min, max)
          </p>
          <p className="text-xs text-slate-500">+ yellow, clearance & fairness</p>
        </div>
      </div>
    </section>
  );
}
EOF

cat << 'EOF' > frontend/src/components/LiveDemoSection.jsx
import React, { useState, useEffect, useMemo } from 'react';
import { useTrafficStream } from '../hooks/useTrafficStream';

const INITIAL_LANES = {
  North: { cars: 14, bikes: 30, buses: 30, trucks: 30, wait: 126, emergency: false },
  East:  { cars: 7,  bikes: 7,  buses: 2,  trucks: 3,  wait: 86,  emergency: false },
  South: { cars: 14, bikes: 16, buses: 6,  trucks: 1,  wait: 237, emergency: false },
  West:  { cars: 2,  bikes: 6,  buses: 9,  trucks: 6,  wait: 355, emergency: false },
};

const WEIGHTS = { cars: 1.0, bikes: 0.7, buses: 2.0, trucks: 2.0 };
const EMISSION_FACTORS = { cars: 1.0, bikes: 0.4, buses: 3.2, trucks: 3.8 };

export default function LiveDemoSection() {
  const [lanes, setLanes] = useState(INITIAL_LANES);
  const [activePhase, setActivePhase] = useState('North');
  const [timer, setTimer] = useState(44);
  const [isPaused, setIsPaused] = useState(false);
  const [emissionWeight, setEmissionWeight] = useState(0.3);
  const [cameraFault, setCameraFault] = useState('NORMAL');
  const [useBackend, setUseBackend] = useState(false);

  const { backendData, connected, sendOverride } = useTrafficStream(useBackend);

  const computed = useMemo(() => {
    const directions = Object.keys(lanes);
    const metrics = {};
    let totalCombined = 0;

    directions.forEach((dir) => {
      const l = lanes[dir];
      const density =
        l.cars * WEIGHTS.cars +
        l.bikes * WEIGHTS.bikes +
        l.buses * WEIGHTS.buses +
        l.trucks * WEIGHTS.trucks;

      const rawEmission =
        l.cars * EMISSION_FACTORS.cars +
        l.bikes * EMISSION_FACTORS.bikes +
        l.buses * EMISSION_FACTORS.buses +
        l.trucks * EMISSION_FACTORS.trucks;

      const emissionPressure = Number(((rawEmission * (l.wait / 60)) / 10).toFixed(1));
      const combined = (1 - emissionWeight) * density + emissionWeight * emissionPressure;

      metrics[dir] = { density, emissionPressure, combined };
      totalCombined += combined;
    });

    const cycleBudget = 120;
    directions.forEach((dir) => {
      if (cameraFault !== 'NORMAL') {
        metrics[dir].green = 30;
      } else if (lanes[dir].emergency) {
        metrics[dir].green = 60;
      } else {
        const share = totalCombined > 0 ? metrics[dir].combined / totalCombined : 0.25;
        metrics[dir].green = Math.min(60, Math.max(10, Math.round(share * cycleBudget)));
      }
    });

    return metrics;
  }, [lanes, emissionWeight, cameraFault]);

  useEffect(() => {
    if (isPaused || (useBackend && connected)) return;
    const interval = setInterval(() => {
      setTimer((prev) => {
        if (prev <= 1) {
          const order = ['North', 'East', 'South', 'West'];
          const nextDir = order[(order.indexOf(activePhase) + 1) % order.length];
          setActivePhase(nextDir);
          return computed[nextDir].green;
        }
        return prev - 1;
      });

      setLanes((prev) => {
        const updated = { ...prev };
        Object.keys(updated).forEach((dir) => {
          if (dir === activePhase) {
            updated[dir] = {
              ...updated[dir],
              wait: 0,
              cars: Math.max(0, updated[dir].cars - 1),
            };
          } else {
            updated[dir] = {
              ...updated[dir],
              wait: updated[dir].wait + 1,
            };
          }
        });
        return updated;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [isPaused, activePhase, computed, useBackend, connected]);

  const currentLanes = useBackend && connected && backendData ? backendData.lanes : lanes;
  const currentPhase = useBackend && connected && backendData ? backendData.activePhase : activePhase;
  const currentTimer = useBackend && connected && backendData ? backendData.remainingSeconds : timer;
  const currentFault = useBackend && connected && backendData ? backendData.cameraFault : cameraFault;

  const updateCount = (dir, type, delta) => {
    setLanes((prev) => ({
      ...prev,
      [dir]: {
        ...prev[dir],
        [type]: Math.max(0, Math.min(40, prev[dir][type] + delta)),
      },
    }));
  };

  const triggerEmergency = (dir) => {
    if (useBackend && connected) {
      sendOverride({ emergencyDirection: dir });
    }
    setLanes((prev) => {
      const next = { ...prev };
      Object.keys(next).forEach((k) => {
        next[k] = { ...next[k], emergency: k === dir ? !next[k].emergency : false };
      });
      return next;
    });
    setActivePhase(dir);
    setTimer(60);
  };

  const handleFaultChange = (mode) => {
    setCameraFault(mode);
    if (useBackend && connected) {
      sendOverride({ cameraFault: mode });
    }
  };

  const resetDemo = () => {
    setLanes(INITIAL_LANES);
    setActivePhase('North');
    setTimer(44);
    setCameraFault('NORMAL');
    setIsPaused(false);
  };

  return (
    <section id="demo" className="max-w-7xl mx-auto px-6 py-24 border-b border-slate-800/80">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-10">
        <div>
          <p className="font-mono text-xs tracking-widest text-emerald-400 uppercase mb-3">
            04 · LIVE DEMO
          </p>
          <h2 className="text-3xl sm:text-4xl font-bold text-white mb-3">
            Run the intersection yourself
          </h2>
          <p className="text-slate-400 max-w-2xl">
            Add vehicles, trigger an ambulance, tune the emission weight, or break the camera with fog,
            glare or a frozen frame — and watch the signal plan adapt in real time.
          </p>
        </div>

        <button
          onClick={() => setUseBackend(!useBackend)}
          className={`font-mono text-xs px-4 py-2 rounded-lg border transition-colors ${
            useBackend
              ? 'bg-emerald-500/15 border-emerald-500 text-emerald-300'
              : 'bg-[#0d131f] border-slate-700 text-slate-300 hover:border-slate-500'
          }`}
        >
          {useBackend
            ? connected
              ? '● Backend API: Connected'
              : '○ Backend API: Connecting...'
            : 'Switch to Live Backend'}
        </button>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 bg-[#0d131f] border border-slate-800 rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-3">
              <span
                className={`font-mono text-xs px-3 py-1 rounded-full border ${
                  currentFault === 'NORMAL'
                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/40'
                    : 'bg-amber-500/15 text-amber-400 border-amber-500/40'
                }`}
              >
                {currentFault === 'NORMAL' ? 'ADAPTIVE MODE' : `FALLBACK (${currentFault})`}
              </span>
              <span className="font-mono text-xs text-slate-300">
                Phase: {currentPhase} GREEN · {currentTimer}s
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setIsPaused(!isPaused)}
                className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs px-3.5 py-1.5 rounded-lg"
              >
                {isPaused ? 'Resume' : 'Pause'}
              </button>
              <button
                onClick={resetDemo}
                className="bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs px-3.5 py-1.5 rounded-lg border border-slate-700"
              >
                Reset
              </button>
            </div>
          </div>

          <div className="relative h-[460px] rounded-xl bg-[#111622] border border-slate-800 overflow-hidden bg-grid-pattern">
            <div className="absolute top-3 left-3 z-20 bg-slate-950/80 border border-slate-800 px-3 py-1 rounded-md font-mono text-[11px] text-slate-300 flex items-center gap-2">
              <span
                className={`w-2 h-2 rounded-full ${
                  currentFault === 'NORMAL' ? 'bg-emerald-400 animate-pulse' : 'bg-red-500'
                }`}
              ></span>
              CAM-01 LIVE · YOLOv8
            </div>

            {currentFault !== 'NORMAL' && (
              <div className="absolute inset-0 z-10 bg-slate-200/20 backdrop-blur-sm flex items-center justify-center">
                <div className="bg-slate-950/90 border border-amber-500/50 px-4 py-2 rounded-lg font-mono text-xs text-amber-300">
                  ⚠ CAMERA HEALTH ALERT: {currentFault} DETECTED — USING FALLBACK PLAN
                </div>
              </div>
            )}

            <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-28 bg-[#1a202c] border-x border-dashed border-slate-600/50"></div>
            <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-28 bg-[#1a202c] border-y border-dashed border-slate-600/50"></div>
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-28 h-28 bg-[#1e2533]"></div>

            <SignalBeacon position="top-32 left-[34%]" active={currentPhase === 'North'} />
            <SignalBeacon position="top-[36%] right-28" active={currentPhase === 'East'} />
            <SignalBeacon position="bottom-28 right-[34%]" active={currentPhase === 'South'} />
            <SignalBeacon position="bottom-[36%] left-28" active={currentPhase === 'West'} />

            <div className="absolute top-6 left-1/2 -translate-x-1/2 flex flex-col gap-1 text-xs">
              {Array.from({ length: Math.min(8, Math.ceil(currentLanes.North.cars / 2)) }).map((_, i) => (
                <span key={i}>🚗 🏍️</span>
              ))}
            </div>
            <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex flex-col gap-1 text-xs">
              {Array.from({ length: Math.min(8, Math.ceil(currentLanes.South.cars / 2)) }).map((_, i) => (
                <span key={i}>🚗 🏍️</span>
              ))}
            </div>
            <div className="absolute left-4 top-1/2 -translate-y-1/2 flex flex-col gap-1 text-xs">
              <div>🚌 🚌 🚗 🚗</div>
              <div>🚚 🚚 🚚 🚌</div>
            </div>
            <div className="absolute right-4 top-1/2 -translate-y-1/2 flex flex-col gap-1 text-xs">
              <div>🚗 🚗 🏍️ 🏍️</div>
              <div>🚌 🚌 🚚 🚚</div>
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-400">
                Emission weight:{' '}
                <strong className="text-purple-400">{Math.round(emissionWeight * 100)}%</strong>
              </span>
              <input
                type="range"
                min="0"
                max="1"
                step="0.1"
                value={emissionWeight}
                onChange={(e) => setEmissionWeight(parseFloat(e.target.value))}
                className="accent-purple-500 w-28"
              />
            </div>

            <div className="flex items-center gap-1.5 text-xs">
              {['NORMAL', 'FOG', 'FROZEN'].map((mode) => (
                <button
                  key={mode}
                  onClick={() => handleFaultChange(mode)}
                  className={`px-2.5 py-1 rounded border font-mono text-[11px] ${
                    currentFault === mode
                      ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                      : 'bg-slate-900 border-slate-800 text-slate-400'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 bg-[#0d131f] border border-slate-800 rounded-2xl p-6 space-y-4">
          <h3 className="font-semibold text-white text-base mb-2">
            Lane queues & optimized green time
          </h3>

          {Object.keys(currentLanes).map((dir) => {
            const lane = currentLanes[dir];
            const stats = computed[dir];
            const greenVal = lane.green ?? stats.green;
            const emisVal = lane.emissionPressure ?? stats.emissionPressure;
            const isGreen = currentPhase === dir;

            return (
              <div
                key={dir}
                className="bg-[#090d16] border border-slate-800/90 rounded-xl p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        isGreen ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-red-500'
                      }`}
                    ></span>
                    <span className="font-semibold text-white text-sm">{dir}</span>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs text-slate-400">wait {lane.wait}s</span>
                    <button
                      onClick={() => triggerEmergency(dir)}
                      className={`text-xs px-2.5 py-1 rounded border transition-colors ${
                        lane.emergency
                          ? 'bg-red-500 text-white border-red-400 animate-pulse'
                          : 'bg-red-950/40 text-red-300 border-red-800/60 hover:bg-red-900/50'
                      }`}
                    >
                      🚑 Emergency
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-2">
                  {[
                    { key: 'cars', icon: '🚗' },
                    { key: 'bikes', icon: '🏍️' },
                    { key: 'buses', icon: '🚌' },
                    { key: 'trucks', icon: '🚚' },
                  ].map((v) => (
                    <div
                      key={v.key}
                      className="flex items-center justify-between bg-[#0f1623] border border-slate-800 rounded-lg px-2 py-1 text-xs"
                    >
                      <button
                        onClick={() => updateCount(dir, v.key, -1)}
                        className="text-slate-400 hover:text-white px-1"
                      >
                        −
                      </button>
                      <span className="font-mono text-slate-200">
                        {v.icon} {lane[v.key]}
                      </span>
                      <button
                        onClick={() => updateCount(dir, v.key, 1)}
                        className="text-emerald-400 hover:text-emerald-300 px-1"
                      >
                        +
                      </button>
                    </div>
                  ))}
                </div>

                <div className="space-y-1.5 pt-1 font-mono text-xs">
                  <div className="flex items-center gap-3">
                    <span className="w-10 text-slate-500">green</span>
                    <div className="flex-1 h-2 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-400 transition-all duration-300"
                        style={{ width: `${(greenVal / 60) * 100}%` }}
                      ></div>
                    </div>
                    <span className="w-12 text-right text-slate-300">{greenVal}s</span>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="w-10 text-slate-500">emis.</span>
                    <div className="flex-1 h-2 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-purple-400 transition-all duration-300"
                        style={{ width: `${Math.min(100, (emisVal / 500) * 100)}%` }}
                      ></div>
                    </div>
                    <span className="w-12 text-right text-slate-300">{emisVal}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function SignalBeacon({ position, active }) {
  return (
    <div
      className={`absolute ${position} bg-slate-900 border border-slate-700 px-2 py-1 rounded-full flex gap-1.5`}
    >
      <span className={`w-2.5 h-2.5 rounded-full ${!active ? 'bg-red-500' : 'bg-slate-700'}`} />
      <span className="w-2.5 h-2.5 rounded-full bg-slate-700" />
      <span
        className={`w-2.5 h-2.5 rounded-full ${
          active ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-slate-700'
        }`}
      />
    </div>
  );
}
EOF

cat << 'EOF' > frontend/src/App.jsx
import React, { useState } from 'react';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import MethodologySection from './components/MethodologySection';
import LiveDemoSection from './components/LiveDemoSection';
import {
  LITERATURE_COMPARISON,
  IMPACT_TABS,
  TECH_STACK,
  TEAM_MEMBERS,
} from './data/projectData';

export default function App() {
  const [openPaper, setOpenPaper] = useState(0);
  const [impactTab, setImpactTab] = useState('Social');

  return (
    <div className="min-h-screen bg-[#080c14] bg-grid-pattern text-slate-100">
      <Navbar />
      <Hero />

      <section id="problem" className="max-w-7xl mx-auto px-6 py-24 border-b border-slate-800/80">
        <p className="font-mono text-xs tracking-widest text-emerald-400 uppercase mb-3">
          01 · MOTIVATION
        </p>
        <h2 className="text-3xl sm:text-4xl font-bold text-white mb-4">
          Fixed timers don’t see the road
        </h2>
        <p className="text-slate-400 max-w-3xl leading-relaxed mb-12">
          You sit at a red light on an empty road while the opposite side is packed. Green time gets
          wasted, queues grow, fuel burns, emissions rise and ambulances get delayed.
        </p>

        <div className="grid md:grid-cols-3 gap-6">
          <div className="bg-[#0d131f] border border-slate-800 border-l-4 border-l-red-500 rounded-xl p-6">
            <h3 className="font-bold text-white text-lg mb-2">Wasted green time</h3>
            <p className="text-slate-400 text-sm leading-relaxed">
              Static timers run on schedule regardless of the actual traffic imbalance between directions.
            </p>
          </div>
          <div className="bg-[#0d131f] border border-slate-800 border-l-4 border-l-amber-400 rounded-xl p-6">
            <h3 className="font-bold text-white text-lg mb-2">Silent camera failure</h3>
            <p className="text-slate-400 text-sm leading-relaxed">
              Fog, glare, a covered lens or a frozen frame quietly corrupt detection — and most systems keep deciding on bad data.
            </p>
          </div>
          <div className="bg-[#0d131f] border border-slate-800 border-l-4 border-l-purple-400 rounded-xl p-6">
            <h3 className="font-bold text-white text-lg mb-2">All vehicles treated equal</h3>
            <p className="text-slate-400 text-sm leading-relaxed">
              A queue of idling trucks and buses pollutes far more per minute than the same length of cars or bikes.
            </p>
          </div>
        </div>
      </section>

      <section id="objectives" className="max-w-7xl mx-auto px-6 py-24 border-b border-slate-800/80">
        <p className="font-mono text-xs tracking-widest text-emerald-400 uppercase mb-3">
          02 · OBJECTIVES
        </p>
        <h2 className="text-3xl sm:text-4xl font-bold text-white mb-12">
          What the system sets out to do
        </h2>

        <div className="grid md:grid-cols-2 gap-6">
          <div className="bg-[#0d131f] border border-slate-800 rounded-2xl p-8">
            <h3 className="text-xl font-bold text-white mb-5">
              Real-time detection & dynamic signal optimization
            </h3>
            <ul className="space-y-3 text-sm text-slate-400 leading-relaxed">
              <li>▸ Process live CCTV with YOLO; count cars, motorcycles, buses, trucks and emergency vehicles.</li>
              <li>▸ Convert detections into a per-direction density score (weights, queue length, congestion).</li>
              <li>▸ Allocate green / yellow / red within min-max green, yellow interval and fairness bounds.</li>
              <li>▸ Detect ambulances, fire trucks and police vehicles and grant safe priority passage.</li>
            </ul>
          </div>

          <div className="bg-[#0d131f] border border-slate-800 rounded-2xl p-8">
            <h3 className="text-xl font-bold text-white mb-5">
              Reliable, emission-aware platform
            </h3>
            <ul className="space-y-3 text-sm text-slate-400 leading-relaxed">
              <li>▸ Monitor feed health: poor visibility, frozen frames, glare, fog, malfunction.</li>
              <li>▸ Auto-switch to fallback timing with operator alerts when the feed is unreliable.</li>
              <li>▸ Emission-pressure scoring that weighs heavy, high-emission vehicles in optimization.</li>
              <li>▸ One integrated platform with a real-time dashboard for traffic authorities.</li>
            </ul>
          </div>
        </div>
      </section>

      <MethodologySection />
      <LiveDemoSection />

      <section id="comparison" className="max-w-7xl mx-auto px-6 py-24 border-b border-slate-800/80">
        <h2 className="text-3xl sm:text-4xl font-bold text-white mb-10">How ASS compares</h2>

        <div className="space-y-3 mb-12">
          {LITERATURE_COMPARISON.map((item, idx) => (
            <div key={item.title} className="bg-[#0d131f] border border-slate-800 rounded-xl overflow-hidden">
              <button
                onClick={() => setOpenPaper(openPaper === idx ? -1 : idx)}
                className="w-full px-6 py-4 flex items-center justify-between text-left"
              >
                <div className="flex items-center gap-4">
                  <span className="font-mono text-xs text-slate-500">{item.year}</span>
                  <span className="font-semibold text-white">{item.title}</span>
                </div>
                <span className="text-slate-400 font-mono">{openPaper === idx ? '−' : '+'}</span>
              </button>
              {openPaper === idx && (
                <div className="px-6 pb-6 pt-2 grid md:grid-cols-2 gap-6 border-t border-slate-800/70 text-sm">
                  <div>
                    <p className="font-mono text-xs text-emerald-400 uppercase mb-1">HOW IT WORKS</p>
                    <p className="text-slate-300">{item.howItWorks}</p>
                  </div>
                  <div>
                    <p className="font-mono text-xs text-red-400 uppercase mb-1">LIMITATIONS</p>
                    <p className="text-slate-400">{item.limitations}</p>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="bg-[#0d131f] border border-slate-800 rounded-xl overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 text-slate-300">
              <tr>
                <th className="py-4 px-6">Capability</th>
                <th className="py-4 px-6">SCATS / SCOOT / Surtrac</th>
                <th className="py-4 px-6 text-emerald-400">ASS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 text-slate-300">
              <tr>
                <td className="py-4 px-6">Real-time YOLO detection</td>
                <td className="py-4 px-6 text-slate-500">Partial / sensor-based</td>
                <td className="py-4 px-6 text-emerald-400">✓</td>
              </tr>
              <tr>
                <td className="py-4 px-6">Emission-pressure scoring</td>
                <td className="py-4 px-6 text-slate-500">✕</td>
                <td className="py-4 px-6 text-emerald-400">✓</td>
              </tr>
              <tr>
                <td className="py-4 px-6">Camera health + fallback</td>
                <td className="py-4 px-6 text-slate-500">✕</td>
                <td className="py-4 px-6 text-emerald-400">✓</td>
              </tr>
              <tr>
                <td className="py-4 px-6">Software-only, existing CCTV</td>
                <td className="py-4 px-6 text-slate-500">✕</td>
                <td className="py-4 px-6 text-emerald-400">✓</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section id="impact" className="max-w-7xl mx-auto px-6 py-24 border-b border-slate-800/80">
        <p className="font-mono text-xs tracking-widest text-emerald-400 uppercase mb-3">
          06 · IMPACT
        </p>
        <h2 className="text-3xl sm:text-4xl font-bold text-white mb-10">Who benefits, and how</h2>

        <div className="bg-[#0d131f] border border-slate-800 rounded-2xl p-8">
          <div className="flex flex-wrap gap-3 mb-6">
            {Object.keys(IMPACT_TABS).map((tab) => (
              <button
                key={tab}
                onClick={() => setImpactTab(tab)}
                className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors ${
                  impactTab === tab
                    ? 'bg-emerald-500 text-slate-950 font-semibold'
                    : 'bg-slate-900 text-slate-300 border border-slate-800 hover:border-slate-700'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
          <p className="text-slate-200 text-lg leading-relaxed max-w-3xl">
            {IMPACT_TABS[impactTab]}
          </p>
        </div>
      </section>

      <section id="tech" className="max-w-7xl mx-auto px-6 py-24 border-b border-slate-800/80">
        <p className="font-mono text-xs tracking-widest text-emerald-400 uppercase mb-3">
          07 · TECHNOLOGY
        </p>
        <h2 className="text-3xl sm:text-4xl font-bold text-white mb-12">Stack & requirements</h2>

        <div className="grid md:grid-cols-3 gap-6">
          {TECH_STACK.map((item) => (
            <div key={item.category} className="bg-[#0d131f] border border-slate-800 rounded-xl p-6">
              <p className="font-mono text-xs text-emerald-400 uppercase mb-2">{item.category}</p>
              <h3 className="font-bold text-white text-lg mb-2">{item.title}</h3>
              <p className="text-slate-400 text-sm leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="team" className="max-w-7xl mx-auto px-6 py-24">
        <p className="font-mono text-xs tracking-widest text-emerald-400 uppercase mb-3">
          08 · TEAM
        </p>
        <h2 className="text-3xl sm:text-4xl font-bold text-white mb-12">The people behind ASS</h2>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-10">
          {TEAM_MEMBERS.map((member) => (
            <div key={member.roll} className="bg-[#0d131f] border border-slate-800 rounded-xl p-6">
              <div className="w-11 h-11 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 font-mono font-bold text-sm flex items-center justify-center mb-4">
                {member.initials}
              </div>
              <h3 className="font-bold text-white text-base">{member.name}</h3>
              <p className="font-mono text-xs text-slate-400 mt-1">{member.roll}</p>
            </div>
          ))}
        </div>

        <p className="text-xs text-slate-500 font-mono">
          Supervised by Ms. Aradhna Saini · Assistant Professor, Dept. of CSE · G.L. Bajaj Institute of Technology & Management
        </p>
      </section>
    </div>
  );
}
EOF

echo "All code written to files successfully!"
