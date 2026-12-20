import React, { useState, useEffect } from 'react';
import {
  Clock,
  CameraOff,
  Wind,
  Zap,
  ShieldCheck,
  Plus,
  Minus,
  Check,
  X,
  Cpu,
  Server,
  Layout,
  Database,
  FileCode2,
  Video,
  Users,
  TrendingDown,
  Leaf,
  Lock,
} from 'lucide-react';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import MethodologySection from './components/MethodologySection';
import LiveDemoSection from './components/LiveDemoSection';
import TiltCard3D from './components/TiltCard3D';
import {
  LITERATURE_COMPARISON,
  IMPACT_TABS,
  TECH_STACK,
} from './data/projectData';

const PROBLEM_CARDS = [
  {
    title: 'Wasted green time',
    desc: 'Static timers run on rigid schedules regardless of real-time traffic imbalance between approaches.',
    icon: Clock,
    accent: 'from-red-500/20 to-orange-500/10 text-red-500 dark:text-red-400 border-red-500/25',
  },
  {
    title: 'Silent camera failure',
    desc: 'Fog, glare, an occluded lens or frozen feed quietly corrupts detection while legacy systems keep deciding blindly.',
    icon: CameraOff,
    accent: 'from-amber-500/20 to-yellow-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25',
  },
  {
    title: 'All vehicles treated equal',
    desc: 'A queue of idling buses and trucks emits dramatically more CO₂ per minute than an equal count of bikes or cars.',
    icon: Wind,
    accent: 'from-indigo-500/20 to-blue-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/25',
  },
];

const IMPACT_ICONS = {
  Social: Users,
  Economic: TrendingDown,
  Environmental: Leaf,
  Reliability: Lock,
};

const TECH_ICONS = [Cpu, Server, Layout, Database, FileCode2, Video];

export default function App() {
  const [darkMode, setDarkMode] = useState(() => {
    if (typeof window === 'undefined') return true;
    const saved = window.localStorage.getItem('ass-theme');
    return saved ? saved === 'dark' : true;
  });
  const [openPaper, setOpenPaper] = useState(0);
  const [impactTab, setImpactTab] = useState('Social');

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      window.localStorage.setItem('ass-theme', 'dark');
    } else {
      root.classList.remove('dark');
      window.localStorage.setItem('ass-theme', 'light');
    }
  }, [darkMode]);

  return (
    <div className="uupm-shell">
      <Navbar darkMode={darkMode} onToggleTheme={() => setDarkMode((prev) => !prev)} />
      <Hero darkMode={darkMode} />

      {/* 01 · MOTIVATION */}
      <section id="problem" className="max-w-7xl mx-auto px-4 sm:px-6 py-20 sm:py-24">
        <div className="max-w-3xl mb-12">
          <p className="font-mono text-xs font-semibold tracking-[0.2em] text-blue-600 dark:text-blue-400 uppercase mb-3">
            01 · Motivation
          </p>
          <h2 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white tracking-tight mb-4">
            Fixed timers don’t see the road
          </h2>
          <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
            Sitting at a red light facing an empty lane while cross-traffic overflows wastes green
            seconds, burns fuel, spikes emissions, and delays emergency responders.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-6 perspective-1000">
          {PROBLEM_CARDS.map(({ title, desc, icon: Icon, accent }) => (
            <TiltCard3D key={title} maxTilt={8} className="glass-panel rounded-2xl p-6 sm:p-7">
              <div
                className={`depth-z-md mb-5 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br border ${accent}`}
              >
                <Icon className="w-5 h-5" />
              </div>
              <h3 className="depth-z-sm font-display font-bold text-slate-900 dark:text-white text-lg mb-2.5">
                {title}
              </h3>
              <p className="text-slate-600 dark:text-slate-400 text-sm leading-relaxed">{desc}</p>
            </TiltCard3D>
          ))}
        </div>
      </section>

      {/* 02 · OBJECTIVES */}
      <section id="objectives" className="max-w-7xl mx-auto px-4 sm:px-6 py-20 sm:py-24">
        <div className="max-w-3xl mb-12">
          <p className="font-mono text-xs font-semibold tracking-[0.2em] text-blue-600 dark:text-blue-400 uppercase mb-3">
            02 · Objectives
          </p>
          <h2 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white tracking-tight">
            What the system sets out to do
          </h2>
        </div>

        <div className="grid md:grid-cols-2 gap-6 perspective-1000">
          <TiltCard3D maxTilt={5} className="glass-panel-strong rounded-3xl p-7 sm:p-8">
            <div className="depth-z-md mb-5 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/25">
              <Zap className="w-5 h-5" />
            </div>
            <h3 className="depth-z-sm font-display text-xl font-bold text-slate-900 dark:text-white mb-5">
              Real-time detection &amp; dynamic signal optimization
            </h3>
            <ul className="space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {[
                'Process live CCTV with YOLOv8; classify cars, bikes, buses, trucks and emergency vehicles.',
                'Convert detections into weighted per-direction density scores and queue metrics.',
                'Allocate green / yellow / red phases within strict min-max and fairness bounds.',
                'Grant immediate safe priority corridors (Fire Truck > Ambulance > Police).',
              ].map((line) => (
                <li key={line} className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-500/15 text-blue-600 dark:text-blue-400">
                    <Check className="w-3 h-3" />
                  </span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </TiltCard3D>

          <TiltCard3D maxTilt={5} className="glass-panel-strong rounded-3xl p-7 sm:p-8">
            <div className="depth-z-md mb-5 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-orange-500/15 text-orange-600 dark:text-orange-400 border border-orange-500/25">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h3 className="depth-z-sm font-display text-xl font-bold text-slate-900 dark:text-white mb-5">
              Reliable, emission-aware platform
            </h3>
            <ul className="space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {[
                'Monitor camera feed health continuously: fog, glare, occlusion and frozen frames.',
                'Auto-switch to safe 30s fallback timing with alerts whenever feed confidence drops.',
                'Emission-pressure scoring weights heavy idling vehicles in every phase decision.',
                'Unified FastAPI + Firebase + React 3D command dashboard for traffic operators.',
              ].map((line) => (
                <li key={line} className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-orange-500/15 text-orange-600 dark:text-orange-400">
                    <Check className="w-3 h-3" />
                  </span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </TiltCard3D>
        </div>
      </section>

      <MethodologySection />
      <LiveDemoSection darkMode={darkMode} />

      {/* 05 · COMPARISON */}
      <section id="comparison" className="max-w-7xl mx-auto px-4 sm:px-6 py-20 sm:py-24">
        <div className="max-w-3xl mb-10">
          <p className="font-mono text-xs font-semibold tracking-[0.2em] text-blue-600 dark:text-blue-400 uppercase mb-3">
            05 · Literature &amp; Benchmark
          </p>
          <h2 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white tracking-tight">
            How ASS compares
          </h2>
        </div>

        <div className="space-y-3 mb-10">
          {LITERATURE_COMPARISON.map((item, idx) => {
            const isOpen = openPaper === idx;
            return (
              <div
                key={item.title}
                className={`glass-panel rounded-2xl overflow-hidden transition-colors ${
                  isOpen ? 'border-blue-500/40' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => setOpenPaper(isOpen ? -1 : idx)}
                  aria-expanded={isOpen}
                  className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <span className="font-mono text-xs font-semibold px-2.5 py-1 rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400 shrink-0">
                      {item.year}
                    </span>
                    <span className="font-display font-semibold text-slate-900 dark:text-white truncate">
                      {item.title}
                    </span>
                  </div>
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-900/5 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300">
                    {isOpen ? <Minus className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  </span>
                </button>
                {isOpen && (
                  <div className="px-6 pb-6 pt-3 grid md:grid-cols-2 gap-6 border-t border-slate-900/10 dark:border-white/[0.08] text-sm">
                    <div>
                      <p className="font-mono text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 uppercase mb-1.5">
                        How it works
                      </p>
                      <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                        {item.howItWorks}
                      </p>
                    </div>
                    <div>
                      <p className="font-mono text-[11px] font-semibold text-red-600 dark:text-red-400 uppercase mb-1.5">
                        Limitations
                      </p>
                      <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                        {item.limitations}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="glass-panel-strong rounded-2xl overflow-x-auto">
          <table className="w-full text-left text-sm min-w-[540px]">
            <thead className="border-b border-slate-900/10 dark:border-white/[0.08] text-slate-700 dark:text-slate-300 font-display">
              <tr>
                <th className="py-4 px-6 font-semibold">Capability</th>
                <th className="py-4 px-6 font-semibold">SCATS / SCOOT / Surtrac</th>
                <th className="py-4 px-6 font-bold text-blue-600 dark:text-blue-400">
                  Adaptive Signal (ASS)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-900/5 dark:divide-white/[0.06] text-slate-700 dark:text-slate-300">
              {[
                { label: 'Real-time YOLOv8 detection', legacy: 'Partial / loop-sensor based' },
                { label: 'Emission-pressure scoring', legacy: null },
                { label: 'Camera health + auto fallback', legacy: null },
                { label: 'Software-only on existing CCTV', legacy: null },
                { label: 'Interactive 3D digital twin', legacy: null },
              ].map((row) => (
                <tr key={row.label} className="hover:bg-slate-900/[0.02] dark:hover:bg-white/[0.02]">
                  <td className="py-4 px-6 font-medium">{row.label}</td>
                  <td className="py-4 px-6 text-slate-500 dark:text-slate-400">
                    {row.legacy ? (
                      row.legacy
                    ) : (
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-red-500/10 text-red-500">
                        <X className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </td>
                  <td className="py-4 px-6">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                      <Check className="w-3.5 h-3.5" />
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 06 · IMPACT */}
      <section id="impact" className="max-w-7xl mx-auto px-4 sm:px-6 py-20 sm:py-24">
        <div className="max-w-3xl mb-10">
          <p className="font-mono text-xs font-semibold tracking-[0.2em] text-blue-600 dark:text-blue-400 uppercase mb-3">
            06 · Impact
          </p>
          <h2 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white tracking-tight">
            Who benefits, and how
          </h2>
        </div>

        <TiltCard3D maxTilt={4} className="glass-panel-strong rounded-3xl p-7 sm:p-10">
          <div className="flex flex-wrap gap-2.5 mb-7">
            {Object.keys(IMPACT_TABS).map((tab) => {
              const Icon = IMPACT_ICONS[tab] || Leaf;
              const active = impactTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setImpactTab(tab)}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${
                    active
                      ? 'bg-gradient-to-r from-blue-500 to-indigo-500 text-white shadow-glow-blue/40'
                      : 'glass-pill text-slate-700 dark:text-slate-300 hover:border-blue-500/40'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {tab}
                </button>
              );
            })}
          </div>
          <p className="depth-z-sm text-slate-800 dark:text-slate-100 text-lg sm:text-xl font-medium leading-relaxed max-w-3xl">
            {IMPACT_TABS[impactTab]}
          </p>
        </TiltCard3D>
      </section>

      {/* 07 · TECH STACK */}
      <section id="tech" className="max-w-7xl mx-auto px-4 sm:px-6 pt-20 pb-24">
        <div className="max-w-3xl mb-12">
          <p className="font-mono text-xs font-semibold tracking-[0.2em] text-blue-600 dark:text-blue-400 uppercase mb-3">
            07 · Technology
          </p>
          <h2 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white tracking-tight">
            Stack &amp; requirements
          </h2>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6 perspective-1000">
          {TECH_STACK.map((item, idx) => {
            const Icon = TECH_ICONS[idx % TECH_ICONS.length];
            return (
              <TiltCard3D key={item.category} maxTilt={7} className="glass-panel rounded-2xl p-6">
                <div className="flex items-center justify-between mb-4">
                  <span className="font-mono text-[10px] font-semibold tracking-wider text-blue-600 dark:text-blue-400 uppercase px-2.5 py-1 rounded-md bg-blue-500/10">
                    {item.category}
                  </span>
                  <Icon className="depth-z-md w-5 h-5 text-slate-400 dark:text-slate-500" />
                </div>
                <h3 className="depth-z-sm font-display font-bold text-slate-900 dark:text-white text-lg mb-2">
                  {item.title}
                </h3>
                <p className="text-slate-600 dark:text-slate-400 text-sm leading-relaxed">
                  {item.desc}
                </p>
              </TiltCard3D>
            );
          })}
        </div>
      </section>

      {/* Clean Footer */}
      <footer className="border-t border-slate-900/10 dark:border-white/[0.08] py-8 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400 font-mono">
          <span>Adaptive Signal System · Vision + Emission + 3D Digital Twin</span>
          <span>Built with React · Tailwind CSS · Three.js · FastAPI · YOLOv8</span>
        </div>
      </footer>
    </div>
  );
}
