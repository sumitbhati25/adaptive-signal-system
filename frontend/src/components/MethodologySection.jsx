import React, { useState } from 'react';
import { METHODOLOGY_STEPS } from '../data/projectData';

export default function MethodologySection() {
  const [activeIndex, setActiveIndex] = useState(3);
  const current = METHODOLOGY_STEPS[activeIndex];

  return (
    <section id="methodology" className="max-w-7xl mx-auto px-6 py-24 border-b border-slate-800/80">
      <p className="font-mono text-xs tracking-widest text-emerald-400 uppercase mb-3">
        03 · METHODOLOGY
      </p>
      <h2 className="text-3xl sm:text-4xl font-bold text-white mb-12">
        From camera frame to green light
      </h2>

      <div className="grid lg:grid-cols-12 gap-8 items-start mb-12">
        <div className="lg:col-span-7 space-y-2.5">
          {METHODOLOGY_STEPS.map((step, idx) => {
            const isSelected = idx === activeIndex;
            return (
              <button
                key={step.id}
                onClick={() => setActiveIndex(idx)}
                className={`w-full text-left px-5 py-3.5 rounded-xl border transition-all flex items-center justify-between ${
                  isSelected
                    ? 'bg-[#101929] border-emerald-500 text-white shadow-[0_0_20px_rgba(16,185,129,0.12)]'
                    : 'bg-[#0d131f]/80 border-slate-800/90 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-4">
                  <span className="font-mono text-xs text-slate-500">{step.id}</span>
                  <span className="font-semibold text-sm sm:text-base">{step.title}</span>
                </div>
                {step.isNovel && (
                  <span className="font-mono text-[10px] tracking-wider uppercase px-2.5 py-0.5 rounded-full bg-purple-500/15 text-purple-300 border border-purple-500/30">
                    NOVEL
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="lg:col-span-5 bg-[#0d131f] border border-slate-800 rounded-2xl p-8">
          <p className="font-mono text-xs tracking-wider text-emerald-400 uppercase mb-3">
            STEP {activeIndex + 1} OF {METHODOLOGY_STEPS.length} · {current.tag}
          </p>
          <h3 className="text-2xl font-bold text-white mb-4">{current.title}</h3>
          <p className="text-slate-300 leading-relaxed mb-8">{current.description}</p>

          <div className="flex items-center gap-3 mb-8">
            <button
              onClick={() => setActiveIndex((prev) => Math.max(0, prev - 1))}
              disabled={activeIndex === 0}
              className="px-4 py-2 rounded-lg border border-slate-700 text-sm text-slate-300 hover:bg-slate-800 disabled:opacity-40"
            >
              ← Prev
            </button>
            <button
              onClick={() =>
                setActiveIndex((prev) => Math.min(METHODOLOGY_STEPS.length - 1, prev + 1))
              }
              disabled={activeIndex === METHODOLOGY_STEPS.length - 1}
              className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm disabled:opacity-40"
            >
              Next →
            </button>
          </div>

          <div className="pt-5 border-t border-slate-800/80 font-mono text-xs text-slate-400">
            Capture → Detect → Analyze → Optimize → Control → Dashboard & Store
          </div>
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-5">
        <div className="bg-[#0d131f] border border-slate-800 rounded-xl p-6">
          <p className="text-xs text-slate-400 mb-2">Density score</p>
          <p className="font-mono text-lg text-emerald-400 font-semibold mb-2">
            D = Σ count × weight
          </p>
          <p className="text-xs text-slate-500">car 1 · bike 0.7 · bus 2 · truck 2</p>
        </div>

        <div className="bg-[#0d131f] border border-slate-800 rounded-xl p-6">
          <p className="text-xs text-slate-400 mb-2">Emission pressure</p>
          <p className="font-mono text-lg text-emerald-400 font-semibold mb-2">
            E = Σ count × emission × wait
          </p>
          <p className="text-xs text-slate-500">heavier queues score higher</p>
        </div>

        <div className="bg-[#0d131f] border border-slate-800 rounded-xl p-6">
          <p className="text-xs text-slate-400 mb-2">Green time</p>
          <p className="font-mono text-lg text-emerald-400 font-semibold mb-2">
            G = clamp(share(D,E) × cycle, min, max)
          </p>
          <p className="text-xs text-slate-500">+ yellow, clearance & fairness</p>
        </div>
      </div>
    </section>
  );
}
