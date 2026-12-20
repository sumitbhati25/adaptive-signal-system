import React, { useState } from 'react';
import { Sun, Moon, Menu, X, TrafficCone } from 'lucide-react';

const NAV_LINKS = [
  { label: 'Motivation', href: '#problem' },
  { label: 'Objectives', href: '#objectives' },
  { label: 'Pipeline', href: '#methodology' },
  { label: '3D Demo', href: '#demo' },
  { label: 'Compare', href: '#comparison' },
  { label: 'Tech', href: '#tech' },
];

export default function Navbar({ darkMode, onToggleTheme }) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 px-4 sm:px-6 pt-4 pb-2 pointer-events-none">
      <div className="max-w-6xl mx-auto pointer-events-auto">
        <div className="glass-panel-strong rounded-2xl px-4 sm:px-5 h-16 flex items-center justify-between gap-4">
          {/* Brand */}
          <a
            href="#"
            className="flex items-center gap-3 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 rounded-xl"
          >
            <span className="relative flex h-9 w-9 items-center justify-center rounded-full p-[1.5px] bg-gradient-to-br from-blue-500 via-indigo-400 to-orange-400 shadow-glow-blue/40">
              <span className="flex h-full w-full items-center justify-center rounded-full bg-white dark:bg-[#0b1020]">
                <TrafficCone className="w-4 h-4 text-blue-500 dark:text-blue-400 group-hover:scale-110 transition-transform" />
              </span>
            </span>
            <span className="font-display font-bold text-base sm:text-lg tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
              Adaptive Signal
            </span>
          </a>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-1 lg:gap-2">
            {NAV_LINKS.map((link) => (
              <a
                key={link.label}
                href={link.href}
                className="px-3 py-1.5 rounded-lg text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap"
              >
                {link.label}
              </a>
            ))}
          </nav>

          {/* Right Actions */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className="flex h-9 w-9 items-center justify-center rounded-xl text-amber-500 dark:text-amber-400 hover:bg-slate-900/5 dark:hover:bg-white/[0.08] border border-transparent hover:border-slate-900/10 dark:hover:border-white/10 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4 text-indigo-600" />}
            </button>

            <a
              href="#demo"
              className="hidden sm:inline-flex btn-uupm-primary px-4 py-2 text-sm whitespace-nowrap"
            >
              Launch Demo
            </a>

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              className="md:hidden flex h-9 w-9 items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-900/5 dark:hover:bg-white/[0.08] cursor-pointer"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="md:hidden mt-2 glass-panel-strong rounded-2xl p-3 flex flex-col gap-1">
            {NAV_LINKS.map((link) => (
              <a
                key={link.label}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className="px-3.5 py-2.5 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-900/5 dark:hover:bg-white/[0.07] transition-colors"
              >
                {link.label}
              </a>
            ))}
            <a
              href="#demo"
              onClick={() => setMobileOpen(false)}
              className="mt-1 btn-uupm-primary py-2.5 text-sm"
            >
              Launch Demo
            </a>
          </div>
        )}
      </div>
    </header>
  );
}
