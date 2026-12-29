import React from 'react';

interface SeriesPoint {
  label: string;
  value: number;
  subLabel?: string;
}

export const MiniEmptyState: React.FC<{ text: string }> = ({ text }) => (
  <div className="flex h-40 items-center justify-center rounded-xl border border-dashed border-gold-400/20 text-xs text-cream-300/55">
    {text}
  </div>
);

export const SimpleBarChart: React.FC<{
  data: SeriesPoint[];
  unit?: string;
  color?: string;
  emptyText?: string;
  height?: number;
}> = ({ data, unit = '', color = '#d4af37', emptyText = 'No data in selected range', height = 160 }) => {
  if (!data.length || data.every((d) => d.value === 0)) {
    return <MiniEmptyState text={emptyText} />;
  }
  const maxVal = Math.max(1, ...data.map((d) => d.value));

  return (
    <div className="w-full overflow-x-auto">
      <div className="flex min-w-[260px] items-end gap-1.5 pt-4" style={{ height }}>
        {data.map((d, i) => {
          const pct = Math.max(d.value > 0 ? 6 : 0, Math.round((d.value / maxVal) * 100));
          return (
            <div key={`${d.label}-${i}`} className="group flex h-full flex-1 flex-col items-center justify-end gap-1">
              <span className="text-[10px] font-medium tabular-nums text-cream-200/75 opacity-80 group-hover:text-gold-200 group-hover:opacity-100">
                {d.value > 0 ? `${d.value}${unit}` : ''}
              </span>
              <div className="flex w-full max-w-[34px] flex-1 items-end">
                <div
                  title={`${d.label}: ${d.value}${unit}${d.subLabel ? ` (${d.subLabel})` : ''}`}
                  className="w-full rounded-t-md transition-all duration-300 group-hover:brightness-115"
                  style={{
                    height: `${pct}%`,
                    background: `linear-gradient(180deg, ${color}, ${color}66)`,
                    minHeight: d.value > 0 ? 4 : 0,
                  }}
                />
              </div>
              <span className="w-full truncate text-center text-[10px] text-cream-300/60">
                {d.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const TrendLineChart: React.FC<{
  data: SeriesPoint[];
  unit?: string;
  stroke?: string;
  emptyText?: string;
}> = ({ data, unit = '', stroke = '#f2d37a', emptyText = 'No trend data yet' }) => {
  if (!data.length || data.every((d) => d.value === 0)) {
    return <MiniEmptyState text={emptyText} />;
  }
  const w = 420;
  const h = 136;
  const padX = 24;
  const padY = 18;
  const maxVal = Math.max(1, ...data.map((d) => d.value));

  const pts = data.map((d, i) => {
    const x =
      data.length === 1
        ? w / 2
        : padX + (i / (data.length - 1)) * (w - padX * 2);
    const y = h - padY - (d.value / maxVal) * (h - padY * 2);
    return { x, y, ...d };
  });

  const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${h - padY} L ${pts[0].x.toFixed(1)} ${h - padY} Z`;

  return (
    <div className="w-full">
      <svg viewBox={`0 0 ${w} ${h + 22}`} className="h-44 w-full">
        <defs>
          <linearGradient id="trendGradGold" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={stroke} stopOpacity="0.32" />
            <stop offset="100%" stopColor={stroke} stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <line x1={padX} y1={h - padY} x2={w - padX} y2={h - padY} stroke="rgba(212,175,55,0.18)" />
        <line x1={padX} y1={padY} x2={w - padX} y2={padY} stroke="rgba(212,175,55,0.08)" strokeDasharray="3 4" />
        <path d={areaPath} fill="url(#trendGradGold)" />
        <path d={linePath} fill="none" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        {pts.map((p, i) => (
          <g key={`${p.label}-${i}`}>
            <circle cx={p.x} cy={p.y} r="3.4" fill="#1a060c" stroke={stroke} strokeWidth="2">
              <title>{`${p.label}: ${p.value}${unit}`}</title>
            </circle>
            {(data.length <= 8 || i === 0 || i === data.length - 1 || i % Math.ceil(data.length / 6) === 0) && (
              <text
                x={p.x}
                y={h + 4}
                textAnchor="middle"
                fill="rgba(251,246,236,0.58)"
                fontSize="10"
              >
                {p.label}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
};

export const HorizontalMetricBars: React.FC<{
  data: { label: string; value: number; display: string; accent?: string }[];
  emptyText?: string;
}> = ({ data, emptyText = 'No frame engagement recorded yet' }) => {
  if (!data.length || data.every((d) => d.value === 0)) {
    return <MiniEmptyState text={emptyText} />;
  }
  const maxVal = Math.max(1, ...data.map((d) => d.value));

  return (
    <div className="space-y-2.5">
      {data.map((d, i) => {
        const pct = Math.max(d.value > 0 ? 4 : 0, Math.round((d.value / maxVal) * 100));
        return (
          <div key={`${d.label}-${i}`} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="truncate pr-2 text-cream-100/90">{d.label}</span>
              <span className="shrink-0 font-medium tabular-nums text-gold-200">{d.display}</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-burgundy-950/90">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${pct}%`,
                  backgroundColor: d.accent || '#d4af37',
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};

export const DonutBreakdownChart: React.FC<{
  segments: { label: string; value: number; color: string }[];
  centerLabel?: string;
  emptyText?: string;
}> = ({ segments, centerLabel, emptyText = 'No sessions recorded yet' }) => {
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  if (total === 0) return <MiniEmptyState text={emptyText} />;

  const r = 52;
  const circ = 2 * Math.PI * r;
  let accOffset = 0;

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:justify-center">
      <div className="relative h-36 w-36 shrink-0">
        <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
          <circle cx="70" cy="70" r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="16" />
          {segments.map((seg, idx) => {
            if (seg.value <= 0) return null;
            const dash = (seg.value / total) * circ;
            const node = (
              <circle
                key={`${seg.label}-${idx}`}
                cx="70"
                cy="70"
                r={r}
                fill="none"
                stroke={seg.color}
                strokeWidth="16"
                strokeDasharray={`${dash} ${circ - dash}`}
                strokeDashoffset={-accOffset}
              />
            );
            accOffset += dash;
            return node;
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-display text-2xl font-semibold text-cream-50">{total}</span>
          <span className="text-[10px] uppercase tracking-wider text-cream-300/65">
            {centerLabel || 'Sessions'}
          </span>
        </div>
      </div>
      <div className="w-full max-w-[200px] space-y-2 text-xs">
        {segments.map((seg) => (
          <div key={seg.label} className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: seg.color }} />
              <span className="text-cream-200/85">{seg.label}</span>
            </div>
            <span className="font-medium tabular-nums text-cream-50">
              {seg.value} ({Math.round((seg.value / total) * 100)}%)
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};
