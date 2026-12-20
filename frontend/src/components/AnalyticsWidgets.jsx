import React from 'react';

/**
 * Semi-circular segmented arc gauge inspired by Nixtio dashboard card
 */
export function SegmentedGauge({
  value = 62,
  max = 100,
  label = 'LOAD INDEX',
  sublabel = 'Target < 45',
  unit = '',
  segments = 10,
}) {
  const ratio = Math.max(0, Math.min(1, value / max));
  const filledCount = Math.round(ratio * segments);
  const cx = 120;
  const cy = 112;
  const r = 82;
  const startAngle = Math.PI * 1.04;
  const endAngle = Math.PI * 1.96;
  const totalSpan = endAngle - startAngle;
  const gap = 0.055;
  const segSpan = (totalSpan - gap * (segments - 1)) / segments;

  const getSegmentColor = (idx, active) => {
    if (!active) return 'rgba(148, 163, 184, 0.22)';
    const t = idx / (segments - 1);
    if (t < 0.4) return '#34d399';
    if (t < 0.72) return '#fb923c';
    return '#f97316';
  };

  return (
    <div className="flex flex-col items-center justify-center">
      <svg viewBox="0 0 240 132" className="w-full max-w-[230px] overflow-visible">
        {Array.from({ length: segments }).map((_, i) => {
          const a0 = startAngle + i * (segSpan + gap);
          const a1 = a0 + segSpan;
          const x0 = cx + r * Math.cos(a0);
          const y0 = cy + r * Math.sin(a0);
          const x1 = cx + r * Math.cos(a1);
          const y1 = cy + r * Math.sin(a1);
          const active = i < filledCount;
          return (
            <path
              key={i}
              d={`M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`}
              fill="none"
              stroke={getSegmentColor(i, active)}
              strokeWidth="22"
              strokeLinecap="butt"
              className="transition-all duration-300"
              style={
                active
                  ? { filter: 'drop-shadow(0 0 6px rgba(251, 146, 60, 0.28))' }
                  : undefined
              }
            />
          );
        })}

        <text
          x={cx}
          y={cy - 30}
          textAnchor="middle"
          className="fill-slate-400 font-mono text-[9px] font-semibold tracking-[0.18em] uppercase"
        >
          {label}
        </text>
        <text
          x={cx}
          y={cy - 4}
          textAnchor="middle"
          className="fill-slate-900 dark:fill-white font-display text-[26px] font-bold"
        >
          {value}
          {unit}
        </text>
        <text
          x={cx}
          y={cy + 14}
          textAnchor="middle"
          className="fill-orange-500 dark:fill-orange-400 font-mono text-[10px]"
        >
          {sublabel}
        </text>
      </svg>
    </div>
  );
}

/**
 * Circular donut metric ring inspired by Puzzlebot / Ramotion dashboard
 */
export function DonutRing({
  percent = 84,
  title = '84% flow efficiency',
  subtitle = 'vs static timer baseline',
  color = '#60a5fa',
  size = 56,
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  const stroke = 6;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="flex items-center gap-3.5">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="rgba(148, 163, 184, 0.2)"
            strokeWidth={stroke}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="transition-all duration-500"
            style={{ filter: `drop-shadow(0 0 6px ${color}66)` }}
          />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center font-mono text-[11px] font-bold text-slate-900 dark:text-white">
          {Math.round(clamped)}%
        </span>
      </div>
      <div className="min-w-0">
        <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white leading-tight truncate">
          {title}
        </p>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5 truncate">
          {subtitle}
        </p>
      </div>
    </div>
  );
}

/**
 * Dual-series live bar + emerald trendline chart inspired by Puzzlebot analytics
 */
export function ThroughputChart({ history = [] }) {
  const data = history.length
    ? history
    : [
        { t: '0s', adaptive: 42, baseline: 28 },
        { t: '5s', adaptive: 55, baseline: 30 },
        { t: '10s', adaptive: 48, baseline: 27 },
        { t: '15s', adaptive: 66, baseline: 31 },
        { t: '20s', adaptive: 58, baseline: 29 },
        { t: '25s', adaptive: 72, baseline: 32 },
        { t: '30s', adaptive: 64, baseline: 30 },
        { t: '35s', adaptive: 78, baseline: 33 },
      ];

  const width = 460;
  const height = 155;
  const padX = 24;
  const padY = 18;
  const maxVal = Math.max(85, ...data.map((d) => Math.max(d.adaptive, d.baseline)));
  const slotW = (width - padX * 2) / data.length;
  const barW = Math.min(20, slotW * 0.42);

  const linePoints = data
    .map((d, i) => {
      const x = padX + i * slotW + slotW / 2;
      const y = height - padY - (d.adaptive / maxVal) * (height - padY * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-[165px]">
      {[0.25, 0.5, 0.75, 1].map((lvl) => {
        const y = height - padY - lvl * (height - padY * 2);
        return (
          <line
            key={lvl}
            x1={padX}
            y1={y}
            x2={width - padX}
            y2={y}
            stroke="rgba(148,163,184,0.14)"
            strokeDasharray="3 4"
          />
        );
      })}

      {data.map((d, i) => {
        const cx = padX + i * slotW + slotW / 2;
        const hAdapt = (d.adaptive / maxVal) * (height - padY * 2);
        const hBase = (d.baseline / maxVal) * (height - padY * 2);
        return (
          <g key={`${d.t}-${i}`}>
            <rect
              x={cx - barW - 1}
              y={height - padY - hAdapt}
              width={barW}
              height={Math.max(4, hAdapt)}
              rx="4"
              fill={i === data.length - 1 ? '#fbbf24' : '#eab308'}
              fillOpacity={i === data.length - 1 ? 0.95 : 0.72}
              className="transition-all duration-300"
            />
            <rect
              x={cx + 1}
              y={height - padY - hBase}
              width={barW}
              height={Math.max(4, hBase)}
              rx="4"
              fill="#6366f1"
              fillOpacity="0.65"
              className="transition-all duration-300"
            />
            <text
              x={cx}
              y={height - 4}
              textAnchor="middle"
              className="fill-slate-400 font-mono text-[9px]"
            >
              {d.t}
            </text>
          </g>
        );
      })}

      <polyline
        fill="none"
        stroke="#34d399"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={linePoints}
        style={{ filter: 'drop-shadow(0 0 6px rgba(52, 211, 153, 0.5))' }}
      />

      {data.map((d, i) => {
        const x = padX + i * slotW + slotW / 2;
        const y = height - padY - (d.adaptive / maxVal) * (height - padY * 2);
        return (
          <circle
            key={`pt-${i}`}
            cx={x}
            cy={y}
            r="3"
            fill="#0b0f1c"
            stroke="#34d399"
            strokeWidth="2"
          />
        );
      })}
    </svg>
  );
}

/**
 * Glowing emerald vertical bar chart with trend line (Puzzlebot ARR card style)
 */
export function EmissionsBarChart({ values = [] }) {
  const pts = values.length ? values : [18, 22, 20, 29, 32, 37, 34, 42, 46];
  const width = 340;
  const height = 108;
  const padX = 14;
  const padY = 14;
  const maxV = Math.max(50, ...pts);
  const slot = (width - padX * 2) / pts.length;
  const bw = Math.min(12, slot * 0.48);

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-[112px]">
      <defs>
        <linearGradient id="mintBar" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#6ee7b7" />
          <stop offset="100%" stopColor="#10b981" stopOpacity="0.65" />
        </linearGradient>
      </defs>
      {pts.map((v, i) => {
        const x = padX + i * slot + (slot - bw) / 2;
        const h = (v / maxV) * (height - padY * 2);
        return (
          <rect
            key={i}
            x={x}
            y={height - padY - h}
            width={bw}
            height={Math.max(5, h)}
            rx="4"
            fill="url(#mintBar)"
            style={{ filter: 'drop-shadow(0 0 6px rgba(52,211,153,0.32))' }}
            className="transition-all duration-300"
          />
        );
      })}
      <line
        x1={padX}
        y1={height - padY - (pts[0] / maxV) * (height - padY * 2)}
        x2={width - padX}
        y2={height - padY - (pts[pts.length - 1] / maxV) * (height - padY * 2)}
        stroke="rgba(148,163,184,0.45)"
        strokeDasharray="3 4"
        strokeWidth="1.2"
      />
    </svg>
  );
}
