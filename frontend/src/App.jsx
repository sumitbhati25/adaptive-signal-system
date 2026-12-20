import React, { useState, useEffect } from 'react';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import LiveDemoSection from './components/LiveDemoSection';
import { INDIAN_JUNCTIONS } from './data/junctionsData';

export default function App() {
  const [darkMode, setDarkMode] = useState(() => {
    if (typeof window === 'undefined') return true;
    const saved = window.localStorage.getItem('ass-theme');
    return saved ? saved === 'dark' : true;
  });
  const [selectedJunctionId, setSelectedJunctionId] = useState(INDIAN_JUNCTIONS[0].id);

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
      <Hero
        darkMode={darkMode}
        junctions={INDIAN_JUNCTIONS}
        selectedJunctionId={selectedJunctionId}
        onSelectJunction={setSelectedJunctionId}
      />
      <LiveDemoSection
        selectedJunctionId={selectedJunctionId}
        onSelectJunction={setSelectedJunctionId}
      />

      <footer className="border-t border-slate-900/10 dark:border-white/[0.08] py-7 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400 font-mono">
          <span>SignalOS · Adaptive Traffic Intelligence</span>
          <span>Live 3D Junction Operations · India</span>
        </div>
      </footer>
    </div>
  );
}
