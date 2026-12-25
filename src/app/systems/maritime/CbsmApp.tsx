import { useMemo, useState } from 'react';
import {
  Activity,
  Anchor,
  CloudRain,
  ExternalLink,
  Flame,
  Radar,
  Scale,
  Shield,
  Wind,
} from 'lucide-react';
import { useSystemData } from '../../hooks/useSystemData';
import { SystemSubHeader } from '../../components/viz/SystemHeaderBar';
import { TacticalMap, type MapMarker, type MapRouteLine } from '../../components/viz/TacticalMap';
import { RadialMeter, Sparkline } from '../../components/viz/TelemetryCharts';
import { formatUtcStamp } from '../../lib/dataIntegrity';

interface PortEvidence {
  id: string;
  name: string;
  country: string;
  basin: string;
  lat: number | null;
  lon: number | null;
  recent_mean: number;
  baseline_mean: number;
  change_pct: number;
  direction: string;
  reliability: number;
  pressure: number;
  observations: number;
  latest: string;
}

interface NatoEvidence {
  date: string;
  title: string;
  url: string;
  region_terms: string[];
  posture_terms: string[];
  weight: number;
  age_days: number;
}

interface SanctionsEvidence {
  title: string;
  action: string;
  date: string;
  url: string;
  region_terms: string[];
  posture_terms: string[];
  weight: number;
  age_days: number;
}

interface CommodityEvidence {
  id: string;
  label: string;
  score: number;
  latest_date: string;
  latest_value: number;
  change_pct: number;
  direction: string;
  robust_z: number;
  source_url: string;
}

interface WeatherEvidence {
  id: string;
  name: string;
  country: string;
  basin: string;
  max_wind_ms: number;
  max_precip_24h_mm: number;
  pressure: number;
  valid_to: string;
}

interface BaseComponent<T> {
  key: string;
  score: number;
  status: string;
  weight: number;
  available: boolean;
  retained: boolean;
  coverage: number;
  method: string;
  latest_observation?: string;
  current_14d_weekly_equivalent?: number;
  baseline_weekly_median?: number;
  anomaly_z?: number;
  evidence: T[];
  source_collected_at: string;
}

interface CbsmPayload {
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
    maritime_flow: BaseComponent<PortEvidence>;
    nato_posture: BaseComponent<NatoEvidence>;
    regional_sanctions: BaseComponent<SanctionsEvidence>;
    commodity_dislocation: BaseComponent<CommodityEvidence>;
    port_weather: BaseComponent<WeatherEvidence>;
  };
  history: Array<{ generated: string; score: number; status: string }>;
  sources: Array<{ name: string; url: string; role: string }>;
  methodology: {
    weights: Record<string, number>;
    fallback_hours: number;
    flow_window: string;
    institutional_window: string;
    concurrence_rule: string;
  };
}

type ComponentTab =
  | 'maritime_flow'
  | 'nato_posture'
  | 'regional_sanctions'
  | 'commodity_dislocation'
  | 'port_weather';

const CORRIDOR_ROUTES: MapRouteLine[] = [
  {
    id: 'black-sea-export',
    coordinates: [
      [37.8087, 44.7235], // Novorossiysk
      [33.8, 43.2],
      [29.0915, 41.1693], // Bosphorus Strait
      [28.6484, 44.1317], // Constanța
    ],
    color: '#4E8CA8',
  },
  {
    id: 'trans-caspian-corridor',
    coordinates: [
      [49.7325, 40.2846], // Baku
      [51.2286, 43.6024], // Aktau
      [53.0062, 40.0096], // Turkmenbashi
    ],
    color: '#D4943A',
  },
  {
    id: 'south-caspian-spur',
    coordinates: [
      [49.7325, 40.2846], // Baku
      [49.47, 37.4752], // Anzali
      [51.5086, 36.6551], // Nowshahr
      [53.3653, 36.8507], // Amirabad
    ],
    color: '#C95A5A',
  },
];

function statusBadgeClass(status: string): string {
  const s = status.toUpperCase();
  if (s === 'CRITICAL' || s === 'HIGH') {
    return 'border-[#D44B4B]/50 bg-[#D44B4B]/15 text-[#F08080]';
  }
  if (s === 'ELEVATED') {
    return 'border-[#D4943A]/55 bg-[#D4943A]/15 text-[#F0B462]';
  }
  if (s === 'WATCH') {
    return 'border-[#4E8CA8]/55 bg-[#4E8CA8]/15 text-[#7FC0DD]';
  }
  return 'border-[#5CA374]/45 bg-[#5CA374]/12 text-[#80C997]';
}

function pressureColor(pressure: number): string {
  if (pressure >= 60) return '#D44B4B';
  if (pressure >= 25) return '#D4943A';
  if (pressure > 0) return '#4E8CA8';
  return '#586472';
}

export default function CbsmApp() {
  const { data, loading, error } = useSystemData<CbsmPayload>('caspian-black-sea-monitor');
  const [activeTab, setActiveTab] = useState<ComponentTab>('maritime_flow');
  const [basinFilter, setBasinFilter] = useState<'ALL' | 'Black Sea' | 'Caspian Sea'>('ALL');
  const [selectedPortId, setSelectedPortId] = useState<string | null>('port833');

  const markers = useMemo<MapMarker[]>(() => {
    if (!data) return [];
    const portMarkers: MapMarker[] = data.components.maritime_flow.evidence
      .filter((p): p is PortEvidence & { lat: number; lon: number } => p.lat !== null && p.lon !== null)
      .map((p) => ({
        id: p.id,
        label: p.name,
        lon: p.lon,
        lat: p.lat,
        color: pressureColor(p.pressure),
        size: p.pressure >= 60 ? 13 : p.pressure >= 15 ? 11 : 9,
        detail: `${p.basin} · Pressure ${p.pressure.toFixed(1)} · Δ ${p.change_pct > 0 ? '+' : ''}${p.change_pct}%`,
      }));
    return portMarkers;
  }, [data]);

  const selectedPort = useMemo(() => {
    if (!data || !selectedPortId) return null;
    return data.components.maritime_flow.evidence.find((p) => p.id === selectedPortId) ?? null;
  }, [data, selectedPortId]);

  const filteredPorts = useMemo(() => {
    if (!data) return [];
    const list = data.components.maritime_flow.evidence;
    if (basinFilter === 'ALL') return list;
    return list.filter((p) => p.basin.toLowerCase().includes(basinFilter.toLowerCase()));
  }, [data, basinFilter]);

  const uniqueNato = useMemo(() => {
    if (!data) return [];
    const seen = new Set<string>();
    return data.components.nato_posture.evidence.filter((item) => {
      const key = `${item.date}|${item.title}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [data]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#090A0C] pt-16 text-[#F2F3F0]">
        <SystemSubHeader slug="caspian-black-sea-monitor" />
        <div className="mx-auto max-w-[1440px] px-5 py-16 sm:px-8 lg:px-10">
          <div className="border border-white/12 bg-[#0E1014] p-10 font-mono text-xs tracking-[0.14em] text-white/50 uppercase">
            INITIALIZING DUAL-BASIN CORRIDOR RADAR TELEMETRY...
          </div>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#090A0C] pt-16 text-[#F2F3F0]">
        <SystemSubHeader slug="caspian-black-sea-monitor" />
        <div className="mx-auto max-w-[1440px] px-5 py-16 sm:px-8 lg:px-10">
          <div className="border border-[#D44B4B]/45 bg-[#D44B4B]/10 p-8 font-mono text-xs text-[#F08080]">
            TELEMETRY LOAD FAILURE: {error ?? 'Empty payload'}
          </div>
        </div>
      </div>
    );
  }

  const historyScores = data.history.map((h) => h.score);
  const histMin = Math.min(...historyScores);
  const histMax = Math.max(...historyScores);
  const watchRuns = data.history.filter((h) => h.status === 'WATCH').length;
  const elevatedPorts = data.components.maritime_flow.evidence.filter((p) => p.pressure >= 40).length;

  const tabs: Array<{
    key: ComponentTab;
    label: string;
    icon: typeof Anchor;
    score: number;
    status: string;
    weight: number;
    coverage: number;
  }> = [
    {
      key: 'maritime_flow',
      label: 'Maritime Flow',
      icon: Anchor,
      score: data.components.maritime_flow.score,
      status: data.components.maritime_flow.status,
      weight: data.components.maritime_flow.weight,
      coverage: data.components.maritime_flow.coverage,
    },
    {
      key: 'nato_posture',
      label: 'NATO Posture',
      icon: Shield,
      score: data.components.nato_posture.score,
      status: data.components.nato_posture.status,
      weight: data.components.nato_posture.weight,
      coverage: data.components.nato_posture.coverage,
    },
    {
      key: 'regional_sanctions',
      label: 'OFAC Sanctions',
      icon: Scale,
      score: data.components.regional_sanctions.score,
      status: data.components.regional_sanctions.status,
      weight: data.components.regional_sanctions.weight,
      coverage: data.components.regional_sanctions.coverage,
    },
    {
      key: 'commodity_dislocation',
      label: 'Commodities',
      icon: Flame,
      score: data.components.commodity_dislocation.score,
      status: data.components.commodity_dislocation.status,
      weight: data.components.commodity_dislocation.weight,
      coverage: data.components.commodity_dislocation.coverage,
    },
    {
      key: 'port_weather',
      label: 'Port Weather',
      icon: CloudRain,
      score: data.components.port_weather.score,
      status: data.components.port_weather.status,
      weight: data.components.port_weather.weight,
      coverage: data.components.port_weather.coverage,
    },
  ];

  const activeComp = data.components[activeTab];

  return (
    <div className="min-h-screen bg-[#090A0C] pt-16 pb-20 text-[#F2F3F0]">
      <SystemSubHeader
        slug="caspian-black-sea-monitor"
        rightSlot={
          <span className="text-white/50">
            GEN {formatUtcStamp(data.meta.generated)} · COV {data.meta.coverage} · {data.meta.confidence}
          </span>
        }
      />

      <main className="mx-auto max-w-[1440px] space-y-6 px-5 pt-6 sm:px-8 lg:px-10">
        {/* TOP RADAR DECK: 8-COL DUAL-BASIN MAP + 4-COL RADIAL WARNING CORE */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Map Container */}
          <div className="flex flex-col border border-white/12 bg-[#0E1014] lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
              <div className="flex items-center gap-2.5">
                <Radar className="h-4 w-4 text-[#4E8CA8]" />
                <span className="font-mono text-[11px] font-medium tracking-[0.14em] text-white/90 uppercase">
                  DUAL-BASIN CORRIDOR WARNING RADAR // BLACK SEA &amp; CASPIAN SEA
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-4 font-mono text-[10px] text-white/55 uppercase">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-0.5 w-4 bg-[#4E8CA8]" />
                  Novorossiysk–Bosphorus–Constanța
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-0.5 w-4 bg-[#D4943A]" />
                  Baku–Aktau–Turkmenbashi
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-0.5 w-4 bg-[#C95A5A]" />
                  South Caspian
                </span>
              </div>
            </div>

            <div className="relative">
              <TacticalMap
                center={[38.5, 43.0]}
                zoom={4.0}
                markers={markers}
                lines={CORRIDOR_ROUTES}
                selectedId={selectedPortId}
                onSelectMarker={(m) => setSelectedPortId(m.id)}
                className="h-[430px] w-full border-0"
              />
              {/* Corner legend */}
              <div className="pointer-events-none absolute bottom-3 left-3 border border-white/12 bg-[#090A0C]/90 px-3 py-2 font-mono text-[10px] text-white/70">
                <div className="mb-1 text-white/40 uppercase">PORT PRESSURE INDEX</div>
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 bg-[#D44B4B]" /> ≥60
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 bg-[#D4943A]" /> 25–59
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 bg-[#4E8CA8]" /> 1–24
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 bg-[#586472]" /> 0 / NA
                  </span>
                </div>
              </div>
            </div>

            {/* Pinned Selected Port Strip */}
            <div className="border-t border-white/10 bg-[#0B0D10] px-4 py-3">
              {selectedPort ? (
                <div className="flex flex-wrap items-center justify-between gap-4 font-mono text-xs">
                  <div>
                    <span className="text-[10px] tracking-[0.12em] text-[#4E8CA8] uppercase">
                      LOCKED NODE // {selectedPort.basin}
                    </span>
                    <div className="mt-0.5 flex items-baseline gap-2.5">
                      <span className="text-sm font-semibold text-white">{selectedPort.name}</span>
                      <span className="text-[11px] text-white/50">{selectedPort.country}</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-4 gap-5 text-right tabular-nums">
                    <div>
                      <div className="text-[9.5px] text-white/40 uppercase">7D / 28D MEAN</div>
                      <div className="text-white/90">
                        {selectedPort.recent_mean} / {selectedPort.baseline_mean}
                      </div>
                    </div>
                    <div>
                      <div className="text-[9.5px] text-white/40 uppercase">ANOMALY</div>
                      <div
                        className={
                          selectedPort.change_pct < 0
                            ? 'text-[#F08080]'
                            : selectedPort.change_pct > 0
                              ? 'text-[#F0B462]'
                              : 'text-white/60'
                        }
                      >
                        {selectedPort.change_pct > 0 ? '+' : ''}
                        {selectedPort.change_pct}% ({selectedPort.direction})
                      </div>
                    </div>
                    <div>
                      <div className="text-[9.5px] text-white/40 uppercase">RELIABILITY</div>
                      <div className="text-white/85">{Math.round(selectedPort.reliability * 100)}%</div>
                    </div>
                    <div>
                      <div className="text-[9.5px] text-white/40 uppercase">PRESSURE</div>
                      <div className="font-semibold" style={{ color: pressureColor(selectedPort.pressure) }}>
                        {selectedPort.pressure.toFixed(1)}
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="font-mono text-xs text-white/45">
                  Select a corridor port marker on the map to inspect AIS call volume and shrinkage reliability.
                </p>
              )}
            </div>
          </div>

          {/* Right: Warning Radar Core */}
          <div className="flex flex-col justify-between border border-white/12 bg-[#0E1014] p-5 lg:col-span-4">
            <div>
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <span className="font-mono text-[10.5px] tracking-[0.14em] text-white/50 uppercase">
                  COMPOSITE WARNING RADAR
                </span>
                <span className={`border px-2 py-0.5 font-mono text-[10px] uppercase ${statusBadgeClass(data.warning.status)}`}>
                  {data.warning.status}
                </span>
              </div>

              <div className="my-5 flex flex-col items-center">
                <RadialMeter
                  value={data.warning.score}
                  max={100}
                  label={data.warning.status}
                  sublabel={`RAW ${data.warning.raw_score.toFixed(1)} · CONCURRENCE +${data.warning.concurrence_bonus}`}
                  color="#D4943A"
                />
              </div>

              <h1 className="text-base font-medium leading-snug text-white">{data.warning.headline}</h1>
              <p className="mt-2 text-xs leading-relaxed text-white/60">{data.warning.interpretation}</p>
            </div>

            <div className="mt-5 space-y-3 border-t border-white/10 pt-4 font-mono">
              <div className="grid grid-cols-2 gap-2.5 text-[11px]">
                <div className="border border-white/10 bg-[#090A0C] p-2.5">
                  <div className="text-[9.5px] text-white/40 uppercase">HORIZON</div>
                  <div className="mt-0.5 text-white/90">{data.meta.horizon}</div>
                </div>
                <div className="border border-white/10 bg-[#090A0C] p-2.5">
                  <div className="text-[9.5px] text-white/40 uppercase">HIGH-PRESSURE PORTS</div>
                  <div className="mt-0.5 tabular-nums text-[#F0B462]">
                    {elevatedPorts} / {data.components.maritime_flow.coverage}
                  </div>
                </div>
                <div className="border border-white/10 bg-[#090A0C] p-2.5">
                  <div className="text-[9.5px] text-white/40 uppercase">FLOW WINDOW</div>
                  <div className="mt-0.5 text-white/80">7d vs prior 28d</div>
                </div>
                <div className="border border-white/10 bg-[#090A0C] p-2.5">
                  <div className="text-[9.5px] text-white/40 uppercase">RETENTION FALLBACK</div>
                  <div className="mt-0.5 tabular-nums text-white/80">{data.methodology.fallback_hours}h cap</div>
                </div>
              </div>

              <div className="border border-[#4E8CA8]/30 bg-[#4E8CA8]/[0.07] px-3 py-2 text-[10.5px] leading-relaxed text-white/70">
                <span className="text-[#7FC0DD]">CONCURRENCE RULE: </span>
                {data.methodology.concurrence_rule}
              </div>
            </div>
          </div>
        </section>

        {/* INTERACTIVE 5-COMPONENT TELEMETRY TABS */}
        <section className="border border-white/12 bg-[#0E1014]">
          <div className="grid grid-cols-2 border-b border-white/12 sm:grid-cols-5">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`flex flex-col items-start gap-2 border-r border-b border-white/10 p-4 text-left transition-colors last:border-r-0 sm:border-b-0 ${
                    isActive
                      ? 'bg-[#141820] text-white shadow-[inset_0_2px_0_0_#4E8CA8]'
                      : 'bg-[#0B0D10] text-white/60 hover:bg-[#101319] hover:text-white/90'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] tracking-[0.08em] uppercase">
                      <Icon className="h-3.5 w-3.5 text-[#4E8CA8]" />
                      {tab.label}
                    </span>
                    <span className="font-mono text-[10px] text-white/40 tabular-nums">
                      {Math.round(tab.weight * 100)}%
                    </span>
                  </div>
                  <div className="flex w-full items-baseline justify-between gap-2">
                    <span className="font-mono text-xl font-semibold tabular-nums text-white">
                      {tab.score.toFixed(1)}
                    </span>
                    <span className={`border px-1.5 py-0.5 font-mono text-[9px] uppercase ${statusBadgeClass(tab.status)}`}>
                      {tab.status}
                    </span>
                  </div>
                  <div className="h-1 w-full bg-white/[0.07]">
                    <div
                      className="h-full bg-[#4E8CA8]"
                      style={{ width: `${Math.min(100, Math.max(2, tab.score))}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Component Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#0B0D10] px-5 py-3">
            <div className="font-mono text-[11px] text-white/75">
              <span className="text-[#4E8CA8] uppercase">METHOD // </span>
              {activeComp.method}
            </div>
            <div className="flex items-center gap-4 font-mono text-[10.5px] text-white/45 uppercase tabular-nums">
              <span>COVERAGE: {activeComp.coverage}</span>
              <span>WEIGHT: {(activeComp.weight * 100).toFixed(0)}%</span>
              <span>CONTRIBUTION: +{(activeComp.score * activeComp.weight).toFixed(1)}</span>
            </div>
          </div>

          {/* Tab Body */}
          <div className="p-5">
            {activeTab === 'maritime_flow' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5 font-mono text-[11px]">
                    {(['ALL', 'Black Sea', 'Caspian Sea'] as const).map((b) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => setBasinFilter(b)}
                        className={`border px-3 py-1 uppercase transition-colors ${
                          basinFilter === b
                            ? 'border-[#4E8CA8] bg-[#4E8CA8]/20 text-white'
                            : 'border-white/12 bg-[#090A0C] text-white/55 hover:text-white'
                        }`}
                      >
                        {b}
                      </button>
                    ))}
                  </div>
                  <span className="font-mono text-[10.5px] text-white/45 uppercase">
                    LATEST OBSERVATION: {data.components.maritime_flow.latest_observation ?? 'N/A'} · CLICK ROW TO LOCATE ON RADAR
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full border-collapse font-mono text-xs">
                    <thead>
                      <tr className="border-b border-white/12 text-left text-[10px] tracking-[0.1em] text-white/45 uppercase">
                        <th className="py-2.5 pr-4">Port / Gateway</th>
                        <th className="py-2.5 pr-4">Basin</th>
                        <th className="py-2.5 pr-4 text-right">7d Mean</th>
                        <th className="py-2.5 pr-4 text-right">28d Base</th>
                        <th className="py-2.5 pr-4 text-right">Change</th>
                        <th className="py-2.5 pr-4 text-right">Reliability</th>
                        <th className="py-2.5 text-right">Pressure</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06] tabular-nums">
                      {filteredPorts.map((p) => {
                        const isSel = selectedPortId === p.id;
                        return (
                          <tr
                            key={p.id}
                            onClick={() => {
                              if (p.lat !== null && p.lon !== null) setSelectedPortId(p.id);
                            }}
                            className={`transition-colors ${
                              p.lat !== null ? 'cursor-pointer hover:bg-white/[0.04]' : 'opacity-85'
                            } ${isSel ? 'bg-[#4E8CA8]/12' : ''}`}
                          >
                            <td className="py-2.5 pr-4">
                              <div className="font-medium text-white/95">{p.name}</div>
                              <div className="text-[10px] text-white/45">
                                {p.country}
                                {p.lat === null ? ' · Gateway (no single point coord)' : ''}
                              </div>
                            </td>
                            <td className="py-2.5 pr-4 text-white/65">{p.basin}</td>
                            <td className="py-2.5 pr-4 text-right text-white/90">{p.recent_mean.toFixed(1)}</td>
                            <td className="py-2.5 pr-4 text-right text-white/55">{p.baseline_mean.toFixed(1)}</td>
                            <td className="py-2.5 pr-4 text-right">
                              <span
                                className={
                                  p.direction === 'shortfall'
                                    ? 'text-[#F08080]'
                                    : p.direction === 'surge' && p.change_pct > 15
                                      ? 'text-[#F0B462]'
                                      : 'text-white/60'
                                }
                              >
                                {p.change_pct > 0 ? '+' : ''}
                                {p.change_pct.toFixed(1)}%
                              </span>
                            </td>
                            <td className="py-2.5 pr-4 text-right text-white/70">
                              {Math.round(p.reliability * 100)}%
                            </td>
                            <td className="py-2.5 text-right">
                              <div className="inline-flex items-center justify-end gap-2">
                                <div className="h-1.5 w-16 bg-white/[0.07]">
                                  <div
                                    className="h-full"
                                    style={{
                                      width: `${Math.min(100, p.pressure)}%`,
                                      backgroundColor: pressureColor(p.pressure),
                                    }}
                                  />
                                </div>
                                <span
                                  className="w-9 text-right font-semibold"
                                  style={{ color: pressureColor(p.pressure) }}
                                >
                                  {p.pressure.toFixed(1)}
                                </span>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeTab === 'nato_posture' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 font-mono">
                  <div className="border border-white/10 bg-[#090A0C] p-3.5">
                    <div className="text-[10px] text-white/40 uppercase">14D WEEKLY EQUIVALENT</div>
                    <div className="mt-1 text-xl font-semibold tabular-nums text-white">
                      {data.components.nato_posture.current_14d_weekly_equivalent ?? 'N/A'}
                    </div>
                  </div>
                  <div className="border border-white/10 bg-[#090A0C] p-3.5">
                    <div className="text-[10px] text-white/40 uppercase">12-WEEK BASELINE MEDIAN</div>
                    <div className="mt-1 text-xl font-semibold tabular-nums text-white/80">
                      {data.components.nato_posture.baseline_weekly_median ?? 'N/A'}
                    </div>
                  </div>
                  <div className="border border-white/10 bg-[#090A0C] p-3.5">
                    <div className="text-[10px] text-white/40 uppercase">ANOMALY Z-SCORE</div>
                    <div className="mt-1 text-xl font-semibold tabular-nums text-[#7FC0DD]">
                      {data.components.nato_posture.anomaly_z !== undefined
                        ? `${data.components.nato_posture.anomaly_z >= 0 ? '+' : ''}${data.components.nato_posture.anomaly_z.toFixed(2)}σ`
                        : 'N/A'}
                    </div>
                  </div>
                </div>

                <div className="divide-y divide-white/[0.07] border border-white/10 bg-[#090A0C]">
                  {uniqueNato.map((item) => (
                    <div key={`${item.date}-${item.url}`} className="flex flex-wrap items-start justify-between gap-4 p-4">
                      <div className="max-w-3xl space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] text-white/45 uppercase">
                          <span>{item.date}</span>
                          <span>·</span>
                          <span>AGE {item.age_days}D</span>
                          {item.region_terms.map((t) => (
                            <span key={t} className="border border-[#4E8CA8]/40 bg-[#4E8CA8]/10 px-1.5 py-0.5 text-[#7FC0DD]">
                              {t}
                            </span>
                          ))}
                          {item.posture_terms.map((t) => (
                            <span key={t} className="border border-[#D4943A]/40 bg-[#D4943A]/10 px-1.5 py-0.5 text-[#F0B462]">
                              {t}
                            </span>
                          ))}
                        </div>
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 text-sm font-medium text-white/90 hover:text-[#7FC0DD]"
                        >
                          <span>{item.title}</span>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-60" />
                        </a>
                      </div>
                      <div className="font-mono text-right">
                        <div className="text-[9.5px] text-white/40 uppercase">TERM WEIGHT</div>
                        <div className="text-sm font-semibold tabular-nums text-white">{item.weight.toFixed(2)}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'regional_sanctions' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 font-mono">
                  <div className="border border-white/10 bg-[#090A0C] p-3.5">
                    <div className="text-[10px] text-white/40 uppercase">14D WEEKLY EQUIVALENT</div>
                    <div className="mt-1 text-xl font-semibold tabular-nums text-white">
                      {data.components.regional_sanctions.current_14d_weekly_equivalent ?? 'N/A'}
                    </div>
                  </div>
                  <div className="border border-white/10 bg-[#090A0C] p-3.5">
                    <div className="text-[10px] text-white/40 uppercase">12-WEEK BASELINE MEDIAN</div>
                    <div className="mt-1 text-xl font-semibold tabular-nums text-white/80">
                      {data.components.regional_sanctions.baseline_weekly_median ?? 'N/A'}
                    </div>
                  </div>
                  <div className="border border-white/10 bg-[#090A0C] p-3.5">
                    <div className="text-[10px] text-white/40 uppercase">ANOMALY Z-SCORE</div>
                    <div className="mt-1 text-xl font-semibold tabular-nums text-[#F0B462]">
                      {data.components.regional_sanctions.anomaly_z !== undefined
                        ? `+${data.components.regional_sanctions.anomaly_z.toFixed(2)}σ`
                        : 'N/A'}
                    </div>
                  </div>
                </div>

                <div className="divide-y divide-white/[0.07] border border-white/10 bg-[#090A0C]">
                  {data.components.regional_sanctions.evidence.map((ev) => (
                    <div key={`${ev.date}-${ev.url}`} className="flex flex-wrap items-start justify-between gap-4 p-4">
                      <div className="max-w-3xl space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] text-white/45 uppercase">
                          <span>{ev.date}</span>
                          <span>·</span>
                          <span>AGE {ev.age_days}D</span>
                          {ev.region_terms.map((t) => (
                            <span key={t} className="border border-[#D44B4B]/40 bg-[#D44B4B]/10 px-1.5 py-0.5 text-[#F08080]">
                              {t}
                            </span>
                          ))}
                          {ev.posture_terms.map((t) => (
                            <span key={t} className="border border-white/15 bg-white/[0.04] px-1.5 py-0.5 text-white/70">
                              {t}
                            </span>
                          ))}
                        </div>
                        <a
                          href={ev.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 text-sm font-medium text-white/90 hover:text-[#F0B462]"
                        >
                          <span>{ev.title}</span>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-60" />
                        </a>
                        <p className="text-xs text-white/50">{ev.action}</p>
                      </div>
                      <div className="font-mono text-right">
                        <div className="text-[9.5px] text-white/40 uppercase">WEIGHT</div>
                        <div className="text-sm font-semibold tabular-nums text-[#F0B462]">{ev.weight.toFixed(1)}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'commodity_dislocation' && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {data.components.commodity_dislocation.evidence.map((c) => (
                  <div key={c.id} className="border border-white/12 bg-[#090A0C] p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="font-mono text-[10px] tracking-[0.12em] text-[#4E8CA8] uppercase">
                          FRED // {c.id}
                        </span>
                        <h3 className="mt-1 text-base font-medium text-white">{c.label}</h3>
                      </div>
                      <a
                        href={c.source_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 border border-white/12 px-2.5 py-1 font-mono text-[10px] text-white/60 uppercase hover:text-white"
                      >
                        FRED Series <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                    <div className="mt-5 grid grid-cols-3 gap-3 border-t border-white/10 pt-4 font-mono tabular-nums">
                      <div>
                        <div className="text-[9.5px] text-white/40 uppercase">LATEST VALUE</div>
                        <div className="mt-0.5 text-lg font-semibold text-white">{c.latest_value.toFixed(2)}</div>
                        <div className="text-[10px] text-white/40">{c.latest_date}</div>
                      </div>
                      <div>
                        <div className="text-[9.5px] text-white/40 uppercase">RETURN</div>
                        <div
                          className={`mt-0.5 text-lg font-semibold ${
                            c.change_pct >= 0 ? 'text-[#F0B462]' : 'text-[#7CC494]'
                          }`}
                        >
                          {c.change_pct >= 0 ? '+' : ''}
                          {c.change_pct.toFixed(2)}%
                        </div>
                        <div className="text-[10px] text-white/40 uppercase">{c.direction}</div>
                      </div>
                      <div>
                        <div className="text-[9.5px] text-white/40 uppercase">ROBUST Z / SCORE</div>
                        <div className="mt-0.5 text-lg font-semibold text-white/90">
                          {c.robust_z >= 0 ? '+' : ''}
                          {c.robust_z.toFixed(2)}σ
                        </div>
                        <div className="text-[10px] text-white/45">SCORE {c.score.toFixed(1)}</div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'port_weather' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {data.components.port_weather.evidence.map((w) => (
                  <div
                    key={w.id}
                    className={`border p-4 font-mono ${
                      w.pressure >= 50
                        ? 'border-[#D44B4B]/45 bg-[#D44B4B]/[0.06]'
                        : w.pressure > 0
                          ? 'border-[#D4943A]/45 bg-[#D4943A]/[0.06]'
                          : 'border-white/10 bg-[#090A0C]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[10px] text-white/45 uppercase">{w.basin}</div>
                        <div className="mt-0.5 text-sm font-semibold text-white">{w.name}</div>
                        <div className="text-[10px] text-white/50">{w.country}</div>
                      </div>
                      <span className="text-xs font-semibold tabular-nums" style={{ color: pressureColor(w.pressure) }}>
                        P {w.pressure.toFixed(1)}
                      </span>
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-2 border-t border-white/10 pt-3 text-xs tabular-nums">
                      <div>
                        <div className="inline-flex items-center gap-1 text-[9.5px] text-white/40 uppercase">
                          <Wind className="h-3 w-3" /> MAX WIND
                        </div>
                        <div className="mt-0.5 font-semibold text-white">{w.max_wind_ms.toFixed(1)} m/s</div>
                      </div>
                      <div>
                        <div className="inline-flex items-center gap-1 text-[9.5px] text-white/40 uppercase">
                          <CloudRain className="h-3 w-3" /> 24H PRECIP
                        </div>
                        <div className="mt-0.5 font-semibold text-white">{w.max_precip_24h_mm.toFixed(1)} mm</div>
                      </div>
                    </div>
                    <div className="mt-2 text-[9.5px] text-white/35">VALID TO {w.valid_to.slice(0, 10)}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* 60-RUN HISTORY CURVE */}
        <section className="border border-white/12 bg-[#0E1014] p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-[#4E8CA8]" />
              <span className="font-mono text-[11px] tracking-[0.14em] text-white/85 uppercase">
                60-RUN ESCALATION PRESSURE TRAJECTORY
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-5 font-mono text-[11px] text-white/55 tabular-nums">
              <span>MIN {histMin.toFixed(1)}</span>
              <span>PEAK {histMax.toFixed(1)}</span>
              <span>WATCH RUNS {watchRuns}/{data.history.length}</span>
              <span className="text-white/90">LATEST {data.warning.score.toFixed(1)}</span>
            </div>
          </div>
          <Sparkline values={historyScores} color="#4E8CA8" height={96} showArea />
          <div className="mt-2 flex items-center justify-between font-mono text-[10px] text-white/40">
            <span>{formatUtcStamp(data.history[0]?.generated ?? null)}</span>
            <span>{data.history.length} TIMESTAMPED PIPELINE RUNS</span>
            <span>{formatUtcStamp(data.history[data.history.length - 1]?.generated ?? null)}</span>
          </div>
        </section>

        {/* 5 INSTITUTIONAL SOURCE CARDS */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-mono text-[11px] tracking-[0.14em] text-white/60 uppercase">
              VERIFIED INSTITUTIONAL DATA SOURCES ({data.sources.length})
            </h2>
            <span className="font-mono text-[10px] text-white/40 uppercase">
              CLASSIFICATION: {data.meta.classification}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {data.sources.map((src, idx) => (
              <a
                key={src.name}
                href={src.url}
                target="_blank"
                rel="noreferrer"
                className="group flex flex-col justify-between border border-white/12 bg-[#0E1014] p-4 transition-colors hover:border-[#4E8CA8]/60 hover:bg-[#12161D]"
              >
                <div>
                  <div className="flex items-center justify-between font-mono text-[10px] text-[#4E8CA8]">
                    <span>SRC-0{idx + 1}</span>
                    <ExternalLink className="h-3 w-3 opacity-50 transition-opacity group-hover:opacity-100" />
                  </div>
                  <div className="mt-2 text-sm font-medium text-white">{src.name}</div>
                  <p className="mt-1.5 text-xs leading-relaxed text-white/55">{src.role}</p>
                </div>
                <div className="mt-3 truncate border-t border-white/10 pt-2 font-mono text-[10px] text-white/35">
                  {src.url.replace(/^https?:\/\//, '')}
                </div>
              </a>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
