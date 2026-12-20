import React, { useState } from 'react';
import { Sun, Moon, Menu, X, Signal, ArrowUpRight } from 'lucide-react';

const NAV_LINKS = [
  { label: 'Live Twin', href: '#demo' },
  { label: 'Analytics', href: '#analytics' },
  { label: 'Corridors', href: '#corridors' },
];

export default function Navbar({ darkMode, onToggleTheme }) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 px-4 sm:px-6 pt-3 pb-2 pointer-events-none">
      <div className="max-w-7xl mx-auto pointer-events-auto">
        <div className="relative bento-card rounded-full px-3 sm:px-5 h-16 flex items-center justify-between gap-4">
          {/* Left Pill Nav (Nixtio NavSav style) */}
          <nav className="hidden md:flex items-center gap-1.5">
            {NAV_LINKS.map((link) => (
              <a
                key={link.label}
                href={link.href}
                className="px-3.5 py-1.5 rounded-full text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-900/[0.04] dark:bg-white/[0.05] hover:bg-slate-900/[0.09] dark:hover:bg-white/[0.11] border border-transparent hover:border-slate-900/10 dark:hover:border-white/10 transition-colors whitespace-nowrap"
              >
                {link.label}
              </a>
            ))}
          </nav>

          {/* Centered Brand Crest (NavSav notched aesthetic) */}
          <a
            href="#"
            className="md:absolute md:left-1/2 md:-translate-x-1/2 flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-white dark:bg-[#0d101c] border border-slate-900/10 dark:border-white/10 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-teal-500 text-slate-950">
              <Signal className="w-3.5 h-3.5 stroke-[2.5]" />
            </span>
            <span className="font-display font-bold text-sm sm:text-base tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
              SignalOS
            </span>
          </a>

          {/* Right Controls */}
          <div className="flex items-center gap-2">
            <span className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 font-mono text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              INDIA · LIVE
            </span>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-900/[0.04] dark:bg-white/[0.06] text-amber-500 dark:text-amber-300 hover:bg-slate-900/[0.09] dark:hover:bg-white/[0.12] transition-colors cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4 text-slate-700" />}
            </button>

            <a
              href="#demo"
              className="hidden sm:inline-flex btn-mint px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap"
            >
              Open Console
              <ArrowUpRight className="w-3.5 h-3.5" />
            </a>

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label="Toggle menu"
              className="md:hidden flex h-9 w-9 items-center justify-center rounded-full bg-slate-900/[0.05] dark:bg-white/[0.08] text-slate-800 dark:text-slate-100 cursor-pointer"
            >
              {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div className="md:hidden mt-2 bento-card rounded-3xl p-3 flex flex-col gap-1">
            {NAV_LINKS.map((link) => (
              <a
                key={link.label}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className="px-4 py-2.5 rounded-xl text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-900/5 dark:hover:bg-white/[0.07]"
              >
                {link.label}
              </a>
            ))}
            <a
              href="#demo"
              onClick={() => setMobileOpen(false)}
              className="mt-1 btn-mint py-2.5 rounded-xl text-sm"
            >
              Open Console
            </a>
          </div>
        )}
      </div>
    </header>
  );
}
