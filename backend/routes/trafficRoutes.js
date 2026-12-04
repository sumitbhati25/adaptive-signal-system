const express = require('express');
const router = express.Router();
const db = require('../config/db');

const DIRECTIONS = ['North', 'East', 'South', 'West'];
const DEFAULT_LANES = {
  North: { cars: 14, bikes: 18, buses: 4, trucks: 5, wait: 95, emergency: false, emergencyType: null },
  East: { cars: 7, bikes: 7, buses: 2, trucks: 3, wait: 70, emergency: false, emergencyType: null },
  South: { cars: 12, bikes: 14, buses: 6, trucks: 2, wait: 140, emergency: false, emergencyType: null },
  West: { cars: 4, bikes: 6, buses: 7, trucks: 6, wait: 185, emergency: false, emergencyType: null },
};

const WEIGHTS = { cars: 1.0, bikes: 0.7, buses: 2.0, trucks: 2.0 };
const EMISSION_FACTORS_GPS = { cars: 2.3, bikes: 0.9, buses: 7.4, trucks: 8.8 };
const EMISSION_FACTORS = { cars: 1.0, bikes: 0.4, buses: 3.2, trucks: 3.8 };
const VEHICLE_KEYS = ['cars', 'bikes', 'buses', 'trucks', 'wait'];

const EMERGENCY_PRIORITY = { fire_truck: 3, ambulance: 2, police: 1 };
const EMERGENCY_LABELS = { fire_truck: 'Fire Truck', ambulance: 'Ambulance', police: 'Police' };

function classifyDensity(density) {
  if (density >= 45) return 'CRITICAL';
  if (density >= 25) return 'HIGH';
  if (density >= 12) return 'MODERATE';
  return 'LOW';
}

function normalizeEmergencyType(lane) {
  if (typeof lane.emergencyType === 'string') {
    const key = lane.emergencyType.trim().toLowerCase().replace(/\s+/g, '_');
    if (EMERGENCY_PRIORITY[key]) return key;
  }
  if (lane.emergency) return 'ambulance';
  return null;
}

function createInitialState() {
  const state = {
    mode: 'ADAPTIVE MODE',
    activePhase: 'North',
    signalState: 'GREEN',
    remainingSeconds: 38,
    paused: false,
    cameraFault: 'NORMAL',
    emissionWeight: 0.3,
    totalEstimatedEmissionsGrams: 0,
    firebaseConnected: false,
    updatedAt: new Date().toISOString(),
    emergencyAlert: null,
    recentAlerts: [],
    lanes: JSON.parse(JSON.stringify(DEFAULT_LANES)),
  };
  recomputeLaneMetrics(state);
  state.remainingSeconds = state.lanes[state.activePhase].green;
  return state;
}

let lastExternalIngestAt = 0;
let lastAlertSignature = null;
let latestState = createInitialState();

function recomputeLaneMetrics(state) {
  const dirs = Object.keys(state.lanes);
  const emissionWeight = Math.max(0, Math.min(1, Number(state.emissionWeight ?? 0.3)));
  const waitWeight = emissionWeight <= 0.8 ? 0.2 : Math.max(0, 1 - emissionWeight);
  const densityWeight = Math.max(0, 1 - emissionWeight - waitWeight);

  const combinedByDir = {};
  let totalCombined = 0;
  let totalEmissionsG = 0;

  let winnerDir = null;
  let winnerType = null;
  let winnerRank = 0;
  let winnerTie = [-1, -1];

  dirs.forEach((dir) => {
    const lane = state.lanes[dir];
    const cars = Number(lane.cars ?? 0);
    const bikes = Number(lane.bikes ?? 0);
    const buses = Number(lane.buses ?? 0);
    const trucks = Number(lane.trucks ?? 0);
    const wait = Math.max(0, Number(lane.wait ?? 0));

    const density = Number(
      (
        cars * WEIGHTS.cars +
        bikes * WEIGHTS.bikes +
        buses * WEIGHTS.buses +
        trucks * WEIGHTS.trucks
      ).toFixed(2)
    );

    const idleGps =
      cars * EMISSION_FACTORS_GPS.cars +
      bikes * EMISSION_FACTORS_GPS.bikes +
      buses * EMISSION_FACTORS_GPS.buses +
      trucks * EMISSION_FACTORS_GPS.trucks;
    const estimatedEmissionsGrams = Number((idleGps * Math.max(1, wait)).toFixed(1));

    const rawEmission =
      cars * EMISSION_FACTORS.cars +
      bikes * EMISSION_FACTORS.bikes +
      buses * EMISSION_FACTORS.buses +
      trucks * EMISSION_FACTORS.trucks;
    const emissionPressure = Number(((rawEmission * (wait / 60)) / 10).toFixed(1));

    const emType = normalizeEmergencyType(lane);
    lane.totalVehicles = cars + bikes + buses + trucks + (emType ? 1 : 0);
    lane.density = density;
    lane.densityLevel = classifyDensity(density);
    lane.estimatedEmissionsGrams = estimatedEmissionsGrams;
    lane.emissionPressure = emissionPressure;
    lane.emergency = Boolean(emType);
    lane.emergencyType = emType;
    lane.emergencyLabel = emType ? EMERGENCY_LABELS[emType] : null;
    lane.emergencyPriority = emType ? EMERGENCY_PRIORITY[emType] : 0;

    const combined =
      densityWeight * density + emissionWeight * emissionPressure + waitWeight * (wait / 30) * 10;
    combinedByDir[dir] = combined;
    totalCombined += combined;
    totalEmissionsG += estimatedEmissionsGrams;

    if (emType) {
      const rank = EMERGENCY_PRIORITY[emType];
      const tie = [wait, density];
      if (
        rank > winnerRank ||
        (rank === winnerRank && (tie[0] > winnerTie[0] || (tie[0] === winnerTie[0] && tie[1] > winnerTie[1])))
      ) {
        winnerDir = dir;
        winnerType = emType;
        winnerRank = rank;
        winnerTie = tie;
      }
    }
  });

  const competingEmergencies = [];
  dirs.forEach((dir) => {
    const lane = state.lanes[dir];
    if (lane.emergency) {
      competingEmergencies.push({
        direction: dir,
        type: lane.emergencyType,
        label: lane.emergencyLabel,
        priority: lane.emergencyPriority,
        preempted: dir === winnerDir,
      });
    }

    if (state.cameraFault !== 'NORMAL') {
      lane.green = 30;
    } else if (winnerDir) {
      if (dir === winnerDir) {
        lane.green = 60;
      } else {
        const share = totalCombined > 0 ? combinedByDir[dir] / totalCombined : 0.25;
        lane.green = Math.min(35, Math.max(10, Math.round(share * 72)));
      }
    } else {
      const share = totalCombined > 0 ? combinedByDir[dir] / totalCombined : 0.25;
      lane.green = Math.min(60, Math.max(10, Math.round(share * 120)));
    }
  });

  competingEmergencies.sort((a, b) => b.priority - a.priority);
  state.totalEstimatedEmissionsGrams = Number(totalEmissionsG.toFixed(1));
  state.updatedAt = new Date().toISOString();

  if (winnerDir && winnerType && state.cameraFault === 'NORMAL') {
    const alertPayload = {
      id: `${Date.now()}`,
      timestamp: state.updatedAt,
      active: true,
      direction: winnerDir,
      vehicleType: winnerType,
      label: EMERGENCY_LABELS[winnerType],
      priority: winnerRank,
      priorityOrder: 'Fire Truck > Ambulance > Police',
      message: `${EMERGENCY_LABELS[winnerType]} in ${winnerDir} lane (Priority ${winnerRank}/3) — Immediate green corridor granted`,
      competingEmergencies,
    };
    state.emergencyAlert = alertPayload;
    state.mode = `EMERGENCY PREEMPTION (${EMERGENCY_LABELS[winnerType].toUpperCase()})`;
    if (state.activePhase !== winnerDir) {
      state.activePhase = winnerDir;
      state.signalState = 'GREEN';
      state.remainingSeconds = 60;
      state.lanes[winnerDir].wait = 0;
    }
    const sig = `${winnerDir}:${winnerType}`;
    if (lastAlertSignature !== sig) {
      lastAlertSignature = sig;
      state.recentAlerts = [alertPayload, ...(state.recentAlerts || [])].slice(0, 25);
    }
  } else {
    state.emergencyAlert = null;
    lastAlertSignature = null;
    state.mode = state.cameraFault === 'NORMAL' ? 'ADAPTIVE MODE' : `FALLBACK (${state.cameraFault})`;
  }
}

function tickState() {
  if (latestState.paused) return;
  if (lastExternalIngestAt > 0 && Date.now() - lastExternalIngestAt < 3000) return;

  const active = latestState.activePhase;
  const sigState = latestState.signalState || 'GREEN';

  DIRECTIONS.forEach((dir) => {
    const lane = latestState.lanes[dir];
    if (!lane) return;
    if (dir === active && sigState === 'GREEN') {
      lane.wait = 0;
      if ((lane.cars ?? 0) > 0) lane.cars = Math.max(0, lane.cars - 1);
    } else {
      lane.wait = (lane.wait ?? 0) + 1;
    }
  });

  latestState.remainingSeconds -= 1;
  if (latestState.remainingSeconds <= 0) {
    if (sigState === 'GREEN') {
      latestState.signalState = 'YELLOW';
      latestState.remainingSeconds = 3;
    } else {
      latestState.signalState = 'GREEN';
      const nextDir = DIRECTIONS[(DIRECTIONS.indexOf(active) + 1) % DIRECTIONS.length];
      latestState.activePhase = nextDir;
      latestState.lanes[nextDir].wait = 0;
      recomputeLaneMetrics(latestState);
      latestState.remainingSeconds = latestState.lanes[nextDir].green;
      return;
    }
  }

  recomputeLaneMetrics(latestState);
}

// Automatically advance phases and recalculate adaptive green timings every 1s
setInterval(tickState, 1000);

router.post('/ingest', async (req, res) => {
  try {
    lastExternalIngestAt = Date.now();
    const { activePhase, signalState, remainingSeconds, cameraHealth, lanes } = req.body;

    latestState = {
      ...latestState,
      activePhase: activePhase || latestState.activePhase,
      signalState: signalState || 'GREEN',
      remainingSeconds: remainingSeconds ?? latestState.remainingSeconds,
      cameraFault: cameraHealth?.status || 'NORMAL',
      lanes: lanes || latestState.lanes,
    };
    recomputeLaneMetrics(latestState);

    const insertLaneSQL = `
      INSERT INTO lane_telemetry 
      (direction, cars, bikes, buses, trucks, emergency_detected, wait_seconds, density_score, emission_pressure, allocated_green_sec)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    for (const [dir, data] of Object.entries(latestState.lanes)) {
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

    if (cameraHealth && cameraHealth.status !== 'NORMAL') {
      await db.execute(
        `INSERT INTO camera_health_logs (status, brightness_score, blur_variance, fallback_triggered) VALUES (?, ?, ?, ?)`,
        [cameraHealth.status, cameraHealth.brightness, cameraHealth.blur, true]
      );
    }

    res.status(200).json({ success: true, message: 'Telemetry ingested', state: latestState });
  } catch (err) {
    console.error('Ingest error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/live', (req, res) => {
  recomputeLaneMetrics(latestState);
  res.json(latestState);
});

router.post('/tick', (req, res) => {
  const prevPaused = latestState.paused;
  latestState.paused = false;
  tickState();
  latestState.paused = prevPaused;
  res.json({ success: true, state: latestState });
});

router.post('/override', (req, res) => {
  const {
    direction,
    lanes,
    emergencyDirection,
    emergencyType,
    clearEmergencyDirection,
    cameraFault,
    emissionWeight,
    paused,
    reset,
    ...rest
  } = req.body;

  if (reset) {
    lastAlertSignature = null;
    latestState = createInitialState();
    return res.json({ success: true, state: latestState });
  }

  if (lanes && typeof lanes === 'object') {
    Object.entries(lanes).forEach(([dir, patch]) => {
      if (latestState.lanes[dir] && patch && typeof patch === 'object') {
        latestState.lanes[dir] = {
          ...latestState.lanes[dir],
          ...patch,
        };
      }
    });
  }

  if (direction && latestState.lanes[direction]) {
    VEHICLE_KEYS.forEach((key) => {
      if (typeof rest[key] === 'number') {
        latestState.lanes[direction][key] = rest[key];
      }
    });
  }

  if (clearEmergencyDirection && latestState.lanes[clearEmergencyDirection]) {
    latestState.lanes[clearEmergencyDirection].emergency = false;
    latestState.lanes[clearEmergencyDirection].emergencyType = null;
  }

  if (emergencyDirection && latestState.lanes[emergencyDirection]) {
    const type = emergencyType || 'ambulance';
    const lane = latestState.lanes[emergencyDirection];
    if (lane.emergency && lane.emergencyType === type) {
      lane.emergency = false;
      lane.emergencyType = null;
    } else {
      lane.emergency = true;
      lane.emergencyType = type;
    }
  }

  if (cameraFault) {
    latestState.cameraFault = cameraFault;
  }

  if (typeof emissionWeight === 'number') {
    latestState.emissionWeight = emissionWeight;
  }

  if (typeof paused === 'boolean') {
    latestState.paused = paused;
  }

  recomputeLaneMetrics(latestState);

  res.json({ success: true, state: latestState });
});

module.exports = router;
