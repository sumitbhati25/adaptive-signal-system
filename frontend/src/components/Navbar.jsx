import React from 'react';

export default function Navbar() {
  const navLinks = [
    { label: 'Problem', href: '#problem' },
    { label: 'Objectives', href: '#objectives' },
    { label: 'How it works', href: '#methodology' },
    { label: 'Live demo', href: '#demo' },
    { label: 'Comparison', href: '#comparison' },
    { label: 'Impact', href: '#impact' },
    { label: 'Tech', href: '#tech' },
    { label: 'Team', href: '#team' },
  ];

  return (
    <header className="sticky top-0 z-50 bg-[#080c14]/90 backdrop-blur-md border-b border-slate-800/80">
      <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
        <div className="flex items-center gap-8">
          <a href="#" className="flex items-center gap-2.5 font-bold text-white text-lg tracking-tight">
            <span className="flex flex-col gap-0.5 bg-slate-900 p-1 rounded border border-slate-700">
              <span className="w-1.5 h-1.5 rounded-full bg-red-500"></span>
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400"></span>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
            </span>
            ASS
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm text-slate-400">
            {navLinks.map((link) => (
              <a key={link.label} href={link.href} className="hover:text-white transition-colors">
                {link.label}
              </a>
            ))}
          </nav>
        </div>

        <a
          href="#demo"
          className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm px-4 py-2 rounded-lg transition-colors"
        >
          Try the demo
        </a>
      </div>
    </header>
  );
}
