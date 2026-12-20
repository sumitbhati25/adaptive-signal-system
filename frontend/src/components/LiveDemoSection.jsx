import React, { useState, useEffect, useMemo } from 'react';
import {
  Car,
  Bike,
  Bus,
  Truck,
  Flame,
  Ambulance,
  ShieldAlert,
  Siren,
  Play,
  Pause,
  RotateCcw,
  Activity,
  Leaf,
  Clock,
  Wifi,
  Zap,
  Database,
  Box,
  LayoutGrid,
  Minus,
  Plus,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { useTrafficStream } from '../hooks/useTrafficStream';
import Intersection3D from './Intersection3D';
import TiltCard3D from './TiltCard3D';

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
  { key: 'fire_truck', label: 'Fire Truck', short: 'Fire', icon: Flame, priority: 3 },
  { key: 'ambulance', label: 'Ambulance', short: 'Amb', icon: Ambulance, priority: 2 },
  { key: 'police', label: 'Police', short: 'Pol', icon: ShieldAlert, priority: 1 },
];

const EMERGENCY_MAP = Object.fromEntries(EMERGENCY_TYPES.map((e) => [e.key, e]));

const VEHICLE_CONTROLS = [
  { key: 'cars', label: 'Cars', icon: Car },
  { key: 'bikes', label: 'Bikes', icon: Bike },
  { key: 'buses', label: 'Buses', icon: Bus },
  { key: 'trucks', label: 'Trucks', icon: Truck },
];

function classifyDensity(density) {
  if (density >= 45) return 'CRITICAL';
  if (density >= 25) return 'HIGH';
  if (density >= 12) return 'MODERATE';
  return 'LOW';
}

function getDensityBadgeClass(level) {
  switch (level) {
    case 'CRITICAL':
      return 'bg-red-500/15 text-red-600 dark:text-red-300 border-red-500/35';
    case 'HIGH':
      return 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35';
    case 'MODERATE':
      return 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/35';
    default:
      return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35';
  }
}

export default function LiveDemoSection({ darkMode = true }) {
  const [lanes, setLanes] = useState(INITIAL_LANES);
  const [activePhase, setActivePhase] = useState('North');
  const [signalState, setSignalState] = useState('GREEN');
  const [timer, setTimer] = useState(38);
  const [isPaused, setIsPaused] = useState(false);
  const [emissionWeight, setEmissionWeight] = useState(0.3);
  const [cameraFault, setCameraFault] = useState('NORMAL');
  const [useBackend, setUseBackend] = useState(false);
  const [localAlerts, setLocalAlerts] = useState([]);
  const [viewMode, setViewMode] = useState('3d');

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
  const recentAlerts = hasLiveLanes ? backendData?.recentAlerts || [] : localAlerts;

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
    <section id="demo" className="relative max-w-7xl mx-auto px-4 sm:px-6 py-24">
      {/* Subtle Ambient Section Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-10 left-1/2 -translate-x-1/2 h-[320px] w-[720px] rounded-full blur-[130px] opacity-20 dark:opacity-30"
        style={{ background: 'linear-gradient(90deg, #2563eb 0%, #7c3aed 50%, #ea580c 100%)' }}
      />

      <div className="relative z-10 flex flex-wrap items-end justify-between gap-4 mb-8">
        <div>
          <p className="font-mono text-xs font-semibold tracking-[0.2em] text-blue-600 dark:text-blue-400 uppercase mb-3">
            04 · Interactive 3D Command Center
          </p>
          <h2 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white tracking-tight mb-3">
            Run the intersection <span className="text-uupm-gradient">in 3D</span>
          </h2>
          <p className="text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed">
            Drag to orbit the digital twin, toggle live vehicles, trigger camera faults, or
            dispatch emergency units to verify priority preemption (Fire Truck &gt; Ambulance &gt;
            Police).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {useBackend && connected && (
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] px-3 py-2 rounded-xl border border-blue-500/35 bg-blue-500/10 text-blue-600 dark:text-blue-300">
              {firebaseConnected ? (
                <>
                  <Database className="w-3.5 h-3.5" />
                  Firebase Sync: Live
                </>
              ) : (
                <>
                  <Zap className="w-3.5 h-3.5" />
                  FastAPI ({transport.toUpperCase()})
                </>
              )}
            </span>
          )}
          <button
            type="button"
            onClick={() => setUseBackend(!useBackend)}
            className={`inline-flex items-center gap-2 font-mono text-xs px-4 py-2.5 rounded-xl border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${
              useBackend
                ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-700 dark:text-emerald-300'
                : 'glass-pill text-slate-700 dark:text-slate-200 hover:border-blue-500/40'
            }`}
          >
            <Wifi className={`w-3.5 h-3.5 ${useBackend && connected ? 'animate-pulse' : ''}`} />
            {useBackend
              ? connected
                ? 'Backend Connected'
                : 'Connecting...'
              : 'Connect FastAPI + Firebase'}
          </button>
        </div>
      </div>

      {/* Top 3D Tilt KPI Strip */}
      <div className="relative z-10 grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6 perspective-1000">
        <TiltCard3D maxTilt={7} className="glass-panel rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="font-mono text-[10px] font-semibold tracking-wider text-slate-500 dark:text-slate-400 uppercase">
              Total Vehicles
            </span>
            <Car className="w-4 h-4 text-blue-500" />
          </div>
          <p className="depth-z-sm font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            {computed.totalVehicles}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Across 4 approaches</p>
        </TiltCard3D>

        <TiltCard3D maxTilt={7} className="glass-panel rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="font-mono text-[10px] font-semibold tracking-wider text-slate-500 dark:text-slate-400 uppercase">
              Density Score
            </span>
            <Activity className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="depth-z-sm font-display text-2xl sm:text-3xl font-bold text-emerald-600 dark:text-emerald-400">
            {computed.totalDensity}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Weighted PCE units</p>
        </TiltCard3D>

        <TiltCard3D maxTilt={7} className="glass-panel rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="font-mono text-[10px] font-semibold tracking-wider text-slate-500 dark:text-slate-400 uppercase">
              Idling CO₂
            </span>
            <Leaf className="w-4 h-4 text-orange-500" />
          </div>
          <p className="depth-z-sm font-display text-2xl sm:text-3xl font-bold text-orange-600 dark:text-orange-400">
            {(computed.totalEmissionsGrams / 1000).toFixed(2)} kg
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {computed.totalEmissionsGrams.toLocaleString()} g queued wait
          </p>
        </TiltCard3D>

        <TiltCard3D maxTilt={7} className="glass-panel rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="font-mono text-[10px] font-semibold tracking-wider text-slate-500 dark:text-slate-400 uppercase">
              Active Phase
            </span>
            <Clock className="w-4 h-4 text-indigo-500" />
          </div>
          <p className="depth-z-sm font-display text-2xl sm:text-3xl font-bold text-blue-600 dark:text-blue-400">
            {currentPhase} · {currentTimer}s
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {currentSignalState} ({currentFault === 'NORMAL' ? 'Adaptive' : 'Fallback'})
          </p>
        </TiltCard3D>
      </div>

      {/* Emergency Banner */}
      <EmergencyBanner alert={computed.emergencyAlert} />

      <div className="relative z-10 grid lg:grid-cols-12 gap-6 items-start">
        {/* Left: 3D Twin Viewport + Controls + Alert Feed */}
        <div className="lg:col-span-6 space-y-6">
          <div className="glass-panel-strong rounded-3xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <span
                  className={`font-mono text-[11px] font-semibold px-3 py-1 rounded-full border ${
                    computed.emergencyAlert
                      ? 'bg-red-500/15 text-red-600 dark:text-red-300 border-red-500/40 animate-pulse'
                      : currentFault === 'NORMAL'
                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/35'
                        : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40'
                  }`}
                >
                  {computed.emergencyAlert
                    ? `PREEMPTION (${computed.emergencyAlert.label.toUpperCase()})`
                    : currentFault === 'NORMAL'
                      ? 'ADAPTIVE MODE'
                      : `FALLBACK (${currentFault})`}
                </span>
                <span className="font-mono text-xs text-slate-600 dark:text-slate-300">
                  {currentPhase} {currentSignalState} · {currentTimer}s
                </span>
              </div>

              <div className="flex items-center gap-2">
                {/* 3D / 2D Toggle */}
                <div className="glass-pill p-0.5 rounded-xl flex items-center">
                  <button
                    type="button"
                    onClick={() => setViewMode('3d')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-mono text-[11px] font-medium cursor-pointer transition-colors ${
                      viewMode === '3d'
                        ? 'bg-blue-500 text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Box className="w-3 h-3" />
                    3D
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('2d')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-mono text-[11px] font-medium cursor-pointer transition-colors ${
                      viewMode === '2d'
                        ? 'bg-blue-500 text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <LayoutGrid className="w-3 h-3" />
                    2D
                  </button>
                </div>

                <button
                  type="button"
                  onClick={togglePause}
                  className="btn-uupm-primary px-3.5 py-1.5 text-xs"
                >
                  {currentPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                  {currentPaused ? 'Resume' : 'Pause'}
                </button>
                <button
                  type="button"
                  onClick={resetDemo}
                  aria-label="Reset simulation"
                  className="btn-uupm-secondary px-2.5 py-1.5 text-xs"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {viewMode === '3d' ? (
              <Intersection3D
                lanes={currentLanes}
                statsByDir={computed.perLane}
                activePhase={currentPhase}
                signalState={currentSignalState}
                cameraFault={currentFault}
                paused={currentPaused}
                darkMode={darkMode}
              />
            ) : (
              <Radar2DView
                lanes={currentLanes}
                statsByDir={computed.perLane}
                activePhase={currentPhase}
                signalState={currentSignalState}
                cameraFault={currentFault}
              />
            )}

            <div className="mt-4 pt-4 border-t border-slate-900/10 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Emission weight:{' '}
                  <strong className="font-mono text-orange-600 dark:text-orange-400">
                    {Math.round(emissionWeight * 100)}%
                  </strong>
                </span>
                <input
                  type="range"
                  min="0"
                  max="0.8"
                  step="0.1"
                  aria-label="Emission optimization weight"
                  value={emissionWeight}
                  onChange={(e) => handleEmissionWeightChange(parseFloat(e.target.value))}
                  className="uupm-slider w-28"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {['NORMAL', 'FOG', 'GLARE', 'FROZEN'].map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => handleFaultChange(mode)}
                    className={`px-2.5 py-1 rounded-lg border font-mono text-[11px] font-medium transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${
                      currentFault === mode
                        ? 'bg-amber-500/20 border-amber-500/60 text-amber-700 dark:text-amber-300'
                        : 'glass-pill text-slate-600 dark:text-slate-400 hover:border-blue-500/35'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Emergency Alert Log */}
          <div className="glass-panel rounded-3xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <Siren className="w-4 h-4 text-red-500" />
                <h3 className="font-display font-semibold text-slate-900 dark:text-white text-sm">
                  Emergency Alerts Feed
                </h3>
              </div>
              <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                Fire Truck &gt; Ambulance &gt; Police
              </span>
            </div>
            {recentAlerts.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                No emergency preemptions logged yet. Dispatch a Fire Truck, Ambulance, or Police
                unit on any lane to observe live 3D green-corridor preemption.
              </p>
            ) : (
              <ul className="space-y-2 max-h-40 overflow-y-auto scrollbar-thin pr-1">
                {recentAlerts.map((item) => {
                  const EmIcon = EMERGENCY_MAP[item.vehicleType]?.icon || Siren;
                  return (
                    <li
                      key={item.id}
                      className="rounded-xl bg-slate-900/[0.04] dark:bg-white/[0.04] border border-slate-900/10 dark:border-white/[0.08] px-3 py-2 text-xs flex items-center justify-between gap-3"
                    >
                      <span className="inline-flex items-center gap-2 text-slate-800 dark:text-slate-200 min-w-0">
                        <EmIcon className="w-3.5 h-3.5 text-red-500 shrink-0" />
                        <span className="truncate">{item.message}</span>
                      </span>
                      <span className="font-mono text-[10px] text-slate-500 shrink-0">
                        {item.timestamp}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* Right: Lane Queue & Timing Controllers */}
        <div className="lg:col-span-6 glass-panel-strong rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-semibold text-slate-900 dark:text-white text-base">
              Lane queues, density &amp; green allocation
            </h3>
            <span className="font-mono text-[11px] px-2.5 py-1 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
              Cycle: 120s
            </span>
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

function Radar2DView({ lanes, statsByDir, activePhase, signalState, cameraFault }) {
  return (
    <div className="relative h-[440px] rounded-2xl bg-[#0a1020] border border-white/10 overflow-hidden bg-subtle-grid">
      <div className="absolute top-3 left-3 z-20 glass-pill px-3 py-1.5 rounded-lg font-mono text-[11px] text-slate-200 flex items-center gap-2">
        <span
          className={`w-2 h-2 rounded-full ${
            cameraFault === 'NORMAL' ? 'bg-emerald-400 animate-pulse' : 'bg-red-500'
          }`}
        />
        CAM-01 · 2D TOP-DOWN
      </div>

      {cameraFault !== 'NORMAL' && (
        <div className="absolute inset-0 z-10 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-panel-strong border-amber-500/50 px-4 py-2 rounded-xl font-mono text-xs text-amber-300 inline-flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" />
            {cameraFault} DETECTED — 30s FALLBACK ACTIVE
          </div>
        </div>
      )}

      <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-28 bg-[#151e31] border-x border-dashed border-slate-500/40" />
      <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-28 bg-[#151e31] border-y border-dashed border-slate-500/40" />
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-28 h-28 bg-[#19233a] border border-blue-500/25" />

      <SignalBeacon
        position="top-28 left-[33%]"
        active={activePhase === 'North'}
        signalState={activePhase === 'North' ? signalState : 'RED'}
      />
      <SignalBeacon
        position="top-[35%] right-24"
        active={activePhase === 'East'}
        signalState={activePhase === 'East' ? signalState : 'RED'}
      />
      <SignalBeacon
        position="bottom-28 right-[33%]"
        active={activePhase === 'South'}
        signalState={activePhase === 'South' ? signalState : 'RED'}
      />
      <SignalBeacon
        position="bottom-[35%] left-24"
        active={activePhase === 'West'}
        signalState={activePhase === 'West' ? signalState : 'RED'}
      />

      {[
        { pos: 'top-6 left-1/2 -translate-x-1/2', dir: 'North' },
        { pos: 'right-4 top-1/2 -translate-y-1/2', dir: 'East' },
        { pos: 'bottom-6 left-1/2 -translate-x-1/2', dir: 'South' },
        { pos: 'left-4 top-1/2 -translate-y-1/2', dir: 'West' },
      ].map(({ pos, dir }) => {
        const lane = lanes[dir];
        const st = statsByDir[dir];
        const emType = lane?.emergency ? lane.emergencyType || 'ambulance' : null;
        const EmIcon = emType ? EMERGENCY_MAP[emType]?.icon : null;
        return (
          <div
            key={dir}
            className={`absolute ${pos} bg-slate-950/85 border border-white/15 rounded-xl px-3 py-1.5 text-[11px] font-mono text-slate-200 text-center`}
          >
            <div className="text-blue-400 font-semibold inline-flex items-center gap-1">
              {dir[0]}: {st?.totalVehicles ?? 0} veh
              {EmIcon && <EmIcon className="w-3 h-3 text-red-400" />}
            </div>
            <div className="text-slate-400">
              D:{st?.density ?? 0} · {Math.round(st?.estimatedEmissionsGrams ?? 0)}g
            </div>
          </div>
        );
      })}
    </div>
  );
}

function EmergencyBanner({ alert }) {
  if (!alert) {
    return (
      <div className="relative z-10 mb-6 glass-panel rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-300 font-mono">
          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
          EMERGENCY MONITOR ACTIVE · Order: Fire Truck (P3) &gt; Ambulance (P2) &gt; Police (P1)
        </span>
        <span className="text-emerald-600 dark:text-emerald-400 font-mono font-semibold">
          ALL CLEAR
        </span>
      </div>
    );
  }

  const EmIcon = EMERGENCY_MAP[alert.vehicleType]?.icon || Siren;
  return (
    <div className="relative z-10 mb-6 bg-red-500/10 dark:bg-red-950/45 border border-red-500/50 backdrop-blur-md rounded-2xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-[0_0_28px_rgba(239,68,68,0.18)]">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-500/20 text-red-500 dark:text-red-300 animate-pulse">
          <EmIcon className="w-5 h-5" />
        </span>
        <div>
          <p className="text-sm font-semibold text-red-700 dark:text-red-200">{alert.message}</p>
          {alert.competingEmergencies?.length > 1 && (
            <p className="text-xs text-red-600/80 dark:text-red-300/80 font-mono mt-0.5">
              Competing:{' '}
              {alert.competingEmergencies
                .map((e) => `${e.label} (${e.direction}${e.preempted ? ' · PREEMPTED' : ''})`)
                .join(' · ')}
            </p>
          )}
        </div>
      </div>
      <span className="font-mono text-xs px-3 py-1 rounded-lg bg-red-500 text-white font-semibold">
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
    <div className="rounded-2xl bg-slate-900/[0.03] dark:bg-white/[0.03] border border-slate-900/10 dark:border-white/[0.08] p-4 space-y-3 hover:border-blue-500/30 transition-colors">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            className={`w-2.5 h-2.5 rounded-full ${
              isGreen
                ? 'bg-emerald-400 shadow-[0_0_10px_#34d399]'
                : isYellow
                  ? 'bg-amber-400 shadow-[0_0_10px_#fbbf24]'
                  : 'bg-red-500'
            }`}
          />
          <span className="font-display font-semibold text-slate-900 dark:text-white text-sm">
            {dir}
          </span>
          <span
            className={`font-mono text-[10px] font-semibold px-2 py-0.5 rounded-md border ${getDensityBadgeClass(
              stats.densityLevel
            )}`}
          >
            {stats.densityLevel} ({densityVal})
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 mr-1">
            wait {lane.wait ?? 0}s
          </span>
          {EMERGENCY_TYPES.map((em) => {
            const active = activeEmType === em.key;
            const EmIcon = em.icon;
            return (
              <button
                key={em.key}
                type="button"
                onClick={() => onTriggerEmergency(dir, em.key)}
                title={`Toggle ${em.label} (Priority ${em.priority})`}
                className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-lg border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 ${
                  active
                    ? 'bg-red-500 text-white border-red-400 animate-pulse shadow-sm'
                    : 'bg-red-500/10 text-red-700 dark:text-red-200 border-red-500/25 hover:bg-red-500/20'
                }`}
              >
                <EmIcon className="w-3 h-3" />
                {em.short}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {VEHICLE_CONTROLS.map(({ key, label, icon: Icon }) => (
          <div
            key={key}
            className="flex items-center justify-between bg-white/70 dark:bg-[#0b1020]/70 border border-slate-900/10 dark:border-white/[0.08] rounded-xl px-2 py-1.5 text-xs"
          >
            <button
              type="button"
              aria-label={`Remove ${label} from ${dir}`}
              onClick={() => onUpdateCount(dir, key, -1)}
              className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white p-0.5 rounded cursor-pointer"
            >
              <Minus className="w-3 h-3" />
            </button>
            <span className="inline-flex items-center gap-1 font-mono text-slate-800 dark:text-slate-100 font-medium">
              <Icon className="w-3.5 h-3.5 text-blue-500 dark:text-blue-400" />
              {lane[key] ?? 0}
            </span>
            <button
              type="button"
              aria-label={`Add ${label} to ${dir}`}
              onClick={() => onUpdateCount(dir, key, 1)}
              className="text-blue-600 hover:text-blue-500 dark:text-blue-400 dark:hover:text-blue-300 p-0.5 rounded cursor-pointer"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>

      <div className="space-y-1.5 pt-1 font-mono text-[11px]">
        <div className="flex items-center gap-3">
          <span className="w-12 text-slate-500 dark:text-slate-400">green</span>
          <div className="flex-1 h-2 bg-slate-200 dark:bg-white/10 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-blue-500 to-emerald-400 transition-all duration-300"
              style={{ width: `${Math.min(100, (greenVal / 60) * 100)}%` }}
            />
          </div>
          <span className="w-14 text-right text-slate-700 dark:text-slate-200 font-semibold">
            {greenVal}s
          </span>
        </div>

        <div className="flex items-center gap-3">
          <span className="w-12 text-slate-500 dark:text-slate-400">CO₂</span>
          <div className="flex-1 h-2 bg-slate-200 dark:bg-white/10 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-orange-400 transition-all duration-300"
              style={{ width: `${Math.min(100, (emissionsG / 20000) * 100)}%` }}
            />
          </div>
          <span className="w-14 text-right text-slate-700 dark:text-slate-200 font-semibold">
            {Math.round(emissionsG)}g
          </span>
        </div>
      </div>
    </div>
  );
}

function SignalBeacon({ position, active, signalState }) {
  const isYellow = active && signalState === 'YELLOW';
  const isGreen = active && signalState !== 'YELLOW';
  return (
    <div
      className={`absolute ${position} bg-slate-950/90 border border-white/15 px-2 py-1 rounded-full flex gap-1.5`}
    >
      <span className={`w-2.5 h-2.5 rounded-full ${!active ? 'bg-red-500 shadow-[0_0_8px_#ef4444]' : 'bg-slate-700'}`} />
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
