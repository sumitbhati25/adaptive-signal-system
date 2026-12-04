const express = require('express');
const router = express.Router();
const db = require('../config/db');

const DEFAULT_LANES = {
  North: { cars: 14, bikes: 30, buses: 30, trucks: 30, wait: 126, green: 60, emissionPressure: 464.1, emergency: false },
  East:  { cars: 7,  bikes: 7,  buses: 2,  trucks: 3,  wait: 86,  green: 10, emissionPressure: 37.7,  emergency: false },
  South: { cars: 14, bikes: 16, buses: 6,  trucks: 1,  wait: 237, green: 19, emissionPressure: 165.5, emergency: false },
  West:  { cars: 2,  bikes: 6,  buses: 9,  trucks: 6,  wait: 355, green: 23, emissionPressure: 310.0, emergency: false },
};

const WEIGHTS = { cars: 1.0, bikes: 0.7, buses: 2.0, trucks: 2.0 };
const EMISSION_FACTORS = { cars: 1.0, bikes: 0.4, buses: 3.2, trucks: 3.8 };
const VEHICLE_KEYS = ['cars', 'bikes', 'buses', 'trucks'];

let latestState = {
  mode: 'ADAPTIVE MODE',
  activePhase: 'North',
  remainingSeconds: 44,
  cameraFault: 'NORMAL',
  emissionWeight: 0.3,
  lanes: JSON.parse(JSON.stringify(DEFAULT_LANES)),
};

function recomputeLaneMetrics(state) {
  const dirs = Object.keys(state.lanes);
  const combinedByDir = {};
  let totalCombined = 0;

  dirs.forEach((dir) => {
    const lane = state.lanes[dir];
    const density =
      (lane.cars ?? 0) * WEIGHTS.cars +
      (lane.bikes ?? 0) * WEIGHTS.bikes +
      (lane.buses ?? 0) * WEIGHTS.buses +
      (lane.trucks ?? 0) * WEIGHTS.trucks;

    const rawEmission =
      (lane.cars ?? 0) * EMISSION_FACTORS.cars +
      (lane.bikes ?? 0) * EMISSION_FACTORS.bikes +
      (lane.buses ?? 0) * EMISSION_FACTORS.buses +
      (lane.trucks ?? 0) * EMISSION_FACTORS.trucks;

    const emissionPressure = Number(((rawEmission * ((lane.wait ?? 0) / 60)) / 10).toFixed(1));
    const combined = (1 - state.emissionWeight) * density + state.emissionWeight * emissionPressure;

    lane.emissionPressure = emissionPressure;
    combinedByDir[dir] = combined;
    totalCombined += combined;
  });

  dirs.forEach((dir) => {
    const lane = state.lanes[dir];
    if (state.cameraFault !== 'NORMAL') {
      lane.green = 30;
    } else if (lane.emergency) {
      lane.green = 60;
    } else {
      const share = totalCombined > 0 ? combinedByDir[dir] / totalCombined : 0.25;
      lane.green = Math.min(60, Math.max(10, Math.round(share * 120)));
    }
  });
}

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
  const { direction, lanes, emergencyDirection, cameraFault, emissionWeight, reset, ...rest } = req.body;

  if (reset) {
    latestState = {
      mode: 'ADAPTIVE MODE',
      activePhase: 'North',
      remainingSeconds: 44,
      cameraFault: 'NORMAL',
      emissionWeight: 0.3,
      lanes: JSON.parse(JSON.stringify(DEFAULT_LANES)),
    };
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

  recomputeLaneMetrics(latestState);

  res.json({ success: true, state: latestState });
});

module.exports = router;
