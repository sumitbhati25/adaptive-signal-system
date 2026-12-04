import React, { useState, useEffect, useMemo } from 'react';
import { useTrafficStream } from '../hooks/useTrafficStream';

const DIRECTIONS = ['North', 'East', 'South', 'West'];

const INITIAL_LANES = {
  North: { cars: 14, bikes: 18, buses: 4, trucks: 5, wait: 95, emergency: false, emergencyType: null },
  East: { cars: 7, bikes: 7, buses: 2, trucks: 3, wait: 70, emergency: false, emergencyType: null },
  South: { cars: 12, bikes: 14, buses: 6, trucks: 2, wait: 140, emergency: false, emergencyType: null },
  West: { cars: 4, bikes: 6, buses: 7, trucks: 6, wait: 185, emergency: false, emergencyType: null },
};

const WEIGHTS = { cars: 1.0, bikes: 0.7, buses: 2.0, trucks: 2.0 };
const EMISSION_FACTORS_GPS = { cars: 2.3, bikes: 0.9, buses: 7.4, trucks: 8.8 };
const EMISSION_PRESSURE_FACTORS = { cars: 1.0, bikes: 0.4, buses: 3.2, trucks: 3.8 };

// Strict priority hierarchy: Fire Truck > Ambulance > Police
const EMERGENCY_TYPES = [
  { key: 'fire_truck', label: 'Fire Truck', short: 'Fire', icon: '🚒', priority: 3 },
  { key: 'ambulance', label: 'Ambulance', short: 'Amb', icon: '🚑', priority: 2 },
  { key: 'police', label: 'Police', short: 'Pol', icon: '🚓', priority: 1 },
];

const EMERGENCY_MAP = Object.fromEntries(EMERGENCY_TYPES.map((e) => [e.key, e]));

function classifyDensity(density) {
  if (density >= 45) return 'CRITICAL';
  if (density >= 25) return 'HIGH';
  if (density >= 12) return 'MODERATE';
  return 'LOW';
}

function getDensityBadgeClass(level) {
  switch (level) {
    case 'CRITICAL':
      return 'bg-red-500/15 text-red-300 border-red-500/40';
    case 'HIGH':
      return 'bg-amber-500/15 text-amber-300 border-amber-500/40';
    case 'MODERATE':
      return 'bg-sky-500/15 text-sky-300 border-sky-500/40';
    default:
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40';
  }
}

export default function LiveDemoSection() {
  const [lanes, setLanes] = useState(INITIAL_LANES);
  const [activePhase, setActivePhase] = useState('North');
  const [signalState, setSignalState] = useState('GREEN');
  const [timer, setTimer] = useState(38);
  const [isPaused, setIsPaused] = useState(false);
  const [emissionWeight, setEmissionWeight] = useState(0.3);
  const [cameraFault, setCameraFault] = useState('NORMAL');
  const [useBackend, setUseBackend] = useState(false);
  const [localAlerts, setLocalAlerts] = useState([]);

  const { backendData, connected, transport, firebaseConnected, sendOverride } =
    useTrafficStream(useBackend);

  const backendLanes = backendData?.lanes ?? backendData;
  const hasLiveLanes = Boolean(
    useBackend &&
      connected &&
      backendLanes &&
      typeof backendLanes === 'object' &&
      backendLanes.North
  );

  const computed = useMemo(() => {
    const sourceLanes = hasLiveLanes ? backendLanes : lanes;
    const activeFault =
      hasLiveLanes && backendData?.cameraFault ? backendData.cameraFault : cameraFault;
    const waitWeight = emissionWeight <= 0.8 ? 0.2 : Math.max(0, 1 - emissionWeight);
    const densityWeight = Math.max(0, 1 - emissionWeight - waitWeight);

    const metrics = {};
    let totalScore = 0;
    let totalVehicles = 0;
    let totalDensity = 0;
    let totalEmissionsGrams = 0;

    let winnerDir = null;
    let winnerMeta = null;
    let winnerTie = [-1, -1];

    DIRECTIONS.forEach((dir) => {
      const l = sourceLanes[dir] || INITIAL_LANES[dir];
      const cars = l.cars ?? 0;
      const bikes = l.bikes ?? 0;
      const buses = l.buses ?? 0;
      const trucks = l.trucks ?? 0;
      const wait = l.wait ?? 0;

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

      const rawPressure =
        cars * EMISSION_PRESSURE_FACTORS.cars +
        bikes * EMISSION_PRESSURE_FACTORS.bikes +
        buses * EMISSION_PRESSURE_FACTORS.buses +
        trucks * EMISSION_PRESSURE_FACTORS.trucks;
      const emissionPressure = Number(((rawPressure * (wait / 60)) / 10).toFixed(1));

      const emType = l.emergencyType || (l.emergency ? 'ambulance' : null);
      const emMeta = emType ? EMERGENCY_MAP[emType] : null;
      const laneTotal = cars + bikes + buses + trucks + (emMeta ? 1 : 0);

      const combined =
        densityWeight * density + emissionWeight * emissionPressure + waitWeight * (wait / 30) * 10;

      metrics[dir] = {
        totalVehicles: laneTotal,
        density,
        densityLevel: l.densityLevel || classifyDensity(density),
        estimatedEmissionsGrams: l.estimatedEmissionsGrams ?? estimatedEmissionsGrams,
        emissionPressure: l.emissionPressure ?? emissionPressure,
        combined,
        emergencyType: emType,
        emergencyMeta: emMeta,
      };

      totalScore += combined;
      totalVehicles += laneTotal;
      totalDensity += density;
      totalEmissionsGrams += metrics[dir].estimatedEmissionsGrams;

      if (emMeta) {
        const tie = [wait, density];
        if (
          !winnerMeta ||
          emMeta.priority > winnerMeta.priority ||
          (emMeta.priority === winnerMeta.priority &&
            (tie[0] > winnerTie[0] || (tie[0] === winnerTie[0] && tie[1] > winnerTie[1])))
        ) {
          winnerDir = dir;
          winnerMeta = emMeta;
          winnerTie = tie;
        }
      }
    });

    const cycleBudget = 120;
    const competingEmergencies = [];

    DIRECTIONS.forEach((dir) => {
      const m = metrics[dir];
      if (m.emergencyMeta) {
        competingEmergencies.push({
          direction: dir,
          type: m.emergencyType,
          label: m.emergencyMeta.label,
          priority: m.emergencyMeta.priority,
          preempted: dir === winnerDir,
        });
      }

      if (activeFault !== 'NORMAL') {
        m.green = 30;
      } else if (winnerDir) {
        if (dir === winnerDir) {
          m.green = 60;
        } else {
          const share = totalScore > 0 ? m.combined / totalScore : 0.25;
          m.green = Math.min(35, Math.max(10, Math.round(share * (cycleBudget * 0.6))));
        }
      } else {
        const share = totalScore > 0 ? m.combined / totalScore : 0.25;
        m.green = Math.min(60, Math.max(10, Math.round(share * cycleBudget)));
      }
    });

    competingEmergencies.sort((a, b) => b.priority - a.priority);

    const localEmergencyAlert =
      winnerDir && winnerMeta && activeFault === 'NORMAL'
        ? {
            active: true,
            direction: winnerDir,
            vehicleType: winnerMeta.key,
            label: winnerMeta.label,
            priority: winnerMeta.priority,
            priorityOrder: 'Fire Truck > Ambulance > Police',
            message: `${winnerMeta.label} detected in ${winnerDir} lane (Priority ${winnerMeta.priority}/3) — Immediate green corridor granted`,
            competingEmergencies,
          }
        : null;

    return {
      perLane: metrics,
      totalVehicles,
      totalDensity: Number(totalDensity.toFixed(1)),
      totalEmissionsGrams: Number(totalEmissionsGrams.toFixed(1)),
      priorityDirection: winnerDir,
      emergencyAlert: hasLiveLanes ? backendData?.emergencyAlert ?? null : localEmergencyAlert,
    };
  }, [hasLiveLanes, backendLanes, backendData, lanes, emissionWeight, cameraFault]);

  useEffect(() => {
    if (isPaused || hasLiveLanes) return;
    const interval = setInterval(() => {
      setTimer((prev) => {
        if (prev <= 1) {
          if (signalState === 'GREEN') {
            setSignalState('YELLOW');
            return 3;
          }
          setSignalState('GREEN');
          const nextDir =
            DIRECTIONS[(DIRECTIONS.indexOf(activePhase) + 1) % DIRECTIONS.length];
          setActivePhase(nextDir);
          return computed.perLane[nextDir]?.green ?? 30;
        }
        return prev - 1;
      });

      setLanes((prev) => {
        const updated = { ...prev };
        DIRECTIONS.forEach((dir) => {
          if (dir === activePhase && signalState === 'GREEN') {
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
  }, [isPaused, activePhase, signalState, computed, hasLiveLanes]);

  const currentLanes = hasLiveLanes ? backendLanes : lanes;
  const currentPhase =
    hasLiveLanes && backendData?.activePhase ? backendData.activePhase : activePhase;
  const currentSignalState =
    hasLiveLanes && backendData?.signalState ? backendData.signalState : signalState;
  const currentTimer =
    hasLiveLanes && backendData?.remainingSeconds !== undefined
      ? backendData.remainingSeconds
      : timer;
  const currentFault =
    hasLiveLanes && backendData?.cameraFault ? backendData.cameraFault : cameraFault;
  const currentPaused =
    hasLiveLanes && typeof backendData?.paused === 'boolean' ? backendData.paused : isPaused;
  const recentAlerts = hasLiveLanes
    ? backendData?.recentAlerts || []
    : localAlerts;

  useEffect(() => {
    if (hasLiveLanes && typeof backendData?.emissionWeight === 'number') {
      setEmissionWeight(backendData.emissionWeight);
    }
  }, [hasLiveLanes, backendData?.emissionWeight]);

  const updateCount = (dir, type, delta) => {
    const baseLane = currentLanes[dir] || lanes[dir] || INITIAL_LANES[dir];
    const nextValue = Math.max(0, Math.min(40, (baseLane[type] ?? 0) + delta));

    if (useBackend && connected) {
      sendOverride({
        direction: dir,
        [type]: nextValue,
        lanes: {
          [dir]: {
            ...baseLane,
            [type]: nextValue,
          },
        },
      });
    }

    setLanes((prev) => ({
      ...prev,
      [dir]: {
        ...(prev[dir] || INITIAL_LANES[dir]),
        [type]: nextValue,
      },
    }));
  };

  const triggerEmergency = (dir, emergencyType) => {
    if (useBackend && connected) {
      sendOverride({ emergencyDirection: dir, emergencyType });
    }

    setLanes((prev) => {
      const target = prev[dir];
      const isSameActive = target.emergency && target.emergencyType === emergencyType;
      const next = {
        ...prev,
        [dir]: {
          ...target,
          emergency: !isSameActive,
          emergencyType: isSameActive ? null : emergencyType,
        },
      };

      // Find highest-priority emergency across all lanes after toggle
      let bestDir = null;
      let bestPriority = 0;
      DIRECTIONS.forEach((d) => {
        const em = next[d].emergency ? EMERGENCY_MAP[next[d].emergencyType] : null;
        if (em && em.priority > bestPriority) {
          bestPriority = em.priority;
          bestDir = d;
        }
      });

      if (bestDir) {
        const meta = EMERGENCY_MAP[next[bestDir].emergencyType];
        setActivePhase(bestDir);
        setSignalState('GREEN');
        setTimer(60);
        setLocalAlerts((alerts) => [
          {
            id: `${Date.now()}`,
            timestamp: new Date().toLocaleTimeString(),
            direction: bestDir,
            vehicleType: meta.key,
            label: meta.label,
            priority: meta.priority,
            message: `${meta.label} in ${bestDir} lane (Priority ${meta.priority}/3) — Green corridor granted`,
          },
          ...alerts.slice(0, 7),
        ]);
      }

      return next;
    });
  };

  const handleFaultChange = (mode) => {
    setCameraFault(mode);
    if (useBackend && connected) {
      sendOverride({ cameraFault: mode });
    }
  };

  const handleEmissionWeightChange = (val) => {
    setEmissionWeight(val);
    if (useBackend && connected) {
      sendOverride({ emissionWeight: val });
    }
  };

  const togglePause = () => {
    const nextPaused = !currentPaused;
    setIsPaused(nextPaused);
    if (useBackend && connected) {
      sendOverride({ paused: nextPaused });
    }
  };

  const resetDemo = () => {
    setLanes(INITIAL_LANES);
    setActivePhase('North');
    setSignalState('GREEN');
    setTimer(38);
    setCameraFault('NORMAL');
    setIsPaused(false);
    setLocalAlerts([]);
    if (useBackend && connected) {
      sendOverride({ reset: true });
    }
  };

  return (
    <section id="demo" className="max-w-7xl mx-auto px-6 py-24 border-b border-slate-800/80">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
        <div>
          <p className="font-mono text-xs tracking-widest text-emerald-400 uppercase mb-3">
            04 · LIVE DASHBOARD & SIMULATION
          </p>
          <h2 className="text-3xl sm:text-4xl font-bold text-white mb-3">
            Run the intersection yourself
          </h2>
          <p className="text-slate-400 max-w-2xl">
            Monitor lane-wise counts, traffic density, idling CO₂ emissions, and dynamic green
            timings — or dispatch Fire Trucks, Ambulances, and Police to verify priority preemption
            (Fire Truck &gt; Ambulance &gt; Police).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {useBackend && connected && (
            <span className="font-mono text-[11px] px-3 py-2 rounded-lg border border-sky-500/40 bg-sky-500/10 text-sky-300">
              {firebaseConnected ? '🔥 Firebase Sync: Live' : `⚡ FastAPI (${transport.toUpperCase()})`}
            </span>
          )}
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
                ? '● FastAPI Backend: Connected'
                : '○ FastAPI Backend: Connecting...'
              : 'Connect FastAPI + Firebase'}
          </button>
        </div>
      </div>

      {/* Top KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="bg-[#0d131f] border border-slate-800 rounded-xl p-4">
          <p className="font-mono text-[11px] text-slate-400 uppercase">Total Vehicles</p>
          <p className="text-2xl font-bold text-white mt-1">{computed.totalVehicles}</p>
          <p className="text-xs text-slate-500 mt-0.5">Across 4 approach lanes</p>
        </div>
        <div className="bg-[#0d131f] border border-slate-800 rounded-xl p-4">
          <p className="font-mono text-[11px] text-slate-400 uppercase">Intersection Density</p>
          <p className="text-2xl font-bold text-emerald-400 mt-1">{computed.totalDensity}</p>
          <p className="text-xs text-slate-500 mt-0.5">Weighted PCE score</p>
        </div>
        <div className="bg-[#0d131f] border border-slate-800 rounded-xl p-4">
          <p className="font-mono text-[11px] text-slate-400 uppercase">Estimated Idling CO₂</p>
          <p className="text-2xl font-bold text-purple-400 mt-1">
            {(computed.totalEmissionsGrams / 1000).toFixed(2)} kg
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            {computed.totalEmissionsGrams.toLocaleString()} g across queued wait
          </p>
        </div>
        <div className="bg-[#0d131f] border border-slate-800 rounded-xl p-4">
          <p className="font-mono text-[11px] text-slate-400 uppercase">Active Signal Phase</p>
          <p className="text-2xl font-bold text-amber-300 mt-1">
            {currentPhase} · {currentTimer}s
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            State: {currentSignalState} ({currentFault === 'NORMAL' ? 'Adaptive' : 'Fallback'})
          </p>
        </div>
      </div>

      {/* Emergency Priority Alert Banner */}
      <EmergencyBanner alert={computed.emergencyAlert} />

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 space-y-6">
          <div className="bg-[#0d131f] border border-slate-800 rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-3">
                <span
                  className={`font-mono text-xs px-3 py-1 rounded-full border ${
                    computed.emergencyAlert
                      ? 'bg-red-500/15 text-red-300 border-red-500/40 animate-pulse'
                      : currentFault === 'NORMAL'
                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/40'
                        : 'bg-amber-500/15 text-amber-400 border-amber-500/40'
                  }`}
                >
                  {computed.emergencyAlert
                    ? `PREEMPTION (${computed.emergencyAlert.label.toUpperCase()})`
                    : currentFault === 'NORMAL'
                      ? 'ADAPTIVE MODE'
                      : `FALLBACK (${currentFault})`}
                </span>
                <span className="font-mono text-xs text-slate-300">
                  {currentPhase} {currentSignalState} · {currentTimer}s
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={togglePause}
                  className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs px-3.5 py-1.5 rounded-lg"
                >
                  {currentPaused ? 'Resume' : 'Pause'}
                </button>
                <button
                  onClick={resetDemo}
                  className="bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs px-3.5 py-1.5 rounded-lg border border-slate-700"
                >
                  Reset
                </button>
              </div>
            </div>

            <div className="relative h-[430px] rounded-xl bg-[#111622] border border-slate-800 overflow-hidden bg-grid-pattern">
              <div className="absolute top-3 left-3 z-20 bg-slate-950/80 border border-slate-800 px-3 py-1 rounded-md font-mono text-[11px] text-slate-300 flex items-center gap-2">
                <span
                  className={`w-2 h-2 rounded-full ${
                    currentFault === 'NORMAL' ? 'bg-emerald-400 animate-pulse' : 'bg-red-500'
                  }`}
                ></span>
                CAM-01 LIVE · YOLOv8 + OpenCV
              </div>

              {currentFault !== 'NORMAL' && (
                <div className="absolute inset-0 z-10 bg-slate-200/20 backdrop-blur-sm flex items-center justify-center">
                  <div className="bg-slate-950/90 border border-amber-500/50 px-4 py-2 rounded-lg font-mono text-xs text-amber-300">
                    ⚠ CAMERA HEALTH ALERT: {currentFault} DETECTED — USING 30s FALLBACK PLAN
                  </div>
                </div>
              )}

              <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-28 bg-[#1a202c] border-x border-dashed border-slate-600/50"></div>
              <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-28 bg-[#1a202c] border-y border-dashed border-slate-600/50"></div>
              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-28 h-28 bg-[#1e2533]"></div>

              <SignalBeacon
                position="top-28 left-[33%]"
                active={currentPhase === 'North'}
                signalState={currentPhase === 'North' ? currentSignalState : 'RED'}
              />
              <SignalBeacon
                position="top-[35%] right-24"
                active={currentPhase === 'East'}
                signalState={currentPhase === 'East' ? currentSignalState : 'RED'}
              />
              <SignalBeacon
                position="bottom-28 right-[33%]"
                active={currentPhase === 'South'}
                signalState={currentPhase === 'South' ? currentSignalState : 'RED'}
              />
              <SignalBeacon
                position="bottom-[35%] left-24"
                active={currentPhase === 'West'}
                signalState={currentPhase === 'West' ? currentSignalState : 'RED'}
              />

              <LaneOverlay
                position="top-6 left-1/2 -translate-x-1/2"
                label="N"
                lane={currentLanes.North}
                stats={computed.perLane.North}
              />
              <LaneOverlay
                position="right-4 top-1/2 -translate-y-1/2"
                label="E"
                lane={currentLanes.East}
                stats={computed.perLane.East}
              />
              <LaneOverlay
                position="bottom-6 left-1/2 -translate-x-1/2"
                label="S"
                lane={currentLanes.South}
                stats={computed.perLane.South}
              />
              <LaneOverlay
                position="left-4 top-1/2 -translate-y-1/2"
                label="W"
                lane={currentLanes.West}
                stats={computed.perLane.West}
              />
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
                  max="0.8"
                  step="0.1"
                  value={emissionWeight}
                  onChange={(e) => handleEmissionWeightChange(parseFloat(e.target.value))}
                  className="accent-purple-500 w-28"
                />
              </div>

              <div className="flex items-center gap-1.5 text-xs">
                {['NORMAL', 'FOG', 'GLARE', 'FROZEN'].map((mode) => (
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

          {/* Emergency Alert Log */}
          <div className="bg-[#0d131f] border border-slate-800 rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-white text-sm">Emergency Alerts Feed</h3>
              <span className="font-mono text-[11px] text-slate-400">
                Order: Fire Truck &gt; Ambulance &gt; Police
              </span>
            </div>
            {recentAlerts.length === 0 ? (
              <p className="text-xs text-slate-500">
                No emergency preemptions logged yet. Trigger a Fire Truck, Ambulance, or Police
                vehicle on any lane to test priority preemption.
              </p>
            ) : (
              <ul className="space-y-2 max-h-40 overflow-y-auto pr-1">
                {recentAlerts.map((item) => (
                  <li
                    key={item.id}
                    className="bg-[#090d16] border border-slate-800 rounded-lg px-3 py-2 text-xs flex items-center justify-between gap-3"
                  >
                    <span className="text-slate-200">
                      {EMERGENCY_MAP[item.vehicleType]?.icon || '🚨'} {item.message}
                    </span>
                    <span className="font-mono text-[10px] text-slate-500 shrink-0">
                      {item.timestamp}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="lg:col-span-6 bg-[#0d131f] border border-slate-800 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-white text-base">
              Lane queues, density, emissions & green timing
            </h3>
            <span className="font-mono text-[11px] text-slate-400">Cycle: 120s</span>
          </div>

          {DIRECTIONS.map((dir) => (
            <LaneCard
              key={dir}
              dir={dir}
              lane={currentLanes[dir] || INITIAL_LANES[dir]}
              stats={computed.perLane[dir]}
              isGreen={currentPhase === dir && currentSignalState === 'GREEN'}
              isYellow={currentPhase === dir && currentSignalState === 'YELLOW'}
              onUpdateCount={updateCount}
              onTriggerEmergency={triggerEmergency}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

function EmergencyBanner({ alert }) {
  if (!alert) {
    return (
      <div className="mb-6 bg-[#0d131f] border border-slate-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-slate-300 font-mono">
          ● EMERGENCY MONITOR ACTIVE · Priority Order: Fire Truck (P3) &gt; Ambulance (P2) &gt; Police (P1)
        </span>
        <span className="text-emerald-400 font-mono">ALL CLEAR</span>
      </div>
    );
  }

  const icon = EMERGENCY_MAP[alert.vehicleType]?.icon || '🚨';
  return (
    <div className="mb-6 bg-red-950/40 border border-red-500/60 rounded-xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <span className="text-xl">{icon}</span>
        <div>
          <p className="text-sm font-semibold text-red-200">{alert.message}</p>
          {alert.competingEmergencies?.length > 1 && (
            <p className="text-xs text-red-300/80 font-mono mt-0.5">
              Competing emergencies:{' '}
              {alert.competingEmergencies
                .map((e) => `${e.label} (${e.direction}${e.preempted ? ' ★ PREEMPTED' : ''})`)
                .join(' · ')}
            </p>
          )}
        </div>
      </div>
      <span className="font-mono text-xs px-2.5 py-1 rounded bg-red-500 text-white font-semibold">
        PRIORITY {alert.priority}/3
      </span>
    </div>
  );
}

function LaneCard({ dir, lane, stats, isGreen, isYellow, onUpdateCount, onTriggerEmergency }) {
  const greenVal = lane.green ?? stats.green ?? 30;
  const densityVal = lane.density ?? stats.density ?? 0;
  const emissionsG = lane.estimatedEmissionsGrams ?? stats.estimatedEmissionsGrams ?? 0;
  const activeEmType = lane.emergency ? lane.emergencyType || 'ambulance' : null;

  return (
    <div className="bg-[#090d16] border border-slate-800/90 rounded-xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            className={`w-2.5 h-2.5 rounded-full ${
              isGreen
                ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                : isYellow
                  ? 'bg-amber-400 shadow-[0_0_8px_#fbbf24]'
                  : 'bg-red-500'
            }`}
          ></span>
          <span className="font-semibold text-white text-sm">{dir}</span>
          <span
            className={`font-mono text-[10px] px-2 py-0.5 rounded border ${getDensityBadgeClass(
              stats.densityLevel
            )}`}
          >
            {stats.densityLevel} ({densityVal})
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="font-mono text-xs text-slate-400 mr-1">wait {lane.wait ?? 0}s</span>
          {EMERGENCY_TYPES.map((em) => {
            const active = activeEmType === em.key;
            return (
              <button
                key={em.key}
                onClick={() => onTriggerEmergency(dir, em.key)}
                title={`Toggle ${em.label} (Priority ${em.priority})`}
                className={`text-[11px] px-2 py-1 rounded border transition-colors ${
                  active
                    ? 'bg-red-500 text-white border-red-400 animate-pulse'
                    : 'bg-red-950/30 text-red-200 border-red-900/60 hover:bg-red-900/50'
                }`}
              >
                {em.icon} {em.short}
              </button>
            );
          })}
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
              onClick={() => onUpdateCount(dir, v.key, -1)}
              className="text-slate-400 hover:text-white px-1"
            >
              −
            </button>
            <span className="font-mono text-slate-200">
              {v.icon} {lane[v.key] ?? 0}
            </span>
            <button
              onClick={() => onUpdateCount(dir, v.key, 1)}
              className="text-emerald-400 hover:text-emerald-300 px-1"
            >
              +
            </button>
          </div>
        ))}
      </div>

      <div className="space-y-1.5 pt-1 font-mono text-xs">
        <div className="flex items-center gap-3">
          <span className="w-12 text-slate-500">green</span>
          <div className="flex-1 h-2 bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-400 transition-all duration-300"
              style={{ width: `${(greenVal / 60) * 100}%` }}
            ></div>
          </div>
          <span className="w-16 text-right text-slate-300">{greenVal}s</span>
        </div>

        <div className="flex items-center gap-3">
          <span className="w-12 text-slate-500">CO₂</span>
          <div className="flex-1 h-2 bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-purple-400 transition-all duration-300"
              style={{ width: `${Math.min(100, (emissionsG / 20000) * 100)}%` }}
            ></div>
          </div>
          <span className="w-16 text-right text-slate-300">{Math.round(emissionsG)}g</span>
        </div>
      </div>
    </div>
  );
}

function LaneOverlay({ position, label, lane, stats }) {
  const emType = lane?.emergency ? lane.emergencyType || 'ambulance' : null;
  const emIcon = emType ? EMERGENCY_MAP[emType]?.icon : null;
  return (
    <div
      className={`absolute ${position} bg-slate-950/85 border border-slate-700/80 rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-slate-200 text-center`}
    >
      <div className="text-emerald-400 font-semibold">
        {label}: {stats?.totalVehicles ?? 0} veh {emIcon || ''}
      </div>
      <div className="text-slate-400">
        D:{stats?.density ?? 0} · {Math.round(stats?.estimatedEmissionsGrams ?? 0)}g
      </div>
    </div>
  );
}

function SignalBeacon({ position, active, signalState }) {
  const isYellow = active && signalState === 'YELLOW';
  const isGreen = active && signalState !== 'YELLOW';
  return (
    <div
      className={`absolute ${position} bg-slate-900 border border-slate-700 px-2 py-1 rounded-full flex gap-1.5`}
    >
      <span className={`w-2.5 h-2.5 rounded-full ${!active ? 'bg-red-500' : 'bg-slate-700'}`} />
      <span
        className={`w-2.5 h-2.5 rounded-full ${
          isYellow ? 'bg-amber-400 shadow-[0_0_8px_#fbbf24]' : 'bg-slate-700'
        }`}
      />
      <span
        className={`w-2.5 h-2.5 rounded-full ${
          isGreen ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-slate-700'
        }`}
      />
    </div>
  );
}
