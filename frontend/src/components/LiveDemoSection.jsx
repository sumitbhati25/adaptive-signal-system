import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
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
  Download,
  Camera,
  CheckCircle2,
  MapPin,
  Gauge,
  AlertTriangle,
  SwitchCamera,
  VideoOff,
} from 'lucide-react';
import { useTrafficStream } from '../hooks/useTrafficStream';
import Intersection3D from './Intersection3D';
import TiltCard3D from './TiltCard3D';
import {
  SegmentedGauge,
  DonutRing,
  ThroughputChart,
  EmissionsBarChart,
} from './AnalyticsWidgets';
import { INDIAN_JUNCTIONS, SIMULATION_SCENARIOS } from '../data/junctionsData';

const DIRECTIONS = ['North', 'East', 'South', 'West'];
const WEIGHTS = { cars: 1.0, bikes: 0.7, buses: 2.0, trucks: 2.0 };
const EMISSION_FACTORS_GPS = { cars: 2.3, bikes: 0.9, buses: 7.4, trucks: 8.8 };
const EMISSION_PRESSURE_FACTORS = { cars: 1.0, bikes: 0.4, buses: 3.2, trucks: 3.8 };

const EMERGENCY_TYPES = [
  { key: 'fire_truck', label: 'Fire Truck', short: 'Fire', icon: Flame, priority: 3 },
  { key: 'ambulance', label: 'Ambulance', short: 'Amb', icon: Ambulance, priority: 2 },
  { key: 'police', label: 'Police', short: 'Pol', icon: ShieldAlert, priority: 1 },
];
const EMERGENCY_MAP = Object.fromEntries(EMERGENCY_TYPES.map((e) => [e.key, e]));

const VEHICLE_CONTROLS = [
  { key: 'cars', label: 'Cars', icon: Car },
  { key: 'bikes', label: 'Bikes / Autos', icon: Bike },
  { key: 'buses', label: 'Buses', icon: Bus },
  { key: 'trucks', label: 'Trucks', icon: Truck },
];

function cloneLanes(src) {
  return DIRECTIONS.reduce((acc, dir) => {
    acc[dir] = { ...src[dir] };
    return acc;
  }, {});
}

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
      return 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/35';
    default:
      return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35';
  }
}

export default function LiveDemoSection({ selectedJunctionId, onSelectJunction }) {
  const activeJunction =
    INDIAN_JUNCTIONS.find((j) => j.id === selectedJunctionId) || INDIAN_JUNCTIONS[0];

  const [lanes, setLanes] = useState(() => cloneLanes(activeJunction.lanes));
  const [activePhase, setActivePhase] = useState('North');
  const [signalState, setSignalState] = useState('GREEN');
  const [timer, setTimer] = useState(34);
  const [phaseBudget, setPhaseBudget] = useState(34);
  const [isPaused, setIsPaused] = useState(false);
  const [simSpeed, setSimSpeed] = useState(1);
  const [autoSpawn, setAutoSpawn] = useState(true);
  const [failsafeGuard, setFailsafeGuard] = useState(true);
  const [emissionPriority, setEmissionPriority] = useState(true);
  const [emissionWeight, setEmissionWeight] = useState(0.3);
  const [cameraFault, setCameraFault] = useState('NORMAL');
  const [activeScenario, setActiveScenario] = useState('rush');
  const [useBackend, setUseBackend] = useState(false);
  const [localAlerts, setLocalAlerts] = useState([]);
  const [viewMode, setViewMode] = useState('3d');
  const [exportFormat, setExportFormat] = useState('CSV');
  const [routedCount, setRoutedCount] = useState(142);

  const [history, setHistory] = useState([
    { t: '0s', adaptive: 44, baseline: 28 },
    { t: '5s', adaptive: 52, baseline: 29 },
    { t: '10s', adaptive: 49, baseline: 27 },
    { t: '15s', adaptive: 61, baseline: 30 },
    { t: '20s', adaptive: 57, baseline: 28 },
    { t: '25s', adaptive: 68, baseline: 31 },
    { t: '30s', adaptive: 63, baseline: 30 },
    { t: 'Now', adaptive: 71, baseline: 32 },
  ]);
  const [co2Series, setCo2Series] = useState([19, 24, 22, 31, 29, 36, 33, 41, 45]);

  // Switch lanes cleanly when user selects a different Indian junction
  useEffect(() => {
    setLanes(cloneLanes(activeJunction.lanes));
    setActivePhase('North');
    setSignalState('GREEN');
    setTimer(34);
    setPhaseBudget(34);
    setCameraFault('NORMAL');
    setLocalAlerts([]);
  }, [activeJunction.id]);

  const {
    backendData,
    connected,
    transport,
    apiBaseUrl,
    firebaseConnected,
    cameraStreamActive,
    cameraStreamFps,
    yoloAvailable,
    cameraStreamUrl,
    cameraDetectUrl,
    applyBackendState,
    sendOverride,
  } = useTrafficStream(useBackend);

  const backendLanes = backendData?.lanes ?? backendData;
  const hasLiveLanes = Boolean(
    useBackend &&
      connected &&
      backendLanes &&
      typeof backendLanes === 'object' &&
      backendLanes.North
  );

  const effectiveEmissionWeight = emissionPriority ? emissionWeight : 0;

  const computed = useMemo(() => {
    const sourceLanes = hasLiveLanes ? backendLanes : lanes;
    const activeFault =
      hasLiveLanes && backendData?.cameraFault ? backendData.cameraFault : cameraFault;
    const waitWeight = effectiveEmissionWeight <= 0.8 ? 0.2 : Math.max(0, 1 - effectiveEmissionWeight);
    const densityWeight = Math.max(0, 1 - effectiveEmissionWeight - waitWeight);

    const metrics = {};
    let totalScore = 0;
    let totalVehicles = 0;
    let totalDensity = 0;
    let totalEmissionsGrams = 0;
    let totalWait = 0;

    let winnerDir = null;
    let winnerMeta = null;
    let winnerTie = [-1, -1];

    DIRECTIONS.forEach((dir) => {
      const l = sourceLanes[dir] || activeJunction.lanes[dir];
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
        densityWeight * density +
        effectiveEmissionWeight * emissionPressure +
        waitWeight * (wait / 30) * 10;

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
      totalWait += wait;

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

      if (activeFault !== 'NORMAL' && failsafeGuard) {
        m.green = 30;
      } else if (winnerDir) {
        if (dir === winnerDir) m.green = 60;
        else {
          const share = totalScore > 0 ? m.combined / totalScore : 0.25;
          m.green = Math.min(35, Math.max(10, Math.round(share * (cycleBudget * 0.6))));
        }
      } else {
        const share = totalScore > 0 ? m.combined / totalScore : 0.25;
        m.green = Math.min(60, Math.max(10, Math.round(share * cycleBudget)));
      }
    });

    competingEmergencies.sort((a, b) => b.priority - a.priority);

    const avgWait = Math.round(totalWait / 4);
    const staticWait = Math.round(avgWait * 1.62 + 24);
    const loadIndex = Math.min(100, Math.round((totalDensity / 195) * 100));
    const efficiencyPct = Math.min(96, Math.max(58, Math.round(92 - Math.max(0, loadIndex - 50) * 0.35)));
    const camHealthPct = activeFault === 'NORMAL' ? 99 : activeFault === 'FOG' ? 62 : activeFault === 'GLARE' ? 48 : 12;

    const localEmergencyAlert =
      winnerDir && winnerMeta && (activeFault === 'NORMAL' || !failsafeGuard)
        ? {
            active: true,
            direction: winnerDir,
            vehicleType: winnerMeta.key,
            label: winnerMeta.label,
            priority: winnerMeta.priority,
            message: `${winnerMeta.label} in ${winnerDir} lane (Priority ${winnerMeta.priority}/3) — Green corridor granted`,
            competingEmergencies,
          }
        : null;

    return {
      perLane: metrics,
      totalVehicles,
      totalDensity: Number(totalDensity.toFixed(1)),
      totalEmissionsGrams: Number(totalEmissionsGrams.toFixed(1)),
      avgWait,
      staticWait,
      loadIndex,
      efficiencyPct,
      camHealthPct,
      emergencyAlert: hasLiveLanes ? backendData?.emergencyAlert ?? null : localEmergencyAlert,
    };
  }, [hasLiveLanes, backendLanes, backendData, lanes, effectiveEmissionWeight, cameraFault, failsafeGuard, activeJunction.lanes]);

  // Live simulation loop with speed multiplier & stochastic Indian traffic arrivals
  useEffect(() => {
    if (isPaused || hasLiveLanes) return;
    const ms = Math.max(250, Math.round(1000 / simSpeed));
    const interval = setInterval(() => {
      setTimer((prev) => {
        if (prev <= 1) {
          if (signalState === 'GREEN') {
            setSignalState('YELLOW');
            setPhaseBudget(3);
            return 3;
          }
          setSignalState('GREEN');
          const nextDir = DIRECTIONS[(DIRECTIONS.indexOf(activePhase) + 1) % DIRECTIONS.length];
          const nextG = computed.perLane[nextDir]?.green ?? 30;
          setActivePhase(nextDir);
          setPhaseBudget(nextG);
          return nextG;
        }
        return prev - 1;
      });

      setLanes((prev) => {
        const updated = { ...prev };
        let departed = 0;
        DIRECTIONS.forEach((dir) => {
          const cur = updated[dir];
          if (dir === activePhase && signalState === 'GREEN') {
            const leaveCar = cur.cars > 0 ? 1 : 0;
            departed += leaveCar;
            updated[dir] = {
              ...cur,
              wait: Math.max(0, cur.wait - 6),
              cars: Math.max(0, cur.cars - leaveCar),
            };
          } else {
            const arriveCar = autoSpawn && Math.random() > 0.72 ? 1 : 0;
            const arriveBike = autoSpawn && Math.random() > 0.65 ? 1 : 0;
            updated[dir] = {
              ...cur,
              wait: cur.wait + 1,
              cars: Math.min(35, cur.cars + arriveCar),
              bikes: Math.min(38, cur.bikes + arriveBike),
            };
          }
        });
        if (departed > 0) setRoutedCount((c) => c + departed);
        return updated;
      });

      // Push live telemetry point into charts
      setHistory((prev) => {
        const adaptVal = Math.max(22, Math.min(82, Math.round(40 + computed.efficiencyPct * 0.42 + (Math.random() - 0.5) * 6)));
        const baseVal = Math.max(18, Math.round(26 + (Math.random() - 0.4) * 5));
        return [
          ...prev.slice(1).map((item, idx) => ({ ...item, t: `${(idx + 1) * 5}s` })),
          { t: 'Now', adaptive: adaptVal, baseline: baseVal },
        ];
      });
      setCo2Series((prev) => {
        const nextV = Math.max(14, Math.min(48, Math.round(24 + computed.efficiencyPct * 0.22 + (Math.random() - 0.5) * 5)));
        return [...prev.slice(1), nextV];
      });
    }, ms);

    return () => clearInterval(interval);
  }, [isPaused, simSpeed, activePhase, signalState, computed, hasLiveLanes, autoSpawn]);

  const currentLanes = hasLiveLanes ? backendLanes : lanes;
  const currentPhase = hasLiveLanes && backendData?.activePhase ? backendData.activePhase : activePhase;
  const currentSignalState = hasLiveLanes && backendData?.signalState ? backendData.signalState : signalState;
  const currentTimer =
    hasLiveLanes && backendData?.remainingSeconds !== undefined ? backendData.remainingSeconds : timer;
  const currentFault = hasLiveLanes && backendData?.cameraFault ? backendData.cameraFault : cameraFault;
  const currentPaused = hasLiveLanes && typeof backendData?.paused === 'boolean' ? backendData.paused : isPaused;
  const recentAlerts = hasLiveLanes ? backendData?.recentAlerts || [] : localAlerts;

  const updateCount = (dir, type, delta) => {
    const baseLane = currentLanes[dir] || activeJunction.lanes[dir];
    const nextValue = Math.max(0, Math.min(40, (baseLane[type] ?? 0) + delta));
    if (useBackend && connected) {
      sendOverride({ direction: dir, [type]: nextValue, lanes: { [dir]: { ...baseLane, [type]: nextValue } } });
    }
    setLanes((prev) => ({
      ...prev,
      [dir]: { ...(prev[dir] || activeJunction.lanes[dir]), [type]: nextValue },
    }));
  };

  const triggerEmergency = (dir, emergencyType) => {
    if (useBackend && connected) sendOverride({ emergencyDirection: dir, emergencyType });
    setLanes((prev) => {
      const target = prev[dir];
      const isSame = target.emergency && target.emergencyType === emergencyType;
      const next = {
        ...prev,
        [dir]: { ...target, emergency: !isSame, emergencyType: isSame ? null : emergencyType },
      };

      let bestDir = null;
      let bestPrio = 0;
      DIRECTIONS.forEach((d) => {
        const em = next[d].emergency ? EMERGENCY_MAP[next[d].emergencyType] : null;
        if (em && em.priority > bestPrio) {
          bestPrio = em.priority;
          bestDir = d;
        }
      });

      if (bestDir) {
        const meta = EMERGENCY_MAP[next[bestDir].emergencyType];
        setActivePhase(bestDir);
        setSignalState('GREEN');
        setTimer(60);
        setPhaseBudget(60);
        setLocalAlerts((alerts) => [
          {
            id: `${Date.now()}`,
            timestamp: new Date().toLocaleTimeString(),
            direction: bestDir,
            vehicleType: meta.key,
            label: meta.label,
            priority: meta.priority,
            message: `${meta.label} cleared in ${bestDir} corridor (P${meta.priority})`,
          },
          ...alerts.slice(0, 7),
        ]);
      }
      return next;
    });
  };

  const applyScenario = (scenarioId) => {
    const s = SIMULATION_SCENARIOS.find((x) => x.id === scenarioId);
    if (!s) return;
    setActiveScenario(scenarioId);
    setCameraFault(s.fault);
    setEmissionWeight(s.emissionWeight);
    const nextLanes = cloneLanes(activeJunction.lanes);
    DIRECTIONS.forEach((dir) => {
      nextLanes[dir].cars = Math.min(35, Math.max(1, Math.round(nextLanes[dir].cars * s.multiplier.cars)));
      nextLanes[dir].bikes = Math.min(38, Math.max(1, Math.round(nextLanes[dir].bikes * s.multiplier.bikes)));
      nextLanes[dir].buses = Math.min(12, Math.max(0, Math.round(nextLanes[dir].buses * s.multiplier.buses)));
      nextLanes[dir].trucks = Math.min(12, Math.max(0, Math.round(nextLanes[dir].trucks * s.multiplier.trucks)));
    });
    setLanes(nextLanes);
  };

  const handleExport = () => {
    const timestamp = new Date().toISOString();
    let content = '';
    let mime = 'text/csv';
    let ext = 'csv';

    if (exportFormat === 'JSON') {
      mime = 'application/json';
      ext = 'json';
      content = JSON.stringify(
        {
          junction: activeJunction.name,
          city: activeJunction.city,
          timestamp,
          activePhase: currentPhase,
          signalState: currentSignalState,
          cameraFault: currentFault,
          metrics: computed.perLane,
          totals: {
            vehicles: computed.totalVehicles,
            density: computed.totalDensity,
            emissionsGrams: computed.totalEmissionsGrams,
            efficiencyPct: computed.efficiencyPct,
          },
        },
        null,
        2
      );
    } else {
      const header = 'Direction,Cars,BikesAutos,Buses,Trucks,WaitSec,Density,GreenSec,CO2Grams\n';
      const rows = DIRECTIONS.map((dir) => {
        const l = currentLanes[dir] || {};
        const st = computed.perLane[dir] || {};
        return `${dir},${l.cars ?? 0},${l.bikes ?? 0},${l.buses ?? 0},${l.trucks ?? 0},${l.wait ?? 0},${st.density ?? 0},${st.green ?? 30},${Math.round(st.estimatedEmissionsGrams ?? 0)}`;
      }).join('\n');
      content = header + rows;
    }

    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `signalos-${activeJunction.id}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const resetDemo = () => {
    setLanes(cloneLanes(activeJunction.lanes));
    setActivePhase('North');
    setSignalState('GREEN');
    setTimer(34);
    setPhaseBudget(34);
    setCameraFault('NORMAL');
    setActiveScenario('rush');
    setIsPaused(false);
    setLocalAlerts([]);
    if (useBackend && connected) sendOverride({ reset: true });
  };

  const phaseProgress = Math.max(0, Math.min(100, (currentTimer / Math.max(1, phaseBudget)) * 100));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6 pb-20">
      {/* LIVE 3D CONTROL CONSOLE */}
      <section id="demo" className="scroll-mt-24 space-y-5">
        {/* Top Control Bar — Puzzlebot toggle pills + junction switcher */}
        <div className="bento-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {INDIAN_JUNCTIONS.map((j) => {
              const active = j.id === activeJunction.id;
              return (
                <button
                  key={j.id}
                  type="button"
                  onClick={() => onSelectJunction?.(j.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                    active
                      ? 'bg-emerald-400 text-slate-950 shadow-glow-emerald'
                      : 'bg-slate-900/[0.04] dark:bg-white/[0.05] text-slate-700 dark:text-slate-300 hover:bg-slate-900/[0.09] dark:hover:bg-white/[0.1]'
                  }`}
                >
                  <MapPin className="w-3.5 h-3.5" />
                  {j.shortName}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setAutoSpawn((v) => !v)}
              className={`toggle-chip ${
                autoSpawn
                  ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-700 dark:text-emerald-300'
                  : 'bg-slate-900/[0.04] dark:bg-white/[0.04] border-slate-900/10 dark:border-white/10 text-slate-500 dark:text-slate-400'
              }`}
            >
              <span className={`w-2.5 h-2.5 rounded-full ${autoSpawn ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-slate-500'}`} />
              Auto arrivals
            </button>

            <button
              type="button"
              onClick={() => setEmissionPriority((v) => !v)}
              className={`toggle-chip ${
                emissionPriority
                  ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-700 dark:text-emerald-300'
                  : 'bg-slate-900/[0.04] dark:bg-white/[0.04] border-slate-900/10 dark:border-white/10 text-slate-500 dark:text-slate-400'
              }`}
            >
              <span className={`w-2.5 h-2.5 rounded-full ${emissionPriority ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-slate-500'}`} />
              CO₂ balance
            </button>

            <button
              type="button"
              onClick={() => setFailsafeGuard((v) => !v)}
              className={`toggle-chip ${
                failsafeGuard
                  ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-700 dark:text-emerald-300'
                  : 'bg-slate-900/[0.04] dark:bg-white/[0.04] border-slate-900/10 dark:border-white/10 text-slate-500 dark:text-slate-400'
              }`}
            >
              <span className={`w-2.5 h-2.5 rounded-full ${failsafeGuard ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-slate-500'}`} />
              Failsafe
            </button>

            <button
              type="button"
              onClick={() => setUseBackend((v) => !v)}
              className={`inline-flex items-center gap-1.5 font-mono text-[11px] px-3 py-2 rounded-2xl border transition-all cursor-pointer ${
                useBackend && connected
                  ? 'bg-sky-500/15 border-sky-400/45 text-sky-300'
                  : 'bg-slate-900/[0.04] dark:bg-white/[0.04] border-slate-900/10 dark:border-white/10 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Wifi className="w-3.5 h-3.5" />
              {useBackend
                ? connected
                  ? firebaseConnected
                    ? 'Firebase Live'
                    : transport.toUpperCase()
                  : 'Connecting'
                : 'Live API'}
            </button>
          </div>
        </div>

        {/* Emergency Priority Alert Banner */}
        <EmergencyBanner alert={computed.emergencyAlert} />

        {/* Main 3D Intersection + Live Lane Controls */}
        <div className="grid lg:grid-cols-12 gap-5 items-start">
          {/* Left: 3D Indian Chowk Viewport */}
          <div className="lg:col-span-7 bento-card p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-mono text-[11px] font-bold px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-white/10 text-white">
                  {activeJunction.corridorCode}
                </span>
                <span
                  className={`font-mono text-[11px] font-semibold px-2.5 py-1 rounded-full border ${
                    computed.emergencyAlert
                      ? 'bg-red-500/15 text-red-500 dark:text-red-300 border-red-500/40 animate-pulse'
                      : currentFault === 'NORMAL'
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35'
                        : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40'
                  }`}
                >
                  {computed.emergencyAlert
                    ? `PREEMPT · ${computed.emergencyAlert.label.toUpperCase()}`
                    : currentFault === 'NORMAL'
                      ? 'ADAPTIVE ACTIVE'
                      : `FAILSAFE · ${currentFault}`}
                </span>
                <span className="font-mono text-xs text-slate-600 dark:text-slate-300">
                  {currentPhase} {currentSignalState} · {currentTimer}s
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <div className="flex items-center gap-0.5 rounded-xl bg-slate-900/[0.05] dark:bg-white/[0.06] p-0.5">
                  <button
                    type="button"
                    onClick={() => setViewMode('3d')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-mono text-[11px] font-semibold cursor-pointer ${
                      viewMode === '3d' ? 'bg-emerald-400 text-slate-950' : 'text-slate-500 dark:text-slate-300'
                    }`}
                  >
                    <Box className="w-3 h-3" />
                    3D
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('2d')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-mono text-[11px] font-semibold cursor-pointer ${
                      viewMode === '2d' ? 'bg-emerald-400 text-slate-950' : 'text-slate-500 dark:text-slate-300'
                    }`}
                  >
                    <LayoutGrid className="w-3 h-3" />
                    2D
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('camera')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-mono text-[11px] font-semibold cursor-pointer ${
                      viewMode === 'camera' ? 'bg-emerald-400 text-slate-950' : 'text-slate-500 dark:text-slate-300'
                    }`}
                  >
                    <Camera className="w-3 h-3" />
                    Cam
                    {cameraStreamActive && (
                      <span
                        className={`w-1.5 h-1.5 rounded-full animate-pulse ${
                          viewMode === 'camera' ? 'bg-slate-950' : 'bg-emerald-400'
                        }`}
                      />
                    )}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setIsPaused((p) => !p)}
                  className="btn-mint px-3 py-1.5 rounded-xl text-xs"
                >
                  {currentPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                  {currentPaused ? 'Run' : 'Pause'}
                </button>
                <button
                  type="button"
                  onClick={resetDemo}
                  aria-label="Reset simulation"
                  className="btn-uupm-secondary p-1.5 rounded-xl"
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
                remainingSeconds={currentTimer}
                cameraFault={currentFault}
                paused={currentPaused}
                speed={simSpeed}
                junctionName={activeJunction.name}
                roadLabels={activeJunction.roadLabels}
              />
            ) : viewMode === 'camera' ? (
              <LiveCameraView
                streamUrl={cameraStreamUrl}
                detectUrl={cameraDetectUrl}
                apiBaseUrl={apiBaseUrl}
                useBackend={useBackend}
                connected={connected}
                streamActive={cameraStreamActive}
                streamFps={cameraStreamFps}
                yoloAvailable={yoloAvailable}
                activePhase={currentPhase}
                signalState={currentSignalState}
                remainingSeconds={currentTimer}
                cameraFault={currentFault}
                onConnectBackend={() => setUseBackend(true)}
                onDetectedState={applyBackendState}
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

            {/* Signal Cycle Progress & Camera Telemetry Strip */}
            <div className="space-y-3">
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <Camera className={`w-3.5 h-3.5 ${cameraStreamActive ? 'text-emerald-400 animate-pulse' : 'text-emerald-400'}`} />
                  {cameraStreamActive
                    ? `LIVE ${cameraStreamFps.toFixed(1)} FPS · YOLOv8`
                    : `${activeJunction.cameraFps} FPS · ${activeJunction.latencyMs}ms · ${routedCount} routed`}
                </span>
                <span>Phase remaining: {currentTimer}s / {phaseBudget}s</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-amber-400 to-orange-400 transition-all duration-300"
                  style={{ width: `${phaseProgress}%` }}
                />
              </div>
            </div>

            {/* Scenario Presets + Speed + Fault Controls */}
            <div className="pt-3 border-t border-slate-900/10 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {SIMULATION_SCENARIOS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => applyScenario(s.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                      activeScenario === s.id
                        ? 'bg-amber-500/20 border-amber-400/60 text-amber-700 dark:text-amber-300'
                        : 'bg-slate-900/[0.03] dark:bg-white/[0.04] border-slate-900/10 dark:border-white/10 text-slate-600 dark:text-slate-400 hover:border-amber-400/40'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5 font-mono text-[11px]">
                <span className="text-slate-500 mr-1">Speed</span>
                {[0.5, 1, 2, 4].map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => setSimSpeed(sp)}
                    className={`px-2 py-1 rounded-md border cursor-pointer ${
                      simSpeed === sp
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 border-transparent font-bold'
                        : 'border-slate-900/10 dark:border-white/10 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {sp}×
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-3">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  CO₂ weight:{' '}
                  <strong className="font-mono text-emerald-600 dark:text-emerald-300">
                    {Math.round(effectiveEmissionWeight * 100)}%
                  </strong>
                </span>
                <input
                  type="range"
                  min="0"
                  max="0.8"
                  step="0.1"
                  aria-label="Emission weight"
                  value={emissionWeight}
                  onChange={(e) => setEmissionWeight(parseFloat(e.target.value))}
                  className="uupm-slider w-28"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {['NORMAL', 'FOG', 'GLARE', 'FROZEN'].map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      setCameraFault(mode);
                      if (useBackend && connected) sendOverride({ cameraFault: mode });
                    }}
                    className={`px-2.5 py-1 rounded-lg border font-mono text-[10px] font-semibold cursor-pointer ${
                      currentFault === mode
                        ? 'bg-orange-500/20 border-orange-400/60 text-orange-700 dark:text-orange-300'
                        : 'border-slate-900/10 dark:border-white/10 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Live Lane Queue Controls + Emergency Dispatch Log */}
          <div className="lg:col-span-5 space-y-5">
            <div className="bento-card p-5 space-y-3.5">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display font-bold text-slate-900 dark:text-white text-base">
                    Lane Controllers
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Adjust vehicle load or dispatch priority units
                  </p>
                </div>
                <span className="font-mono text-[11px] px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                  120s cycle
                </span>
              </div>

              {DIRECTIONS.map((dir) => (
                <LaneCard
                  key={dir}
                  dir={dir}
                  lane={currentLanes[dir] || activeJunction.lanes[dir]}
                  stats={computed.perLane[dir]}
                  isGreen={currentPhase === dir && currentSignalState === 'GREEN'}
                  isYellow={currentPhase === dir && currentSignalState === 'YELLOW'}
                  onUpdateCount={updateCount}
                  onTriggerEmergency={triggerEmergency}
                />
              ))}
            </div>

            <div className="bento-card p-5">
              <div className="flex items-center justify-between mb-3">
                <span className="inline-flex items-center gap-2 font-display font-bold text-sm text-slate-900 dark:text-white">
                  <Siren className="w-4 h-4 text-red-500" />
                  Priority Dispatch Log
                </span>
                <span className="font-mono text-[10px] text-slate-500">Fire &gt; Amb &gt; Pol</span>
              </div>
              {recentAlerts.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  All lanes clear. Trigger Fire, Amb, or Pol on any lane to test instant preemption.
                </p>
              ) : (
                <ul className="space-y-2 max-h-32 overflow-y-auto scrollbar-thin pr-1">
                  {recentAlerts.map((item) => {
                    const EmIcon = EMERGENCY_MAP[item.vehicleType]?.icon || Siren;
                    return (
                      <li
                        key={item.id}
                        className="rounded-xl bg-slate-900/[0.04] dark:bg-white/[0.04] border border-slate-900/10 dark:border-white/[0.08] px-3 py-2 text-xs flex items-center justify-between gap-2"
                      >
                        <span className="inline-flex items-center gap-2 text-slate-800 dark:text-slate-200 truncate">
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
        </div>
      </section>

      {/* PUZZLEBOT / NIXTIO BENTO ANALYTICS DECK */}
      <section id="analytics" className="scroll-mt-24 pt-6 space-y-5">
        <div className="grid lg:grid-cols-12 gap-5 perspective-1000">
          {/* Dual Bar + Trendline Throughput Card (Puzzlebot main chart) */}
          <TiltCard3D maxTilt={4} className="lg:col-span-6 bento-card p-6 flex flex-col justify-between">
            <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                  Live Throughput vs Static Timer
                </p>
                <div className="flex items-baseline gap-3 mt-1">
                  <span className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                    {computed.totalVehicles} veh
                  </span>
                  <span className="font-mono text-xs text-emerald-500 font-semibold">
                    +{Math.max(12, Math.round((computed.staticWait - computed.avgWait) / 2))}% flow
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-3 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-sm bg-amber-400" />
                  Adaptive
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-sm bg-indigo-500" />
                  Static
                </span>
              </div>
            </div>
            <ThroughputChart history={history} />
          </TiltCard3D>

          {/* Semi-Circular Segmented Congestion Gauge (Nixtio Image 2) */}
          <TiltCard3D maxTilt={6} className="lg:col-span-3 bento-card p-6 flex flex-col items-center justify-between">
            <div className="w-full flex items-center justify-between mb-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                Junction Load
              </span>
              <Gauge className="w-4 h-4 text-orange-400" />
            </div>
            <SegmentedGauge
              value={computed.loadIndex}
              max={100}
              unit="%"
              label="CONGESTION"
              sublabel={`Density ${computed.totalDensity} PCE`}
            />
            <div className="w-full grid grid-cols-2 gap-2 pt-3 border-t border-slate-900/10 dark:border-white/[0.08] text-center">
              <div>
                <p className="font-mono text-[10px] text-slate-500">Idling CO₂</p>
                <p className="font-display font-bold text-sm text-orange-500">
                  {(computed.totalEmissionsGrams / 1000).toFixed(2)} kg
                </p>
              </div>
              <div>
                <p className="font-mono text-[10px] text-slate-500">Avg Wait</p>
                <p className="font-display font-bold text-sm text-emerald-500">
                  {computed.avgWait}s
                </p>
              </div>
            </div>
          </TiltCard3D>

          {/* Donut Metric Rings Card (Puzzlebot Instant Metrics) */}
          <TiltCard3D maxTilt={6} className="lg:col-span-3 bento-card p-6 flex flex-col justify-between gap-5">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
              Instant Metrics
            </p>
            <div className="space-y-5 my-auto">
              <DonutRing
                percent={computed.efficiencyPct}
                title="Flow efficiency"
                subtitle="vs fixed-cycle baseline"
                color="#60a5fa"
              />
              <DonutRing
                percent={computed.camHealthPct}
                title="Camera confidence"
                subtitle={currentFault === 'NORMAL' ? 'All feeds healthy' : `${currentFault} degraded`}
                color={currentFault === 'NORMAL' ? '#34d399' : '#fb923c'}
              />
            </div>
            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-emerald-400" />
              Real-time recalibration active
            </div>
          </TiltCard3D>
        </div>

        {/* Second Bento Row: CO2 Saved Bar Chart + With/Without + Snapshot Export */}
        <div className="grid md:grid-cols-12 gap-5 perspective-1000">
          {/* Glowing Mint Bar Chart */}
          <TiltCard3D maxTilt={5} className="md:col-span-5 bento-card p-6">
            <div className="flex items-center justify-between mb-2">
              <p className="font-display font-bold text-slate-900 dark:text-white text-sm">
                CO₂ Reduction Trend
              </p>
              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-500">
                <Leaf className="w-3.5 h-3.5" />
                g/min saved
              </span>
            </div>
            <EmissionsBarChart values={co2Series} />
          </TiltCard3D>

          {/* With SignalOS vs Static Timer (Puzzlebot Image 1 pill card) */}
          <TiltCard3D maxTilt={5} className="md:col-span-4 bento-card p-6 flex flex-col justify-center gap-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
              Cycle Performance
            </p>
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-2xl bg-emerald-500/10 border border-emerald-400/30 p-3.5">
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                    Adaptive
                  </span>
                </div>
                <p className="font-display text-2xl font-bold text-emerald-600 dark:text-emerald-300">
                  {computed.avgWait}s
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">Avg wait / lane</p>
              </div>

              <div className="rounded-2xl bg-slate-900/[0.04] dark:bg-white/[0.04] border border-slate-900/10 dark:border-white/10 p-3.5">
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-slate-400" />
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Static
                  </span>
                </div>
                <p className="font-display text-2xl font-bold text-slate-600 dark:text-slate-300">
                  {computed.staticWait}s
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">Fixed 60s plan</p>
              </div>
            </div>
          </TiltCard3D>

          {/* Export Live Snapshot Card (Puzzlebot Image 1 bottom-right card) */}
          <TiltCard3D maxTilt={5} className="md:col-span-3 bento-card p-6 flex flex-col justify-between gap-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
              Export Telemetry
            </p>
            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">Format</span>
                <select
                  value={exportFormat}
                  onChange={(e) => setExportFormat(e.target.value)}
                  className="rounded-lg bg-slate-900/[0.05] dark:bg-[#0d101c] border border-slate-900/10 dark:border-white/15 px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:text-white"
                >
                  <option value="CSV">.CSV</option>
                  <option value="JSON">.JSON</option>
                </select>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">Junction</span>
                <span className="font-mono text-[11px] font-semibold text-slate-800 dark:text-slate-200 truncate">
                  {activeJunction.corridorCode}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={handleExport}
              className="btn-mint w-full py-2.5 rounded-xl text-xs font-bold mt-1"
            >
              <Download className="w-3.5 h-3.5" />
              Export snapshot
            </button>
          </TiltCard3D>
        </div>
      </section>

      {/* CORRIDORS DIRECTORY (replaces academic report sections) */}
      <section id="corridors" className="scroll-mt-24 pt-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
            Active City Corridors
          </h2>
          <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
            {INDIAN_JUNCTIONS.length} monitored chowks
          </span>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 perspective-1000">
          {INDIAN_JUNCTIONS.map((j) => {
            const active = j.id === activeJunction.id;
            return (
              <TiltCard3D
                key={j.id}
                maxTilt={6}
                as="button"
                type="button"
                onClick={() => {
                  onSelectJunction?.(j.id);
                  document.getElementById('demo')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className={`text-left bento-card p-5 transition-all cursor-pointer ${
                  active ? 'border-emerald-400/60 shadow-glow-emerald/20' : 'hover:border-emerald-400/35'
                }`}
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-slate-900/10 dark:bg-white/10 text-slate-700 dark:text-slate-200">
                    {j.corridorCode}
                  </span>
                  <span className="text-[11px] font-mono text-amber-600 dark:text-amber-300">
                    {j.city}
                  </span>
                </div>
                <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white mb-2 truncate">
                  {j.name}
                </h3>
                <div className="flex items-center justify-between text-xs font-mono text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <Activity className="w-3 h-3 text-emerald-400" />
                    {j.status}
                  </span>
                  <span className="inline-flex items-center gap-1 text-slate-900 dark:text-white font-semibold">
                    <Clock className="w-3 h-3 text-slate-400" />
                    {j.avgWait}s
                  </span>
                </div>
              </TiltCard3D>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function EmergencyBanner({ alert }) {
  if (!alert) {
    return (
      <div className="bento-card rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-300 font-mono">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          PRIORITY MONITOR ACTIVE · Fire Truck (P3) &gt; Ambulance (P2) &gt; Police (P1)
        </span>
        <span className="text-emerald-600 dark:text-emerald-400 font-mono font-bold">
          ALL CLEAR
        </span>
      </div>
    );
  }
  const EmIcon = EMERGENCY_MAP[alert.vehicleType]?.icon || Siren;
  return (
    <div className="rounded-2xl bg-red-500/10 dark:bg-red-950/50 border border-red-500/50 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-500/20 text-red-500 dark:text-red-300 animate-pulse">
          <EmIcon className="w-5 h-5" />
        </span>
        <div>
          <p className="text-sm font-semibold text-red-700 dark:text-red-200">{alert.message}</p>
          {alert.competingEmergencies?.length > 1 && (
            <p className="text-xs font-mono text-red-500 dark:text-red-300/80">
              Competing:{' '}
              {alert.competingEmergencies
                .map((e) => `${e.label} (${e.direction}${e.preempted ? ' · ACTIVE' : ''})`)
                .join(' · ')}
            </p>
          )}
        </div>
      </div>
      <span className="font-mono text-xs px-2.5 py-1 rounded-lg bg-red-500 text-white font-bold">
        P{alert.priority}/3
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
    <div className="rounded-2xl bg-slate-900/[0.03] dark:bg-white/[0.03] border border-slate-900/10 dark:border-white/[0.08] p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`w-2.5 h-2.5 rounded-full ${
              isGreen
                ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                : isYellow
                  ? 'bg-amber-400 shadow-[0_0_8px_#fbbf24]'
                  : 'bg-red-500'
            }`}
          />
          <span className="font-display font-bold text-sm text-slate-900 dark:text-white">{dir}</span>
          <span
            className={`font-mono text-[10px] font-semibold px-2 py-0.5 rounded-md border ${getDensityBadgeClass(
              stats.densityLevel
            )}`}
          >
            {stats.densityLevel} · {densityVal}
          </span>
        </div>

        <div className="flex items-center gap-1 flex-wrap">
          {EMERGENCY_TYPES.map((em) => {
            const active = activeEmType === em.key;
            const EmIcon = em.icon;
            return (
              <button
                key={em.key}
                type="button"
                onClick={() => onTriggerEmergency(dir, em.key)}
                className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-1 rounded-lg border cursor-pointer transition-all ${
                  active
                    ? 'bg-red-500 text-white border-red-400 animate-pulse'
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

      <div className="grid grid-cols-4 gap-1.5">
        {VEHICLE_CONTROLS.map(({ key, label, icon: Icon }) => (
          <div
            key={key}
            className="flex items-center justify-between bg-white/80 dark:bg-[#0d101c] border border-slate-900/10 dark:border-white/[0.08] rounded-xl px-1.5 py-1 text-[11px]"
          >
            <button
              type="button"
              aria-label={`Remove ${label} from ${dir}`}
              onClick={() => onUpdateCount(dir, key, -1)}
              className="text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <Minus className="w-3 h-3" />
            </button>
            <span className="inline-flex items-center gap-1 font-mono font-semibold text-slate-800 dark:text-slate-100">
              <Icon className="w-3 h-3 text-emerald-500" />
              {lane[key] ?? 0}
            </span>
            <button
              type="button"
              aria-label={`Add ${label} to ${dir}`}
              onClick={() => onUpdateCount(dir, key, 1)}
              className="text-emerald-600 dark:text-emerald-400 hover:brightness-125 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3 font-mono text-[10px]">
        <div className="flex items-center gap-2">
          <span className="text-slate-500">G</span>
          <div className="flex-1 h-1.5 bg-slate-200 dark:bg-white/10 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-400 transition-all duration-300"
              style={{ width: `${Math.min(100, (greenVal / 60) * 100)}%` }}
            />
          </div>
          <span className="text-slate-700 dark:text-slate-200 font-semibold">{greenVal}s</span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-slate-500">CO₂</span>
          <div className="flex-1 h-1.5 bg-slate-200 dark:bg-white/10 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full bg-orange-400 transition-all duration-300"
              style={{ width: `${Math.min(100, (emissionsG / 20000) * 100)}%` }}
            />
          </div>
          <span className="text-slate-700 dark:text-slate-200 font-semibold">
            {Math.round(emissionsG / 100) / 10}k
          </span>
        </div>
      </div>
    </div>
  );
}

const LANE_ROIS_NORM = {
  North: [
    [0.35, 0.0],
    [0.65, 0.0],
    [0.65, 0.4],
    [0.35, 0.4],
  ],
  East: [
    [0.6, 0.35],
    [1.0, 0.35],
    [1.0, 0.65],
    [0.6, 0.65],
  ],
  South: [
    [0.35, 0.6],
    [0.65, 0.6],
    [0.65, 1.0],
    [0.35, 1.0],
  ],
  West: [
    [0.0, 0.35],
    [0.4, 0.35],
    [0.4, 0.65],
    [0.0, 0.65],
  ],
};

function drawDetectionOverlay(canvas, video, detections, activePhase, signalState) {
  if (!canvas || !video) return;
  const displayW = video.clientWidth || canvas.clientWidth;
  const displayH = video.clientHeight || canvas.clientHeight;
  const videoW = video.videoWidth || 0;
  const videoH = video.videoHeight || 0;
  if (!displayW || !displayH || !videoW || !videoH) return;

  if (canvas.width !== displayW || canvas.height !== displayH) {
    canvas.width = displayW;
    canvas.height = displayH;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, displayW, displayH);

  // Compute object-contain rendered frame rectangle so boxes align accurately
  const videoRatio = videoW / videoH;
  const boxRatio = displayW / displayH;
  let drawW = displayW;
  let drawH = displayH;
  let offsetX = 0;
  let offsetY = 0;
  if (videoRatio > boxRatio) {
    drawH = displayW / videoRatio;
    offsetY = (displayH - drawH) / 2;
  } else {
    drawW = displayH * videoRatio;
    offsetX = (displayW - drawW) / 2;
  }

  Object.entries(LANE_ROIS_NORM).forEach(([lane, pts]) => {
    const isActive = lane === activePhase;
    const stroke = isActive
      ? signalState === 'GREEN'
        ? '#10b981'
        : '#f59e0b'
      : 'rgba(148, 163, 184, 0.55)';
    ctx.beginPath();
    pts.forEach(([nx, ny], idx) => {
      const px = offsetX + nx * drawW;
      const py = offsetY + ny * drawH;
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = isActive ? 2.5 : 1.5;
    ctx.stroke();

    const cx = offsetX + (pts.reduce((sum, p) => sum + p[0], 0) / pts.length) * drawW;
    const cy = offsetY + (pts.reduce((sum, p) => sum + p[1], 0) / pts.length) * drawH;
    ctx.font = 'bold 11px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = stroke;
    ctx.fillText(lane.toUpperCase(), cx, cy + 4);
  });

  detections.forEach((det) => {
    const x = offsetX + det.x1 * drawW;
    const y = offsetY + det.y1 * drawH;
    const w = (det.x2 - det.x1) * drawW;
    const h = (det.y2 - det.y1) * drawH;
    const color = det.emergency ? '#ef4444' : '#34d399';
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);

    const text = `${det.label} (${det.lane[0]}) ${Math.round((det.conf || 0) * 100)}%`;
    ctx.font = '600 11px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'left';
    const textW = ctx.measureText(text).width;
    const labelY = Math.max(16, y - 4);
    ctx.fillStyle = 'rgba(2, 6, 23, 0.8)';
    ctx.fillRect(x, labelY - 12, textW + 8, 16);
    ctx.fillStyle = color;
    ctx.fillText(text, x + 4, labelY);
  });
}

function LiveCameraView({
  streamUrl,
  detectUrl,
  apiBaseUrl,
  useBackend,
  connected,
  streamActive,
  streamFps,
  yoloAvailable,
  activePhase,
  signalState,
  remainingSeconds,
  cameraFault,
  onConnectBackend,
  onDetectedState,
}) {
  const [sourceMode, setSourceMode] = useState('device');
  const [streamVersion, setStreamVersion] = useState(0);
  const [streamError, setStreamError] = useState(false);

  const [deviceActive, setDeviceActive] = useState(false);
  const [facingMode, setFacingMode] = useState('environment');
  const [deviceError, setDeviceError] = useState('');
  const [detections, setDetections] = useState([]);
  const [detectFps, setDetectFps] = useState(0);
  const [detectStatus, setDetectStatus] = useState('idle'); // idle | yolo | raw | error
  const [detectReason, setDetectReason] = useState('');

  const videoRef = useRef(null);
  const overlayRef = useRef(null);
  const captureRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const inFlightRef = useRef(false);
  const lastFrameTsRef = useRef(0);
  const activePhaseRef = useRef(activePhase);
  const signalStateRef = useRef(signalState);
  const detectionsRef = useRef(detections);

  activePhaseRef.current = activePhase;
  signalStateRef.current = signalState;
  detectionsRef.current = detections;

  const stopDeviceCamera = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setDeviceActive(false);
    setDetections([]);
    setDetectFps(0);
    setDetectStatus('idle');
    setDetectReason('');
  }, []);

  const startDeviceCamera = useCallback(
    async (requestedFacing = facingMode) => {
      setDeviceError('');
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setDeviceError(
          typeof window !== 'undefined' && !window.isSecureContext
            ? 'Browser camera requires HTTPS (or localhost). Open this site via https:// or a tunnel URL.'
            : 'Camera API is not supported on this browser.'
        );
        return;
      }

      stopDeviceCamera();
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: requestedFacing },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        mediaStreamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setDeviceActive(true);
      } catch (err) {
        const name = err?.name || '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setDeviceError('Camera permission denied. Allow camera access in your browser settings and retry.');
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setDeviceError('No camera detected on this device.');
        } else {
          setDeviceError(err?.message || 'Unable to start device camera.');
        }
      }
    },
    [facingMode, stopDeviceCamera]
  );

  useEffect(() => {
    if (streamActive) {
      setStreamError(false);
    }
  }, [streamActive]);

  // Attach stream if <video> mounted after permission resolved
  useEffect(() => {
    if (deviceActive && videoRef.current && mediaStreamRef.current && videoRef.current.srcObject !== mediaStreamRef.current) {
      videoRef.current.srcObject = mediaStreamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [deviceActive]);

  // Stop camera cleanly on unmount or mode switch
  useEffect(() => {
    if (sourceMode !== 'device') {
      stopDeviceCamera();
    }
  }, [sourceMode, stopDeviceCamera]);

  useEffect(() => () => stopDeviceCamera(), [stopDeviceCamera]);

  // Keep ROI + bounding-box canvas synchronized with live signal phase & detections
  useEffect(() => {
    if (!deviceActive || sourceMode !== 'device') return;
    drawDetectionOverlay(
      overlayRef.current,
      videoRef.current,
      detections,
      activePhase,
      signalState
    );
  }, [deviceActive, sourceMode, detections, activePhase, signalState]);

  // Periodically send browser camera frames to POST /api/camera/detect when Live API is connected
  useEffect(() => {
    if (!deviceActive || sourceMode !== 'device' || !useBackend || !connected) {
      if (deviceActive) {
        setDetectStatus('idle');
        setDetectFps(0);
      }
      return;
    }

    let disposed = false;
    const captureCanvas = captureRef.current || document.createElement('canvas');
    captureRef.current = captureCanvas;

    const sendFrame = () => {
      if (disposed || inFlightRef.current) return;
      const video = videoRef.current;
      if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;

      const maxWidth = 640;
      const scale = video.videoWidth > maxWidth ? maxWidth / video.videoWidth : 1;
      const targetW = Math.max(1, Math.round(video.videoWidth * scale));
      const targetH = Math.max(1, Math.round(video.videoHeight * scale));
      if (captureCanvas.width !== targetW || captureCanvas.height !== targetH) {
        captureCanvas.width = targetW;
        captureCanvas.height = targetH;
      }

      const ctx = captureCanvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, targetW, targetH);

      inFlightRef.current = true;
      captureCanvas.toBlob(
        async (blob) => {
          if (!blob || disposed) {
            inFlightRef.current = false;
            return;
          }
          try {
            const res = await fetch(detectUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'image/jpeg' },
              body: blob,
            });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const data = await res.json();
            if (disposed) return;

            const now = performance.now();
            if (lastFrameTsRef.current > 0) {
              const dt = (now - lastFrameTsRef.current) / 1000;
              if (dt > 0.01) {
                const instFps = Math.min(30, 1 / dt);
                setDetectFps((prev) => (prev === 0 ? instFps : prev * 0.7 + instFps * 0.3));
              }
            }
            lastFrameTsRef.current = now;

            if (data.detected) {
              setDetectStatus('yolo');
              setDetectReason('');
              setDetections(Array.isArray(data.detections) ? data.detections : []);
              if (data.state && onDetectedState) {
                onDetectedState(data.state);
              }
            } else {
              setDetectStatus('raw');
              setDetectReason(data.reason || '');
              setDetections([]);
            }
          } catch (err) {
            if (!disposed) {
              setDetectStatus('error');
              setDetectReason(err?.message || 'Upload failed');
            }
          } finally {
            inFlightRef.current = false;
            if (!disposed) {
              drawDetectionOverlay(
                overlayRef.current,
                videoRef.current,
                detectionsRef.current,
                activePhaseRef.current,
                signalStateRef.current
              );
            }
          }
        },
        'image/jpeg',
        0.72
      );
    };

    const timer = setInterval(sendFrame, 220);
    return () => {
      disposed = true;
      clearInterval(timer);
      inFlightRef.current = false;
      lastFrameTsRef.current = 0;
    };
  }, [deviceActive, sourceMode, useBackend, connected, detectUrl, onDetectedState]);

  const handleFlipCamera = () => {
    const nextFacing = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextFacing);
    if (deviceActive) {
      startDeviceCamera(nextFacing);
    }
  };

  const showServerFeed =
    sourceMode === 'server' && useBackend && connected && streamActive && !streamError;
  const displayHost = apiBaseUrl || (typeof window !== 'undefined' ? window.location.origin : '');

  const statusText =
    sourceMode === 'device'
      ? deviceActive
        ? detectStatus === 'yolo'
          ? `DEVICE CAM · YOLOv8 · ${detectFps.toFixed(1)} FPS`
          : detectStatus === 'raw'
            ? `DEVICE CAM · STREAMING (${detectFps.toFixed(1)} FPS)`
            : detectStatus === 'error'
              ? 'DEVICE CAM · BACKEND ERROR'
              : 'DEVICE CAM · LOCAL PREVIEW'
        : 'DEVICE CAMERA READY'
      : showServerFeed
        ? `SERVER FEED · ${streamFps.toFixed(1)} FPS`
        : useBackend && connected
          ? 'WAITING FOR SERVER FEED'
          : 'LIVE API DISCONNECTED';

  const statusDotClass =
    sourceMode === 'device'
      ? deviceActive
        ? detectStatus === 'error'
          ? 'bg-red-500'
          : 'bg-emerald-400 animate-pulse'
        : 'bg-sky-400'
      : showServerFeed
        ? 'bg-emerald-400 animate-pulse'
        : useBackend && connected
          ? 'bg-amber-400'
          : 'bg-slate-500';

  return (
    <div className="relative h-[490px] sm:h-[520px] rounded-2xl bg-[#0b101b] border border-white/10 overflow-hidden flex items-center justify-center">
      <div className="absolute top-3 left-3 z-20 rounded-xl bg-slate-950/85 border border-white/15 px-3 py-1.5 font-mono text-[11px] text-slate-200 flex items-center gap-2 max-w-[60%] truncate">
        <span className={`w-2 h-2 rounded-full shrink-0 ${statusDotClass}`} />
        <span className="truncate">{statusText}</span>
      </div>

      <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5">
        <div className="inline-flex rounded-xl bg-slate-950/85 border border-white/15 p-0.5 font-mono text-[10px]">
          <button
            type="button"
            onClick={() => setSourceMode('device')}
            className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
              sourceMode === 'device'
                ? 'bg-emerald-500 text-slate-950 font-bold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Device Cam
          </button>
          <button
            type="button"
            onClick={() => setSourceMode('server')}
            className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
              sourceMode === 'server'
                ? 'bg-emerald-500 text-slate-950 font-bold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Server Feed
          </button>
        </div>

        {sourceMode === 'device' && deviceActive && (
          <>
            <button
              type="button"
              onClick={handleFlipCamera}
              title="Switch front/back camera"
              className="inline-flex items-center justify-center rounded-xl bg-slate-950/85 hover:bg-slate-900 border border-white/15 p-1.5 text-slate-200 cursor-pointer"
            >
              <SwitchCamera className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={stopDeviceCamera}
              title="Stop camera"
              className="inline-flex items-center justify-center rounded-xl bg-red-500/20 hover:bg-red-500/30 border border-red-400/40 p-1.5 text-red-200 cursor-pointer"
            >
              <VideoOff className="w-3.5 h-3.5" />
            </button>
          </>
        )}

        {sourceMode === 'server' && useBackend && connected && (
          <button
            type="button"
            onClick={() => {
              setStreamError(false);
              setStreamVersion((v) => v + 1);
            }}
            className="inline-flex items-center gap-1 rounded-xl bg-slate-950/85 hover:bg-slate-900 border border-white/15 px-2.5 py-1.5 font-mono text-[10px] text-slate-200 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Reconnect
          </button>
        )}
      </div>

      {sourceMode === 'device' ? (
        deviceActive ? (
          <>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-contain bg-black"
            />
            <canvas
              ref={overlayRef}
              className="pointer-events-none absolute inset-0 w-full h-full"
            />
            <div className="absolute bottom-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-xl bg-slate-950/85 border border-white/15 px-2.5 py-1 font-mono text-[10px] text-slate-200">
                {activePhase} {signalState} · {remainingSeconds}s
                {detectStatus === 'yolo' ? ` · ${detections.length} objects` : ''}
              </span>
              {!useBackend || !connected ? (
                <button
                  type="button"
                  onClick={onConnectBackend}
                  className="rounded-xl bg-emerald-500/90 hover:bg-emerald-400 text-slate-950 px-3 py-1 font-mono text-[10px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Wifi className="w-3 h-3" />
                  Connect Live API for YOLOv8
                </button>
              ) : detectStatus === 'raw' ? (
                <span className="rounded-xl bg-amber-500/20 border border-amber-400/40 px-2.5 py-1 font-mono text-[10px] text-amber-200">
                  {yoloAvailable
                    ? 'Waiting for first detection'
                    : 'Server YOLO not installed · streaming raw feed'}
                </span>
              ) : detectStatus === 'error' && detectReason ? (
                <span className="rounded-xl bg-red-500/20 border border-red-400/40 px-2.5 py-1 font-mono text-[10px] text-red-200">
                  {detectReason}
                </span>
              ) : null}
            </div>
          </>
        ) : (
          <div className="max-w-lg w-full mx-4 rounded-2xl bg-slate-950/90 border border-white/10 p-5 sm:p-6 space-y-4 text-left">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-400 shrink-0">
                <Camera className="w-5 h-5" />
              </span>
              <div>
                <h4 className="font-display font-bold text-white text-sm sm:text-base">
                  Stream directly from this device&apos;s camera
                </h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  Works on any phone, tablet, or laptop browser—no Python script or port changes needed on this device.
                </p>
              </div>
            </div>

            {deviceError && (
              <div className="rounded-xl bg-red-500/10 border border-red-400/35 p-3 font-mono text-[11px] text-red-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{deviceError}</span>
              </div>
            )}

            <div className="rounded-xl bg-slate-900/90 border border-white/10 p-3 font-mono text-[11px] text-slate-300 space-y-1">
              <p>
                API origin: <span className="text-emerald-300 break-all">{displayHost}</span>
              </p>
              <p className="text-slate-400">
                {useBackend && connected
                  ? yoloAvailable
                    ? 'Live API connected · Server YOLOv8 ready for real-time lane detection.'
                    : 'Live API connected · Raw stream ready (install requirements-vision.txt for server YOLOv8).'
                  : 'Starts local camera preview immediately. Connect Live API for YOLOv8 detection & signal sync.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => startDeviceCamera(facingMode)}
                className="btn-mint px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                Start Device Camera
              </button>
              <button
                type="button"
                onClick={() => setSourceMode('server')}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-white/15 bg-white/[0.04] text-slate-200 hover:bg-white/[0.08] cursor-pointer"
              >
                Use Server Feed
              </button>
            </div>
          </div>
        )
      ) : showServerFeed ? (
        <img
          key={streamVersion}
          src={`${streamUrl}?v=${streamVersion}`}
          alt="Live YOLOv8 annotated traffic camera feed"
          className="w-full h-full object-contain bg-black"
          onError={() => setStreamError(true)}
        />
      ) : (
        <div className="max-w-lg w-full mx-4 rounded-2xl bg-slate-950/90 border border-white/10 p-5 sm:p-6 space-y-4 text-left">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-400 shrink-0">
              <Camera className="w-5 h-5" />
            </span>
            <div>
              <h4 className="font-display font-bold text-white text-sm sm:text-base">
                {!useBackend
                  ? 'Connect Live API to view server camera feed'
                  : !connected
                    ? 'FastAPI backend not reachable'
                    : 'Waiting for YOLOv8 camera stream'}
              </h4>
              <p className="text-xs text-slate-400 mt-0.5">
                Use this mode for fixed RTSP/CCTV streams or a local OpenCV runner pushing frames to <code className="text-slate-300">/api/camera/frame</code>.
              </p>
            </div>
          </div>

          <div className="space-y-2.5 font-mono text-[11px]">
            <div className="rounded-xl bg-slate-900/90 border border-white/10 p-3 space-y-1">
              <p className="text-slate-400">1. Start FastAPI backend</p>
              <code className="block text-emerald-300 break-all">
                cd fastapi-backend &amp;&amp; .venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000
              </code>
            </div>
            <div className="rounded-xl bg-slate-900/90 border border-white/10 p-3 space-y-1">
              <p className="text-slate-400">2. Start YOLOv8 stream (use --list-cameras for USB/phone index)</p>
              <code className="block text-emerald-300 break-all">
                cd vision-engine &amp;&amp; .venv/bin/python detector.py --source 0 --show
              </code>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              {!useBackend ? (
                <button
                  type="button"
                  onClick={onConnectBackend}
                  className="btn-mint px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                >
                  <Wifi className="w-3.5 h-3.5" />
                  Connect Live API
                </button>
              ) : (
                <span className="font-mono text-[11px] text-amber-300 inline-flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 animate-pulse" />
                  {connected ? 'Listening on /api/camera/stream' : `Retrying ${displayHost}`}
                </span>
              )}
              <button
                type="button"
                onClick={() => setSourceMode('device')}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-white/15 bg-white/[0.04] text-slate-200 hover:bg-white/[0.08] cursor-pointer"
              >
                Use Device Cam
              </button>
            </div>
            <span className="font-mono text-[10px] text-slate-500">
              RTSP, MP4, USB, Continuity Cam
            </span>
          </div>
        </div>
      )}

      {(showServerFeed || (sourceMode === 'device' && deviceActive)) && cameraFault !== 'NORMAL' && (
        <div className="absolute bottom-14 left-1/2 -translate-x-1/2 z-20 rounded-xl bg-slate-950/90 border border-amber-400/50 px-4 py-2 font-mono text-xs text-amber-300 inline-flex items-center gap-2 whitespace-nowrap">
          <AlertTriangle className="w-4 h-4" />
          {cameraFault} — 30s FAILSAFE ACTIVE
        </div>
      )}
    </div>
  );
}

function Radar2DView({ lanes, statsByDir, activePhase, signalState, cameraFault }) {
  return (
    <div className="relative h-[490px] sm:h-[520px] rounded-2xl bg-[#101622] border border-white/10 overflow-hidden bg-subtle-grid">
      <div className="absolute top-3 left-3 z-20 rounded-xl bg-slate-950/80 border border-white/15 px-3 py-1.5 font-mono text-[11px] text-slate-200 flex items-center gap-2">
        <span className={`w-2 h-2 rounded-full ${cameraFault === 'NORMAL' ? 'bg-emerald-400 animate-pulse' : 'bg-red-500'}`} />
        2D RADAR VIEW
      </div>

      {cameraFault !== 'NORMAL' && (
        <div className="absolute inset-0 z-10 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="rounded-xl bg-slate-950/90 border border-amber-400/50 px-4 py-2 font-mono text-xs text-amber-300 inline-flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" />
            {cameraFault} — 30s FAILSAFE ACTIVE
          </div>
        </div>
      )}

      <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-28 bg-[#1e2636] border-x-2 border-amber-400/50" />
      <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-28 bg-[#1e2636] border-y-2 border-amber-400/50" />
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-28 h-28 bg-[#252f42]" />

      {[
        { pos: 'top-6 left-1/2 -translate-x-1/2', dir: 'North' },
        { pos: 'right-4 top-1/2 -translate-y-1/2', dir: 'East' },
        { pos: 'bottom-6 left-1/2 -translate-x-1/2', dir: 'South' },
        { pos: 'left-4 top-1/2 -translate-y-1/2', dir: 'West' },
      ].map(({ pos, dir }) => {
        const lane = lanes[dir];
        const st = statsByDir[dir];
        const isGo = activePhase === dir && signalState === 'GREEN';
        const isYel = activePhase === dir && signalState === 'YELLOW';
        const emType = lane?.emergency ? lane.emergencyType || 'ambulance' : null;
        const EmIcon = emType ? EMERGENCY_MAP[emType]?.icon : null;
        return (
          <div
            key={dir}
            className={`absolute ${pos} bg-slate-950/88 border ${
              isGo ? 'border-emerald-400/70' : isYel ? 'border-amber-400/70' : 'border-white/15'
            } rounded-xl px-3.5 py-2 text-[11px] font-mono text-slate-200 text-center`}
          >
            <div className="font-semibold text-white inline-flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full ${isGo ? 'bg-emerald-400' : isYel ? 'bg-amber-400' : 'bg-red-500'}`} />
              {dir}: {st?.totalVehicles ?? 0}v
              {EmIcon && <EmIcon className="w-3 h-3 text-red-400" />}
            </div>
            <div className="text-slate-400 mt-0.5">
              D:{st?.density ?? 0} · G:{st?.green ?? 30}s
            </div>
          </div>
        );
      })}
    </div>
  );
}
