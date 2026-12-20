import React from 'react';
import { ArrowUpRight, MapPin, ShieldCheck, Zap, Activity } from 'lucide-react';
import HeroCanvas3D from './HeroCanvas3D';
import TiltCard3D from './TiltCard3D';

export default function Hero({ darkMode, junctions = [], selectedJunctionId, onSelectJunction }) {
  const active = junctions.find((j) => j.id === selectedJunctionId) || junctions[0];

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-3 pb-10">
      {/* Nixtio NavSav / WoodNest style rounded atmospheric hero container */}
      <div
        className="relative overflow-hidden rounded-[2rem] border border-slate-900/10 dark:border-white/[0.12] px-6 sm:px-10 lg:px-14 pt-14 sm:pt-20 pb-8 sm:pb-10 shadow-2xl"
        style={{
          background: darkMode
            ? 'linear-gradient(160deg, #1b2438 0%, #101424 46%, #231820 100%)'
            : 'linear-gradient(160deg, #354c6b 0%, #4e637a 42%, #b57b52 100%)',
        }}
      >
        {/* Warm atmospheric horizon glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 right-[-6%] h-[360px] w-[520px] rounded-full blur-[110px] opacity-55"
          style={{ background: 'radial-gradient(circle, #fb923c 0%, rgba(251,146,60,0) 70%)' }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 left-[10%] h-[300px] w-[420px] rounded-full blur-[110px] opacity-40"
          style={{ background: 'radial-gradient(circle, #34d399 0%, rgba(52,211,153,0) 70%)' }}
        />

        {/* Subtle interactive 3D lattice */}
        <HeroCanvas3D darkMode={true} />

        {/* Center Headline */}
        <div className="relative z-10 max-w-3xl mx-auto text-center mb-12 sm:mb-16">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 backdrop-blur-md border border-white/15 px-3.5 py-1.5 text-[11px] font-mono text-emerald-200 mb-6">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            SMART URBAN MOBILITY · LIVE CONTROL PLATFORM
          </div>

          <h1 className="font-display font-bold tracking-tight text-4xl sm:text-6xl lg:text-[4.4rem] leading-[1.03] text-white mb-5">
            City traffic,
            <br />
            managed live<span className="text-amber-400">.</span>
          </h1>

          <p className="mx-auto max-w-xl text-sm sm:text-base text-slate-200/90 leading-relaxed mb-7">
            Real-time signal timing, emission balancing, and emergency green corridors built for
            Indian urban junctions.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <a href="#demo" className="btn-mint px-6 py-3 rounded-full text-sm font-bold">
              Open 3D Intersection
              <ArrowUpRight className="w-4 h-4" />
            </a>
            <a
              href="#analytics"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full text-sm font-semibold text-white bg-white/10 hover:bg-white/20 border border-white/20 backdrop-blur-md transition-colors"
            >
              View Live Metrics
            </a>
          </div>
        </div>

        {/* Bottom Floating Glass Dock (NavSav + WoodNest inspired) */}
        <div className="relative z-10 grid lg:grid-cols-12 gap-4 items-end">
          {/* Left Hero Metric Pill */}
          <div className="lg:col-span-3 flex flex-col justify-end text-left">
            <div className="font-display text-3xl sm:text-4xl font-bold text-white leading-none">
              4,280+
            </div>
            <p className="text-xs text-slate-200/80 mt-1.5">
              vehicles routed per hour across active corridors
            </p>
            <div className="flex items-center gap-3 mt-3 text-[11px] font-mono text-emerald-300">
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                99.4% uptime
              </span>
              <span className="inline-flex items-center gap-1">
                <Zap className="w-3.5 h-3.5" />
                14ms latency
              </span>
            </div>
          </div>

          {/* Right Quick Junction Cards */}
          <div className="lg:col-span-9 grid sm:grid-cols-2 lg:grid-cols-4 gap-3 perspective-1000">
            {junctions.map((j) => {
              const isSelected = j.id === active?.id;
              return (
                <TiltCard3D
                  key={j.id}
                  maxTilt={6}
                  scale={1.02}
                  as="button"
                  type="button"
                  onClick={() => {
                    onSelectJunction?.(j.id);
                    document.getElementById('demo')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className={`text-left rounded-2xl p-3.5 backdrop-blur-xl border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[#0e1220]/90 border-emerald-400/60 shadow-[0_0_24px_rgba(52,211,153,0.18)]'
                      : 'bg-[#0e1220]/60 border-white/15 hover:bg-[#0e1220]/80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider text-amber-300">
                      <MapPin className="w-3 h-3" />
                      {j.city}
                    </span>
                    <span
                      className={`w-2 h-2 rounded-full ${
                        isSelected ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-slate-400'
                      }`}
                    />
                  </div>
                  <p className="font-display font-semibold text-sm text-white leading-tight truncate">
                    {j.name}
                  </p>
                  <div className="mt-2.5 flex items-center justify-between text-[11px] font-mono text-slate-300">
                    <span className="inline-flex items-center gap-1">
                      <Activity className="w-3 h-3 text-emerald-400" />
                      {j.status}
                    </span>
                    <span className="text-white font-semibold">{j.avgWait}s wait</span>
                  </div>
                </TiltCard3D>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
