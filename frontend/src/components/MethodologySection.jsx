import React, { useState } from 'react';
import {
  Camera,
  ShieldAlert,
  Sliders,
  Eye,
  BarChart3,
  Leaf,
  Cpu,
  TrafficCone,
  Database,
  ArrowLeft,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { METHODOLOGY_STEPS } from '../data/projectData';
import TiltCard3D from './TiltCard3D';

const STEP_ICONS = [
  Camera,
  ShieldAlert,
  Sliders,
  Eye,
  BarChart3,
  Leaf,
  Cpu,
  TrafficCone,
  Database,
];

export default function MethodologySection() {
  const [activeIndex, setActiveIndex] = useState(3);
  const current = METHODOLOGY_STEPS[activeIndex];
  const ActiveIcon = STEP_ICONS[activeIndex] || Cpu;

  return (
    <section id="methodology" className="max-w-7xl mx-auto px-4 sm:px-6 py-24">
      <div className="max-w-3xl mb-12">
        <p className="font-mono text-xs font-semibold tracking-[0.2em] text-blue-600 dark:text-blue-400 uppercase mb-3">
          03 · Methodology Pipeline
        </p>
        <h2 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white tracking-tight mb-3">
          From camera frame to <span className="text-uupm-gradient">green light</span>
        </h2>
        <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
          Nine deterministic stages turn raw CCTV pixels into emission-aware, fault-tolerant signal
          actuation in real time.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-8 items-start mb-12">
        {/* Step Selector List */}
        <div className="lg:col-span-7 space-y-2.5">
          {METHODOLOGY_STEPS.map((step, idx) => {
            const isSelected = idx === activeIndex;
            const StepIcon = STEP_ICONS[idx] || Cpu;
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                className={`w-full text-left px-4 sm:px-5 py-3.5 rounded-2xl border transition-all duration-200 flex items-center justify-between gap-3 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${
                  isSelected
                    ? 'glass-panel-strong border-blue-500/70 dark:border-blue-400/70 text-slate-900 dark:text-white shadow-glow-blue/25 translate-x-1'
                    : 'glass-panel hover:border-blue-500/35 text-slate-700 dark:text-slate-300'
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors ${
                      isSelected
                        ? 'bg-blue-500 text-white shadow-glow-blue/40'
                        : 'bg-slate-900/5 dark:bg-white/[0.06] text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <StepIcon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 block">
                      STEP {step.id}
                    </span>
                    <span className="font-display font-semibold text-sm sm:text-base truncate block">
                      {step.title}
                    </span>
                  </div>
                </div>
                {step.isNovel && (
                  <span className="shrink-0 inline-flex items-center gap-1 font-mono text-[10px] tracking-wider uppercase px-2.5 py-1 rounded-full bg-orange-500/15 text-orange-600 dark:text-orange-300 border border-orange-500/30">
                    <Sparkles className="w-2.5 h-2.5" />
                    Novel
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* 3D Interactive Step Detail Inspector */}
        <div className="lg:col-span-5 lg:sticky lg:top-28 perspective-1000">
          <TiltCard3D
            maxTilt={6}
            scale={1.01}
            className="glass-panel-strong rounded-3xl p-7 sm:p-8 border border-blue-500/20"
          >
            <div className="depth-z-md flex items-center justify-between mb-6">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-500 text-white shadow-glow-blue/50">
                <ActiveIcon className="w-6 h-6" />
              </div>
              <span className="font-mono text-[11px] font-semibold tracking-wider text-blue-600 dark:text-blue-400 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/25">
                {activeIndex + 1} / {METHODOLOGY_STEPS.length} · {current.tag}
              </span>
            </div>

            <h3 className="depth-z-sm font-display text-2xl font-bold text-slate-900 dark:text-white mb-3">
              {current.title}
            </h3>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed mb-8">
              {current.description}
            </p>

            {/* Progress Bar */}
            <div className="mb-6">
              <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-blue-500 via-indigo-400 to-orange-400 transition-all duration-300"
                  style={{ width: `${((activeIndex + 1) / METHODOLOGY_STEPS.length) * 100}%` }}
                />
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setActiveIndex((prev) => Math.max(0, prev - 1))}
                disabled={activeIndex === 0}
                className="btn-uupm-secondary px-4 py-2 text-sm disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <ArrowLeft className="w-4 h-4" />
                Prev
              </button>
              <button
                type="button"
                onClick={() =>
                  setActiveIndex((prev) => Math.min(METHODOLOGY_STEPS.length - 1, prev + 1))
                }
                disabled={activeIndex === METHODOLOGY_STEPS.length - 1}
                className="btn-uupm-primary px-5 py-2 text-sm disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Next
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </TiltCard3D>
        </div>
      </div>

      {/* 3D Formula Cards */}
      <div className="grid md:grid-cols-3 gap-5 perspective-1000">
        {[
          {
            label: 'Density Score',
            formula: 'D = Σ (count × weight)',
            note: 'car 1.0 · bike 0.7 · bus 2.0 · truck 2.0',
            accent: 'text-blue-600 dark:text-blue-400',
          },
          {
            label: 'Emission Pressure',
            formula: 'E = Σ (count × emission × wait)',
            note: 'prioritizes idling heavy polluters',
            accent: 'text-orange-600 dark:text-orange-400',
          },
          {
            label: 'Adaptive Green Time',
            formula: 'G = clamp(share(D, E) × C, min, max)',
            note: 'bounded with yellow clearance & fairness',
            accent: 'text-emerald-600 dark:text-emerald-400',
          },
        ].map((item) => (
          <TiltCard3D
            key={item.label}
            maxTilt={7}
            className="glass-panel rounded-2xl p-6"
          >
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
              {item.label}
            </p>
            <p className={`depth-z-sm font-mono text-base sm:text-lg font-bold ${item.accent} mb-2`}>
              {item.formula}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">{item.note}</p>
          </TiltCard3D>
        ))}
      </div>
    </section>
  );
}
