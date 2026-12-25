interface SparklineProps {
  values: number[];
  labels?: string[];
  color?: string;
  height?: number;
  showArea?: boolean;
}

export function Sparkline({
  values,
  color = '#5CA374',
  height = 80,
  showArea = true,
}: SparklineProps) {
  const clean = values.filter((v) => typeof v === 'number' && Number.isFinite(v));
  if (clean.length < 2) {
    return (
      <div
        className="flex items-center justify-center border border-white/10 bg-[#090A0C] font-mono text-[10px] text-white/35 uppercase"
        style={{ height }}
      >
        INSUFFICIENT TIME-SERIES POINTS
      </div>
    );
  }

  const width = 480;
  const pad = 8;
  const min = Math.min(...clean);
  const max = Math.max(...clean);
  const span = max - min || 1;

  const pts = clean.map((v, i) => {
    const x = pad + (i / (clean.length - 1)) * (width - pad * 2);
    const y = height - pad - ((v - min) / span) * (height - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const areaPoints = `${pad},${height - pad} ${pts.join(' ')} ${width - pad},${height - pad}`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full overflow-visible"
      style={{ height }}
      preserveAspectRatio="none"
    >
      <line x1={pad} y1={pad} x2={width - pad} y2={pad} stroke="rgba(255,255,255,0.06)" />
      <line
        x1={pad}
        y1={height / 2}
        x2={width - pad}
        y2={height / 2}
        stroke="rgba(255,255,255,0.06)"
        strokeDasharray="3 4"
      />
      <line x1={pad} y1={height - pad} x2={width - pad} y2={height - pad} stroke="rgba(255,255,255,0.08)" />
      {showArea && <polygon points={areaPoints} fill={color} fillOpacity="0.12" />}
      <polyline points={pts.join(' ')} fill="none" stroke={color} strokeWidth="2" />
    </svg>
  );
}

interface HorizontalBarItem {
  label: string;
  value: number;
  sublabel?: string;
  color?: string;
}

export function HorizontalBarChart({
  items,
  maxValue,
  unit = '',
}: {
  items: HorizontalBarItem[];
  maxValue?: number;
  unit?: string;
}) {
  const peak = maxValue ?? Math.max(...items.map((i) => Math.abs(i.value)), 1);
  return (
    <div className="space-y-2.5">
      {items.map((item) => {
        const pct = Math.max(0, Math.min(100, (Math.abs(item.value) / peak) * 100));
        return (
          <div key={item.label} className="space-y-1">
            <div className="flex items-baseline justify-between gap-3 font-mono text-xs">
              <span className="truncate text-white/80">{item.label}</span>
              <span className="shrink-0 tabular-nums text-white/95">
                {item.value.toFixed(1)}
                {unit}
              </span>
            </div>
            <div className="h-2 w-full bg-white/[0.06]">
              <div
                className="h-full transition-all duration-300"
                style={{ width: `${pct}%`, backgroundColor: item.color ?? '#5CA374' }}
              />
            </div>
            {item.sublabel && (
              <p className="font-mono text-[10px] text-white/40">{item.sublabel}</p>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function RadialMeter({
  value,
  max = 100,
  label,
  sublabel,
  color = '#5CA374',
}: {
  value: number;
  max?: number;
  label: string;
  sublabel?: string;
  color?: string;
}) {
  const pct = Math.max(0, Math.min(1, value / max));
  const r = 56;
  const c = 2 * Math.PI * r;
  const dash = c * pct;
  return (
    <div className="flex flex-col items-center justify-center">
      <svg viewBox="0 0 140 140" className="h-36 w-36">
        <circle cx="70" cy="70" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="6" />
        <circle
          cx="70"
          cy="70"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="6"
          strokeDasharray={`${dash} ${c}`}
          strokeLinecap="butt"
          transform="rotate(-90 70 70)"
        />
        <text
          x="70"
          y="68"
          textAnchor="middle"
          fill="#F2F3F0"
          fontSize="24"
          fontWeight="600"
          fontFamily="IBM Plex Mono, monospace"
        >
          {value.toFixed(1)}
        </text>
        <text
          x="70"
          y="87"
          textAnchor="middle"
          fill="rgba(255,255,255,0.48)"
          fontSize="9"
          fontFamily="IBM Plex Mono, monospace"
        >
          {label.toUpperCase()}
        </text>
      </svg>
      {sublabel && <p className="mt-1 font-mono text-[10px] text-white/50 uppercase">{sublabel}</p>}
    </div>
  );
}
