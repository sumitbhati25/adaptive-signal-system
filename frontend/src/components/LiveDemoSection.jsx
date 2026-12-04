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
    const directions = Object.keys(sourceLanes);
    const metrics = {};
    let totalCombined = 0;

    directions.forEach((dir) => {
      const l = sourceLanes[dir] || INITIAL_LANES[dir];
      const density =
        (l.cars ?? 0) * WEIGHTS.cars +
        (l.bikes ?? 0) * WEIGHTS.bikes +
        (l.buses ?? 0) * WEIGHTS.buses +
        (l.trucks ?? 0) * WEIGHTS.trucks;

      const rawEmission =
        (l.cars ?? 0) * EMISSION_FACTORS.cars +
        (l.bikes ?? 0) * EMISSION_FACTORS.bikes +
        (l.buses ?? 0) * EMISSION_FACTORS.buses +
        (l.trucks ?? 0) * EMISSION_FACTORS.trucks;

      const emissionPressure = Number(((rawEmission * ((l.wait ?? 0) / 60)) / 10).toFixed(1));
      const combined = (1 - emissionWeight) * density + emissionWeight * emissionPressure;

      metrics[dir] = { density, emissionPressure, combined };
      totalCombined += combined;
    });

    const cycleBudget = 120;
    directions.forEach((dir) => {
      const activeFault = hasLiveLanes && backendData?.cameraFault ? backendData.cameraFault : cameraFault;
      const isEmergency = Boolean(sourceLanes[dir]?.emergency);

      if (activeFault !== 'NORMAL') {
        metrics[dir].green = 30;
      } else if (isEmergency) {
        metrics[dir].green = 60;
      } else {
        const share = totalCombined > 0 ? metrics[dir].combined / totalCombined : 0.25;
        metrics[dir].green = Math.min(60, Math.max(10, Math.round(share * cycleBudget)));
      }
    });

    return metrics;
  }, [hasLiveLanes, backendLanes, backendData, lanes, emissionWeight, cameraFault]);

  useEffect(() => {
    if (isPaused || hasLiveLanes) return;
    const interval = setInterval(() => {
      setTimer((prev) => {
        if (prev <= 1) {
          const order = ['North', 'East', 'South', 'West'];
          const nextDir = order[(order.indexOf(activePhase) + 1) % order.length];
          setActivePhase(nextDir);
          return computed[nextDir]?.green ?? 30;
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
  }, [isPaused, activePhase, computed, hasLiveLanes]);

  const currentLanes = hasLiveLanes ? backendLanes : lanes;
  const currentPhase = hasLiveLanes && backendData?.activePhase ? backendData.activePhase : activePhase;
  const currentTimer =
    hasLiveLanes && backendData?.remainingSeconds !== undefined
      ? backendData.remainingSeconds
      : timer;
  const currentFault =
    hasLiveLanes && backendData?.cameraFault ? backendData.cameraFault : cameraFault;

  const updateCount = (dir, type, delta) => {
    const baseLane = currentLanes[dir] || lanes[dir] || INITIAL_LANES[dir];
    const nextValue = Math.max(0, Math.min(40, (baseLane[type] ?? 0) + delta));

    if (useBackend && connected && typeof sendOverride === 'function') {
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

  const triggerEmergency = (dir) => {
    if (useBackend && connected && typeof sendOverride === 'function') {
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
    if (useBackend && connected && typeof sendOverride === 'function') {
      sendOverride({ cameraFault: mode });
    }
  };

  const resetDemo = () => {
    setLanes(INITIAL_LANES);
    setActivePhase('North');
    setTimer(44);
    setCameraFault('NORMAL');
    setIsPaused(false);
    if (useBackend && connected && typeof sendOverride === 'function') {
      sendOverride({ reset: true, lanes: INITIAL_LANES, cameraFault: 'NORMAL' });
    }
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
              {Array.from({ length: Math.min(8, Math.ceil((currentLanes.North?.cars ?? 0) / 2)) }).map((_, i) => (
                <span key={i}>🚗 🏍️</span>
              ))}
            </div>
            <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex flex-col gap-1 text-xs">
              {Array.from({ length: Math.min(8, Math.ceil((currentLanes.South?.cars ?? 0) / 2)) }).map((_, i) => (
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
            const lane = currentLanes[dir] || INITIAL_LANES[dir] || {};
            const stats = computed[dir] || { green: 30, emissionPressure: 0 };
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
                    <span className="font-mono text-xs text-slate-400">wait {lane.wait ?? 0}s</span>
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
                        {v.icon} {lane[v.key] ?? 0}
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
