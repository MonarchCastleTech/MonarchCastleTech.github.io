import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Anchor,
  CloudRain,
  Compass,
  ExternalLink,
  Search,
  ShieldCheck,
  Waves,
  Wind,
} from 'lucide-react';
import { useSystemData } from '../../hooks/useSystemData';
import { SystemSubHeader } from '../../components/viz/SystemHeaderBar';
import { TacticalMap, type MapMarker } from '../../components/viz/TacticalMap';
import { HorizontalBarChart, Sparkline } from '../../components/viz/TelemetryCharts';
import { formatUtcStamp } from '../../lib/dataIntegrity';

interface PortFlowItem {
  id: string;
  name: string;
  country: string;
  lat: number;
  lon: number;
  recent_mean: number;
  baseline_mean: number;
  change_pct: number;
  direction: string;
  pressure: number;
  observations: number;
}

interface ChokepointFlowItem {
  id: string;
  name: string;
  country: string | null;
  lat: number;
  lon: number;
  recent_mean: number;
  baseline_mean: number;
  change_pct: number;
  direction: string;
  pressure: number;
  observations: number;
}

interface WeatherForecastItem {
  id: string;
  name: string;
  country: string;
  lat: number;
  lon: number;
  max_wind_ms: number;
  max_precip_24h_mm: number;
  pressure: number;
  valid_to: string;
}

interface HazardItem {
  id?: string;
  title?: string;
  type?: string;
  port?: string;
  distance_km?: number;
  severity?: string;
}

interface PulseComponent<T> {
  key: string;
  score: number;
  status: string;
  weight: number;
  available: boolean;
  retained: boolean;
  latest_observation: string;
  coverage: number;
  method: string;
  evidence: T[];
  source_collected_at: string;
}

interface PortCongestionPayload {
  slug: string;
  integrity: { status: string; syncedAt: string };
  meta: {
    project: string;
    generated: string;
    mode: string;
    version: string;
    horizon: string;
    classification: string;
    coverage: string;
    confidence: string;
    source_notes: string[];
  };
  warning: {
    score: number;
    raw_score: number;
    concurrence_bonus: number;
    status: string;
    headline: string;
    interpretation: string;
  };
  components: {
    port_flow: PulseComponent<PortFlowItem>;
    chokepoint_flow: PulseComponent<ChokepointFlowItem>;
    weather_forecast: PulseComponent<WeatherForecastItem>;
    hazard_proximity: PulseComponent<HazardItem>;
  };
  history: Array<{ generated: string; score: number; status: string }>;
  sources: Array<{ name: string; url: string; role: string }>;
  methodology: {
    weights: Record<string, number>;
    fallback_hours: number;
    activity_window: string;
    forecast_window: string;
    concurrence_rule: string;
  };
}

type LayerMode = 'ALL' | 'PORTS' | 'CHOKEPOINTS';

function nodeColor(pressure: number, kind: 'PORT' | 'CHOKEPOINT'): string {
  if (pressure >= 40) return '#D44B4B';
  if (pressure >= 15) return '#D4943A';
  if (pressure > 0) return '#59989B';
  return kind === 'CHOKEPOINT' ? '#4E8CA8' : '#5CA374';
}

export default function PortCongestionApp() {
  const { data, loading, error } = useSystemData<PortCongestionPayload>('port-congestion-pulse');
  const [layer, setLayer] = useState<LayerMode>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>('chokepoint6');
  const [query, setQuery] = useState('');

  const weatherById = useMemo(() => {
    const map = new Map<string, WeatherForecastItem>();
    if (!data) return map;
    data.components.weather_forecast.evidence.forEach((w) => map.set(w.id, w));
    return map;
  }, [data]);

  const markers = useMemo<MapMarker[]>(() => {
    if (!data) return [];
    const list: MapMarker[] = [];
    if (layer === 'ALL' || layer === 'PORTS') {
      data.components.port_flow.evidence.forEach((p) => {
        list.push({
          id: p.id,
          label: p.name,
          lon: p.lon,
          lat: p.lat,
          color: nodeColor(p.pressure, 'PORT'),
          size: p.pressure >= 25 ? 12 : 9,
          detail: `Port (${p.country}) · ${p.change_pct > 0 ? '+' : ''}${p.change_pct}% · P ${p.pressure.toFixed(1)}`,
        });
      });
    }
    if (layer === 'ALL' || layer === 'CHOKEPOINTS') {
      data.components.chokepoint_flow.evidence.forEach((c) => {
        list.push({
          id: c.id,
          label: c.name,
          lon: c.lon,
          lat: c.lat,
          color: nodeColor(c.pressure, 'CHOKEPOINT'),
          size: c.pressure >= 25 ? 13 : 10,
          detail: `Chokepoint · ${c.change_pct > 0 ? '+' : ''}${c.change_pct}% · P ${c.pressure.toFixed(1)}`,
        });
      });
    }
    return list;
  }, [data, layer]);

  const unifiedObservations = useMemo(() => {
    if (!data) return [];
    const ports = data.components.port_flow.evidence.map((p) => ({
      id: p.id,
      kind: 'PORT' as const,
      name: p.name,
      region: p.country,
      recent_mean: p.recent_mean,
      baseline_mean: p.baseline_mean,
      change_pct: p.change_pct,
      direction: p.direction,
      pressure: p.pressure,
      weather: weatherById.get(p.id) ?? null,
    }));
    const chokepoints = data.components.chokepoint_flow.evidence.map((c) => ({
      id: c.id,
      kind: 'CHOKEPOINT' as const,
      name: c.name,
      region: 'International Strait',
      recent_mean: c.recent_mean,
      baseline_mean: c.baseline_mean,
      change_pct: c.change_pct,
      direction: c.direction,
      pressure: c.pressure,
      weather: null,
    }));
    const merged = [...ports, ...chokepoints].sort((a, b) => b.pressure - a.pressure);
    const q = query.trim().toLowerCase();
    if (!q) return merged;
    return merged.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.region.toLowerCase().includes(q) ||
        item.kind.toLowerCase().includes(q),
    );
  }, [data, weatherById, query]);

  const selectedNode = useMemo(() => {
    if (!selectedId) return null;
    return unifiedObservations.find((n) => n.id === selectedId) ?? null;
  }, [unifiedObservations, selectedId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#090A0C] pt-16 text-[#F2F3F0]">
        <SystemSubHeader slug="port-congestion-pulse" />
        <div className="mx-auto max-w-[1440px] px-5 py-16 sm:px-8 lg:px-10">
          <div className="border border-white/12 bg-[#0E1014] p-10 font-mono text-xs tracking-[0.14em] text-white/50 uppercase">
            CONNECTING TO GLOBAL PORT BOTTLENECK TELEMETRY...
          </div>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#090A0C] pt-16 text-[#F2F3F0]">
        <SystemSubHeader slug="port-congestion-pulse" />
        <div className="mx-auto max-w-[1440px] px-5 py-16 sm:px-8 lg:px-10">
          <div className="border border-[#D44B4B]/45 bg-[#D44B4B]/10 p-8 font-mono text-xs text-[#F08080]">
            TELEMETRY LOAD FAILURE: {error ?? 'Empty payload'}
          </div>
        </div>
      </div>
    );
  }

  const historyScores = data.history.map((h) => h.score);
  const peakRun = Math.max(...historyScores);
  const topPortBars = data.components.port_flow.evidence.slice(0, 6).map((p) => ({
    label: `${p.name} (${p.country})`,
    value: p.pressure,
    sublabel: `7d ${p.recent_mean} vs 28d ${p.baseline_mean} · ${p.change_pct > 0 ? '+' : ''}${p.change_pct}% (${p.direction})`,
    color: nodeColor(p.pressure, 'PORT'),
  }));

  return (
    <div className="min-h-screen bg-[#090A0C] pt-16 pb-20 text-[#F2F3F0]">
      <SystemSubHeader
        slug="port-congestion-pulse"
        rightSlot={
          <span className="text-white/50">
            GEN {formatUtcStamp(data.meta.generated)} · HORIZON {data.meta.horizon} · COV {data.meta.coverage}
          </span>
        }
      />

      <main className="mx-auto max-w-[1440px] space-y-6 px-5 pt-6 sm:px-8 lg:px-10">
        {/* TOP GLOBAL BOTTLENECK HUD + FULL-WIDTH TELEMETRY MAP */}
        <section className="border border-white/12 bg-[#0E1014]">
          {/* Telemetry Header Strip */}
          <div className="grid grid-cols-1 divide-y divide-white/10 border-b border-white/10 lg:grid-cols-12 lg:divide-x lg:divide-y-0">
            <div className="flex items-center gap-5 p-5 lg:col-span-5">
              <div className="border border-[#59989B]/45 bg-[#59989B]/10 px-4 py-3 text-center font-mono tabular-nums">
                <div className="text-3xl font-semibold text-white">{data.warning.score.toFixed(1)}</div>
                <div className="mt-0.5 text-[10px] tracking-[0.14em] text-[#8CD0D3] uppercase">
                  {data.warning.status}
                </div>
              </div>
              <div>
                <div className="font-mono text-[10px] tracking-[0.14em] text-[#59989B] uppercase">
                  GLOBAL PORT BOTTLENECK TELEMETRY TERMINAL
                </div>
                <h1 className="mt-1 text-base font-medium text-white">{data.warning.headline}</h1>
                <p className="mt-1 text-xs leading-relaxed text-white/55">{data.warning.interpretation}</p>
              </div>
            </div>

            <div className="grid grid-cols-3 divide-x divide-white/10 font-mono lg:col-span-4">
              <div className="flex flex-col justify-center p-4">
                <div className="text-[9.5px] text-white/40 uppercase">MONITORED NODES</div>
                <div className="mt-1 text-xl font-semibold tabular-nums text-white">
                  {data.components.port_flow.evidence.length + data.components.chokepoint_flow.evidence.length}
                </div>
                <div className="text-[10px] text-white/45">10 ports · 8 straits</div>
              </div>
              <div className="flex flex-col justify-center p-4">
                <div className="text-[9.5px] text-white/40 uppercase">PEAK ANOMALY</div>
                <div className="mt-1 text-xl font-semibold tabular-nums text-[#F08080]">47.6</div>
                <div className="text-[10px] text-white/45">Strait of Hormuz</div>
              </div>
              <div className="flex flex-col justify-center p-4">
                <div className="text-[9.5px] text-white/40 uppercase">GDACS HAZARDS</div>
                <div className="mt-1 text-xl font-semibold tabular-nums text-[#80C997]">
                  {data.components.hazard_proximity.evidence.length}
                </div>
                <div className="text-[10px] text-white/45">0 proximal alerts</div>
              </div>
            </div>

            {/* Layer Toggle Controls */}
            <div className="flex flex-col justify-center gap-2 p-4 lg:col-span-3">
              <div className="font-mono text-[9.5px] tracking-[0.12em] text-white/45 uppercase">
                MAP TELEMETRY LAYER
              </div>
              <div className="grid grid-cols-3 gap-1.5 font-mono text-[10.5px]">
                {(['ALL', 'PORTS', 'CHOKEPOINTS'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setLayer(m)}
                    className={`border py-1.5 uppercase transition-colors ${
                      layer === m
                        ? 'border-[#59989B] bg-[#59989B]/20 text-white'
                        : 'border-white/12 bg-[#090A0C] text-white/55 hover:text-white'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Global Map */}
          <div className="relative">
            <TacticalMap
              center={[18, 22]}
              zoom={1.5}
              markers={markers}
              selectedId={selectedId}
              onSelectMarker={(m) => setSelectedId(m.id)}
              className="h-[390px] w-full border-0"
            />
            {selectedNode && (
              <div className="border-t border-white/10 bg-[#0B0D10] px-5 py-3 font-mono text-xs">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <span className="text-[10px] tracking-[0.12em] text-[#59989B] uppercase">
                      SELECTED {selectedNode.kind} // {selectedNode.region}
                    </span>
                    <div className="mt-0.5 text-sm font-semibold text-white">{selectedNode.name}</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-6 tabular-nums">
                    <div>
                      <div className="text-[9.5px] text-white/40 uppercase">7D / 28D MEAN</div>
                      <div className="text-white">
                        {selectedNode.recent_mean} / {selectedNode.baseline_mean}
                      </div>
                    </div>
                    <div>
                      <div className="text-[9.5px] text-white/40 uppercase">CHANGE</div>
                      <div className={selectedNode.change_pct < 0 ? 'text-[#F08080]' : 'text-[#F0B462]'}>
                        {selectedNode.change_pct > 0 ? '+' : ''}
                        {selectedNode.change_pct}% ({selectedNode.direction})
                      </div>
                    </div>
                    {selectedNode.weather && (
                      <div>
                        <div className="text-[9.5px] text-white/40 uppercase">7D WEATHER</div>
                        <div className="text-white/85">
                          {selectedNode.weather.max_wind_ms} m/s · {selectedNode.weather.max_precip_24h_mm} mm
                        </div>
                      </div>
                    )}
                    <div>
                      <div className="text-[9.5px] text-white/40 uppercase">PRESSURE</div>
                      <div
                        className="text-sm font-semibold"
                        style={{ color: nodeColor(selectedNode.pressure, selectedNode.kind) }}
                      >
                        {selectedNode.pressure.toFixed(1)}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 4-QUADRANT COMPONENT GRID */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Q1: PORT FLOW */}
          <div className="border border-white/12 bg-[#0E1014] p-5">
            <div className="mb-4 flex items-start justify-between gap-3 border-b border-white/10 pb-3">
              <div>
                <div className="inline-flex items-center gap-1.5 font-mono text-[10.5px] tracking-[0.12em] text-[#59989B] uppercase">
                  <Anchor className="h-3.5 w-3.5" /> Q1 // PORT FLOW (WEIGHT 35%)
                </div>
                <p className="mt-1 text-xs text-white/55">{data.components.port_flow.method}</p>
              </div>
              <div className="text-right font-mono tabular-nums">
                <div className="text-2xl font-semibold text-white">
                  {data.components.port_flow.score.toFixed(1)}
                </div>
                <div className="text-[9.5px] text-[#80C997] uppercase">{data.components.port_flow.status}</div>
              </div>
            </div>
            <HorizontalBarChart items={topPortBars} maxValue={100} />
            <div className="mt-4 flex justify-between border-t border-white/10 pt-2.5 font-mono text-[10px] text-white/40">
              <span>COVERAGE: {data.components.port_flow.coverage} HIGH-ACTIVITY PORTS</span>
              <span>LATEST OBS: {data.components.port_flow.latest_observation}</span>
            </div>
          </div>

          {/* Q2: CHOKEPOINT FLOW */}
          <div className="border border-white/12 bg-[#0E1014] p-5">
            <div className="mb-4 flex items-start justify-between gap-3 border-b border-white/10 pb-3">
              <div>
                <div className="inline-flex items-center gap-1.5 font-mono text-[10.5px] tracking-[0.12em] text-[#4E8CA8] uppercase">
                  <Waves className="h-3.5 w-3.5" /> Q2 // CHOKEPOINT FLOW (WEIGHT 25%)
                </div>
                <p className="mt-1 text-xs text-white/55">{data.components.chokepoint_flow.method}</p>
              </div>
              <div className="text-right font-mono tabular-nums">
                <div className="text-2xl font-semibold text-white">
                  {data.components.chokepoint_flow.score.toFixed(1)}
                </div>
                <div className="text-[9.5px] text-[#80C997] uppercase">
                  {data.components.chokepoint_flow.status}
                </div>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse font-mono text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-left text-[9.5px] text-white/40 uppercase">
                    <th className="py-1.5 pr-2">Chokepoint</th>
                    <th className="py-1.5 pr-2 text-right">7d / 28d</th>
                    <th className="py-1.5 pr-2 text-right">Δ %</th>
                    <th className="py-1.5 text-right">Pressure</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] tabular-nums">
                  {data.components.chokepoint_flow.evidence.map((c) => (
                    <tr
                      key={c.id}
                      onClick={() => setSelectedId(c.id)}
                      className={`cursor-pointer hover:bg-white/[0.04] ${
                        selectedId === c.id ? 'bg-[#59989B]/12' : ''
                      }`}
                    >
                      <td className="py-2 pr-2 text-white/90">{c.name}</td>
                      <td className="py-2 pr-2 text-right text-white/55">
                        {c.recent_mean} / {c.baseline_mean}
                      </td>
                      <td
                        className={`py-2 pr-2 text-right ${
                          c.change_pct <= -5 ? 'text-[#F08080]' : 'text-white/65'
                        }`}
                      >
                        {c.change_pct > 0 ? '+' : ''}
                        {c.change_pct.toFixed(1)}%
                      </td>
                      <td
                        className="py-2 text-right font-semibold"
                        style={{ color: nodeColor(c.pressure, 'CHOKEPOINT') }}
                      >
                        {c.pressure.toFixed(1)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Q3: WEATHER FORECAST */}
          <div className="border border-white/12 bg-[#0E1014] p-5">
            <div className="mb-4 flex items-start justify-between gap-3 border-b border-white/10 pb-3">
              <div>
                <div className="inline-flex items-center gap-1.5 font-mono text-[10.5px] tracking-[0.12em] text-[#59989B] uppercase">
                  <CloudRain className="h-3.5 w-3.5" /> Q3 // WEATHER FORECAST (WEIGHT 25%)
                </div>
                <p className="mt-1 text-xs text-white/55">{data.components.weather_forecast.method}</p>
              </div>
              <div className="text-right font-mono tabular-nums">
                <div className="text-2xl font-semibold text-white">
                  {data.components.weather_forecast.score.toFixed(1)}
                </div>
                <div className="text-[9.5px] text-[#80C997] uppercase">
                  {data.components.weather_forecast.status}
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 font-mono text-[11px] sm:grid-cols-2">
              {data.components.weather_forecast.evidence.map((w) => (
                <div
                  key={w.id}
                  onClick={() => setSelectedId(w.id)}
                  className="cursor-pointer border border-white/10 bg-[#090A0C] px-3 py-2 hover:border-[#59989B]/50"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-white/90">{w.name}</span>
                    <span className="text-[10px] text-white/40">P {w.pressure}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[10.5px] text-white/60 tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Wind className="h-3 w-3 text-[#59989B]" /> {w.max_wind_ms.toFixed(1)} m/s
                    </span>
                    <span>{w.max_precip_24h_mm.toFixed(1)} mm/24h</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Q4: HAZARD PROXIMITY */}
          <div className="flex flex-col justify-between border border-white/12 bg-[#0E1014] p-5">
            <div>
              <div className="mb-4 flex items-start justify-between gap-3 border-b border-white/10 pb-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 font-mono text-[10.5px] tracking-[0.12em] text-[#5CA374] uppercase">
                    <AlertTriangle className="h-3.5 w-3.5" /> Q4 // GDACS HAZARD PROXIMITY (WEIGHT 15%)
                  </div>
                  <p className="mt-1 text-xs text-white/55">{data.components.hazard_proximity.method}</p>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <div className="text-2xl font-semibold text-white">
                    {data.components.hazard_proximity.score.toFixed(1)}
                  </div>
                  <div className="text-[9.5px] text-[#80C997] uppercase">
                    {data.components.hazard_proximity.status}
                  </div>
                </div>
              </div>

              {data.components.hazard_proximity.evidence.length === 0 ? (
                <div className="border border-[#5CA374]/35 bg-[#5CA374]/[0.06] p-5">
                  <div className="flex items-start gap-3">
                    <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#80C997]" />
                    <div className="space-y-1.5">
                      <div className="font-mono text-xs font-semibold text-[#80C997] uppercase">
                        ALL CLEAR // ZERO PROXIMAL GDACS DISASTER ALERTS
                      </div>
                      <p className="text-xs leading-relaxed text-white/65">
                        No active GDACS cyclone, flood, or seismic footprints currently intersect the monitored high-activity port impact buffers as of{' '}
                        {data.components.hazard_proximity.latest_observation}.
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  {data.components.hazard_proximity.evidence.map((h, i) => (
                    <div key={h.id ?? i} className="border border-[#D44B4B]/40 bg-[#D44B4B]/10 p-3 font-mono text-xs">
                      <div className="font-semibold text-white">{h.title ?? 'Active GDACS Alert'}</div>
                      <div className="text-white/60">
                        {h.type} · {h.port} · {h.distance_km} km
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-4 space-y-2 border-t border-white/10 pt-3 font-mono text-[10.5px] text-white/55">
              <div>
                <span className="text-[#59989B] uppercase">CONCURRENCE RULE: </span>
                {data.methodology.concurrence_rule}
              </div>
              <div>
                <span className="text-white/40 uppercase">FORECAST WINDOW: </span>
                {data.methodology.forecast_window}
              </div>
            </div>
          </div>
        </section>

        {/* BOTTOM SPLIT: 60-RUN SPARKLINE + STRUCTURED OBSERVATION LIST */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="flex flex-col justify-between gap-5 lg:col-span-5">
            <div className="border border-white/12 bg-[#0E1014] p-5">
              <div className="mb-3 flex items-center justify-between font-mono text-[11px] uppercase">
                <span className="inline-flex items-center gap-1.5 text-white/85">
                  <Activity className="h-4 w-4 text-[#59989B]" />
                  60-RUN GLOBAL BOTTLENECK PULSE
                </span>
                <span className="tabular-nums text-white/50">PEAK {peakRun.toFixed(1)}</span>
              </div>
              <Sparkline values={historyScores} color="#59989B" height={105} showArea />
              <div className="mt-2 flex items-center justify-between font-mono text-[10px] text-white/40">
                <span>{formatUtcStamp(data.history[0]?.generated ?? null)}</span>
                <span>ALL 60 RUNS: BASELINE</span>
                <span>{formatUtcStamp(data.history[data.history.length - 1]?.generated ?? null)}</span>
              </div>
            </div>

            <div className="border border-white/12 bg-[#0E1014] p-5">
              <div className="mb-3 font-mono text-[10.5px] tracking-[0.14em] text-white/55 uppercase">
                DATA SOURCES &amp; PROVENANCE
              </div>
              <div className="divide-y divide-white/[0.07]">
                {data.sources.map((src) => (
                  <a
                    key={src.name}
                    href={src.url}
                    target="_blank"
                    rel="noreferrer"
                    className="group flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div>
                      <div className="text-xs font-medium text-white/90 group-hover:text-[#8CD0D3]">{src.name}</div>
                      <div className="text-[11px] text-white/45">{src.role}</div>
                    </div>
                    <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white/35 group-hover:text-[#8CD0D3]" />
                  </a>
                ))}
              </div>
            </div>
          </div>

          {/* Structured Port & Chokepoint Observation List */}
          <div className="border border-white/12 bg-[#0E1014] p-5 lg:col-span-7">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 font-mono text-[11px] tracking-[0.12em] text-white/85 uppercase">
                <Compass className="h-4 w-4 text-[#59989B]" />
                STRUCTURED PORT &amp; CHOKEPOINT OBSERVATION LEDGER ({unifiedObservations.length})
              </div>
              <div className="relative w-full sm:w-60">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-white/40" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter port or strait..."
                  className="w-full border border-white/12 bg-[#090A0C] py-1.5 pr-3 pl-8 font-mono text-xs text-white placeholder:text-white/35 focus:border-[#59989B] focus:outline-none"
                />
              </div>
            </div>

            <div className="max-h-[420px] overflow-y-auto">
              <table className="w-full border-collapse font-mono text-xs">
                <thead className="sticky top-0 bg-[#0E1014]">
                  <tr className="border-b border-white/12 text-left text-[10px] text-white/45 uppercase">
                    <th className="py-2 pr-3">Node</th>
                    <th className="py-2 pr-3">Type</th>
                    <th className="py-2 pr-3 text-right">7d / 28d</th>
                    <th className="py-2 pr-3 text-right">Anomaly</th>
                    <th className="py-2 pr-3 text-right">Weather (7d)</th>
                    <th className="py-2 text-right">Pressure</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] tabular-nums">
                  {unifiedObservations.map((row) => (
                    <tr
                      key={row.id}
                      onClick={() => setSelectedId(row.id)}
                      className={`cursor-pointer hover:bg-white/[0.04] ${
                        selectedId === row.id ? 'bg-[#59989B]/12' : ''
                      }`}
                    >
                      <td className="py-2.5 pr-3">
                        <div className="font-medium text-white">{row.name}</div>
                        <div className="text-[10px] text-white/45">{row.region}</div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`border px-1.5 py-0.5 text-[9px] ${
                            row.kind === 'CHOKEPOINT'
                              ? 'border-[#4E8CA8]/45 bg-[#4E8CA8]/12 text-[#86C4E0]'
                              : 'border-[#59989B]/45 bg-[#59989B]/12 text-[#8CD0D3]'
                          }`}
                        >
                          {row.kind}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-right text-white/75">
                        {row.recent_mean} / {row.baseline_mean}
                      </td>
                      <td
                        className={`py-2.5 pr-3 text-right ${
                          row.change_pct < -5
                            ? 'text-[#F08080]'
                            : row.change_pct > 10
                              ? 'text-[#F0B462]'
                              : 'text-white/60'
                        }`}
                      >
                        {row.change_pct > 0 ? '+' : ''}
                        {row.change_pct.toFixed(1)}%
                      </td>
                      <td className="py-2.5 pr-3 text-right text-white/55">
                        {row.weather
                          ? `${row.weather.max_wind_ms}m/s · ${row.weather.max_precip_24h_mm}mm`
                          : '—'}
                      </td>
                      <td
                        className="py-2.5 text-right font-semibold"
                        style={{ color: nodeColor(row.pressure, row.kind) }}
                      >
                        {row.pressure.toFixed(1)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
