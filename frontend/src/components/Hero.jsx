import React, { useState } from 'react';
import {
  Cpu,
  Eye,
  Zap,
  Database,
  Layers,
  Car,
  Leaf,
  ShieldCheck,
  Activity,
  BarChart3,
  Copy,
  Check,
  ArrowRight,
  Box,
} from 'lucide-react';
import HeroCanvas3D from './HeroCanvas3D';
import TiltCard3D from './TiltCard3D';

const STACK_PILLS = [
  { label: 'YOLOv8', icon: Eye, color: 'text-orange-400' },
  { label: 'OpenCV', icon: Cpu, color: 'text-sky-400' },
  { label: 'FastAPI', icon: Zap, color: 'text-emerald-400' },
  { label: 'Firebase', icon: Database, color: 'text-amber-400' },
  { label: 'Three.js', icon: Box, color: 'text-indigo-400' },
];

const HERO_STATS = [
  { value: 'YOLOv8', label: 'Vision Engine', icon: Eye },
  { value: '5', label: 'Vehicle Classes', icon: Car },
  { value: '0', label: 'New Sensors', icon: ShieldCheck },
  { value: '9', label: 'Pipeline Stages', icon: Layers },
  { value: '30s', label: 'Safe Fallback', icon: Activity },
  { value: 'CO₂', label: 'Emission Aware', icon: Leaf },
];

const COMMAND_STR = 'ass optimize --model yolov8n --emission-aware --3d';

export default function Hero({ darkMode }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(COMMAND_STR);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <section className="relative pt-14 sm:pt-20 pb-20 sm:pb-24 overflow-hidden">
      {/* Dual Ambient Radial Glows matching UI UX Pro Max reference */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-[12%] h-[420px] w-[520px] rounded-full blur-[120px] opacity-40 dark:opacity-55 animate-aurora-pulse"
        style={{ background: 'radial-gradient(circle, #2563eb 0%, rgba(37,99,235,0) 70%)' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-12 right-[10%] h-[380px] w-[480px] rounded-full blur-[120px] opacity-30 dark:opacity-45 animate-aurora-pulse"
        style={{
          background: 'radial-gradient(circle, #ea580c 0%, rgba(234,88,12,0) 70%)',
          animationDelay: '3s',
        }}
      />

      {/* Interactive 3D Perspective Traffic Lattice Backdrop */}
      <HeroCanvas3D darkMode={darkMode} />

      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 text-center">
        {/* Powered-by Pills Row */}
        <div className="flex flex-wrap items-center justify-center gap-2 mb-8">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mr-1">
            Powered by
          </span>
          {STACK_PILLS.map(({ label, icon: Icon, color }) => (
            <span
              key={label}
              className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 transition-transform duration-200 hover:-translate-y-0.5"
            >
              <Icon className={`w-3.5 h-3.5 ${color}`} />
              {label}
            </span>
          ))}
        </div>

        {/* Centered Display Headline */}
        <h1 className="font-display font-bold tracking-tight text-4xl sm:text-6xl lg:text-[4.5rem] leading-[1.06] mb-6">
          <span className="block text-uupm-gradient">Adaptive Signal System</span>
          <span className="block text-slate-900 dark:text-white mt-1.5">
            Traffic Intelligence
          </span>
        </h1>

        {/* Subheadline */}
        <p className="mx-auto max-w-2xl text-base sm:text-lg text-slate-600 dark:text-slate-300/90 leading-relaxed mb-8">
          Real-time computer vision, emission-pressure scoring, emergency preemption, and
          self-monitoring camera health — running directly on existing CCTV with an interactive 3D
          digital twin.
        </p>

        {/* Monospace Command / Status Pill */}
        <div className="flex justify-center mb-8">
          <button
            type="button"
            onClick={handleCopy}
            className="group glass-panel inline-flex items-center gap-3 rounded-xl px-4 py-2.5 font-mono text-xs sm:text-sm text-slate-700 dark:text-slate-200 hover:border-blue-500/40 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            title="Click to copy command"
          >
            <span className="text-orange-500 dark:text-orange-400 font-bold">$</span>
            <span className="tracking-tight">{COMMAND_STR}</span>
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-400 ml-1" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-400 ml-1 transition-colors" />
            )}
          </button>
        </div>

        {/* Dual Action CTAs */}
        <div className="flex flex-wrap items-center justify-center gap-4 mb-16">
          <a href="#demo" className="btn-uupm-primary px-7 py-3.5 text-sm sm:text-base">
            Run 3D Simulation
            <ArrowRight className="w-4 h-4" />
          </a>
          <a href="#methodology" className="btn-uupm-secondary px-7 py-3.5 text-sm sm:text-base">
            <BarChart3 className="w-4 h-4 text-blue-500 dark:text-blue-400" />
            Explore Pipeline
          </a>
        </div>

        {/* 6-Card Frosted Glass Stat Strip with Interactive 3D Tilt */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5 perspective-1000">
          {HERO_STATS.map(({ value, label, icon: Icon }) => (
            <TiltCard3D
              key={label}
              maxTilt={10}
              scale={1.04}
              className="glass-panel rounded-2xl p-5 flex flex-col items-center justify-center text-center group transition-colors hover:border-blue-500/35"
            >
              <div className="depth-z-md mb-2.5 flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500/10 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 group-hover:scale-110 transition-transform">
                <Icon className="w-4 h-4" />
              </div>
              <div className="depth-z-sm font-display text-2xl font-bold text-uupm-blue-gradient mb-1">
                {value}
              </div>
              <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400 leading-tight">
                {label}
              </div>
            </TiltCard3D>
          ))}
        </div>
      </div>
    </section>
  );
}
