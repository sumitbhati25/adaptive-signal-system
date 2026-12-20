/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Space Grotesk"', '"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        obsidian: {
          950: '#060911',
          900: '#0a0f1c',
          850: '#0f1629',
          800: '#161f35',
        },
        brand: {
          blue: '#4f7cff',
          indigo: '#7c8cf8',
          amber: '#f97316',
        },
      },
      boxShadow: {
        'glow-blue': '0 12px 36px -10px rgba(79, 124, 255, 0.55)',
        'glow-amber': '0 12px 36px -10px rgba(249, 115, 22, 0.45)',
        'glow-emerald': '0 10px 30px -10px rgba(16, 185, 129, 0.45)',
        'glass-dark': '0 18px 48px -18px rgba(0, 0, 0, 0.72), inset 0 1px 0 0 rgba(255, 255, 255, 0.08)',
        'glass-light': '0 16px 40px -20px rgba(15, 23, 42, 0.16), inset 0 1px 0 0 rgba(255, 255, 255, 0.85)',
      },
      keyframes: {
        floatSlow: {
          '0%, 100%': { transform: 'translate3d(0, 0, 0)' },
          '50%': { transform: 'translate3d(0, -10px, 0)' },
        },
        auroraPulse: {
          '0%, 100%': { opacity: '0.78', transform: 'scale(1) translate3d(0, 0, 0)' },
          '50%': { opacity: '1', transform: 'scale(1.06) translate3d(18px, -12px, 0)' },
        },
      },
      animation: {
        'float-slow': 'floatSlow 7s ease-in-out infinite',
        'aurora-pulse': 'auroraPulse 14s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
