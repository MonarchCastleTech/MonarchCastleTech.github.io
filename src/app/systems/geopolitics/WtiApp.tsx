import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpDown,
  ChevronRight,
  ExternalLink,
  Globe,
  Radio,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useSystemData } from '../../hooks/useSystemData';
import { SystemSubHeader } from '../../components/viz/SystemHeaderBar';
import { TacticalGlobe } from '../../components/TacticalGlobe';
import {
  HorizontalBarChart,
  RadialMeter,
  Sparkline,
} from '../../components/viz/TelemetryCharts';
import {
  formatCoord,
  formatUtcStamp,
  type CountryReading,
  type ThreatEvent,
} from '../../lib/dataIntegrity';

interface WtiSignalEvidence {
  country: string;
  title: string;
  link: string;
  source: string;
  terms: string[];
}

interface WtiPrecursorSignal {
  id: string;
  label: string;
  event_count: number;
  independent_sources: number;
  cross_source_confirmed: boolean;
  evidence: WtiSignalEvidence[];
}

interface WtiMarketIndicator {
  id: string;
  label: string;
  available: boolean;
  score: number;
}

interface WtiAccelChange {
  entity: string;
  change: number;
}

interface WtiEarlyWarningComponent {
  id: string;
  label: string;
  score: number;
  available: boolean;
  events_considered?: number;
  precursor_event_count?: number;
  precursor_share?: number;
  severe_event_share?: number;
  independent_sources?: number;
  countries_with_precursors?: string[];
  signals?: WtiPrecursorSignal[];
  series_available?: number;
  indicators?: WtiMarketIndicator[];
  entities_compared?: number;
  rising_entities?: number;
  rising_share?: number;
  mean_positive_change?: number;
  largest_changes?: WtiAccelChange[];
}

interface WtiHistoryPoint {
  timestamp: string;
  score: number;
  level: string;
  components: Record<string, number>;
}

interface WtiAlert {
  id: string;
  level: string;
  title: string;
  score: number;
  why: string;
}

interface WtiGroup {
  id: string;
  name: string;
  average: number;
  count: number;
  status: string;
}

interface WtiRawCountry {
  code: string;
  name: string;
  index: number;
  status: string;
  events: number;
  event: ThreatEvent | null;
  centre: [number, number] | null;
}

interface WtiPayload {
  slug: string;
  integrity: {
    status: string;
    syncedAt: string;
  };
  meta: {
    generated_at: string;
    issued_at: string;
    record_type: string;
    main_index: number;
    status: string;
    countries_total: number;
    countries_active: number;
    coverage_ratio: number;
    version: string;
    next_update: string;
    publishable: boolean;
  };
  early_warning: {
    issued_at: string;
    horizon: string;
    classification: string;
    score: number;
    level: string;
    confidence: string;
    confidence_score: number;
    components: WtiEarlyWarningComponent[];
    alerts: WtiAlert[];
    history: WtiHistoryPoint[];
    data_health: {
      events_considered: number;
      independent_sources: number;
      market_series_available: number;
      available_components: number;
    };
    method: {
      name: string;
      aggregation: string;
      weights: Record<string, number>;
      warning: string;
    };
    sources: Array<{ name: string; url: string }>;
  };
  groups: WtiGroup[];
  countries: WtiRawCountry[];
}

type StatusFilter = 'ALL' | 'CRITICAL' | 'ELEVATED' | 'STABLE';
type SortField = 'index' | 'events' | 'name';

function normalizeStatus(raw: string): CountryReading['status'] {
  const upper = raw.toUpperCase();
  if (upper === 'CRITICAL' || upper === 'ELEVATED' || upper === 'STABLE') {
    return upper;
  }
  return 'STABLE';
}

function validCentre(centre: [number, number] | null | undefined): [number, number] | null {
  if (!Array.isArray(centre) || centre.length !== 2) return null;
  const [lon, lat] = centre;
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null;
  if (lon === 0 && lat === 0) return null;
  if (lon < -180 || lon > 180 || lat < -90 || lat > 90) return null;
  return [lon, lat];
}

function statusPillClasses(status: string): string {
  switch (status.toUpperCase()) {
    case 'CRITICAL':
    case 'HEIGHTENED':
      return 'border-[#D44B4B]/45 bg-[#D44B4B]/12 text-[#EB7474]';
    case 'ELEVATED':
    case 'WATCH':
      return 'border-[#D4943A]/45 bg-[#D4943A]/12 text-[#E6AE5C]';
    default:
      return 'border-[#5CA374]/35 bg-[#5CA374]/10 text-[#7CC494]';
  }
}

function statusHex(status: string): string {
  switch (status.toUpperCase()) {
    case 'CRITICAL':
      return '#D44B4B';
    case 'ELEVATED':
      return '#D4943A';
    default:
      return '#5CA374';
  }
}

export default function WtiApp() {
  const { data, loading, error } = useSystemData<WtiPayload>('wti');
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [sortField, setSortField] = useState<SortField>('index');
  const [sortAsc, setSortAsc] = useState(false);
  const [activeSignalId, setActiveSignalId] = useState<string>('coercive_pressure');

  const countryReadings = useMemo<CountryReading[]>(() => {
    if (!data?.countries) return [];
    return data.countries.map((c) => ({
      source: 'WTI',
      code: c.code.toUpperCase(),
      name: c.name,
      index: Number.isFinite(c.index) ? c.index : null,
      status: normalizeStatus(c.status),
      events: Number.isFinite(c.events) ? c.events : null,
      centre: validCentre(c.centre),
      event: c.event ?? null,
    }));
  }, [data]);

  const selectedCountry = useMemo<CountryReading | null>(() => {
    if (countryReadings.length === 0) return null;
    if (!selectedCode) return countryReadings[0];
    return countryReadings.find((c) => c.code === selectedCode) ?? countryReadings[0];
  }, [countryReadings, selectedCode]);

  const counts = useMemo(() => {
    let critical = 0;
    let elevated = 0;
    let stable = 0;
    for (const c of countryReadings) {
      if (c.status === 'CRITICAL') critical++;
      else if (c.status === 'ELEVATED') elevated++;
      else stable++;
    }
    return { critical, elevated, stable };
  }, [countryReadings]);

  const filteredCountries = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = countryReadings.filter((c) => {
      if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        (c.event?.title?.toLowerCase().includes(q) ?? false) ||
        (c.event?.category?.toLowerCase().includes(q) ?? false)
      );
    });

    const sorted = [...list].sort((a, b) => {
      let cmp = 0;
      if (sortField === 'name') {
        cmp = a.name.localeCompare(b.name);
      } else if (sortField === 'events') {
        cmp = (a.events ?? -1) - (b.events ?? -1);
      } else {
        cmp = (a.index ?? -1) - (b.index ?? -1);
      }
      return sortAsc ? cmp : -cmp;
    });
    return sorted;
  }, [countryReadings, search, statusFilter, sortField, sortAsc]);

  const sortedGroups = useMemo(() => {
    if (!data?.groups) return [];
    return [...data.groups].sort((a, b) => b.average - a.average);
  }, [data]);

  const narrativeComp = useMemo(
    () => data?.early_warning.components.find((c) => c.id === 'narrative_pressure') ?? null,
    [data],
  );
  const marketComp = useMemo(
    () => data?.early_warning.components.find((c) => c.id === 'cross_market_dislocation') ?? null,
    [data],
  );
  const accelComp = useMemo(
    () => data?.early_warning.components.find((c) => c.id === 'synchronized_acceleration') ?? null,
    [data],
  );

  const activeSignal = useMemo(() => {
    const signals = narrativeComp?.signals ?? [];
    return signals.find((s) => s.id === activeSignalId) ?? signals[0] ?? null;
  }, [narrativeComp, activeSignalId]);

  const handleSelectCountry = (country: CountryReading, openDrawer = true) => {
    setSelectedCode(country.code);
    if (openDrawer) setDrawerOpen(true);
  };

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortField(field);
      setSortAsc(field === 'name');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#090A0C] pt-16 text-[#F2F3F0]">
        <SystemSubHeader slug="wti" />
        <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-10">
          <div className="border border-white/12 bg-[#0E1014] p-10 font-mono text-xs uppercase tracking-[0.16em] text-white/50">
            INITIALIZING WTI ORBITAL COMMAND TELEMETRY...
          </div>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#090A0C] pt-16 text-[#F2F3F0]">
        <SystemSubHeader slug="wti" />
        <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-10">
          <div className="border border-[#D44B4B]/45 bg-[#D44B4B]/10 p-8 font-mono text-xs text-[#EB7474]">
            TELEMETRY LOAD FAILURE: {error ?? 'Empty payload'}
          </div>
        </div>
      </div>
    );
  }

  const ewHistoryValues = data.early_warning.history.map((h) => h.score);
  const ewMin = ewHistoryValues.length > 0 ? Math.min(...ewHistoryValues) : 0;
  const ewMax = ewHistoryValues.length > 0 ? Math.max(...ewHistoryValues) : 0;

  return (
    <div className="min-h-screen bg-[#090A0C] pt-16 text-[#F2F3F0]">
      <SystemSubHeader
        slug="wti"
        rightSlot={
          <span className="text-white/45">
            ISSUED {formatUtcStamp(data.meta.generated_at)}
          </span>
        }
      />

      {/* === 1. FULL-WIDTH 3D TACTICAL GLOBE COMMAND THEATER === */}
      <section className="relative border-b border-white/12 bg-[#090A0C] bg-tactical-grid">
        <div className="relative mx-auto max-w-[1440px]">
          <div className="relative h-[560px] w-full overflow-hidden lg:h-[620px]">
            <TacticalGlobe
              countries={countryReadings}
              selectedCountry={selectedCountry}
              onSelectCountry={(country) => handleSelectCountry(country, true)}
            />

            {/* Top-left Command HUD Overlay */}
            <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col justify-between gap-4 p-5 sm:p-8 lg:flex-row lg:items-start lg:p-10">
              <div className="pointer-events-auto max-w-md border border-white/12 bg-[#090A0C]/88 p-5 backdrop-blur-sm reticle-frame">
                <div className="flex items-center gap-2 font-mono text-[10px] tracking-[0.18em] text-white/50 uppercase">
                  <Globe className="h-3.5 w-3.5 text-[#D44B4B]" />
                  <span>SDC-01 // GLOBAL THREAT COMMAND THEATER</span>
                </div>
                <div className="mt-3 flex items-baseline gap-4">
                  <span className="font-mono text-5xl font-semibold tabular-nums tracking-[-0.04em] text-[#F2F3F0]">
                    {data.meta.main_index.toFixed(2)}
                  </span>
                  <div className="space-y-1">
                    <span
                      className={`inline-block border px-2 py-0.5 font-mono text-[10px] uppercase ${statusPillClasses(
                        data.meta.status,
                      )}`}
                    >
                      GLOBAL {data.meta.status}
                    </span>
                    <p className="font-mono text-[10px] text-white/45">
                      SCALE 1.00–10.00 · v{data.meta.version}
                    </p>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-px border border-white/12 bg-white/12 font-mono">
                  <div className="bg-[#0E1014] px-3 py-2">
                    <p className="text-[9px] text-white/45 uppercase">CRITICAL</p>
                    <p className="mt-0.5 text-base font-semibold tabular-nums text-[#EB7474]">
                      {counts.critical}
                    </p>
                  </div>
                  <div className="bg-[#0E1014] px-3 py-2">
                    <p className="text-[9px] text-white/45 uppercase">ELEVATED</p>
                    <p className="mt-0.5 text-base font-semibold tabular-nums text-[#E6AE5C]">
                      {counts.elevated}
                    </p>
                  </div>
                  <div className="bg-[#0E1014] px-3 py-2">
                    <p className="text-[9px] text-white/45 uppercase">ACTIVE</p>
                    <p className="mt-0.5 text-base font-semibold tabular-nums text-[#7CC494]">
                      {data.meta.countries_active}/{data.meta.countries_total}
                    </p>
                  </div>
                </div>

                <p className="mt-3 font-mono text-[10px] text-white/45">
                  NEXT SCHEDULED CYCLE: {formatUtcStamp(data.meta.next_update)}
                </p>
              </div>

              {/* Top-right Selected Node Telemetry Card */}
              {selectedCountry && (
                <div className="pointer-events-auto w-full max-w-sm border border-white/12 bg-[#090A0C]/90 p-5 backdrop-blur-sm">
                  <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-white/45 uppercase">
                    <span>LOCKED NODE // {selectedCountry.code}</span>
                    <span
                      className={`border px-1.5 py-0.5 text-[9.5px] ${statusPillClasses(
                        selectedCountry.status,
                      )}`}
                    >
                      {selectedCountry.status}
                    </span>
                  </div>
                  <div className="mt-2 flex items-baseline justify-between gap-3">
                    <h2 className="truncate text-xl font-semibold tracking-[-0.02em]">
                      {selectedCountry.name}
                    </h2>
                    <span className="font-mono text-2xl font-semibold tabular-nums text-[#F2F3F0]">
                      {selectedCountry.index !== null ? selectedCountry.index.toFixed(2) : 'N/A'}
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-[10px] text-white/45">
                    {formatCoord(selectedCountry.centre)} · {selectedCountry.events ?? 0} EVENTS
                  </p>
                  {selectedCountry.event && (
                    <div className="mt-3 border-t border-white/10 pt-3">
                      <p className="line-clamp-2 text-xs leading-relaxed text-white/80">
                        {selectedCountry.event.title}
                      </p>
                      <div className="mt-2.5 flex items-center justify-between gap-2 font-mono text-[10px]">
                        <span className="text-white/45 uppercase">
                          {selectedCountry.event.category.replace(/_/g, ' ')} (w=
                          {selectedCountry.event.weight})
                        </span>
                        <button
                          type="button"
                          onClick={() => setDrawerOpen(true)}
                          className="inline-flex items-center gap-1 border border-white/20 px-2 py-1 text-white/85 uppercase hover:border-white/50 hover:text-white"
                        >
                          <span>Evidence</span>
                          <ChevronRight className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Bottom-left Quick Hotspots Strip */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#090A0C]/80 px-5 py-3 backdrop-blur-sm sm:px-8 lg:px-10">
              <div className="pointer-events-auto flex flex-wrap items-center gap-2 font-mono text-[10px]">
                <span className="text-white/40 uppercase">TOP SIGNALS:</span>
                {countryReadings.slice(0, 6).map((c) => {
                  const active = selectedCountry?.code === c.code;
                  return (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => handleSelectCountry(c, false)}
                      className={`border px-2 py-1 tabular-nums uppercase transition-colors ${
                        active
                          ? 'border-white/60 bg-white/10 text-white'
                          : 'border-white/12 bg-[#0E1014] text-white/70 hover:border-white/30 hover:text-white'
                      }`}
                    >
                      <span
                        className="mr-1.5 inline-block h-1.5 w-1.5"
                        style={{ backgroundColor: statusHex(c.status) }}
                      />
                      {c.code} {c.index?.toFixed(2)}
                    </button>
                  );
                })}
              </div>
              <span className="font-mono text-[10px] text-white/40 uppercase">
                DRAG TO ROTATE · CLICK NODE TO INSPECT
              </span>
            </div>
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-[1440px] space-y-12 px-5 py-12 sm:px-8 lg:px-10">
        {/* === 2. LIVE MULTI-DOMAIN PRECURSOR MONITOR === */}
        <section aria-labelledby="wti-precursor-heading">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/12 pb-4">
            <div>
              <p className="font-mono text-[10.5px] tracking-[0.18em] text-[#D4943A] uppercase">
                MULTI-DOMAIN PRECURSOR MONITOR // {data.early_warning.horizon}
              </p>
              <h2
                id="wti-precursor-heading"
                className="mt-1 text-2xl font-semibold tracking-[-0.025em]"
              >
                {data.early_warning.method.name}
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2 font-mono text-[10.5px] uppercase">
              <span
                className={`border px-2 py-1 ${statusPillClasses(data.early_warning.level)}`}
              >
                LEVEL: {data.early_warning.level}
              </span>
              <span className="border border-white/12 bg-[#0E1014] px-2 py-1 text-white/70">
                CONFIDENCE: {data.early_warning.confidence} ({data.early_warning.confidence_score}%)
              </span>
              <span className="border border-white/12 bg-[#0E1014] px-2 py-1 text-white/55">
                {data.early_warning.data_health.available_components}/3 DOMAINS ONLINE
              </span>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-px border border-white/12 bg-white/12 lg:grid-cols-12">
            {/* Score Gauge & Classification Warning */}
            <div className="flex flex-col justify-between bg-[#0E1014] p-6 lg:col-span-3">
              <div>
                <p className="font-mono text-[10px] tracking-[0.16em] text-white/45 uppercase">
                  COMPOSITE PRECURSOR SCORE
                </p>
                <div className="mt-4">
                  <RadialMeter
                    value={data.early_warning.score}
                    max={100}
                    label={data.early_warning.level}
                    sublabel={`${data.early_warning.data_health.events_considered.toLocaleString()} EVENTS · ${data.early_warning.data_health.independent_sources.toLocaleString()} SOURCES`}
                    color={
                      data.early_warning.score >= 55
                        ? '#D44B4B'
                        : data.early_warning.score >= 35
                          ? '#D4943A'
                          : '#5CA374'
                    }
                  />
                </div>
              </div>
              <div className="mt-5 border-t border-white/10 pt-4">
                <p className="font-mono text-[10px] text-[#E6AE5C] uppercase">
                  {data.early_warning.classification.replace(/-/g, ' ')}
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-white/60">
                  {data.early_warning.method.warning}
                </p>
              </div>
            </div>

            {/* Historical Sparkline + Active Alerts */}
            <div className="flex flex-col justify-between bg-[#0E1014] p-6 lg:col-span-5">
              <div>
                <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase">
                  <span className="flex items-center gap-1.5 text-white/55">
                    <Activity className="h-3.5 w-3.5 text-[#D4943A]" />
                    PRECURSOR TRAJECTORY ({data.early_warning.history.length} CYCLES)
                  </span>
                  <span className="tabular-nums text-white/45">
                    MIN {ewMin.toFixed(1)} · MAX {ewMax.toFixed(1)}
                  </span>
                </div>
                <div className="mt-4 border border-white/10 bg-[#090A0C] p-3">
                  <Sparkline
                    values={ewHistoryValues}
                    color="#D4943A"
                    height={118}
                    showArea
                  />
                  <div className="mt-2 flex items-center justify-between font-mono text-[9.5px] text-white/40 uppercase">
                    <span>
                      {data.early_warning.history[0]
                        ? formatUtcStamp(data.early_warning.history[0].timestamp)
                        : '—'}
                    </span>
                    <span>
                      {data.early_warning.history[data.early_warning.history.length - 1]
                        ? formatUtcStamp(
                            data.early_warning.history[data.early_warning.history.length - 1]
                              .timestamp,
                          )
                        : '—'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Active Precursor Alerts */}
              <div className="mt-5 space-y-2">
                <p className="font-mono text-[10px] tracking-[0.16em] text-white/45 uppercase">
                  ACTIVE TRIAGE ALERTS ({data.early_warning.alerts.length})
                </p>
                {data.early_warning.alerts.map((alert) => (
                  <div
                    key={alert.id}
                    className="border border-[#D4943A]/35 bg-[#D4943A]/[0.06] p-3"
                  >
                    <div className="flex items-center justify-between gap-2 font-mono text-[10.5px]">
                      <span className="flex items-center gap-1.5 font-semibold text-[#E6AE5C] uppercase">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        {alert.title}
                      </span>
                      <span className="tabular-nums text-white/85">
                        {alert.level} · {alert.score.toFixed(1)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-white/70">{alert.why}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* 3 Domain Components Breakdown */}
            <div className="bg-[#0E1014] p-6 lg:col-span-4">
              <p className="font-mono text-[10px] tracking-[0.16em] text-white/45 uppercase">
                DOMAIN COMPONENT BREAKDOWN
              </p>
              <div className="mt-4 space-y-4">
                {/* Narrative Pressure */}
                {narrativeComp && (
                  <div className="border border-white/10 bg-[#090A0C] p-3.5">
                    <div className="flex items-baseline justify-between gap-2 font-mono text-xs">
                      <span className="text-white/85">{narrativeComp.label}</span>
                      <span className="font-semibold tabular-nums text-[#E6AE5C]">
                        {narrativeComp.score.toFixed(1)}
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 w-full bg-white/[0.06]">
                      <div
                        className="h-full bg-[#D4943A]"
                        style={{ width: `${Math.min(100, narrativeComp.score)}%` }}
                      />
                    </div>
                    <p className="mt-2 font-mono text-[10px] text-white/45">
                      WEIGHT {((data.early_warning.method.weights.narrative_pressure ?? 0) * 100).toFixed(0)}% ·{' '}
                      {narrativeComp.precursor_event_count ?? 0} PRECURSOR EVENTS ·{' '}
                      {narrativeComp.countries_with_precursors?.length ?? 0} JURISDICTIONS
                    </p>
                  </div>
                )}

                {/* Synchronized Acceleration */}
                {accelComp && (
                  <div className="border border-white/10 bg-[#090A0C] p-3.5">
                    <div className="flex items-baseline justify-between gap-2 font-mono text-xs">
                      <span className="text-white/85">{accelComp.label}</span>
                      <span className="font-semibold tabular-nums text-[#7CC494]">
                        {accelComp.score.toFixed(1)}
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 w-full bg-white/[0.06]">
                      <div
                        className="h-full bg-[#5CA374]"
                        style={{ width: `${Math.min(100, accelComp.score)}%` }}
                      />
                    </div>
                    <p className="mt-2 font-mono text-[10px] text-white/45">
                      WEIGHT {((data.early_warning.method.weights.synchronized_acceleration ?? 0) * 100).toFixed(0)}% ·{' '}
                      {accelComp.rising_entities ?? 0}/{accelComp.entities_compared ?? 0} RISING
                    </p>
                    {accelComp.largest_changes && accelComp.largest_changes.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5 font-mono text-[10px]">
                        {accelComp.largest_changes.map((chg) => (
                          <button
                            key={chg.entity}
                            type="button"
                            onClick={() => {
                              const match = countryReadings.find((c) => c.code === chg.entity);
                              if (match) handleSelectCountry(match, true);
                            }}
                            className="border border-white/12 bg-[#0E1014] px-1.5 py-0.5 tabular-nums text-white/75 hover:border-white/40 hover:text-white"
                          >
                            {chg.entity} +{chg.change.toFixed(2)}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Cross-Market Dislocation */}
                {marketComp && (
                  <div className="border border-white/10 bg-[#090A0C] p-3.5">
                    <div className="flex items-baseline justify-between gap-2 font-mono text-xs">
                      <span className="text-white/65">{marketComp.label}</span>
                      <span className="font-mono text-[10px] uppercase text-white/45">
                        {marketComp.available
                          ? marketComp.score.toFixed(1)
                          : 'OFFLINE · RENORMALIZED'}
                      </span>
                    </div>
                    <p className="mt-1.5 font-mono text-[10px] text-white/40">
                      SERIES AVAILABLE: {marketComp.series_available ?? 0}/
                      {marketComp.indicators?.length ?? 3} (
                      {marketComp.indicators?.map((i) => i.label).join(', ')})
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Interactive Narrative Signal Evidence Strip */}
          {narrativeComp?.signals && narrativeComp.signals.length > 0 && (
            <div className="mt-4 border border-white/12 bg-[#0E1014]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-5 py-3">
                <span className="flex items-center gap-2 font-mono text-[10.5px] tracking-[0.14em] text-white/55 uppercase">
                  <Radio className="h-3.5 w-3.5 text-[#D4943A]" />
                  VERIFIED PRECURSOR SIGNAL TAXONOMY
                </span>
                <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
                  {narrativeComp.signals.map((sig) => (
                    <button
                      key={sig.id}
                      type="button"
                      onClick={() => setActiveSignalId(sig.id)}
                      className={`border px-2.5 py-1 uppercase transition-colors ${
                        activeSignal?.id === sig.id
                          ? 'border-white/55 bg-white/10 text-white'
                          : 'border-white/12 bg-[#090A0C] text-white/60 hover:text-white'
                      }`}
                    >
                      {sig.label} ({sig.event_count})
                    </button>
                  ))}
                </div>
              </div>
              {activeSignal && (
                <div className="grid grid-cols-1 divide-y divide-white/10 md:grid-cols-3 md:divide-x md:divide-y-0">
                  {activeSignal.evidence.map((ev, idx) => (
                    <a
                      key={`${activeSignal.id}-${idx}`}
                      href={ev.link}
                      target="_blank"
                      rel="noreferrer"
                      className="group block p-4 transition-colors hover:bg-white/[0.03]"
                    >
                      <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-white/45 uppercase">
                        <span>
                          {ev.country} · {ev.source}
                        </span>
                        <ExternalLink className="h-3 w-3 text-white/35 group-hover:text-white" />
                      </div>
                      <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-white/85 group-hover:text-white">
                        {ev.title}
                      </p>
                      <div className="mt-2.5 flex flex-wrap gap-1">
                        {ev.terms.map((term) => (
                          <span
                            key={term}
                            className="border border-[#D4943A]/35 bg-[#D4943A]/10 px-1.5 py-0.5 font-mono text-[9.5px] text-[#E6AE5C] uppercase"
                          >
                            {term}
                          </span>
                        ))}
                      </div>
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* === 3. 13 GEOPOLITICAL BLOC COMPARISON === */}
        <section aria-labelledby="wti-blocs-heading">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/12 pb-4">
            <div>
              <p className="font-mono text-[10.5px] tracking-[0.18em] text-white/45 uppercase">
                REGIONAL &amp; INSTITUTIONAL ALIGNMENTS
              </p>
              <h2
                id="wti-blocs-heading"
                className="mt-1 text-2xl font-semibold tracking-[-0.025em]"
              >
                13 Geopolitical Bloc Comparison
              </h2>
            </div>
            <p className="font-mono text-[10.5px] text-white/45 uppercase">
              BASELINE GLOBAL COMPOSITE: {data.meta.main_index.toFixed(2)}
            </p>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="border border-white/12 bg-[#0E1014] p-6 lg:col-span-5">
              <p className="mb-4 font-mono text-[10px] tracking-[0.16em] text-white/45 uppercase">
                RANKED BLOC PRESSURE (1–10 SCALE)
              </p>
              <HorizontalBarChart
                maxValue={10}
                items={sortedGroups.map((g) => ({
                  label: g.name,
                  value: g.average,
                  color: statusHex(g.status),
                }))}
              />
            </div>

            <div className="grid grid-cols-2 gap-px border border-white/12 bg-white/12 sm:grid-cols-3 lg:col-span-7">
              {sortedGroups.map((g) => {
                const delta = g.average - data.meta.main_index;
                return (
                  <div
                    key={g.id}
                    className="flex flex-col justify-between bg-[#0E1014] p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-mono text-[10px] text-white/45 uppercase">
                        {g.id}
                      </span>
                      <span
                        className={`border px-1.5 py-0.5 font-mono text-[9px] uppercase ${statusPillClasses(
                          g.status,
                        )}`}
                      >
                        {g.status}
                      </span>
                    </div>
                    <div className="mt-4">
                      <p className="text-sm font-medium text-white/90">{g.name}</p>
                      <div className="mt-1 flex items-baseline justify-between font-mono">
                        <span className="text-2xl font-semibold tabular-nums text-[#F2F3F0]">
                          {g.average.toFixed(2)}
                        </span>
                        <span
                          className={`text-[10.5px] tabular-nums ${
                            delta > 0 ? 'text-[#E6AE5C]' : 'text-[#7CC494]'
                          }`}
                        >
                          {delta >= 0 ? '+' : ''}
                          {delta.toFixed(2)} vs WTI
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* === 4. SEARCHABLE 195-COUNTRY THREAT TABLE === */}
        <section aria-labelledby="wti-table-heading">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/12 pb-4">
            <div>
              <p className="font-mono text-[10.5px] tracking-[0.18em] text-white/45 uppercase">
                SOURCE-LINKED JURISDICTION LEDGER
              </p>
              <h2
                id="wti-table-heading"
                className="mt-1 text-2xl font-semibold tracking-[-0.025em]"
              >
                {countryReadings.length} Monitored Jurisdictions
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-white/40" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter country, ISO, headline..."
                  aria-label="Filter jurisdictions"
                  className="w-64 border border-white/15 bg-[#0E1014] py-1.5 pr-3 pl-8 font-mono text-xs text-white placeholder:text-white/35 focus:border-white/45 focus:outline-none"
                />
              </div>

              {(['ALL', 'CRITICAL', 'ELEVATED', 'STABLE'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`border px-2.5 py-1.5 font-mono text-[10.5px] uppercase transition-colors ${
                    statusFilter === st
                      ? 'border-white/60 bg-white/10 text-white'
                      : 'border-white/12 bg-[#0E1014] text-white/55 hover:text-white'
                  }`}
                >
                  {st}
                </button>
              ))}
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
                      <span>JURISDICTION</span>
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('index')}
                      className="inline-flex items-center gap-1 hover:text-white"
                    >
                      <span>WTI INDEX</span>
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3">STATUS</th>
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
                  <th className="px-4 py-3">LEAD EVIDENCE RECORD</th>
                  <th className="px-4 py-3 text-right">ACTION</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8 text-sm">
                {filteredCountries.map((c) => {
                  const isSelected = selectedCountry?.code === c.code;
                  return (
                    <tr
                      key={c.code}
                      onClick={() => handleSelectCountry(c, true)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <span className="w-8 font-mono text-xs text-white/45">{c.code}</span>
                          <span className="font-medium text-white/90">{c.name}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-sm font-semibold tabular-nums">
                        {c.index !== null ? c.index.toFixed(2) : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block border px-1.5 py-0.5 font-mono text-[9.5px] uppercase ${statusPillClasses(
                            c.status,
                          )}`}
                        >
                          {c.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums text-white/70">
                        {c.events ?? 0}
                      </td>
                      <td className="max-w-md px-4 py-3">
                        {c.event ? (
                          <div className="truncate text-xs text-white/70">{c.event.title}</div>
                        ) : (
                          <span className="font-mono text-[10px] text-white/35">NO RECORD</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[10px] text-white/55 uppercase">
                        INSPECT →
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {filteredCountries.length === 0 && (
              <div className="p-8 text-center font-mono text-xs text-white/45 uppercase">
                NO JURISDICTIONS MATCH CURRENT FILTER
              </div>
            )}
          </div>
          <p className="mt-3 font-mono text-[10px] text-white/40 uppercase">
            SHOWING {filteredCountries.length} OF {countryReadings.length} JURISDICTIONS · CLICK ANY
            ROW TO FOCUS 3D GLOBE &amp; OPEN EVIDENCE DRAWER
          </p>
        </section>
      </main>

      {/* === CLICKABLE EVIDENCE DRAWER === */}
      {drawerOpen && selectedCountry && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/65"
          onClick={() => setDrawerOpen(false)}
        >
          <aside
            className="tactical-scroll flex h-full w-full max-w-lg flex-col justify-between overflow-y-auto border-l border-white/15 bg-[#090A0C] p-6 sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <div className="flex items-start justify-between gap-4 border-b border-white/12 pb-5">
                <div>
                  <p className="font-mono text-[10px] tracking-[0.18em] text-white/45 uppercase">
                    WTI JURISDICTION EVIDENCE DOSSIER // {selectedCountry.code}
                  </p>
                  <h3 className="mt-1.5 text-2xl font-semibold tracking-[-0.02em]">
                    {selectedCountry.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close evidence drawer"
                  className="border border-white/15 p-2 text-white/60 hover:border-white/40 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-5 grid grid-cols-3 gap-px border border-white/12 bg-white/12 font-mono">
                <div className="bg-[#0E1014] p-3.5">
                  <p className="text-[9.5px] text-white/45 uppercase">WTI SCORE</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">
                    {selectedCountry.index !== null ? selectedCountry.index.toFixed(2) : '—'}
                  </p>
                </div>
                <div className="bg-[#0E1014] p-3.5">
                  <p className="text-[9.5px] text-white/45 uppercase">BAND</p>
                  <p className="mt-1.5">
                    <span
                      className={`inline-block border px-1.5 py-0.5 text-[10px] uppercase ${statusPillClasses(
                        selectedCountry.status,
                      )}`}
                    >
                      {selectedCountry.status}
                    </span>
                  </p>
                </div>
                <div className="bg-[#0E1014] p-3.5">
                  <p className="text-[9.5px] text-white/45 uppercase">EVENTS</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">
                    {selectedCountry.events ?? 0}
                  </p>
                </div>
              </div>

              <div className="mt-4 border border-white/10 bg-[#0E1014] px-4 py-3 font-mono text-[11px] text-white/60">
                VERIFIED CENTROID: {formatCoord(selectedCountry.centre)}
              </div>

              <div className="mt-6">
                <p className="font-mono text-[10px] tracking-[0.16em] text-white/45 uppercase">
                  PRIMARY SOURCE EVIDENCE
                </p>
                {selectedCountry.event ? (
                  <div className="mt-3 border border-white/12 bg-[#0E1014] p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] uppercase">
                      <span className="border border-white/15 bg-[#090A0C] px-2 py-0.5 text-white/75">
                        CATEGORY: {selectedCountry.event.category.replace(/_/g, ' ')}
                      </span>
                      <span className="tabular-nums text-white/55">
                        WEIGHT: {selectedCountry.event.weight}
                      </span>
                    </div>
                    <p className="mt-4 text-sm leading-relaxed text-white/90">
                      {selectedCountry.event.title}
                    </p>
                    <p className="mt-3 font-mono text-[10.5px] text-white/45">
                      PUBLISHED: {selectedCountry.event.date}
                    </p>
                    <div className="mt-5">
                      <a
                        href={selectedCountry.event.link}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-2 border border-white/30 bg-white/[0.05] px-4 py-2 font-mono text-[11px] text-white uppercase hover:bg-white/12"
                      >
                        <span>Open Upstream Source Article</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 border border-white/10 bg-[#0E1014] p-5 font-mono text-xs text-white/45">
                    NO LEAD SOURCE RECORD ATTACHED FOR THIS CYCLE.
                  </div>
                )}
              </div>
            </div>

            <div className="mt-8 border-t border-white/10 pt-4 font-mono text-[10px] text-white/45">
              <div className="flex items-start gap-2">
                <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white/45" />
                <span>
                  Upstream headlines belong to their original publishers. Scores represent automated
                  news-flow pressure, not verified kinetic certainty.
                </span>
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
