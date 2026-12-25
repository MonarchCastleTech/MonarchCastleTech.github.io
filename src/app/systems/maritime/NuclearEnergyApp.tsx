import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Atom,
  Database,
  ExternalLink,
  Factory,
  Info,
  Layers,
  Zap,
} from 'lucide-react';
import { useSystemData } from '../../hooks/useSystemData';
import { SystemSubHeader } from '../../components/viz/SystemHeaderBar';
import { TacticalMap, type MapMarker } from '../../components/viz/TacticalMap';
import { HorizontalBarChart, Sparkline } from '../../components/viz/TelemetryCharts';
import { formatUtcStamp } from '../../lib/dataIntegrity';

interface VerifiedShare {
  countryCode: string;
  countryName: string;
  nuclearSharePct: number;
  observationYear: number;
}

interface ReactorUnit {
  name: string;
  type: string;
  capacityMw: number;
  status: string;
}

interface ReactorSite {
  id: string;
  name: string;
  location: string;
  country: string;
  lat: number;
  lng: number;
  status: string;
  capacityMw: number;
  gridShare: string;
  established: number;
  buildYear: number;
  capitalCostBillion: number;
  delayYears: number;
  supplyChainRisk: string;
  capacityHistory: number[];
  reactors: ReactorUnit[];
  description: string;
}

interface ForgeChokepoint {
  id: string;
  name: string;
  country: string;
  lat: number;
  lng: number;
  status: string;
  type: string;
  description: string;
}

interface UraniumStage {
  process: string;
  unit: string;
  description: string;
  leaders: Array<{ entity: string; sharePct: number }>;
}

interface ExposureRow {
  countryCode: string;
  countryName: string;
  nuclearSharePct: number;
  activeReactorCount: number;
  activeNetCapacityMw: number;
}

interface NuclearPayload {
  slug: string;
  integrity: {
    status: string;
    syncedAt: string;
    scopeNote: string;
  };
  freshness: {
    source: string;
    sourceUrl: string;
    checkedAt: string;
    dataThroughYear: number;
    status: string;
    detail: string;
  };
  verifiedShares: VerifiedShare[];
  reactors: ReactorSite[];
  chokepoints: ForgeChokepoint[];
  uraniumCycle: UraniumStage[];
  exposure: ExposureRow[];
}

type MapFilter = 'ALL' | 'REACTORS' | 'FORGES';
type SortField = 'nuclearSharePct' | 'activeReactorCount' | 'activeNetCapacityMw' | 'countryName';

function reactorColor(status: string): string {
  const s = status.toLowerCase();
  if (s === 'operational') return '#7DA86E';
  if (s === 'construction') return '#D4943A';
  return '#D44B4B';
}

function riskBadge(risk: string): string {
  const r = risk.toLowerCase();
  if (r === 'extreme' || r === 'high') return 'border-[#D44B4B]/50 bg-[#D44B4B]/15 text-[#F08080]';
  if (r === 'medium') return 'border-[#D4943A]/50 bg-[#D4943A]/15 text-[#F0B462]';
  return 'border-[#7DA86E]/45 bg-[#7DA86E]/12 text-[#9FD18E]';
}

const STAGE_COLORS = ['#7DA86E', '#4E8CA8', '#D4943A', '#C95A5A', '#6A7685'];

export default function NuclearEnergyApp() {
  const { data, loading, error } = useSystemData<NuclearPayload>('nuclear-energy-intelligence');
  const [mapFilter, setMapFilter] = useState<MapFilter>('ALL');
  const [selectedId, setSelectedId] = useState<string>('barakah');
  const [activeStageIdx, setActiveStageIdx] = useState<number>(2); // Default to Enrichment (SWU) bottleneck
  const [sortField, setSortField] = useState<SortField>('nuclearSharePct');
  const [sortAsc, setSortAsc] = useState<boolean>(false);

  const obsYearByCode = useMemo(() => {
    const map = new Map<string, number>();
    if (!data) return map;
    data.verifiedShares.forEach((v) => map.set(v.countryCode, v.observationYear));
    return map;
  }, [data]);

  const markers = useMemo<MapMarker[]>(() => {
    if (!data) return [];
    const list: MapMarker[] = [];
    if (mapFilter === 'ALL' || mapFilter === 'REACTORS') {
      data.reactors.forEach((r) => {
        list.push({
          id: r.id,
          label: r.name,
          lon: r.lng,
          lat: r.lat,
          color: reactorColor(r.status),
          size: 11,
          detail: `${r.status} · ${r.capacityMw.toLocaleString()} MW · Grid ${r.gridShare}`,
        });
      });
    }
    if (mapFilter === 'ALL' || mapFilter === 'FORGES') {
      data.chokepoints.forEach((c) => {
        list.push({
          id: c.id,
          label: c.name,
          lon: c.lng,
          lat: c.lat,
          color: c.status === 'Restricted' ? '#D4943A' : '#4E8CA8',
          size: 10,
          detail: `${c.type} (${c.country}) · ${c.status}`,
        });
      });
    }
    return list;
  }, [data, mapFilter]);

  const selectedReactor = useMemo(() => {
    if (!data) return null;
    return data.reactors.find((r) => r.id === selectedId) ?? null;
  }, [data, selectedId]);

  const selectedForge = useMemo(() => {
    if (!data) return null;
    return data.chokepoints.find((c) => c.id === selectedId) ?? null;
  }, [data, selectedId]);

  const sortedExposure = useMemo(() => {
    if (!data) return [];
    return [...data.exposure].sort((a, b) => {
      if (sortField === 'countryName') {
        return sortAsc
          ? a.countryName.localeCompare(b.countryName)
          : b.countryName.localeCompare(a.countryName);
      }
      const diff = a[sortField] - b[sortField];
      return sortAsc ? diff : -diff;
    });
  }, [data, sortField, sortAsc]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortField(field);
      setSortAsc(field === 'countryName');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#090A0C] pt-16 text-[#F2F3F0]">
        <SystemSubHeader slug="nuclear-energy-intelligence" />
        <div className="mx-auto max-w-[1440px] px-5 py-16 sm:px-8 lg:px-10">
          <div className="border border-white/12 bg-[#0E1014] p-10 font-mono text-xs tracking-[0.14em] text-white/50 uppercase">
            LOADING NUCLEAR GENERATION &amp; FUEL CYCLE TELEMETRY...
          </div>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#090A0C] pt-16 text-[#F2F3F0]">
        <SystemSubHeader slug="nuclear-energy-intelligence" />
        <div className="mx-auto max-w-[1440px] px-5 py-16 sm:px-8 lg:px-10">
          <div className="border border-[#D44B4B]/45 bg-[#D44B4B]/10 p-8 font-mono text-xs text-[#F08080]">
            TELEMETRY LOAD FAILURE: {error ?? 'Empty payload'}
          </div>
        </div>
      </div>
    );
  }

  const activeStage = data.uraniumCycle[activeStageIdx] ?? data.uraniumCycle[0];
  const shareBarItems = data.verifiedShares.map((v) => ({
    label: `${v.countryName} (${v.countryCode})`,
    value: v.nuclearSharePct,
    sublabel: `OWID observation year: ${v.observationYear}${v.observationYear < data.freshness.dataThroughYear ? ' · prior annual release' : ''}`,
    color: v.nuclearSharePct >= 40 ? '#7DA86E' : v.nuclearSharePct >= 20 ? '#4E8CA8' : '#7E8A98',
  }));

  return (
    <div className="min-h-screen bg-[#090A0C] pt-16 pb-20 text-[#F2F3F0]">
      <SystemSubHeader
        slug="nuclear-energy-intelligence"
        rightSlot={
          <span className="text-white/55">
            OWID THROUGH {data.freshness.dataThroughYear} · CHECKED {formatUtcStamp(data.freshness.checkedAt)}
          </span>
        }
      />

      <main className="mx-auto max-w-[1440px] space-y-6 px-5 pt-6 sm:px-8 lg:px-10">
        {/* OWID FRESHNESS & SCOPE DISCLOSURE BANNER */}
        <section className="grid grid-cols-1 border border-white/12 bg-[#0E1014] lg:grid-cols-12">
          <div className="border-b border-white/10 p-5 lg:col-span-8 lg:border-r lg:border-b-0">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[10.5px] uppercase">
              <span className="inline-flex items-center gap-1.5 text-[#9FD18E]">
                <Atom className="h-3.5 w-3.5" /> STRATEGIC ENERGY GENERATION &amp; FUEL CYCLE TERMINAL
              </span>
              <span className="border border-[#7DA86E]/45 bg-[#7DA86E]/12 px-2 py-0.5 text-[#9FD18E]">
                OWID DATA THROUGH {data.freshness.dataThroughYear} ({data.freshness.status.toUpperCase()})
              </span>
            </div>
            <p className="mt-2.5 text-sm leading-relaxed text-white/85">{data.integrity.scopeNote}</p>
            <div className="mt-2 flex flex-wrap items-center gap-4 font-mono text-[10.5px] text-white/45">
              <span>{data.freshness.detail}</span>
              <a
                href={data.freshness.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[#9FD18E] hover:underline"
              >
                {data.freshness.source} <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>

          <div className="grid grid-cols-3 divide-x divide-white/10 font-mono lg:col-span-4">
            <div className="flex flex-col justify-center p-4">
              <div className="text-[9.5px] text-white/40 uppercase">OWID NATIONS</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums text-white">
                {data.verifiedShares.length}
              </div>
              <div className="text-[10px] text-white/45">Verified shares</div>
            </div>
            <div className="flex flex-col justify-center p-4">
              <div className="text-[9.5px] text-white/40 uppercase">MAPPED PLANTS</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums text-[#9FD18E]">
                {data.reactors.length}
              </div>
              <div className="text-[10px] text-white/45">Reference sites</div>
            </div>
            <div className="flex flex-col justify-center p-4">
              <div className="text-[9.5px] text-white/40 uppercase">HEAVY FORGES</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums text-[#7FC0DD]">
                {data.chokepoints.length}
              </div>
              <div className="text-[10px] text-white/45">RPV bottlenecks</div>
            </div>
          </div>
        </section>

        {/* INTERACTIVE INFRASTRUCTURE MAP + FACILITY DOSSIER */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="flex flex-col border border-white/12 bg-[#0E1014] lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3 font-mono text-[11px]">
              <span className="inline-flex items-center gap-2 text-white/90 uppercase">
                <Factory className="h-4 w-4 text-[#7DA86E]" />
                REACTOR SITES &amp; ULTRA-HEAVY RPV FORGING CHOKEPOINTS
              </span>
              <div className="flex items-center gap-1.5 text-[10px]">
                {(['ALL', 'REACTORS', 'FORGES'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setMapFilter(f)}
                    className={`border px-2.5 py-1 uppercase transition-colors ${
                      mapFilter === f
                        ? 'border-[#7DA86E] bg-[#7DA86E]/20 text-white'
                        : 'border-white/12 bg-[#090A0C] text-white/55 hover:text-white'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative">
              <TacticalMap
                center={[22, 34]}
                zoom={1.55}
                markers={markers}
                selectedId={selectedId}
                onSelectMarker={(m) => setSelectedId(m.id)}
                className="h-[430px] w-full border-0"
              />
              <div className="pointer-events-none absolute bottom-3 left-3 border border-white/12 bg-[#090A0C]/90 px-3 py-2 font-mono text-[10px] text-white/70">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 bg-[#7DA86E]" /> Operational
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 bg-[#D4943A]" /> Construction / Restricted
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 bg-[#D44B4B]" /> Shutdown
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 bg-[#4E8CA8]" /> Heavy Forge
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Node Selector Bar */}
            <div className="flex flex-wrap gap-1.5 border-t border-white/10 bg-[#0B0D10] p-3 font-mono text-[10px]">
              {data.reactors.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setSelectedId(r.id)}
                  className={`border px-2 py-1 uppercase transition-colors ${
                    selectedId === r.id
                      ? 'border-[#7DA86E] bg-[#7DA86E]/20 text-white'
                      : 'border-white/10 bg-[#090A0C] text-white/55 hover:text-white'
                  }`}
                >
                  {r.name.split(' ')[0]} · {r.capacityMw}MW
                </button>
              ))}
              {data.chokepoints.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedId(c.id)}
                  className={`border px-2 py-1 uppercase transition-colors ${
                    selectedId === c.id
                      ? 'border-[#4E8CA8] bg-[#4E8CA8]/20 text-white'
                      : 'border-white/10 bg-[#090A0C] text-white/50 hover:text-white'
                  }`}
                >
                  FORGE: {c.country.split(',')[0]}
                </button>
              ))}
            </div>
          </div>

          {/* Right: Selected Reactor / Forge Dossier */}
          <div className="border border-white/12 bg-[#0E1014] p-5 lg:col-span-5">
            {selectedReactor ? (
              <div className="flex h-full flex-col justify-between space-y-4">
                <div>
                  <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
                    <div>
                      <div className="font-mono text-[10px] tracking-[0.12em] text-[#7DA86E] uppercase">
                        REACTOR STATION // {selectedReactor.country}
                      </div>
                      <h2 className="mt-1 text-lg font-medium text-white">{selectedReactor.name}</h2>
                      <div className="font-mono text-[11px] text-white/45">
                        {selectedReactor.location} · {selectedReactor.lat.toFixed(2)}°N, {selectedReactor.lng.toFixed(2)}°E
                      </div>
                    </div>
                    <span
                      className="border px-2 py-0.5 font-mono text-[10px] uppercase"
                      style={{
                        borderColor: `${reactorColor(selectedReactor.status)}80`,
                        color: reactorColor(selectedReactor.status),
                      }}
                    >
                      {selectedReactor.status}
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-2.5 font-mono text-xs sm:grid-cols-3 tabular-nums">
                    <div className="border border-white/10 bg-[#090A0C] p-3">
                      <div className="text-[9.5px] text-white/40 uppercase">CAPACITY</div>
                      <div className="mt-0.5 text-base font-semibold text-white">
                        {selectedReactor.capacityMw.toLocaleString()} MW
                      </div>
                    </div>
                    <div className="border border-white/10 bg-[#090A0C] p-3">
                      <div className="text-[9.5px] text-white/40 uppercase">GRID SHARE</div>
                      <div className="mt-0.5 text-base font-semibold text-[#9FD18E]">
                        {selectedReactor.gridShare}
                      </div>
                    </div>
                    <div className="border border-white/10 bg-[#090A0C] p-3">
                      <div className="text-[9.5px] text-white/40 uppercase">CAPITAL COST</div>
                      <div className="mt-0.5 text-base font-semibold text-white">
                        ${selectedReactor.capitalCostBillion}B
                      </div>
                    </div>
                    <div className="border border-white/10 bg-[#090A0C] p-3">
                      <div className="text-[9.5px] text-white/40 uppercase">BUILD YEAR</div>
                      <div className="mt-0.5 text-white/90">{selectedReactor.buildYear}</div>
                    </div>
                    <div className="border border-white/10 bg-[#090A0C] p-3">
                      <div className="text-[9.5px] text-white/40 uppercase">DELAY</div>
                      <div className="mt-0.5 text-white/90">{selectedReactor.delayYears} yrs</div>
                    </div>
                    <div className="border border-white/10 bg-[#090A0C] p-3">
                      <div className="text-[9.5px] text-white/40 uppercase">SUPPLY RISK</div>
                      <span
                        className={`mt-1 inline-block border px-1.5 py-0.5 text-[9.5px] uppercase ${riskBadge(
                          selectedReactor.supplyChainRisk,
                        )}`}
                      >
                        {selectedReactor.supplyChainRisk}
                      </span>
                    </div>
                  </div>

                  <p className="mt-4 text-xs leading-relaxed text-white/70">{selectedReactor.description}</p>

                  {/* Unit Breakdown */}
                  <div className="mt-4 space-y-1.5">
                    <div className="font-mono text-[10px] tracking-[0.12em] text-white/45 uppercase">
                      UNIT CONFIGURATION
                    </div>
                    {selectedReactor.reactors.map((u) => (
                      <div
                        key={u.name}
                        className="flex items-center justify-between border border-white/10 bg-[#090A0C] px-3 py-2 font-mono text-xs tabular-nums"
                      >
                        <span className="text-white/90">
                          {u.name} <span className="text-white/45">({u.type})</span>
                        </span>
                        <span className="text-white/80">
                          {u.capacityMw.toLocaleString()} MW · {u.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Capacity Factor History */}
                <div className="border-t border-white/10 pt-3">
                  <div className="mb-1.5 flex items-center justify-between font-mono text-[10px] text-white/45 uppercase">
                    <span>CAPACITY FACTOR TRAJECTORY (%)</span>
                    <span className="tabular-nums">
                      LATEST {selectedReactor.capacityHistory[selectedReactor.capacityHistory.length - 1] ?? 0}%
                    </span>
                  </div>
                  <Sparkline
                    values={selectedReactor.capacityHistory}
                    color={reactorColor(selectedReactor.status)}
                    height={56}
                    showArea
                  />
                </div>
              </div>
            ) : selectedForge ? (
              <div className="flex h-full flex-col justify-between space-y-4">
                <div>
                  <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
                    <div>
                      <div className="font-mono text-[10px] tracking-[0.12em] text-[#4E8CA8] uppercase">
                        SUPPLY-CHAIN CHOKEPOINT // {selectedForge.type}
                      </div>
                      <h2 className="mt-1 text-lg font-medium text-white">{selectedForge.name}</h2>
                      <div className="font-mono text-[11px] text-white/45">
                        {selectedForge.country} · {selectedForge.lat.toFixed(2)}°N, {selectedForge.lng.toFixed(2)}°E
                      </div>
                    </div>
                    <span className="border border-[#4E8CA8]/50 bg-[#4E8CA8]/12 px-2 py-0.5 font-mono text-[10px] text-[#7FC0DD] uppercase">
                      {selectedForge.status}
                    </span>
                  </div>
                  <p className="mt-4 text-sm leading-relaxed text-white/75">{selectedForge.description}</p>
                </div>
                <div className="border border-white/10 bg-[#090A0C] p-4 font-mono text-xs text-white/60">
                  <div className="inline-flex items-center gap-1.5 text-[10px] text-[#7FC0DD] uppercase">
                    <Info className="h-3.5 w-3.5" /> INDUSTRIAL BOTTLENECK CONTEXT
                  </div>
                  <p className="mt-1.5 leading-relaxed">
                    Single-piece Gen-III+ reactor pressure vessels require &gt;10,000-ton hydraulic forging presses. Only six facilities worldwide operate at this industrial tier.
                  </p>
                </div>
              </div>
            ) : null}
          </div>
        </section>

        {/* OWID 23-COUNTRY NUCLEAR SHARE + 3-STAGE URANIUM FUEL CYCLE */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left: OWID 23-Country Horizontal Bar Chart */}
          <div className="border border-white/12 bg-[#0E1014] p-5 lg:col-span-6">
            <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <div className="inline-flex items-center gap-1.5 font-mono text-[11px] tracking-[0.12em] text-[#9FD18E] uppercase">
                  <Zap className="h-3.5 w-3.5" /> OWID VERIFIED NUCLEAR SHARE OF ELECTRICITY (23 NATIONS)
                </div>
                <p className="mt-1 font-mono text-[10px] text-white/45 uppercase">
                  EXPLICIT OBSERVATION YEAR PER COUNTRY · DATA THROUGH {data.freshness.dataThroughYear}
                </p>
              </div>
            </div>
            <div className="max-h-[520px] overflow-y-auto pr-2">
              <HorizontalBarChart items={shareBarItems} maxValue={75} unit="%" />
            </div>
          </div>

          {/* Right: Interactive 3-Stage Uranium Fuel Cycle Panel */}
          <div className="flex flex-col justify-between border border-white/12 bg-[#0E1014] p-5 lg:col-span-6">
            <div>
              <div className="mb-4 border-b border-white/10 pb-3">
                <div className="inline-flex items-center gap-1.5 font-mono text-[11px] tracking-[0.12em] text-[#D4943A] uppercase">
                  <Layers className="h-3.5 w-3.5" /> 3-STAGE NUCLEAR FUEL CYCLE CONCENTRATION
                </div>
                <p className="mt-1 text-xs text-white/55">
                  Inspect upstream extraction, chemical conversion, and centrifuge enrichment bottlenecks across the global uranium supply chain.
                </p>
              </div>

              {/* 3 Stage Interactive Stepper */}
              <div className="grid grid-cols-3 gap-2 font-mono">
                {data.uraniumCycle.map((stage, idx) => {
                  const active = idx === activeStageIdx;
                  const topLeader = stage.leaders[0];
                  return (
                    <button
                      key={stage.process}
                      type="button"
                      onClick={() => setActiveStageIdx(idx)}
                      className={`border p-3 text-left transition-colors ${
                        active
                          ? 'border-[#D4943A] bg-[#D4943A]/12 text-white'
                          : 'border-white/12 bg-[#090A0C] text-white/60 hover:text-white'
                      }`}
                    >
                      <div className="text-[9.5px] text-[#D4943A] uppercase">STAGE 0{idx + 1}</div>
                      <div className="mt-1 text-xs font-semibold text-white">{stage.process}</div>
                      {topLeader && (
                        <div className="mt-1.5 truncate text-[10px] text-white/50 tabular-nums">
                          #1 {topLeader.entity.split(' ')[0]} ({topLeader.sharePct}%)
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Active Stage Breakdown */}
              {activeStage && (
                <div className="mt-5 space-y-5 border border-white/12 bg-[#090A0C] p-5">
                  <div>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-base font-medium text-white">{activeStage.process}</h3>
                      <span className="font-mono text-[10px] text-white/45 uppercase">{activeStage.unit}</span>
                    </div>
                    <p className="mt-1 text-xs text-white/60">{activeStage.description}</p>
                  </div>

                  {/* Segmented Share Bar */}
                  <div>
                    <div className="flex h-4 w-full overflow-hidden border border-white/12">
                      {activeStage.leaders.map((leader, idx) => (
                        <div
                          key={leader.entity}
                          style={{
                            width: `${leader.sharePct}%`,
                            backgroundColor: STAGE_COLORS[idx % STAGE_COLORS.length],
                          }}
                          title={`${leader.entity}: ${leader.sharePct}%`}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Leader Rows */}
                  <div className="space-y-3">
                    {activeStage.leaders.map((leader, idx) => (
                      <div key={leader.entity} className="space-y-1 font-mono text-xs">
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-2 text-white/90">
                            <span
                              className="h-2.5 w-2.5 shrink-0"
                              style={{ backgroundColor: STAGE_COLORS[idx % STAGE_COLORS.length] }}
                            />
                            {leader.entity}
                          </span>
                          <span className="font-semibold tabular-nums text-white">{leader.sharePct}%</span>
                        </div>
                        <div className="h-1.5 w-full bg-white/[0.06]">
                          <div
                            className="h-full"
                            style={{
                              width: `${leader.sharePct}%`,
                              backgroundColor: STAGE_COLORS[idx % STAGE_COLORS.length],
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Cross-Stage Summary Strip */}
            <div className="mt-5 grid grid-cols-3 gap-2 border-t border-white/10 pt-4 font-mono text-[10.5px]">
              <div className="border border-white/10 bg-[#090A0C] p-3">
                <div className="text-white/40 uppercase">MINING LEADER</div>
                <div className="mt-0.5 text-white">Kazakhstan · 43%</div>
              </div>
              <div className="border border-white/10 bg-[#090A0C] p-3">
                <div className="text-white/40 uppercase">CONVERSION LEADER</div>
                <div className="mt-0.5 text-[#F0B462]">Russia · 38%</div>
              </div>
              <div className="border border-white/10 bg-[#090A0C] p-3">
                <div className="text-white/40 uppercase">ENRICHMENT (SWU)</div>
                <div className="mt-0.5 text-[#F08080]">Russia · 46%</div>
              </div>
            </div>
          </div>
        </section>

        {/* SORTABLE 23-NATION EXPOSURE MATRIX */}
        <section className="border border-white/12 bg-[#0E1014] p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 font-mono text-[11px] tracking-[0.12em] text-white/85 uppercase">
              <Database className="h-4 w-4 text-[#7DA86E]" />
              23-NATION NUCLEAR FLEET EXPOSURE MATRIX (CLICK COLUMNS TO SORT)
            </div>
            <span className="font-mono text-[10px] text-white/45 uppercase">
              SOURCE: OWID ANNUAL ELECTRICITY SHARE &amp; ACTIVE FLEET CAPACITY
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse font-mono text-xs">
              <thead>
                <tr className="border-b border-white/12 text-left text-[10px] tracking-[0.1em] text-white/50 uppercase">
                  <th className="py-2.5 pr-4">#</th>
                  <th className="py-2.5 pr-4">
                    <button
                      type="button"
                      onClick={() => handleSort('countryName')}
                      className="inline-flex items-center gap-1 hover:text-white"
                    >
                      Jurisdiction
                      {sortField === 'countryName' &&
                        (sortAsc ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
                    </button>
                  </th>
                  <th className="py-2.5 pr-4 text-right">Obs. Year</th>
                  <th className="py-2.5 pr-4 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('nuclearSharePct')}
                      className="inline-flex items-center gap-1 hover:text-white"
                    >
                      Nuclear Share (%)
                      {sortField === 'nuclearSharePct' &&
                        (sortAsc ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
                    </button>
                  </th>
                  <th className="py-2.5 pr-4 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('activeReactorCount')}
                      className="inline-flex items-center gap-1 hover:text-white"
                    >
                      Active Reactors
                      {sortField === 'activeReactorCount' &&
                        (sortAsc ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
                    </button>
                  </th>
                  <th className="py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('activeNetCapacityMw')}
                      className="inline-flex items-center gap-1 hover:text-white"
                    >
                      Net Capacity (MW)
                      {sortField === 'activeNetCapacityMw' &&
                        (sortAsc ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] tabular-nums">
                {sortedExposure.map((row, idx) => {
                  const obsYear = obsYearByCode.get(row.countryCode) ?? data.freshness.dataThroughYear;
                  return (
                    <tr key={row.countryCode} className="hover:bg-white/[0.03]">
                      <td className="py-2.5 pr-4 text-white/40">{String(idx + 1).padStart(2, '0')}</td>
                      <td className="py-2.5 pr-4">
                        <span className="font-medium text-white">{row.countryName}</span>
                        <span className="ml-2 text-[10px] text-white/40">{row.countryCode}</span>
                      </td>
                      <td className="py-2.5 pr-4 text-right text-white/55">{obsYear}</td>
                      <td className="py-2.5 pr-4 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <div className="h-1.5 w-20 bg-white/[0.07]">
                            <div
                              className="h-full bg-[#7DA86E]"
                              style={{ width: `${Math.min(100, (row.nuclearSharePct / 70) * 100)}%` }}
                            />
                          </div>
                          <span className="w-12 text-right font-semibold text-white">
                            {row.nuclearSharePct.toFixed(1)}%
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 pr-4 text-right text-white/85">{row.activeReactorCount}</td>
                      <td className="py-2.5 text-right text-[#9FD18E]">
                        {row.activeNetCapacityMw.toLocaleString()} MW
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
