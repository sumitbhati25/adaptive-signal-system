import React from 'react';

export default function Hero() {
  const stats = [
    { value: 'YOLOv8', color: 'text-emerald-400', desc: 'real-time vehicle detection' },
    { value: '5 classes', color: 'text-purple-400', desc: 'car · bike · bus · truck · emergency' },
    { value: '0 new', color: 'text-emerald-400', desc: 'roadside hardware needed' },
    { value: '2 novel', color: 'text-emerald-400', desc: 'modules: emission + camera health' },
  ];

  return (
    <section className="max-w-7xl mx-auto px-6 pt-20 pb-24 border-b border-slate-800/80">
      <div className="grid lg:grid-cols-12 gap-12 items-center">
        <div className="lg:col-span-7">
          <p className="font-mono text-xs tracking-widest text-emerald-400 uppercase mb-6">
            B.TECH CSE · G.L. BAJAJ INSTITUTE · 2026-27
          </p>

          <h1 className="text-5xl sm:text-6xl font-bold tracking-tight leading-[1.1] text-white mb-6">
            Traffic lights that{' '}
            <span className="text-emerald-400">see</span>,{' '}
            <span className="text-purple-400">care about air</span>,{' '}
            and <span className="text-amber-400">check themselves</span>.
          </h1>

          <p className="text-slate-400 text-lg leading-relaxed max-w-2xl mb-9">
            The Adaptive Signal System replaces fixed timers with YOLO-powered, density- and
            emission-aware signal control — with emergency priority and a self-monitoring
            camera layer, running on existing CCTV.
          </p>

          <div className="flex flex-wrap gap-4">
            <a
              href="#demo"
              className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold px-6 py-3.5 rounded-lg transition-colors"
            >
              Run live simulation
            </a>
            <a
              href="#methodology"
              className="bg-[#0f1623] hover:bg-slate-800 text-white border border-slate-700/80 font-medium px-6 py-3.5 rounded-lg transition-colors"
            >
              See the pipeline
            </a>
          </div>
        </div>

        <div className="lg:col-span-5 grid grid-cols-2 gap-4">
          {stats.map((item) => (
            <div
              key={item.value}
              className="bg-[#0d131f]/90 border border-slate-800 rounded-xl p-6 flex flex-col justify-between"
            >
              <div className={`font-mono text-2xl sm:text-3xl font-bold ${item.color} mb-3`}>
                {item.value}
              </div>
              <p className="text-slate-400 text-sm leading-snug">{item.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
