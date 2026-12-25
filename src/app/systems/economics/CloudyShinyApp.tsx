import { useMemo, useState } from 'react';
import {
  CloudLightning,
  Cloud,
  CloudSun,
  Sun,
  Gauge,
  Activity,
  Server,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { useSystemData } from '../../hooks/useSystemData';
import { SystemSubHeader } from '../../components/viz/SystemHeaderBar';
import { Sparkline } from '../../components/viz/TelemetryCharts';
import { formatUtcStamp } from '../../lib/dataIntegrity';

interface SentimentPoint {
  timestamp: string;
  stock_fear_greed: number;
  crypto_fear_greed: number;
  vix: number;
  vix_normalized: number;
  mood_score: number;
  mood_label: string;
}

interface FeedHealthRow {
  timestamp: string;
  cnn_status: string;
  crypto_status: string;
  vix_status: string;
  cnn_latency_ms: number;
  crypto_latency_ms: number;
  vix_latency_ms: number;
  fallback_used: string;
  error_notes: string;
}

interface CloudyShinyPayload {
  slug: string;
  integrity?: {
    status: string;
    syncedAt?: string;
  };
  latest: SentimentPoint;
  sentimentHistory: SentimentPoint[];
  weatherHistory?: Array<{ timestamp: string; score: number }>;
  feedHealth: FeedHealthRow[];
}

interface RegimeSpec {
  id: string;
  label: string;
  min: number;
  max: number;
  color: string;
  description: string;
}

const REGIMES: RegimeSpec[] = [
  { id: 'STORMY', label: 'STORMY', min: 0, max: 25, color: '#D44B4B', description: 'Acute cross-asset fear & elevated volatility' },
  { id: 'CLOUDY', label: 'CLOUDY', min: 25, max: 50, color: '#8C9EB0', description: 'Cautious / risk-off positioning across feeds' },
  { id: 'PARTLY SUNNY', label: 'PARTLY SUNNY', min: 50, max: 75, color: '#C9A44C', description: 'Constructive risk appetite & contained VIX' },
  { id: 'SHINY', label: 'SHINY', min: 75, max: 100, color: '#5CA374', description: 'Broad greed & low implied equity volatility' },
];

function getRegime(score: number): RegimeSpec {
  if (score < 25) return REGIMES[0];
  if (score < 50) return REGIMES[1];
  if (score < 75) return REGIMES[2];
  return REGIMES[3];
}

function RegimeIcon({ id, className }: { id: string; className?: string }) {
  if (id === 'STORMY') return <CloudLightning className={className} />;
  if (id === 'CLOUDY') return <Cloud className={className} />;
  if (id === 'PARTLY SUNNY') return <CloudSun className={className} />;
  return <Sun className={className} />;
}

type OverlaySeries = 'mood_score' | 'stock_fear_greed' | 'crypto_fear_greed' | 'vix_normalized';

export default function CloudyShinyApp() {
  const { data, loading, error } = useSystemData<CloudyShinyPayload>('cloudy-shiny');
  const [activeSeries, setActiveSeries] = useState<OverlaySeries>('mood_score');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const historyStats = useMemo(() => {
    const pts = data?.sentimentHistory ?? [];
    if (pts.length === 0) return null;
    const scores = pts.map((p) => p.mood_score);
    const min = Math.min(...scores);
    const max = Math.max(...scores);
    const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
    const prev24 = pts[Math.max(0, pts.length - 25)];
    const delta24 = pts[pts.length - 1].mood_score - prev24.mood_score;
    return { min, max, mean, delta24 };
  }, [data]);

  const feedSummary = useMemo(() => {
    const rows = data?.feedHealth ?? [];
    if (rows.length === 0) return null;
    const avg = (fn: (r: FeedHealthRow) => number) =>
      rows.reduce((acc, r) => acc + fn(r), 0) / rows.length;
    const fallbacks = rows.filter((r) => r.fallback_used.toLowerCase() !== 'no').length;
    return {
      cnnAvg: avg((r) => r.cnn_latency_ms),
      cryptoAvg: avg((r) => r.crypto_latency_ms),
      vixAvg: avg((r) => r.vix_latency_ms),
      fallbacks,
      total: rows.length,
    };
  }, [data]);

  const latestRegime = data ? getRegime(data.latest.mood_score) : REGIMES[1];
  const inspectedPoint =
    data && hoverIdx !== null && data.sentimentHistory[hoverIdx]
      ? data.sentimentHistory[hoverIdx]
      : data?.latest ?? null;

  const seriesMeta: Record<OverlaySeries, { label: string; color: string }> = {
    mood_score: { label: 'Composite Mood', color: '#A69D6B' },
    stock_fear_greed: { label: 'Stock Fear & Greed', color: '#58A6CE' },
    crypto_fear_greed: { label: 'Crypto Fear & Greed', color: '#D4943A' },
    vix_normalized: { label: 'VIX Normalized', color: '#7CC494' },
  };

  return (
    <div className="min-h-screen bg-[#090A0C] pt-16 text-[#F2F3F0]">
      <SystemSubHeader
        slug="cloudy-shiny"
        rightSlot={
          data ? (
            <span className="text-white/45">
              HOURLY FEED · {formatUtcStamp(data.latest.timestamp)}
            </span>
          ) : null
        }
      />

      {loading && (
        <div className="mx-auto max-w-[1440px] px-5 py-20 font-mono text-xs text-white/50 sm:px-8 lg:px-10">
          LOADING ATMOSPHERIC MARKET SENTIMENT TELEMETRY...
        </div>
      )}

      {error && (
        <div className="mx-auto max-w-[1440px] px-5 py-12 sm:px-8 lg:px-10">
          <div className="border border-[#D44B4B]/40 bg-[#D44B4B]/10 p-5 font-mono text-xs text-[#E88B8B]">
            TELEMETRY ERROR: {error}
          </div>
        </div>
      )}

      {data && historyStats && (
        <div className="mx-auto max-w-[1440px] space-y-6 px-5 py-6 sm:px-8 lg:px-10">
          {/* Atmospheric Regime Hero Console */}
          <section className="border border-white/12 bg-[#0E1014] p-5 sm:p-6">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Primary Mood Readout */}
              <div className="flex flex-col justify-between border border-white/10 bg-[#090A0C] p-5 lg:col-span-5">
                <div className="flex items-center justify-between font-mono text-[10.5px] text-white/45 uppercase">
                  <span>ATMOSPHERIC COMPOSITE REGIME</span>
                  <span style={{ color: latestRegime.color }}>{data.latest.mood_label}</span>
                </div>

                <div className="my-5 flex items-center gap-5">
                  <div
                    className="flex h-20 w-20 shrink-0 items-center justify-center border"
                    style={{
                      borderColor: `${latestRegime.color}66`,
                      backgroundColor: `${latestRegime.color}18`,
                      color: latestRegime.color,
                    }}
                  >
                    <RegimeIcon id={latestRegime.id} className="h-10 w-10" />
                  </div>
                  <div>
                    <div className="flex items-baseline gap-2 font-mono">
                      <span className="text-4xl font-semibold tabular-nums text-white">
                        {data.latest.mood_score.toFixed(1)}
                      </span>
                      <span className="text-xs text-white/40">/ 100</span>
                    </div>
                    <div
                      className="mt-1 font-mono text-sm font-semibold tracking-[0.14em] uppercase"
                      style={{ color: latestRegime.color }}
                    >
                      {data.latest.mood_label}
                    </div>
                    <p className="mt-1 text-xs text-white/60">{latestRegime.description}</p>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 border-t border-white/10 pt-3 font-mono text-[10.5px]">
                  <div>
                    <div className="text-white/40">24H Δ</div>
                    <div
                      className={`tabular-nums ${
                        historyStats.delta24 >= 0 ? 'text-[#7CC494]' : 'text-[#E88B8B]'
                      }`}
                    >
                      {historyStats.delta24 >= 0 ? '+' : ''}
                      {historyStats.delta24.toFixed(1)} pts
                    </div>
                  </div>
                  <div>
                    <div className="text-white/40">120H RANGE</div>
                    <div className="tabular-nums text-white/85">
                      {historyStats.min.toFixed(1)}–{historyStats.max.toFixed(1)}
                    </div>
                  </div>
                  <div>
                    <div className="text-white/40">120H MEAN</div>
                    <div className="tabular-nums text-white/85">{historyStats.mean.toFixed(1)}</div>
                  </div>
                </div>
              </div>

              {/* Bespoke 4-Band Atmospheric Regime Meter */}
              <div className="flex flex-col justify-between space-y-5 lg:col-span-7">
                <div>
                  <div className="flex items-center gap-2 font-mono text-[10.5px] tracking-[0.15em] text-[#A69D6B] uppercase">
                    <Gauge className="h-3.5 w-3.5" />
                    <span>QUANTITATIVE MARKET SENTIMENT TERMINAL // 3-FEED COMPOSITE</span>
                  </div>
                  <h1 className="mt-1.5 text-2xl font-medium tracking-tight text-white">
                    Cloudy&amp;Shiny Market Sentiment Index
                  </h1>
                  <p className="mt-1.5 text-sm leading-relaxed text-white/65">
                    Hourly composite synthesizing CNN Equity Fear &amp; Greed, Crypto Fear &amp;
                    Greed, and normalized CBOE VIX implied volatility into a four-band atmospheric
                    risk regime.
                  </p>
                </div>

                {/* Segmented Spectrum Bar */}
                <div className="space-y-2">
                  <div className="relative pt-6">
                    {/* Live Needle */}
                    <div
                      className="absolute top-0 -translate-x-1/2 font-mono text-[10px] font-semibold text-white"
                      style={{ left: `${Math.max(2, Math.min(98, data.latest.mood_score))}%` }}
                    >
                      <div className="bg-[#F2F3F0] px-1.5 py-0.5 text-[#090A0C] tabular-nums">
                        {data.latest.mood_score.toFixed(1)}
                      </div>
                      <div className="mx-auto h-2 w-0.5 bg-[#F2F3F0]" />
                    </div>

                    <div className="grid h-4 grid-cols-4 gap-1">
                      {REGIMES.map((r) => {
                        const isCurrent = r.id === latestRegime.id;
                        return (
                          <div
                            key={r.id}
                            className="relative h-full border border-white/10"
                            style={{
                              backgroundColor: isCurrent ? `${r.color}55` : `${r.color}1E`,
                              borderColor: isCurrent ? r.color : 'rgba(255,255,255,0.1)',
                            }}
                          />
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1 font-mono sm:grid-cols-4">
                    {REGIMES.map((r) => {
                      const isCurrent = r.id === latestRegime.id;
                      return (
                        <div
                          key={r.id}
                          className={`border p-2.5 ${
                            isCurrent
                              ? 'border-white/30 bg-white/[0.06]'
                              : 'border-white/10 bg-[#090A0C]'
                          }`}
                        >
                          <div className="flex items-center justify-between text-[10px]">
                            <span style={{ color: r.color }} className="font-semibold">
                              {r.label}
                            </span>
                            <span className="text-white/35">
                              {r.min}–{r.max}
                            </span>
                          </div>
                          <div className="mt-1 flex items-center gap-1.5 text-[10px] text-white/50">
                            <RegimeIcon id={r.id} className="h-3 w-3 shrink-0" />
                            <span className="truncate">{isCurrent ? 'ACTIVE BAND' : 'STANDBY'}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 3 Synchronized Component Panels */}
          <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {/* Stock Fear & Greed */}
            <div className="border border-white/12 bg-[#0E1014] p-5">
              <div className="flex items-center justify-between font-mono text-[10.5px] uppercase">
                <span className="text-[#58A6CE]">01 // STOCK FEAR &amp; GREED</span>
                <span className="text-white/40">CNN FEED</span>
              </div>
              <div className="mt-2 flex items-baseline justify-between font-mono">
                <span className="text-3xl font-semibold tabular-nums text-white">
                  {data.latest.stock_fear_greed.toFixed(2)}
                </span>
                <span className="text-xs text-white/55">
                  {data.latest.stock_fear_greed < 25
                    ? 'EXTREME FEAR'
                    : data.latest.stock_fear_greed < 45
                    ? 'FEAR'
                    : data.latest.stock_fear_greed < 55
                    ? 'NEUTRAL'
                    : 'GREED'}
                </span>
              </div>
              <div className="mt-3">
                <Sparkline
                  values={data.sentimentHistory.map((p) => p.stock_fear_greed)}
                  color="#58A6CE"
                  height={72}
                />
              </div>
            </div>

            {/* Crypto Fear & Greed */}
            <div className="border border-white/12 bg-[#0E1014] p-5">
              <div className="flex items-center justify-between font-mono text-[10.5px] uppercase">
                <span className="text-[#D4943A]">02 // CRYPTO FEAR &amp; GREED</span>
                <span className="text-white/40">ALT.ME FEED</span>
              </div>
              <div className="mt-2 flex items-baseline justify-between font-mono">
                <span className="text-3xl font-semibold tabular-nums text-white">
                  {data.latest.crypto_fear_greed.toFixed(1)}
                </span>
                <span className="text-xs text-[#E88B8B]">
                  {data.latest.crypto_fear_greed < 25
                    ? 'EXTREME FEAR'
                    : data.latest.crypto_fear_greed < 45
                    ? 'FEAR'
                    : data.latest.crypto_fear_greed < 55
                    ? 'NEUTRAL'
                    : 'GREED'}
                </span>
              </div>
              <div className="mt-3">
                <Sparkline
                  values={data.sentimentHistory.map((p) => p.crypto_fear_greed)}
                  color="#D4943A"
                  height={72}
                />
              </div>
            </div>

            {/* CBOE VIX + Normalized */}
            <div className="border border-white/12 bg-[#0E1014] p-5">
              <div className="flex items-center justify-between font-mono text-[10.5px] uppercase">
                <span className="text-[#7CC494]">03 // CBOE VIX VOLATILITY</span>
                <span className="text-white/40">NORM: {data.latest.vix_normalized.toFixed(1)}</span>
              </div>
              <div className="mt-2 flex items-baseline justify-between font-mono">
                <span className="text-3xl font-semibold tabular-nums text-white">
                  {data.latest.vix.toFixed(2)}
                </span>
                <span className="text-xs text-white/55">
                  {data.latest.vix >= 30 ? 'STRESSED' : data.latest.vix >= 20 ? 'ELEVATED' : 'CALM'}
                </span>
              </div>
              <div className="mt-3">
                <Sparkline
                  values={data.sentimentHistory.map((p) => p.vix_normalized)}
                  color="#7CC494"
                  height={72}
                />
              </div>
            </div>
          </section>

          {/* Interactive 120-Hour Regime History Curve */}
          <section className="border border-white/12 bg-[#0E1014] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3.5">
              <div>
                <div className="flex items-center gap-2 font-mono text-[10.5px] tracking-[0.14em] text-[#A69D6B] uppercase">
                  <Activity className="h-3.5 w-3.5" />
                  <span>120-HOUR INTERACTIVE REGIME CURVE ({data.sentimentHistory.length} POINTS)</span>
                </div>
                <div className="mt-1 font-mono text-xs text-white/75">
                  {inspectedPoint ? (
                    <span>
                      {formatUtcStamp(inspectedPoint.timestamp)} ·{' '}
                      <strong className="text-white">MOOD {inspectedPoint.mood_score.toFixed(1)}</strong> (
                      {inspectedPoint.mood_label}) · STOCK {inspectedPoint.stock_fear_greed.toFixed(1)} ·
                      CRYPTO {inspectedPoint.crypto_fear_greed.toFixed(1)} · VIX {inspectedPoint.vix.toFixed(2)}
                    </span>
                  ) : null}
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 font-mono text-[10.5px]">
                {(Object.keys(seriesMeta) as OverlaySeries[]).map((k) => {
                  const active = activeSeries === k;
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setActiveSeries(k)}
                      className={`border px-2.5 py-1 uppercase transition-colors ${
                        active
                          ? 'border-white/40 bg-white/12 text-white'
                          : 'border-white/10 bg-[#090A0C] text-white/50 hover:text-white'
                      }`}
                    >
                      {seriesMeta[k].label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-4 bg-[#090A0C] p-3">
              {(() => {
                const pts = data.sentimentHistory;
                const W = 960;
                const H = 220;
                const padX = 36;
                const padY = 14;
                const innerW = W - padX * 2;
                const innerH = H - padY * 2;
                const yFor = (val: number) => padY + ((100 - Math.max(0, Math.min(100, val))) / 100) * innerH;
                const xFor = (i: number) =>
                  pts.length > 1 ? padX + (i / (pts.length - 1)) * innerW : padX;

                const poly = pts
                  .map((p, i) => `${xFor(i).toFixed(1)},${yFor(p[activeSeries]).toFixed(1)}`)
                  .join(' ');
                const activeColor = seriesMeta[activeSeries].color;
                const activeHover = hoverIdx !== null ? hoverIdx : pts.length - 1;
                const hx = xFor(activeHover);
                const hy = yFor(pts[activeHover][activeSeries]);

                return (
                  <svg
                    viewBox={`0 0 ${W} ${H}`}
                    className="h-[220px] w-full select-none"
                    onMouseLeave={() => setHoverIdx(null)}
                    onMouseMove={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const relX = ((e.clientX - rect.left) / rect.width) * W;
                      const ratio = Math.max(0, Math.min(1, (relX - padX) / innerW));
                      setHoverIdx(Math.round(ratio * (pts.length - 1)));
                    }}
                  >
                    {/* Regime horizontal background bands */}
                    <rect x={padX} y={yFor(100)} width={innerW} height={yFor(75) - yFor(100)} fill="#5CA374" fillOpacity="0.06" />
                    <rect x={padX} y={yFor(75)} width={innerW} height={yFor(50) - yFor(75)} fill="#C9A44C" fillOpacity="0.05" />
                    <rect x={padX} y={yFor(50)} width={innerW} height={yFor(25) - yFor(50)} fill="#8C9EB0" fillOpacity="0.06" />
                    <rect x={padX} y={yFor(25)} width={innerW} height={yFor(0) - yFor(25)} fill="#D44B4B" fillOpacity="0.07" />

                    {/* Y Axis Gridlines & Band Labels */}
                    {[0, 25, 50, 75, 100].map((tick) => (
                      <g key={tick}>
                        <line
                          x1={padX}
                          y1={yFor(tick)}
                          x2={W - padX}
                          y2={yFor(tick)}
                          stroke="rgba(255,255,255,0.08)"
                          strokeDasharray={tick === 0 || tick === 100 ? undefined : '3 4'}
                        />
                        <text
                          x={padX - 6}
                          y={yFor(tick) + 3}
                          textAnchor="end"
                          fill="rgba(255,255,255,0.4)"
                          fontSize="9.5"
                          fontFamily="IBM Plex Mono, monospace"
                        >
                          {tick}
                        </text>
                      </g>
                    ))}

                    <polyline fill="none" stroke={activeColor} strokeWidth="2.2" points={poly} />

                    {/* Interactive Crosshair */}
                    <line
                      x1={hx}
                      y1={padY}
                      x2={hx}
                      y2={H - padY}
                      stroke="rgba(242,243,240,0.35)"
                      strokeDasharray="2 3"
                    />
                    <rect
                      x={hx - 4}
                      y={hy - 4}
                      width={8}
                      height={8}
                      fill={activeColor}
                      stroke="#F2F3F0"
                      strokeWidth="1.5"
                    />
                  </svg>
                );
              })()}
              <div className="mt-1 flex justify-between px-9 font-mono text-[10px] text-white/40">
                <span>{formatUtcStamp(data.sentimentHistory[0]?.timestamp ?? null)}</span>
                <span>HOVER CURVE TO INSPECT HOURLY COMPONENT READINGS</span>
                <span>{formatUtcStamp(data.sentimentHistory[data.sentimentHistory.length - 1]?.timestamp ?? null)}</span>
              </div>
            </div>
          </section>

          {/* Live Feed Health & Latency Diagnostic Table */}
          <section className="border border-white/12 bg-[#0E1014]">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 p-5">
              <div>
                <div className="flex items-center gap-2 font-mono text-[10.5px] tracking-[0.14em] text-[#7CC494] uppercase">
                  <Server className="h-3.5 w-3.5" />
                  <span>LIVE FEED HEALTH &amp; LATENCY DIAGNOSTICS ({data.feedHealth.length} RUNS)</span>
                </div>
                <h2 className="mt-1 text-base font-medium text-white">
                  Upstream Telemetry SLA — CNN / Crypto / VIX
                </h2>
              </div>

              {feedSummary && (
                <div className="flex flex-wrap gap-3 font-mono text-xs">
                  <div className="border border-white/10 bg-[#090A0C] px-3 py-1.5">
                    <span className="text-white/40">CNN AVG: </span>
                    <span className="tabular-nums text-white">{feedSummary.cnnAvg.toFixed(0)}ms</span>
                  </div>
                  <div className="border border-white/10 bg-[#090A0C] px-3 py-1.5">
                    <span className="text-white/40">CRYPTO AVG: </span>
                    <span className="tabular-nums text-white">{feedSummary.cryptoAvg.toFixed(0)}ms</span>
                  </div>
                  <div className="border border-white/10 bg-[#090A0C] px-3 py-1.5">
                    <span className="text-white/40">VIX AVG: </span>
                    <span className="tabular-nums text-white">{feedSummary.vixAvg.toFixed(0)}ms</span>
                  </div>
                  <div className="border border-white/10 bg-[#090A0C] px-3 py-1.5">
                    <span className="text-white/40">FALLBACKS: </span>
                    <span
                      className={`tabular-nums ${
                        feedSummary.fallbacks === 0 ? 'text-[#7CC494]' : 'text-[#E6AE5C]'
                      }`}
                    >
                      {feedSummary.fallbacks}/{feedSummary.total}
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="max-h-[320px] overflow-auto">
              <table className="w-full border-collapse font-mono text-xs">
                <thead className="sticky top-0 border-b border-white/10 bg-[#090A0C] text-[10px] text-white/45 uppercase">
                  <tr>
                    <th className="px-4 py-2.5 text-left font-normal">Run Timestamp (UTC)</th>
                    <th className="px-3 py-2.5 text-left font-normal">CNN Feed</th>
                    <th className="px-3 py-2.5 text-left font-normal">Crypto Feed</th>
                    <th className="px-3 py-2.5 text-left font-normal">VIX Feed</th>
                    <th className="px-3 py-2.5 text-center font-normal">Fallback</th>
                    <th className="px-4 py-2.5 text-left font-normal">Error Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {[...data.feedHealth].reverse().map((row) => {
                    const hasFallback = row.fallback_used.toLowerCase() !== 'no';
                    return (
                      <tr key={row.timestamp} className="hover:bg-white/[0.02]">
                        <td className="px-4 py-2 tabular-nums text-white/75">
                          {formatUtcStamp(row.timestamp)}
                        </td>
                        <td className="px-3 py-2">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="h-1.5 w-1.5 bg-[#5CA374]" />
                            <span className="text-white/80 uppercase">{row.cnn_status}</span>
                            <span className="tabular-nums text-white/45">
                              {row.cnn_latency_ms.toFixed(0)}ms
                            </span>
                          </span>
                        </td>
                        <td className="px-3 py-2">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="h-1.5 w-1.5 bg-[#5CA374]" />
                            <span className="text-white/80 uppercase">{row.crypto_status}</span>
                            <span className="tabular-nums text-white/45">
                              {row.crypto_latency_ms.toFixed(0)}ms
                            </span>
                          </span>
                        </td>
                        <td className="px-3 py-2">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="h-1.5 w-1.5 bg-[#5CA374]" />
                            <span className="text-white/80 uppercase">{row.vix_status}</span>
                            <span className="tabular-nums text-white/45">
                              {row.vix_latency_ms.toFixed(0)}ms
                            </span>
                          </span>
                        </td>
                        <td className="px-3 py-2 text-center">
                          {hasFallback ? (
                            <span className="inline-flex items-center gap-1 border border-[#D4943A]/45 bg-[#D4943A]/15 px-1.5 py-0.5 text-[10px] text-[#E6AE5C] uppercase">
                              <AlertTriangle className="h-3 w-3" />
                              {row.fallback_used}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 border border-[#5CA374]/35 bg-[#5CA374]/10 px-1.5 py-0.5 text-[10px] text-[#7CC494] uppercase">
                              <CheckCircle2 className="h-3 w-3" />
                              NO
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2 text-[11px] text-white/45">
                          {row.error_notes || '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
