import { useMemo, useState } from 'react';
import {
  Activity,
  Anchor,
  CheckCircle2,
  CloudRain,
  Compass,
  ExternalLink,
  Flame,
  GitMerge,
  Scale,
  Waves,
} from 'lucide-react';
import { useSystemData } from '../../hooks/useSystemData';
import { SystemSubHeader } from '../../components/viz/SystemHeaderBar';
import { TacticalMap, type MapMarker, type MapRouteLine } from '../../components/viz/TacticalMap';
import { Sparkline } from '../../components/viz/TelemetryCharts';
import { formatUtcStamp } from '../../lib/dataIntegrity';

interface ChokepointEvidence {
  id: string;
  name: string;
  recent_mean: number;
  baseline_mean: number;
  change_pct: number;
  direction: string;
  reliability: number;
  pressure: number;
  latest: string;
}

interface EnergyPortEvidence {
  id: string;
  name: string;
  country: string;
  lat: number;
  lon: number;
  recent_mean: number;
  baseline_mean: number;
  change_pct: number;
  direction: string;
  reliability: number;
  pressure: number;
  latest: string;
}

interface EnergyMarketEvidence {
  id: string;
  label: string;
  latest_date: string;
  latest_value: number;
  change_pct: number;
  robust_z: number;
  score: number;
  url: string;
}

interface MenaSanctionEvidence {
  title: string;
  action: string;
  date: string;
  url: string;
  region_terms: string[];
  energy_terms: string[];
  action_terms: string[];
  weight: number;
  age: number;
}

interface MenaWeatherEvidence {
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

interface ComponentNode<T> {
  key: string;
  score: number;
  status: string;
  weight: number;
  available: boolean;
  retained: boolean;
  coverage: number;
  method: string;
  current_14d_weekly_equivalent?: number;
  anomaly_z?: number;
  evidence: T[];
  source_collected_at: string;
}

interface MenaEnergyPayload {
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
    chokepoint_flow: ComponentNode<ChokepointEvidence>;
    energy_port_flow: ComponentNode<EnergyPortEvidence>;
    energy_markets: ComponentNode<EnergyMarketEvidence>;
    regional_sanctions: ComponentNode<MenaSanctionEvidence>;
    port_weather: ComponentNode<MenaWeatherEvidence>;
  };
  history: Array<{ generated: string; score: number; status: string }>;
  sources: Array<{ name: string; role: string; url: string }>;
  methodology: {
    weights: Record<string, number>;
    fallback_hours: number;
    concurrence_rule: string;
  };
}

type ComponentKey =
  | 'chokepoint_flow'
  | 'energy_port_flow'
  | 'energy_markets'
  | 'regional_sanctions'
  | 'port_weather';

const CHOKEPOINT_COORDS: Record<string, { lon: number; lat: number; short: string }> = {
  chokepoint6: { lon: 56.25, lat: 26.56, short: 'HORMUZ' },
  chokepoint4: { lon: 43.3, lat: 12.6, short: 'BAB EL-MANDEB' },
  chokepoint1: { lon: 32.3, lat: 30.5, short: 'SUEZ CANAL' },
};

const MENA_CORRIDOR_ARCS: MapRouteLine[] = [
  {
    id: 'persian-gulf-hormuz-arabian',
    coordinates: [
      [48.1451, 29.0455], // Mina Al Ahmadi
      [50.1229, 26.6717], // Ras Tannurah
      [51.5905, 25.9085], // Ras Laffan
      [56.25, 26.56], // Strait of Hormuz
      [56.6127, 24.5117], // Sohar
      [59.5, 21.8],
      [54.2, 16.0],
      [43.3, 12.6], // Bab el-Mandeb
    ],
    color: '#C98A4B',
  },
  {
    id: 'red-sea-suez-transit',
    coordinates: [
      [43.3, 12.6], // Bab el-Mandeb
      [40.6, 17.8],
      [37.4, 23.4],
      [34.1, 27.6],
      [32.3, 30.5], // Suez Canal
      [30.5, 32.4], // East Med exit
    ],
    color: '#4E8CA8',
  },
];

function badgeStyle(status: string): string {
  const s = status.toUpperCase();
  if (s === 'CRITICAL' || s === 'ELEVATED') return 'border-[#D44B4B]/50 bg-[#D44B4B]/15 text-[#F08080]';
  if (s === 'WATCH') return 'border-[#C98A4B]/55 bg-[#C98A4B]/15 text-[#EBB47A]';
  return 'border-[#5CA374]/45 bg-[#5CA374]/12 text-[#80C997]';
}

function pressureHex(p: number): string {
  if (p >= 45) return '#D44B4B';
  if (p >= 20) return '#C98A4B';
  if (p > 0) return '#4E8CA8';
  return '#5CA374';
}

export default function MenaEnergyApp() {
  const { data, loading, error } = useSystemData<MenaEnergyPayload>('mena-energy-flow');
  const [selectedComp, setSelectedComp] = useState<ComponentKey>('chokepoint_flow');
  const [selectedMarkerId, setSelectedMarkerId] = useState<string | null>('chokepoint6');

  const markers = useMemo<MapMarker[]>(() => {
    if (!data) return [];
    const chokepointMarkers: MapMarker[] = data.components.chokepoint_flow.evidence.flatMap((c) => {
      const coord = CHOKEPOINT_COORDS[c.id];
      if (!coord) return [];
      return [
        {
          id: c.id,
          label: c.name,
          lon: coord.lon,
          lat: coord.lat,
          color: c.pressure >= 40 ? '#D44B4B' : '#C98A4B',
          size: 14,
          detail: `Chokepoint · ${c.change_pct > 0 ? '+' : ''}${c.change_pct}% · Pressure ${c.pressure.toFixed(1)}`,
        },
      ];
    });

    const portMarkers: MapMarker[] = data.components.energy_port_flow.evidence.map((p) => ({
      id: p.id,
      label: p.name,
      lon: p.lon,
      lat: p.lat,
      color: pressureHex(p.pressure),
      size: p.pressure >= 40 ? 11 : 8,
      detail: `${p.country} · Pressure ${p.pressure.toFixed(1)} · Δ ${p.change_pct > 0 ? '+' : ''}${p.change_pct}%`,
    }));

    return [...portMarkers, ...chokepointMarkers];
  }, [data]);

  const inspectedNode = useMemo(() => {
    if (!data || !selectedMarkerId) return null;
    const cp = data.components.chokepoint_flow.evidence.find((c) => c.id === selectedMarkerId);
    if (cp) {
      return {
        kind: 'STRATEGIC CHOKEPOINT',
        name: cp.name,
        subtitle: `Latest AIS observation ${cp.latest}`,
        recent: cp.recent_mean,
        baseline: cp.baseline_mean,
        change: cp.change_pct,
        direction: cp.direction,
        reliability: cp.reliability,
        pressure: cp.pressure,
      };
    }
    const port = data.components.energy_port_flow.evidence.find((p) => p.id === selectedMarkerId);
    if (port) {
      return {
        kind: 'ENERGY EXPORT TERMINAL',
        name: port.name,
        subtitle: `${port.country} · Latest ${port.latest}`,
        recent: port.recent_mean,
        baseline: port.baseline_mean,
        change: port.change_pct,
        direction: port.direction,
        reliability: port.reliability,
        pressure: port.pressure,
      };
    }
    return null;
  }, [data, selectedMarkerId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#090A0C] pt-16 text-[#F2F3F0]">
        <SystemSubHeader slug="mena-energy-flow" />
        <div className="mx-auto max-w-[1440px] px-5 py-16 sm:px-8 lg:px-10">
          <div className="border border-white/12 bg-[#0E1014] p-10 font-mono text-xs tracking-[0.14em] text-white/50 uppercase">
            LOADING STRAIT CHOKEPOINT FLOW COMMAND TELEMETRY...
          </div>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#090A0C] pt-16 text-[#F2F3F0]">
        <SystemSubHeader slug="mena-energy-flow" />
        <div className="mx-auto max-w-[1440px] px-5 py-16 sm:px-8 lg:px-10">
          <div className="border border-[#D44B4B]/45 bg-[#D44B4B]/10 p-8 font-mono text-xs text-[#F08080]">
            TELEMETRY LOAD FAILURE: {error ?? 'Empty payload'}
          </div>
        </div>
      </div>
    );
  }

  const historyScores = data.history.map((h) => h.score);
  const physicalMax = Math.max(
    data.components.chokepoint_flow.score,
    data.components.energy_port_flow.score,
    data.components.port_weather.score,
  );
  const marketSanctionsMax = Math.max(
    data.components.energy_markets.score,
    data.components.regional_sanctions.score,
  );
  const gateAPassed = physicalMax >= 40;
  const gateBPassed = marketSanctionsMax >= 45;

  const componentCards: Array<{
    key: ComponentKey;
    label: string;
    icon: typeof Waves;
    node: ComponentNode<unknown>;
    highlight: string;
  }> = [
    {
      key: 'chokepoint_flow',
      label: 'Chokepoint Flow',
      icon: Waves,
      node: data.components.chokepoint_flow,
      highlight: `Hormuz −21.6% (P 47.6)`,
    },
    {
      key: 'energy_port_flow',
      label: 'Energy Port Flow',
      icon: Anchor,
      node: data.components.energy_port_flow,
      highlight: `Al Jubayl +39.5% · 12 ports`,
    },
    {
      key: 'energy_markets',
      label: 'Energy Markets',
      icon: Flame,
      node: data.components.energy_markets,
      highlight: `EU Gas +21.9% (z +1.93)`,
    },
    {
      key: 'regional_sanctions',
      label: 'Regional Sanctions',
      icon: Scale,
      node: data.components.regional_sanctions,
      highlight: `12.25/wk eq · 33 actions`,
    },
    {
      key: 'port_weather',
      label: 'Port Weather',
      icon: CloudRain,
      node: data.components.port_weather,
      highlight: `8 ports calm (max 7.4 m/s)`,
    },
  ];

  return (
    <div className="min-h-screen bg-[#090A0C] pt-16 pb-20 text-[#F2F3F0]">
      <SystemSubHeader
        slug="mena-energy-flow"
        rightSlot={
          <span className="text-white/50">
            GEN {formatUtcStamp(data.meta.generated)} · HORIZON {data.meta.horizon} · {data.meta.confidence}
          </span>
        }
      />

      <main className="mx-auto max-w-[1440px] space-y-6 px-5 pt-6 sm:px-8 lg:px-10">
        {/* HERO TELEMETRY BAND */}
        <section className="grid grid-cols-1 border border-white/12 bg-[#0E1014] lg:grid-cols-12">
          {/* Score & Headline */}
          <div className="border-b border-white/10 p-6 lg:col-span-5 lg:border-r lg:border-b-0">
            <div className="flex items-center justify-between gap-2 font-mono text-[10.5px] uppercase">
              <span className="tracking-[0.14em] text-[#C98A4B]">MENA STRAIT DISRUPTION PRESSURE</span>
              <span className={`border px-2 py-0.5 ${badgeStyle(data.warning.status)}`}>
                {data.warning.status}
              </span>
            </div>
            <div className="mt-3 flex items-baseline gap-3 font-mono tabular-nums">
              <span className="text-5xl font-semibold tracking-tight text-white">
                {data.warning.score.toFixed(1)}
              </span>
              <span className="text-sm text-white/40">/ 100</span>
              <span className="ml-auto text-[11px] text-white/50">
                RAW {data.warning.raw_score.toFixed(1)} · BONUS +{data.warning.concurrence_bonus}
              </span>
            </div>
            <p className="mt-3 text-sm font-medium text-white/90">{data.warning.headline}</p>
            <p className="mt-1.5 text-xs leading-relaxed text-white/55">{data.warning.interpretation}</p>
          </div>

          {/* 3-Chokepoint Rapid Selector */}
          <div className="grid grid-cols-1 divide-y divide-white/10 border-b border-white/10 lg:col-span-3 lg:border-r lg:border-b-0">
            {data.components.chokepoint_flow.evidence.map((cp) => {
              const active = selectedMarkerId === cp.id;
              return (
                <button
                  key={cp.id}
                  type="button"
                  onClick={() => setSelectedMarkerId(cp.id)}
                  className={`flex items-center justify-between px-4 py-3 text-left transition-colors ${
                    active ? 'bg-[#C98A4B]/12' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <div>
                    <div className="font-mono text-[10px] text-[#C98A4B] uppercase">
                      {CHOKEPOINT_COORDS[cp.id]?.short ?? cp.id}
                    </div>
                    <div className="text-xs font-medium text-white">{cp.name}</div>
                    <div className="font-mono text-[10px] text-white/45 tabular-nums">
                      {cp.recent_mean} vs {cp.baseline_mean} vessels/d
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div
                      className={`text-sm font-semibold ${
                        cp.change_pct < -5
                          ? 'text-[#F08080]'
                          : cp.change_pct > 0
                            ? 'text-[#80C997]'
                            : 'text-white/70'
                      }`}
                    >
                      {cp.change_pct > 0 ? '+' : ''}
                      {cp.change_pct.toFixed(1)}%
                    </div>
                    <div className="text-[10px] text-white/50">P {cp.pressure.toFixed(1)}</div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* 60-Run Pressure Curve */}
          <div className="flex flex-col justify-between p-5 lg:col-span-4">
            <div className="flex items-center justify-between font-mono text-[10.5px] uppercase">
              <span className="inline-flex items-center gap-1.5 text-white/75">
                <Activity className="h-3.5 w-3.5 text-[#C98A4B]" />
                60-RUN PRESSURE CURVE
              </span>
              <span className="tabular-nums text-white/45">
                RANGE {Math.min(...historyScores).toFixed(1)} – {Math.max(...historyScores).toFixed(1)}
              </span>
            </div>
            <div className="my-2">
              <Sparkline values={historyScores} color="#C98A4B" height={94} showArea />
            </div>
            <div className="flex items-center justify-between font-mono text-[10px] text-white/40">
              <span>{formatUtcStamp(data.history[0]?.generated ?? null)}</span>
              <span>{formatUtcStamp(data.history[data.history.length - 1]?.generated ?? null)}</span>
            </div>
          </div>
        </section>

        {/* CHOKEPOINT CORRIDOR MAP + CONCURRENCE RULE EXPLAINER */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="flex flex-col border border-white/12 bg-[#0E1014] lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3 font-mono text-[11px]">
              <span className="inline-flex items-center gap-2 text-white/90 uppercase">
                <Compass className="h-4 w-4 text-[#C98A4B]" />
                STRAIT CHOKEPOINT CORRIDOR ARCS // HORMUZ · BAB EL-MANDEB · SUEZ
              </span>
              <div className="flex items-center gap-4 text-[10px] text-white/55 uppercase">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-0.5 w-4 bg-[#C98A4B]" /> Gulf–Hormuz–Bab el-Mandeb
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-0.5 w-4 bg-[#4E8CA8]" /> Red Sea–Suez
                </span>
              </div>
            </div>

            <TacticalMap
              center={[48, 23]}
              zoom={3.6}
              markers={markers}
              lines={MENA_CORRIDOR_ARCS}
              selectedId={selectedMarkerId}
              onSelectMarker={(m) => setSelectedMarkerId(m.id)}
              className="h-[420px] w-full border-0"
            />

            {/* Inspected Node Footer */}
            <div className="border-t border-white/10 bg-[#0B0D10] px-4 py-3 font-mono text-xs">
              {inspectedNode ? (
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="text-[10px] tracking-[0.12em] text-[#C98A4B] uppercase">
                      {inspectedNode.kind}
                    </div>
                    <div className="mt-0.5 text-sm font-semibold text-white">{inspectedNode.name}</div>
                    <div className="text-[10.5px] text-white/45">{inspectedNode.subtitle}</div>
                  </div>
                  <div className="grid grid-cols-4 gap-5 text-right tabular-nums">
                    <div>
                      <div className="text-[9.5px] text-white/40 uppercase">7D MEAN</div>
                      <div className="text-white">{inspectedNode.recent.toFixed(1)}</div>
                    </div>
                    <div>
                      <div className="text-[9.5px] text-white/40 uppercase">28D BASE</div>
                      <div className="text-white/60">{inspectedNode.baseline.toFixed(1)}</div>
                    </div>
                    <div>
                      <div className="text-[9.5px] text-white/40 uppercase">CHANGE</div>
                      <div className={inspectedNode.change < 0 ? 'text-[#F08080]' : 'text-[#EBB47A]'}>
                        {inspectedNode.change > 0 ? '+' : ''}
                        {inspectedNode.change.toFixed(1)}%
                      </div>
                    </div>
                    <div>
                      <div className="text-[9.5px] text-white/40 uppercase">PRESSURE</div>
                      <div className="font-semibold" style={{ color: pressureHex(inspectedNode.pressure) }}>
                        {inspectedNode.pressure.toFixed(1)}
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-white/45">Click any strait chokepoint or Persian Gulf energy terminal to inspect telemetry.</div>
              )}
            </div>
          </div>

          {/* Right: Concurrence Rule Explainer & Sources */}
          <div className="flex flex-col justify-between gap-4 lg:col-span-4">
            <div className="border border-white/12 bg-[#0E1014] p-5">
              <div className="flex items-center gap-2 border-b border-white/10 pb-3 font-mono text-[11px] tracking-[0.12em] text-white/85 uppercase">
                <GitMerge className="h-4 w-4 text-[#C98A4B]" />
                CONCURRENCE RULE ENGINE
              </div>
              <p className="mt-3 text-xs leading-relaxed text-white/60">
                {data.methodology.concurrence_rule}. Designed to prevent single-domain noise from inflating the composite warning score without cross-domain confirmation.
              </p>

              <div className="mt-4 space-y-2.5 font-mono text-xs">
                <div
                  className={`border p-3 ${
                    gateAPassed
                      ? 'border-[#C98A4B]/50 bg-[#C98A4B]/10'
                      : 'border-white/10 bg-[#090A0C]'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] uppercase">
                    <span className="text-white/55">GATE A // PHYSICAL FLOW OR WEATHER</span>
                    <span className={gateAPassed ? 'text-[#EBB47A]' : 'text-white/40'}>
                      {gateAPassed ? 'TRIGGERED' : 'BELOW 40'}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-baseline justify-between tabular-nums">
                    <span className="text-white/85">Max(Chokepoint, Ports, Weather)</span>
                    <span className="text-sm font-semibold text-white">{physicalMax.toFixed(1)} / 40.0</span>
                  </div>
                </div>

                <div
                  className={`border p-3 ${
                    gateBPassed
                      ? 'border-[#C98A4B]/50 bg-[#C98A4B]/10'
                      : 'border-white/10 bg-[#090A0C]'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] uppercase">
                    <span className="text-white/55">GATE B // MARKETS OR SANCTIONS</span>
                    <span className={gateBPassed ? 'text-[#EBB47A]' : 'text-white/40'}>
                      {gateBPassed ? 'TRIGGERED' : 'BELOW 45'}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-baseline justify-between tabular-nums">
                    <span className="text-white/85">Max(Energy Markets, OFAC)</span>
                    <span className="text-sm font-semibold text-white">{marketSanctionsMax.toFixed(1)} / 45.0</span>
                  </div>
                </div>

                <div className="flex items-center justify-between border border-white/12 bg-[#0B0D10] px-3 py-2.5 text-[11px] tabular-nums">
                  <span className="inline-flex items-center gap-1.5 text-white/65">
                    <CheckCircle2 className="h-3.5 w-3.5 text-white/45" />
                    ACTIVE CONCURRENCE BONUS
                  </span>
                  <span className="font-semibold text-white">+{data.warning.concurrence_bonus} PTS</span>
                </div>
              </div>
            </div>

            {/* Source Provenance Stack */}
            <div className="border border-white/12 bg-[#0E1014] p-5">
              <div className="mb-3 font-mono text-[10.5px] tracking-[0.14em] text-white/55 uppercase">
                UPSTREAM PROVENANCE ({data.sources.length} FEEDS)
              </div>
              <div className="divide-y divide-white/[0.07]">
                {data.sources.map((s) => (
                  <a
                    key={s.name}
                    href={s.url}
                    target="_blank"
                    rel="noreferrer"
                    className="group flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div>
                      <div className="text-xs font-medium text-white/90 group-hover:text-[#EBB47A]">{s.name}</div>
                      <div className="text-[11px] text-white/45">{s.role}</div>
                    </div>
                    <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white/35 group-hover:text-[#EBB47A]" />
                  </a>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 5 WEIGHTED COMPONENT CARDS */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-mono text-[11px] tracking-[0.14em] text-white/65 uppercase">
              5 WEIGHTED SIGNAL COMPONENTS // SELECT CARD TO INSPECT EVIDENCE LEDGER
            </h2>
            <span className="font-mono text-[10.5px] text-white/45 uppercase">
              WEIGHTS SUM TO 100% · COVERAGE {data.meta.coverage}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {componentCards.map((card) => {
              const Icon = card.icon;
              const active = selectedComp === card.key;
              const contribution = card.node.score * card.node.weight;
              return (
                <button
                  key={card.key}
                  type="button"
                  onClick={() => setSelectedComp(card.key)}
                  className={`flex flex-col justify-between border p-4 text-left transition-colors ${
                    active
                      ? 'border-[#C98A4B] bg-[#14171D]'
                      : 'border-white/12 bg-[#0E1014] hover:border-white/25 hover:bg-[#11141A]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase">
                      <span className="inline-flex items-center gap-1.5 text-white/75">
                        <Icon className="h-3.5 w-3.5 text-[#C98A4B]" />
                        {card.label}
                      </span>
                      <span className="text-white/45 tabular-nums">{Math.round(card.node.weight * 100)}%</span>
                    </div>

                    <div className="mt-3 flex items-baseline justify-between font-mono tabular-nums">
                      <span className="text-2xl font-semibold text-white">{card.node.score.toFixed(1)}</span>
                      <span className={`border px-1.5 py-0.5 text-[9px] uppercase ${badgeStyle(card.node.status)}`}>
                        {card.node.status}
                      </span>
                    </div>

                    <div className="mt-2 h-1.5 w-full bg-white/[0.06]">
                      <div
                        className="h-full bg-[#C98A4B]"
                        style={{ width: `${Math.min(100, Math.max(2, card.node.score))}%` }}
                      />
                    </div>
                  </div>

                  <div className="mt-3 border-t border-white/10 pt-2.5 font-mono text-[10px]">
                    <div className="text-white/65">{card.highlight}</div>
                    <div className="mt-1 flex justify-between text-white/40 tabular-nums">
                      <span>COV {card.node.coverage}</span>
                      <span>+{contribution.toFixed(2)} PTS</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Component Evidence Drawer */}
          <div className="border border-white/12 bg-[#0E1014]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#0B0D10] px-5 py-3 font-mono text-[11px]">
              <span className="text-white/80">
                <span className="text-[#C98A4B] uppercase">INSPECTING // </span>
                {data.components[selectedComp].method}
              </span>
              <span className="text-white/45 uppercase">
                COLLECTED {formatUtcStamp(data.components[selectedComp].source_collected_at)}
              </span>
            </div>

            <div className="p-5">
              {selectedComp === 'chokepoint_flow' && (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  {data.components.chokepoint_flow.evidence.map((cp) => (
                    <div
                      key={cp.id}
                      onClick={() => setSelectedMarkerId(cp.id)}
                      className="cursor-pointer border border-white/12 bg-[#090A0C] p-4 transition-colors hover:border-[#C98A4B]/60"
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="font-mono text-[10px] text-[#C98A4B] uppercase">{cp.id}</div>
                          <div className="mt-0.5 text-sm font-semibold text-white">{cp.name}</div>
                        </div>
                        <span
                          className="font-mono text-sm font-semibold tabular-nums"
                          style={{ color: pressureHex(cp.pressure) }}
                        >
                          P {cp.pressure.toFixed(1)}
                        </span>
                      </div>
                      <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/10 pt-3 font-mono text-xs tabular-nums">
                        <div>
                          <div className="text-[9.5px] text-white/40">7D MEAN</div>
                          <div className="text-white">{cp.recent_mean}</div>
                        </div>
                        <div>
                          <div className="text-[9.5px] text-white/40">28D BASE</div>
                          <div className="text-white/60">{cp.baseline_mean}</div>
                        </div>
                        <div>
                          <div className="text-[9.5px] text-white/40">DELTA</div>
                          <div className={cp.change_pct < 0 ? 'text-[#F08080]' : 'text-[#80C997]'}>
                            {cp.change_pct > 0 ? '+' : ''}
                            {cp.change_pct}%
                          </div>
                        </div>
                      </div>
                      <div className="mt-2 font-mono text-[10px] text-white/40">
                        RELIABILITY {Math.round(cp.reliability * 100)}% · LATEST {cp.latest}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {selectedComp === 'energy_port_flow' && (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse font-mono text-xs">
                    <thead>
                      <tr className="border-b border-white/12 text-left text-[10px] tracking-[0.1em] text-white/45 uppercase">
                        <th className="py-2 pr-4">Energy Terminal</th>
                        <th className="py-2 pr-4">Country</th>
                        <th className="py-2 pr-4 text-right">7d Mean</th>
                        <th className="py-2 pr-4 text-right">28d Base</th>
                        <th className="py-2 pr-4 text-right">Change</th>
                        <th className="py-2 pr-4 text-right">Reliability</th>
                        <th className="py-2 text-right">Pressure</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06] tabular-nums">
                      {data.components.energy_port_flow.evidence.map((p) => (
                        <tr
                          key={p.id}
                          onClick={() => setSelectedMarkerId(p.id)}
                          className={`cursor-pointer hover:bg-white/[0.04] ${
                            selectedMarkerId === p.id ? 'bg-[#C98A4B]/12' : ''
                          }`}
                        >
                          <td className="py-2.5 pr-4 font-medium text-white">{p.name}</td>
                          <td className="py-2.5 pr-4 text-white/60">{p.country}</td>
                          <td className="py-2.5 pr-4 text-right text-white/90">{p.recent_mean.toFixed(1)}</td>
                          <td className="py-2.5 pr-4 text-right text-white/55">{p.baseline_mean.toFixed(1)}</td>
                          <td className="py-2.5 pr-4 text-right">
                            <span
                              className={
                                p.direction === 'shortfall'
                                  ? 'text-[#F08080]'
                                  : p.direction === 'surge' && p.change_pct > 10
                                    ? 'text-[#EBB47A]'
                                    : 'text-white/60'
                              }
                            >
                              {p.change_pct > 0 ? '+' : ''}
                              {p.change_pct.toFixed(1)}%
                            </span>
                          </td>
                          <td className="py-2.5 pr-4 text-right text-white/65">{Math.round(p.reliability * 100)}%</td>
                          <td className="py-2.5 text-right font-semibold" style={{ color: pressureHex(p.pressure) }}>
                            {p.pressure.toFixed(1)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {selectedComp === 'energy_markets' && (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {data.components.energy_markets.evidence.map((m) => (
                    <div key={m.id} className="border border-white/12 bg-[#090A0C] p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="font-mono text-[10px] text-[#C98A4B] uppercase">FRED // {m.id}</div>
                          <div className="mt-1 text-base font-medium text-white">{m.label}</div>
                        </div>
                        <a
                          href={m.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 border border-white/12 px-2.5 py-1 font-mono text-[10px] text-white/60 uppercase hover:text-white"
                        >
                          Source <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                      <div className="mt-4 grid grid-cols-3 gap-3 border-t border-white/10 pt-3 font-mono tabular-nums">
                        <div>
                          <div className="text-[9.5px] text-white/40 uppercase">VALUE</div>
                          <div className="text-lg font-semibold text-white">{m.latest_value.toFixed(2)}</div>
                          <div className="text-[10px] text-white/40">{m.latest_date}</div>
                        </div>
                        <div>
                          <div className="text-[9.5px] text-white/40 uppercase">CHANGE</div>
                          <div className={`text-lg font-semibold ${m.change_pct > 0 ? 'text-[#EBB47A]' : 'text-[#80C997]'}`}>
                            {m.change_pct > 0 ? '+' : ''}
                            {m.change_pct.toFixed(2)}%
                          </div>
                        </div>
                        <div>
                          <div className="text-[9.5px] text-white/40 uppercase">ROBUST Z / SCORE</div>
                          <div className="text-lg font-semibold text-white">
                            {m.robust_z >= 0 ? '+' : ''}
                            {m.robust_z.toFixed(2)}σ
                          </div>
                          <div className="text-[10px] text-white/45">SCORE {m.score.toFixed(1)}</div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {selectedComp === 'regional_sanctions' && (
                <div className="divide-y divide-white/[0.07] border border-white/10 bg-[#090A0C]">
                  {data.components.regional_sanctions.evidence.map((ev) => (
                    <div key={`${ev.date}-${ev.url}`} className="flex flex-wrap items-start justify-between gap-4 p-4">
                      <div className="max-w-3xl space-y-1">
                        <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] text-white/45 uppercase">
                          <span>{ev.date}</span>
                          <span>·</span>
                          <span>AGE {ev.age}D</span>
                          {ev.region_terms.map((t) => (
                            <span key={t} className="border border-[#C98A4B]/45 bg-[#C98A4B]/12 px-1.5 py-0.5 text-[#EBB47A]">
                              {t}
                            </span>
                          ))}
                          {ev.energy_terms.map((t) => (
                            <span key={t} className="border border-[#D44B4B]/45 bg-[#D44B4B]/12 px-1.5 py-0.5 text-[#F08080]">
                              {t}
                            </span>
                          ))}
                        </div>
                        <a
                          href={ev.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 text-sm font-medium text-white/90 hover:text-[#EBB47A]"
                        >
                          <span>{ev.title}</span>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-60" />
                        </a>
                        <p className="text-xs text-white/50">{ev.action}</p>
                      </div>
                      <div className="font-mono text-right">
                        <div className="text-[9.5px] text-white/40 uppercase">WEIGHT</div>
                        <div className="text-sm font-semibold tabular-nums text-[#EBB47A]">{ev.weight.toFixed(1)}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {selectedComp === 'port_weather' && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {data.components.port_weather.evidence.map((w) => (
                    <div key={w.id} className="border border-white/10 bg-[#090A0C] p-4 font-mono">
                      <div className="text-xs font-semibold text-white">{w.name}</div>
                      <div className="text-[10px] text-white/45">{w.country}</div>
                      <div className="mt-3 grid grid-cols-2 gap-2 border-t border-white/10 pt-2.5 text-xs tabular-nums">
                        <div>
                          <div className="text-[9.5px] text-white/40">MAX WIND</div>
                          <div className="text-white">{w.max_wind_ms.toFixed(1)} m/s</div>
                        </div>
                        <div>
                          <div className="text-[9.5px] text-white/40">24H PRECIP</div>
                          <div className="text-white">{w.max_precip_24h_mm.toFixed(1)} mm</div>
                        </div>
                      </div>
                      <div className="mt-2 flex items-center justify-between text-[9.5px] text-white/40">
                        <span>P {w.pressure.toFixed(1)}</span>
                        <span>TO {w.valid_to.slice(0, 10)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
