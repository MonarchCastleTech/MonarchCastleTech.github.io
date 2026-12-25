import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  ExternalLink,
  MapPin,
  Search,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useSystemData } from '../../hooks/useSystemData';
import { SystemSubHeader } from '../../components/viz/SystemHeaderBar';
import { TacticalMap, type MapMarker } from '../../components/viz/TacticalMap';
import { Sparkline } from '../../components/viz/TelemetryCharts';
import {
  formatCoord,
  formatUtcStamp,
  type ThreatEvent,
} from '../../lib/dataIntegrity';

interface MenaCountry {
  name: string;
  index: number;
  confidence: number;
  events: number;
  event: ThreatEvent | null;
  centre: [number, number] | null;
}

interface MenaHistoryPoint {
  timestamp: string;
  main_index: number;
  seed: boolean;
}

interface MenaForecastPoint {
  timestamp: string;
  main_index: number;
  confidence: number;
  low: number;
  high: number;
}

interface MenaInstrument {
  id: string;
  name: string;
  symbol: string;
  asset_class: string;
  currency: string;
  last: number;
  change_pct: number;
  correlation: number;
  p_value: number;
  beta: number;
  r2: number;
  best_lag_days: number;
  significant: boolean;
  forecast: {
    horizon_days: number;
    expected_move_pct: number;
    low_pct: number;
    high_pct: number;
    by_horizon?: Record<string, { expected_move_pct: number; low_pct: number; high_pct: number }>;
  };
  history: Array<{ timestamp: string; value: number }>;
  caveat_flags?: string[];
}

interface MenaPayload {
  slug: string;
  integrity: {
    status: string;
    syncedAt: string;
    horizonLabel: string;
    skillDisclosure: string;
  };
  meta: {
    main_index: number;
    status: string;
    generated_at: string;
    next_update: string;
    confidence: number;
    n_events: number;
    window_hours: number;
    run_id: string;
    region: string;
    model: string;
  };
  countries: MenaCountry[];
  history: MenaHistoryPoint[];
  forecast: MenaForecastPoint[];
  forecast_meta: {
    method: string;
    selected_model: string;
    recent_skill: number;
    horizon_hours: number;
    band: string;
    n_points: number;
    realized: {
      n: number;
      mae_model: number;
      mae_naive: number;
      skill: number;
    };
  };
  evaluation: {
    sampleCount: number;
    horizon: string;
    period: { start: string; end: string };
    comparisons: {
      modelVsNaive: {
        direction: string;
        maeDifference: number;
        relativeMaePercent: number;
      };
    };
    metrics: {
      model: { mae: number; rmse: number };
      naive: { mae: number; rmse: number };
      persistence: { mae: number; rmse: number };
    };
    calibration: {
      empiricalCoverage: Record<string, number>;
      nominalCoverage: Record<string, number>;
      sampleCount: number;
    };
    limitations: string[];
  };
  briefing: {
    regional_summary_6h: {
      window_hours: number;
      source_countries: string[];
      next_refresh_at: string;
      headline: string;
      bullets: Array<{ text: string; cat: string }>;
    };
  };
  markets: {
    generated_at: string;
    correlation_window_days: number;
    regime: string;
    headline: string;
    method_note: string;
    instruments: MenaInstrument[];
  };
}

type SortKey = 'index' | 'events' | 'confidence' | 'name';

function threatColor(index: number): string {
  if (index >= 7) return '#D44B4B';
  if (index >= 4) return '#D4943A';
  return '#5CA374';
}

function threatBand(index: number): 'CRITICAL' | 'ELEVATED' | 'STABLE' {
  if (index >= 7) return 'CRITICAL';
  if (index >= 4) return 'ELEVATED';
  return 'STABLE';
}

function bandClasses(band: string): string {
  switch (band.toUpperCase()) {
    case 'CRITICAL':
      return 'border-[#D44B4B]/45 bg-[#D44B4B]/12 text-[#EB7474]';
    case 'ELEVATED':
      return 'border-[#D4943A]/45 bg-[#D4943A]/12 text-[#E6AE5C]';
    default:
      return 'border-[#5CA374]/35 bg-[#5CA374]/10 text-[#7CC494]';
  }
}

function HistoryForecastChart({
  history,
  forecast,
}: {
  history: MenaHistoryPoint[];
  forecast: MenaForecastPoint[];
}) {
  const width = 920;
  const height = 270;
  const padL = 46;
  const padR = 20;
  const padT = 18;
  const padB = 34;

  const totalPts = history.length + forecast.length;
  if (history.length < 2 || forecast.length < 1) {
    return (
      <div className="flex h-[270px] items-center justify-center border border-white/10 bg-[#090A0C] font-mono text-xs text-white/40 uppercase">
        INSUFFICIENT FORECAST SERIES DATA
      </div>
    );
  }

  const allVals = [
    ...history.map((h) => h.main_index),
    ...forecast.flatMap((f) => [f.low, f.high, f.main_index]),
  ];
  const rawMin = Math.min(...allVals);
  const rawMax = Math.max(...allVals);
  const margin = Math.max(0.06, (rawMax - rawMin) * 0.16);
  const yMin = rawMin - margin;
  const yMax = rawMax + margin;
  const ySpan = yMax - yMin || 1;

  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const xAt = (idx: number) => padL + (idx / (totalPts - 1)) * plotW;
  const yAt = (val: number) => padT + ((yMax - val) / ySpan) * plotH;

  const histPoints = history
    .map((h, i) => `${xAt(i).toFixed(1)},${yAt(h.main_index).toFixed(1)}`)
    .join(' ');

  const lastHistIdx = history.length - 1;
  const lastHist = history[lastHistIdx];
  const nowX = xAt(lastHistIdx);

  const forecastPoints = [
    `${nowX.toFixed(1)},${yAt(lastHist.main_index).toFixed(1)}`,
    ...forecast.map(
      (f, i) => `${xAt(history.length + i).toFixed(1)},${yAt(f.main_index).toFixed(1)}`,
    ),
  ].join(' ');

  const upperEdge = [
    `${nowX.toFixed(1)},${yAt(lastHist.main_index).toFixed(1)}`,
    ...forecast.map(
      (f, i) => `${xAt(history.length + i).toFixed(1)},${yAt(f.high).toFixed(1)}`,
    ),
  ];
  const lowerEdge = [...forecast]
    .reverse()
    .map(
      (f, revIdx) =>
        `${xAt(totalPts - 1 - revIdx).toFixed(1)},${yAt(f.low).toFixed(1)}`,
    );
  const bandPolygon = [...upperEdge, ...lowerEdge, `${nowX.toFixed(1)},${yAt(lastHist.main_index).toFixed(1)}`].join(' ');

  const yTicks = [yMin, (yMin + yMax) / 2, yMax];

  return (
    <div className="border border-white/10 bg-[#090A0C] p-4">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-[250px] w-full">
        {/* Horizontal gridlines & Y ticks */}
        {yTicks.map((tick, idx) => {
          const y = yAt(tick);
          return (
            <g key={idx}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke="rgba(255,255,255,0.08)"
                strokeDasharray={idx === 1 ? '3 4' : undefined}
              />
              <text
                x={padL - 8}
                y={y + 3.5}
                textAnchor="end"
                fill="rgba(255,255,255,0.45)"
                fontSize="10"
                fontFamily="IBM Plex Mono, monospace"
              >
                {tick.toFixed(2)}
              </text>
            </g>
          );
        })}

        {/* Forecast shaded region backdrop */}
        <rect
          x={nowX}
          y={padT}
          width={width - padR - nowX}
          height={plotH}
          fill="rgba(212,148,58,0.04)"
        />

        {/* Vertical NOW divider */}
        <line
          x1={nowX}
          y1={padT}
          x2={nowX}
          y2={height - padB}
          stroke="rgba(212,148,58,0.55)"
          strokeDasharray="4 3"
          strokeWidth="1"
        />
        <text
          x={nowX + 5}
          y={padT + 11}
          fill="#E6AE5C"
          fontSize="9.5"
          fontFamily="IBM Plex Mono, monospace"
        >
          +24H HORIZON →
        </text>

        {/* 80% Predictive Interval Band */}
        <polygon points={bandPolygon} fill="#D4943A" fillOpacity="0.18" />

        {/* Observed Historical Line */}
        <polyline
          points={histPoints}
          fill="none"
          stroke="#7CC494"
          strokeWidth="2"
        />

        {/* Forecast Line */}
        <polyline
          points={forecastPoints}
          fill="none"
          stroke="#E6AE5C"
          strokeWidth="2"
          strokeDasharray="5 3"
        />

        {/* Anchor Dot at NOW */}
        <circle
          cx={nowX}
          cy={yAt(lastHist.main_index)}
          r="3.5"
          fill="#F2F3F0"
          stroke="#090A0C"
          strokeWidth="1.5"
        />

        {/* X Axis Timestamp Labels */}
        <text
          x={padL}
          y={height - 10}
          fill="rgba(255,255,255,0.42)"
          fontSize="9.5"
          fontFamily="IBM Plex Mono, monospace"
        >
          {history[0].timestamp.slice(5, 16).replace('T', ' ')} UTC
        </text>
        <text
          x={nowX}
          y={height - 10}
          textAnchor="middle"
          fill="rgba(242,243,240,0.75)"
          fontSize="9.5"
          fontFamily="IBM Plex Mono, monospace"
        >
          NOW ({lastHist.main_index.toFixed(2)})
        </text>
        <text
          x={width - padR}
          y={height - 10}
          textAnchor="end"
          fill="#E6AE5C"
          fontSize="9.5"
          fontFamily="IBM Plex Mono, monospace"
        >
          {forecast[forecast.length - 1].timestamp.slice(5, 16).replace('T', ' ')} UTC
        </text>
      </svg>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3 font-mono text-[10px] text-white/50 uppercase">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 bg-[#7CC494]" />
            OBSERVED ({history.length} PTS)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 border-t border-dashed border-[#E6AE5C]" />
            FORECAST ({forecast.length} STEPS)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-4 bg-[#D4943A]/25" />
            80% PREDICTIVE BAND ({forecast[forecast.length - 1].low.toFixed(2)}–
            {forecast[forecast.length - 1].high.toFixed(2)})
          </span>
        </div>
        <span>STEP RANGE: 2H INTERVALS</span>
      </div>
    </div>
  );
}

export default function MenaApp() {
  const { data, loading, error } = useSystemData<MenaPayload>('mena');
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('index');
  const [sortAsc, setSortAsc] = useState(false);

  const countries = data?.countries ?? [];

  const markers = useMemo<MapMarker[]>(() => {
    return countries
      .filter((c): c is MenaCountry & { centre: [number, number] } => Array.isArray(c.centre) && c.centre.length === 2)
      .map((c) => ({
        id: c.name,
        label: c.name,
        lon: c.centre[0],
        lat: c.centre[1],
        color: threatColor(c.index),
        size: c.index >= 4 ? 13 : 9,
        detail: `Index ${c.index.toFixed(2)} · ${c.events} events`,
      }));
  }, [countries]);

  const unmappedCount = countries.length - markers.length;

  const selectedCountry = useMemo(() => {
    if (countries.length === 0) return null;
    if (!selectedName) return countries[0];
    return countries.find((c) => c.name === selectedName) ?? countries[0];
  }, [countries, selectedName]);

  const sortedCountries = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = countries.filter((c) => {
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        (c.event?.title.toLowerCase().includes(q) ?? false) ||
        (c.event?.category.toLowerCase().includes(q) ?? false)
      );
    });
    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'name') cmp = a.name.localeCompare(b.name);
      else if (sortKey === 'events') cmp = a.events - b.events;
      else if (sortKey === 'confidence') cmp = a.confidence - b.confidence;
      else cmp = a.index - b.index;
      return sortAsc ? cmp : -cmp;
    });
  }, [countries, search, sortKey, sortAsc]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((p) => !p);
    else {
      setSortKey(key);
      setSortAsc(key === 'name');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#090A0C] pt-16 text-[#F2F3F0]">
        <SystemSubHeader slug="mena" />
        <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-10">
          <div className="border border-white/12 bg-[#0E1014] p-10 font-mono text-xs uppercase tracking-[0.16em] text-white/50">
            LOADING MENA REGIONAL INTELLIGENCE BRIEFING...
          </div>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#090A0C] pt-16 text-[#F2F3F0]">
        <SystemSubHeader slug="mena" />
        <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-10">
          <div className="border border-[#D44B4B]/45 bg-[#D44B4B]/10 p-8 font-mono text-xs text-[#EB7474]">
            TELEMETRY LOAD FAILURE: {error ?? 'Empty payload'}
          </div>
        </div>
      </div>
    );
  }

  const realizedSkill = data.forecast_meta.realized.skill;

  return (
    <div className="min-h-screen bg-[#090A0C] pt-16 text-[#F2F3F0]">
      <SystemSubHeader
        slug="mena"
        rightSlot={
          <span className="text-white/45">
            RUN {data.meta.run_id} · {formatUtcStamp(data.meta.generated_at)}
          </span>
        }
      />

      <main className="mx-auto max-w-[1440px] space-y-10 px-5 py-8 sm:px-8 lg:px-10">
        {/* === P0 DISCLOSURE BANNER === */}
        <section
          aria-label="Forecast horizon and benchmark disclosure"
          className="reticle-frame border border-[#D4943A]/45 bg-[#D4943A]/[0.07] p-5"
        >
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div className="flex items-start gap-3.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#D4943A]" />
              <div className="space-y-1">
                <p className="font-mono text-[11px] font-semibold tracking-[0.16em] text-[#E6AE5C] uppercase">
                  P0 FORECAST DISCLOSURE // {data.forecast_meta.horizon_hours}-HOUR FORECAST HORIZON
                  · NAIVE-PERSISTENCE SKILL {realizedSkill.toFixed(3)}
                </p>
                <p className="max-w-4xl text-xs leading-relaxed text-white/80">
                  {data.integrity.skillDisclosure} Frozen governed evaluation (
                  {data.evaluation.sampleCount} timestamped runs,{' '}
                  {data.evaluation.period.start.slice(0, 10)} to{' '}
                  {data.evaluation.period.end.slice(0, 10)}): model MAE{' '}
                  {data.evaluation.metrics.model.mae.toFixed(4)} vs naive persistence MAE{' '}
                  {data.evaluation.metrics.naive.mae.toFixed(4)} (+
                  {data.evaluation.comparisons.modelVsNaive.relativeMaePercent.toFixed(2)}% relative
                  error; no performance claim over naive persistence).
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2 font-mono text-[10px] uppercase">
              <span className="border border-[#D4943A]/40 bg-[#090A0C] px-2.5 py-1.5 text-[#E6AE5C]">
                HORIZON: 24H ({data.forecast.length}×2H)
              </span>
              <span className="border border-[#D44B4B]/40 bg-[#090A0C] px-2.5 py-1.5 text-[#EB7474]">
                SKILL: {realizedSkill.toFixed(3)}
              </span>
            </div>
          </div>
        </section>

        {/* === REGIONAL MAP + BRIEFING DESK SPLIT === */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Regional TacticalMap */}
          <div className="flex flex-col border border-white/12 bg-[#0E1014] lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-5 py-3.5 font-mono text-[10.5px] uppercase">
              <span className="flex items-center gap-2 text-white/75">
                <MapPin className="h-3.5 w-3.5 text-[#D4943A]" />
                MENA REGIONAL THEATER ({markers.length}/{countries.length} GEO-PINNED)
              </span>
              <span className="text-white/45">
                {unmappedCount > 0
                  ? `${unmappedCount} UNMAPPED IN TABLE (NO SYNTHETIC PIN)`
                  : 'ALL JURISDICTIONS MAPPED'}
              </span>
            </div>

            <div className="p-3">
              <TacticalMap
                center={[39, 26]}
                zoom={3.1}
                markers={markers}
                selectedId={selectedCountry?.name ?? null}
                onSelectMarker={(m) => setSelectedName(m.id)}
                className="h-[400px] w-full"
              />
            </div>

            {/* Active Country Readout Bar beneath Map */}
            {selectedCountry && (
              <div className="border-t border-white/10 bg-[#090A0C] p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h2 className="text-lg font-semibold tracking-[-0.02em]">
                        {selectedCountry.name}
                      </h2>
                      <span
                        className={`border px-1.5 py-0.5 font-mono text-[9.5px] uppercase ${bandClasses(
                          threatBand(selectedCountry.index),
                        )}`}
                      >
                        {threatBand(selectedCountry.index)}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-[10px] text-white/45">
                      {formatCoord(selectedCountry.centre)} · CONFIDENCE{' '}
                      {(selectedCountry.confidence * 100).toFixed(1)}% · {selectedCountry.events}{' '}
                      EVENTS
                    </p>
                  </div>
                  <div className="text-right font-mono">
                    <span className="text-2xl font-semibold tabular-nums">
                      {selectedCountry.index.toFixed(2)}
                    </span>
                    <span className="ml-1 text-[10px] text-white/45">/10</span>
                  </div>
                </div>
                {selectedCountry.event && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-white/8 pt-3">
                    <p className="min-w-0 flex-1 text-xs leading-relaxed text-white/75">
                      {selectedCountry.event.translated_title || selectedCountry.event.title}
                    </p>
                    <a
                      href={selectedCountry.event.link}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 border border-white/20 px-2.5 py-1 font-mono text-[10px] text-white/80 uppercase hover:border-white/50 hover:text-white"
                    >
                      <span>Source</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right: Regional Composite + 6H Regional Briefing Bullets */}
          <div className="flex flex-col justify-between gap-6 lg:col-span-5">
            {/* Composite KPI Block */}
            <div className="border border-white/12 bg-[#0E1014] p-6">
              <div className="flex items-baseline justify-between gap-3">
                <div>
                  <p className="font-mono text-[10px] tracking-[0.16em] text-white/45 uppercase">
                    MENA COMPOSITE THREAT INDEX
                  </p>
                  <div className="mt-2 flex items-baseline gap-3">
                    <span className="font-mono text-5xl font-semibold tabular-nums tracking-[-0.04em]">
                      {data.meta.main_index.toFixed(2)}
                    </span>
                    <span
                      className={`border px-2 py-0.5 font-mono text-[10px] uppercase ${bandClasses(
                        data.meta.status,
                      )}`}
                    >
                      {data.meta.status}
                    </span>
                  </div>
                </div>
                <div className="text-right font-mono text-[10px] text-white/50 uppercase">
                  <p>WINDOW: {data.meta.window_hours}H</p>
                  <p className="mt-1">MODEL: {data.meta.model}</p>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-3 gap-px border border-white/12 bg-white/12 font-mono">
                <div className="bg-[#090A0C] p-3">
                  <p className="text-[9.5px] text-white/45 uppercase">EVENTS</p>
                  <p className="mt-1 text-base font-semibold tabular-nums">
                    {data.meta.n_events.toLocaleString()}
                  </p>
                </div>
                <div className="bg-[#090A0C] p-3">
                  <p className="text-[9.5px] text-white/45 uppercase">CONFIDENCE</p>
                  <p className="mt-1 text-base font-semibold tabular-nums">
                    {(data.meta.confidence * 100).toFixed(0)}%
                  </p>
                </div>
                <div className="bg-[#090A0C] p-3">
                  <p className="text-[9.5px] text-white/45 uppercase">COUNTRIES</p>
                  <p className="mt-1 text-base font-semibold tabular-nums">{countries.length}</p>
                </div>
              </div>
            </div>

            {/* Regional Briefing Bullets */}
            <div className="flex-1 border border-white/12 bg-[#0E1014] p-6">
              <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-white/45 uppercase">
                <span>REGIONAL BRIEFING DISPATCH</span>
                <span>WINDOW {data.briefing.regional_summary_6h.window_hours}H</span>
              </div>
              <h3 className="mt-3 text-base font-semibold leading-snug text-[#F2F3F0]">
                {data.briefing.regional_summary_6h.headline}
              </h3>

              <ul className="mt-4 divide-y divide-white/10 border-y border-white/10">
                {data.briefing.regional_summary_6h.bullets.map((b, idx) => (
                  <li key={idx} className="py-3.5">
                    <span className="inline-block border border-[#D44B4B]/40 bg-[#D44B4B]/10 px-1.5 py-0.5 font-mono text-[9px] text-[#EB7474] uppercase">
                      {b.cat.replace(/_/g, ' ')}
                    </span>
                    <p className="mt-2 text-xs leading-relaxed text-white/85">{b.text}</p>
                  </li>
                ))}
              </ul>

              <div className="mt-4">
                <p className="font-mono text-[9.5px] text-white/40 uppercase">
                  CONTRIBUTING JURISDICTIONS
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5 font-mono text-[10px]">
                  {data.briefing.regional_summary_6h.source_countries.map((sc) => (
                    <button
                      key={sc}
                      type="button"
                      onClick={() => setSelectedName(sc)}
                      className="border border-white/12 bg-[#090A0C] px-2 py-0.5 text-white/70 hover:border-white/40 hover:text-white"
                    >
                      {sc}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* === 60-POINT HISTORICAL + 12-STEP FORECAST BAND SVG CHART === */}
        <section aria-labelledby="mena-forecast-heading">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/12 pb-4">
            <div>
              <p className="font-mono text-[10.5px] tracking-[0.18em] text-[#D4943A] uppercase">
                TIME-SERIES TELEMETRY &amp; 24H PREDICTIVE ENVELOPE
              </p>
              <h2
                id="mena-forecast-heading"
                className="mt-1 text-2xl font-semibold tracking-[-0.025em]"
              >
                {data.history.length}-Point History + {data.forecast.length}-Step Forecast Band
              </h2>
            </div>
            <div className="flex flex-wrap gap-2 font-mono text-[10px] text-white/60 uppercase">
              <span className="border border-white/12 bg-[#0E1014] px-2.5 py-1">
                METHOD: {data.forecast_meta.method}
              </span>
              <span className="border border-white/12 bg-[#0E1014] px-2.5 py-1">
                REALIZED N={data.forecast_meta.realized.n} · MAE{' '}
                {data.forecast_meta.realized.mae_model.toFixed(3)} VS NAIVE{' '}
                {data.forecast_meta.realized.mae_naive.toFixed(3)}
              </span>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-9">
              <HistoryForecastChart history={data.history} forecast={data.forecast} />
            </div>
            <div className="flex flex-col justify-between border border-white/12 bg-[#0E1014] p-5 lg:col-span-3">
              <div>
                <p className="font-mono text-[10px] tracking-[0.16em] text-white/45 uppercase">
                  GOVERNED BENCHMARK AUDIT
                </p>
                <dl className="mt-4 space-y-2.5 font-mono text-xs">
                  <div className="flex justify-between border-b border-white/8 pb-2">
                    <dt className="text-white/50">SAMPLES</dt>
                    <dd className="tabular-nums text-white">{data.evaluation.sampleCount}</dd>
                  </div>
                  <div className="flex justify-between border-b border-white/8 pb-2">
                    <dt className="text-white/50">MODEL MAE</dt>
                    <dd className="tabular-nums text-white">
                      {data.evaluation.metrics.model.mae.toFixed(4)}
                    </dd>
                  </div>
                  <div className="flex justify-between border-b border-white/8 pb-2">
                    <dt className="text-white/50">NAIVE MAE</dt>
                    <dd className="tabular-nums text-[#7CC494]">
                      {data.evaluation.metrics.naive.mae.toFixed(4)}
                    </dd>
                  </div>
                  <div className="flex justify-between border-b border-white/8 pb-2">
                    <dt className="text-white/50">SKILL VS NAIVE</dt>
                    <dd className="tabular-nums text-[#EB7474]">
                      {realizedSkill.toFixed(3)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-white/50">80% COVERAGE</dt>
                    <dd className="tabular-nums text-white">
                      {((data.evaluation.calibration.empiricalCoverage['80'] ?? 0) * 100).toFixed(1)}%
                    </dd>
                  </div>
                </dl>
              </div>
              <p className="mt-4 border-t border-white/10 pt-3 font-mono text-[10px] leading-relaxed text-white/45">
                {data.evaluation.limitations[2] ??
                  'Model MAE trails naive persistence in the frozen sample.'}
              </p>
            </div>
          </div>
        </section>

        {/* === CORRELATED MARKETS STRIP === */}
        <section aria-labelledby="mena-markets-heading">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/12 pb-4">
            <div>
              <p className="font-mono text-[10.5px] tracking-[0.18em] text-white/45 uppercase">
                CROSS-ASSET SENSITIVITY // {data.markets.correlation_window_days}D WINDOW · REGIME:{' '}
                {data.markets.regime}
              </p>
              <h2
                id="mena-markets-heading"
                className="mt-1 text-2xl font-semibold tracking-[-0.025em]"
              >
                Correlated Markets Strip
              </h2>
            </div>
            <p className="max-w-md text-right font-mono text-[10.5px] text-white/55">
              {data.markets.headline}
            </p>
          </div>

          <p className="mt-3 border border-white/10 bg-[#0E1014] px-4 py-2.5 font-mono text-[10.5px] text-white/55">
            METHOD NOTE: {data.markets.method_note}
          </p>

          <div className="mt-4 grid grid-cols-1 gap-px border border-white/12 bg-white/12 sm:grid-cols-2 lg:grid-cols-4">
            {data.markets.instruments.map((inst) => {
              const up = inst.change_pct >= 0;
              return (
                <div key={inst.id} className="flex flex-col justify-between bg-[#0E1014] p-4">
                  <div>
                    <div className="flex items-start justify-between gap-2 font-mono">
                      <div>
                        <span className="text-[10px] text-white/45 uppercase">
                          {inst.symbol} · {inst.asset_class}
                        </span>
                        <h3 className="mt-0.5 text-sm font-medium text-[#F2F3F0]">{inst.name}</h3>
                      </div>
                      <span
                        className={`inline-flex items-center gap-0.5 text-xs tabular-nums ${
                          up ? 'text-[#7CC494]' : 'text-[#EB7474]'
                        }`}
                      >
                        {up ? (
                          <TrendingUp className="h-3 w-3" />
                        ) : (
                          <TrendingDown className="h-3 w-3" />
                        )}
                        {up ? '+' : ''}
                        {inst.change_pct.toFixed(2)}%
                      </span>
                    </div>

                    <div className="mt-2 flex items-baseline justify-between font-mono">
                      <span className="text-xl font-semibold tabular-nums">
                        {inst.last.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                      </span>
                      <span className="text-[10px] text-white/40">{inst.currency}</span>
                    </div>

                    <div className="mt-3">
                      <Sparkline
                        values={inst.history.map((h) => h.value)}
                        color={up ? '#5CA374' : '#D44B4B'}
                        height={44}
                        showArea={false}
                      />
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-3 gap-2 border-t border-white/8 pt-2.5 font-mono text-[10px]">
                    <div>
                      <span className="block text-white/40">CORR r</span>
                      <span className="tabular-nums text-white/85">
                        {inst.correlation >= 0 ? '+' : ''}
                        {inst.correlation.toFixed(3)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-white/40">BETA</span>
                      <span className="tabular-nums text-white/85">{inst.beta.toFixed(4)}</span>
                    </div>
                    <div>
                      <span className="block text-white/40">SIG</span>
                      <span
                        className={
                          inst.significant ? 'text-[#7CC494]' : 'text-white/45'
                        }
                      >
                        {inst.significant ? 'YES' : `p=${inst.p_value.toFixed(2)}`}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* === SORTABLE COUNTRY TABLE === */}
        <section aria-labelledby="mena-table-heading">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/12 pb-4">
            <div>
              <p className="font-mono text-[10.5px] tracking-[0.18em] text-white/45 uppercase">
                REGIONAL JURISDICTION TELEMETRY
              </p>
              <h2
                id="mena-table-heading"
                className="mt-1 text-2xl font-semibold tracking-[-0.025em]"
              >
                All {countries.length} MENA Jurisdictions
              </h2>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-white/40" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter country or headline..."
                aria-label="Filter MENA countries"
                className="w-64 border border-white/15 bg-[#0E1014] py-1.5 pr-3 pl-8 font-mono text-xs text-white placeholder:text-white/35 focus:border-white/45 focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-4 overflow-x-auto border border-white/12 bg-[#0E1014]">
            <table className="w-full min-w-[820px] border-collapse text-left">
              <thead>
                <tr className="border-b border-white/12 bg-[#090A0C] font-mono text-[10px] tracking-[0.14em] text-white/50 uppercase">
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('name')}
                      className="inline-flex items-center gap-1 hover:text-white"
                    >
                      <span>COUNTRY</span>
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('index')}
                      className="inline-flex items-center gap-1 hover:text-white"
                    >
                      <span>INDEX</span>
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('confidence')}
                      className="inline-flex items-center gap-1 hover:text-white"
                    >
                      <span>CONFIDENCE</span>
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('events')}
                      className="inline-flex items-center gap-1 hover:text-white"
                    >
                      <span>EVENTS</span>
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3">GEO</th>
                  <th className="px-4 py-3">LEAD EVIDENCE HEADLINE</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8 text-sm">
                {sortedCountries.map((c) => {
                  const isSelected = selectedCountry?.name === c.name;
                  const band = threatBand(c.index);
                  return (
                    <tr
                      key={c.name}
                      onClick={() => setSelectedName(c.name)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <td className="px-4 py-3 font-medium text-white/90">{c.name}</td>
                      <td className="px-4 py-3 font-mono">
                        <span className="font-semibold tabular-nums">{c.index.toFixed(2)}</span>
                        <span
                          className={`ml-2 inline-block border px-1.5 py-0.5 text-[9px] uppercase ${bandClasses(
                            band,
                          )}`}
                        >
                          {band}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums text-white/70">
                        {(c.confidence * 100).toFixed(1)}%
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums text-white/70">
                        {c.events}
                      </td>
                      <td className="px-4 py-3 font-mono text-[10px] text-white/45">
                        {c.centre ? 'PINNED' : 'UNMAPPED'}
                      </td>
                      <td className="max-w-md px-4 py-3">
                        {c.event ? (
                          <div className="flex items-center justify-between gap-3">
                            <span className="truncate text-xs text-white/75">
                              {c.event.translated_title || c.event.title}
                            </span>
                            <a
                              href={c.event.link}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              aria-label={`Open source for ${c.name}`}
                              className="shrink-0 text-white/45 hover:text-white"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          </div>
                        ) : (
                          <span className="font-mono text-[10px] text-white/35">NO RECORD</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}
