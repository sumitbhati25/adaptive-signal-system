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
