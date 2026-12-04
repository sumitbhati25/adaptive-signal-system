import React, { useState } from 'react';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import MethodologySection from './components/MethodologySection';
import LiveDemoSection from './components/LiveDemoSection';
import {
  LITERATURE_COMPARISON,
  IMPACT_TABS,
  TECH_STACK,
  TEAM_MEMBERS,
} from './data/projectData';

export default function App() {
  const [openPaper, setOpenPaper] = useState(0);
  const [impactTab, setImpactTab] = useState('Social');

  return (
    <div className="min-h-screen bg-[#080c14] bg-grid-pattern text-slate-100">
      <Navbar />
      <Hero />

      <section id="problem" className="max-w-7xl mx-auto px-6 py-24 border-b border-slate-800/80">
        <p className="font-mono text-xs tracking-widest text-emerald-400 uppercase mb-3">
          01 · MOTIVATION
        </p>
        <h2 className="text-3xl sm:text-4xl font-bold text-white mb-4">
          Fixed timers don’t see the road
        </h2>
        <p className="text-slate-400 max-w-3xl leading-relaxed mb-12">
          You sit at a red light on an empty road while the opposite side is packed. Green time gets
          wasted, queues grow, fuel burns, emissions rise and ambulances get delayed.
        </p>

        <div className="grid md:grid-cols-3 gap-6">
          <div className="bg-[#0d131f] border border-slate-800 border-l-4 border-l-red-500 rounded-xl p-6">
            <h3 className="font-bold text-white text-lg mb-2">Wasted green time</h3>
            <p className="text-slate-400 text-sm leading-relaxed">
              Static timers run on schedule regardless of the actual traffic imbalance between directions.
            </p>
          </div>
          <div className="bg-[#0d131f] border border-slate-800 border-l-4 border-l-amber-400 rounded-xl p-6">
            <h3 className="font-bold text-white text-lg mb-2">Silent camera failure</h3>
            <p className="text-slate-400 text-sm leading-relaxed">
              Fog, glare, a covered lens or a frozen frame quietly corrupt detection — and most systems keep deciding on bad data.
            </p>
          </div>
          <div className="bg-[#0d131f] border border-slate-800 border-l-4 border-l-purple-400 rounded-xl p-6">
            <h3 className="font-bold text-white text-lg mb-2">All vehicles treated equal</h3>
            <p className="text-slate-400 text-sm leading-relaxed">
              A queue of idling trucks and buses pollutes far more per minute than the same length of cars or bikes.
            </p>
          </div>
        </div>
      </section>

      <section id="objectives" className="max-w-7xl mx-auto px-6 py-24 border-b border-slate-800/80">
        <p className="font-mono text-xs tracking-widest text-emerald-400 uppercase mb-3">
          02 · OBJECTIVES
        </p>
        <h2 className="text-3xl sm:text-4xl font-bold text-white mb-12">
          What the system sets out to do
        </h2>

        <div className="grid md:grid-cols-2 gap-6">
          <div className="bg-[#0d131f] border border-slate-800 rounded-2xl p-8">
            <h3 className="text-xl font-bold text-white mb-5">
              Real-time detection & dynamic signal optimization
            </h3>
            <ul className="space-y-3 text-sm text-slate-400 leading-relaxed">
              <li>▸ Process live CCTV with YOLO; count cars, motorcycles, buses, trucks and emergency vehicles.</li>
              <li>▸ Convert detections into a per-direction density score (weights, queue length, congestion).</li>
              <li>▸ Allocate green / yellow / red within min-max green, yellow interval and fairness bounds.</li>
              <li>▸ Detect ambulances, fire trucks and police vehicles and grant safe priority passage.</li>
            </ul>
          </div>

          <div className="bg-[#0d131f] border border-slate-800 rounded-2xl p-8">
            <h3 className="text-xl font-bold text-white mb-5">
              Reliable, emission-aware platform
            </h3>
            <ul className="space-y-3 text-sm text-slate-400 leading-relaxed">
              <li>▸ Monitor feed health: poor visibility, frozen frames, glare, fog, malfunction.</li>
              <li>▸ Auto-switch to fallback timing with operator alerts when the feed is unreliable.</li>
              <li>▸ Emission-pressure scoring that weighs heavy, high-emission vehicles in optimization.</li>
              <li>▸ One integrated platform with a real-time dashboard for traffic authorities.</li>
            </ul>
          </div>
        </div>
      </section>

      <MethodologySection />
      <LiveDemoSection />

      <section id="comparison" className="max-w-7xl mx-auto px-6 py-24 border-b border-slate-800/80">
        <h2 className="text-3xl sm:text-4xl font-bold text-white mb-10">How ASS compares</h2>

        <div className="space-y-3 mb-12">
          {LITERATURE_COMPARISON.map((item, idx) => (
            <div key={item.title} className="bg-[#0d131f] border border-slate-800 rounded-xl overflow-hidden">
              <button
                onClick={() => setOpenPaper(openPaper === idx ? -1 : idx)}
                className="w-full px-6 py-4 flex items-center justify-between text-left"
              >
                <div className="flex items-center gap-4">
                  <span className="font-mono text-xs text-slate-500">{item.year}</span>
                  <span className="font-semibold text-white">{item.title}</span>
                </div>
                <span className="text-slate-400 font-mono">{openPaper === idx ? '−' : '+'}</span>
              </button>
              {openPaper === idx && (
                <div className="px-6 pb-6 pt-2 grid md:grid-cols-2 gap-6 border-t border-slate-800/70 text-sm">
                  <div>
                    <p className="font-mono text-xs text-emerald-400 uppercase mb-1">HOW IT WORKS</p>
                    <p className="text-slate-300">{item.howItWorks}</p>
                  </div>
                  <div>
                    <p className="font-mono text-xs text-red-400 uppercase mb-1">LIMITATIONS</p>
                    <p className="text-slate-400">{item.limitations}</p>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="bg-[#0d131f] border border-slate-800 rounded-xl overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 text-slate-300">
              <tr>
                <th className="py-4 px-6">Capability</th>
                <th className="py-4 px-6">SCATS / SCOOT / Surtrac</th>
                <th className="py-4 px-6 text-emerald-400">ASS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 text-slate-300">
              <tr>
                <td className="py-4 px-6">Real-time YOLO detection</td>
                <td className="py-4 px-6 text-slate-500">Partial / sensor-based</td>
                <td className="py-4 px-6 text-emerald-400">✓</td>
              </tr>
              <tr>
                <td className="py-4 px-6">Emission-pressure scoring</td>
                <td className="py-4 px-6 text-slate-500">✕</td>
                <td className="py-4 px-6 text-emerald-400">✓</td>
              </tr>
              <tr>
                <td className="py-4 px-6">Camera health + fallback</td>
                <td className="py-4 px-6 text-slate-500">✕</td>
                <td className="py-4 px-6 text-emerald-400">✓</td>
              </tr>
              <tr>
                <td className="py-4 px-6">Software-only, existing CCTV</td>
                <td className="py-4 px-6 text-slate-500">✕</td>
                <td className="py-4 px-6 text-emerald-400">✓</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section id="impact" className="max-w-7xl mx-auto px-6 py-24 border-b border-slate-800/80">
        <p className="font-mono text-xs tracking-widest text-emerald-400 uppercase mb-3">
          06 · IMPACT
        </p>
        <h2 className="text-3xl sm:text-4xl font-bold text-white mb-10">Who benefits, and how</h2>

        <div className="bg-[#0d131f] border border-slate-800 rounded-2xl p-8">
          <div className="flex flex-wrap gap-3 mb-6">
            {Object.keys(IMPACT_TABS).map((tab) => (
              <button
                key={tab}
                onClick={() => setImpactTab(tab)}
                className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors ${
                  impactTab === tab
                    ? 'bg-emerald-500 text-slate-950 font-semibold'
                    : 'bg-slate-900 text-slate-300 border border-slate-800 hover:border-slate-700'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
          <p className="text-slate-200 text-lg leading-relaxed max-w-3xl">
            {IMPACT_TABS[impactTab]}
          </p>
        </div>
      </section>

      <section id="tech" className="max-w-7xl mx-auto px-6 py-24 border-b border-slate-800/80">
        <p className="font-mono text-xs tracking-widest text-emerald-400 uppercase mb-3">
          07 · TECHNOLOGY
        </p>
        <h2 className="text-3xl sm:text-4xl font-bold text-white mb-12">Stack & requirements</h2>

        <div className="grid md:grid-cols-3 gap-6">
          {TECH_STACK.map((item) => (
            <div key={item.category} className="bg-[#0d131f] border border-slate-800 rounded-xl p-6">
              <p className="font-mono text-xs text-emerald-400 uppercase mb-2">{item.category}</p>
              <h3 className="font-bold text-white text-lg mb-2">{item.title}</h3>
              <p className="text-slate-400 text-sm leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="team" className="max-w-7xl mx-auto px-6 py-24">
        <p className="font-mono text-xs tracking-widest text-emerald-400 uppercase mb-3">
          08 · TEAM
        </p>
        <h2 className="text-3xl sm:text-4xl font-bold text-white mb-12">The people behind ASS</h2>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-10">
          {TEAM_MEMBERS.map((member) => (
            <div key={member.roll} className="bg-[#0d131f] border border-slate-800 rounded-xl p-6">
              <div className="w-11 h-11 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 font-mono font-bold text-sm flex items-center justify-center mb-4">
                {member.initials}
              </div>
              <h3 className="font-bold text-white text-base">{member.name}</h3>
              <p className="font-mono text-xs text-slate-400 mt-1">{member.roll}</p>
            </div>
          ))}
        </div>

        <p className="text-xs text-slate-500 font-mono">
          Supervised by Ms. Aradhna Saini · Assistant Professor, Dept. of CSE · G.L. Bajaj Institute of Technology & Management
        </p>
      </section>
    </div>
  );
}
