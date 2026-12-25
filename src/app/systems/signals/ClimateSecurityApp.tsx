import { useMemo, useState } from 'react';
import {
  CloudRain,
  Droplets,
  ExternalLink,
  Flame,
  Info,
  Leaf,
  MapPinOff,
  Search,
  ShieldAlert,
  Wheat,
  Wind,
  Zap,
} from 'lucide-react';
import { useSystemData } from '../../hooks/useSystemData';
import { SystemSubHeader } from '../../components/viz/SystemHeaderBar';
import { HorizontalBarChart } from '../../components/viz/TelemetryCharts';
import { formatUtcStamp } from '../../lib/dataIntegrity';

interface SignalEvent {
  title: string;
  source: string;
  url: string;
  date: string;
  category: string;
  severity: number | string | null;
  summary: string;
  verifiedGeo: [number, number] | null;
}

interface ClimatePayload {
  slug: string;
  integrity: {
    status: string;
    syncedAt: string;
    syntheticGeoRemoved: boolean;
    removedNoiseCount: number;
    retentionPolicy: string;
  };
  meta: {
    project: string;
    generated: string;
    mode: string;
    sources: string[];
    source_notes: string[];
    version: string;
    methodology: {
      scope: string;
      source: string;
      query: string;
      sample_limit: number;
      limit: string;
    };
  };
  stats: Array<{ label: string; value: string }>;
  llm_summary: string;
  events: SignalEvent[];
}

type HazardKey =
  | 'drought-water'
  | 'storm-flood'
  | 'food-agriculture'
  | 'energy-grid'
  | 'migration'
  | 'general';

interface HazardBucketDef {
  key: HazardKey;
  label: string;
  shortLabel: string;
  patterns: RegExp[];
  description: string;
}

const HAZARD_BUCKETS: HazardBucketDef[] = [
  {
    key: 'drought-water',
    label: 'Drought / Water',
    shortLabel: 'DROUGHT & WATER',
    patterns: [/\bdrought\b/i, /\bwater\b/i, /\brain\b/i, /\bdeficit\b/i, /\bfire\b/i, /\bocean\b/i, /\briver\b/i, /\barid\b/i],
    description: 'Hydrological stress, rainfall deficits, wildfire pressure, and marine systems',
  },
  {
    key: 'storm-flood',
    label: 'Storm / Flood',
    shortLabel: 'STORM & ATMOSPHERE',
    patterns: [/\bstorm\b/i, /\bflood\b/i, /\bhurricane\b/i, /\bcyclone\b/i, /\baerosol/i, /\barctic\b/i, /\bdisturbance/i, /\bweather\b/i, /\bshift/i],
    description: 'Extreme weather events, atmospheric forcing, and ecological range shifts',
  },
  {
    key: 'food-agriculture',
    label: 'Food / Agriculture',
    shortLabel: 'FOOD & AGRI',
    patterns: [/\bfood\b/i, /\bfamine\b/i, /\bhunger\b/i, /\bagricultur/i, /\bcrop/i, /\bfarm/i, /\bharvest\b/i],
    description: 'Famine risk warnings, hunger hotspots, and agricultural supply pressure',
  },
  {
    key: 'energy-grid',
    label: 'Energy / Grid',
    shortLabel: 'ENERGY & CARBON',
    patterns: [/\bfossil\b/i, /\bfuel\b/i, /\benergy\b/i, /\bgrid\b/i, /\bpower\b/i, /\bcop\d+/i, /\bcarbon\b/i, /\bemission/i, /\blead\b/i],
    description: 'Fossil fuel negotiations, energy transition policy, and environmental contamination',
  },
  {
    key: 'migration',
    label: 'Migration',
    shortLabel: 'MIGRATION & POLICY',
    patterns: [/\bdisplaced\b/i, /\bmigrat/i, /\brefugee/i, /\bcrackdown\b/i, /\bwalk out\b/i, /\bclimate action\b/i, /\bun news\b/i],
    description: 'Climate-linked displacement, border policy, and public mobilization',
  },
];

interface ClassifiedClimateEvent {
  index: number;
  event: SignalEvent;
  primaryHazard: HazardKey;
  matchedHazards: HazardKey[];
  matchedTerms: string[];
  possibleNonClimateIdiom: boolean;
}

function classifyClimateEvent(event: SignalEvent, index: number): ClassifiedClimateEvent {
  const text = `${event.title} ${event.summary}`.trim();
  const matchedHazards: HazardKey[] = [];
  const matchedTerms: string[] = [];

  for (const bucket of HAZARD_BUCKETS) {
    let hit = false;
    for (const rx of bucket.patterns) {
      const m = text.match(rx);
      if (m) {
        hit = true;
        const term = m[0].toLowerCase();
        if (!matchedTerms.includes(term)) matchedTerms.push(term);
      }
    }
    if (hit) matchedHazards.push(bucket.key);
  }

  const possibleNonClimateIdiom =
    /\bchampionship\b|\btitle drought\b|\bsection championship\b|\bwins ncs\b/i.test(text);

  const primaryHazard: HazardKey = matchedHazards[0] ?? 'general';

  return {
    index,
    event,
    primaryHazard,
    matchedHazards: matchedHazards.length > 0 ? matchedHazards : ['general'],
    matchedTerms,
    possibleNonClimateIdiom,
  };
}

function hazardIcon(key: HazardKey) {
  switch (key) {
    case 'drought-water':
      return <Droplets className="h-3.5 w-3.5" />;
    case 'storm-flood':
      return <CloudRain className="h-3.5 w-3.5" />;
    case 'food-agriculture':
      return <Wheat className="h-3.5 w-3.5" />;
    case 'energy-grid':
      return <Zap className="h-3.5 w-3.5" />;
    case 'migration':
      return <Wind className="h-3.5 w-3.5" />;
    case 'general':
      return <Leaf className="h-3.5 w-3.5" />;
  }
}

function hazardLabel(key: HazardKey): string {
  if (key === 'general') return 'General Climate Wire';
  return HAZARD_BUCKETS.find((b) => b.key === key)?.label ?? 'General Climate Wire';
}

export default function ClimateSecurityApp() {
  const { data, loading, error } = useSystemData<ClimatePayload>('climate-security-index');
  const [selectedHazard, setSelectedHazard] = useState<'all' | HazardKey>('all');
  const [query, setQuery] = useState('');
  const [showMethodDrawer, setShowMethodDrawer] = useState(false);

  const classified = useMemo(() => {
    if (!data?.events) return [];
    return data.events.map((ev, idx) => classifyClimateEvent(ev, idx));
  }, [data]);

  const bucketCounts = useMemo(() => {
    const map: Record<HazardKey, number> = {
      'drought-water': 0,
      'storm-flood': 0,
      'food-agriculture': 0,
      'energy-grid': 0,
      migration: 0,
      general: 0,
    };
    for (const item of classified) {
      for (const h of item.matchedHazards) {
        map[h] += 1;
      }
    }
    return map;
  }, [classified]);

  const chartItems = useMemo(() => {
    const total = Math.max(classified.length, 1);
    return HAZARD_BUCKETS.map((b) => {
      const count = bucketCounts[b.key];
      return {
        label: b.label,
        value: (count / total) * 100,
        sublabel: `${count} of ${classified.length} wire dispatches matched`,
        color: '#5CA374',
      };
    });
  }, [bucketCounts, classified.length]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return classified.filter((item) => {
      if (selectedHazard !== 'all' && !item.matchedHazards.includes(selectedHazard)) {
        return false;
      }
      if (!q) return true;
      return (
        item.event.title.toLowerCase().includes(q) ||
        item.event.source.toLowerCase().includes(q) ||
        item.matchedTerms.some((t) => t.includes(q))
      );
    });
  }, [classified, selectedHazard, query]);

  const idiomFlagCount = useMemo(
    () => classified.filter((c) => c.possibleNonClimateIdiom).length,
    [classified],
  );

  return (
    <div className="min-h-screen bg-[#090A0C] pt-16 text-[#F2F3F0]">
      <SystemSubHeader
        slug="climate-security-index"
        rightSlot={
          data ? (
            <span className="text-[#7CC494]">
              SYNCED {formatUtcStamp(data.integrity.syncedAt)}
            </span>
          ) : null
        }
      />

      <main className="mx-auto max-w-[1440px] px-5 py-8 sm:px-8 lg:px-10">
        {loading && (
          <div className="border border-white/12 bg-[#0E1014] p-10 font-mono text-xs text-white/55 uppercase">
            LOADING ENVIRONMENTAL HAZARD &amp; RESOURCE NEXUS DOSSIER...
          </div>
        )}

        {error && (
          <div className="border border-[#D44B4B]/40 bg-[#D44B4B]/10 p-6 font-mono text-xs text-[#F28B8B]">
            TELEMETRY LOAD FAILURE // {error}
          </div>
        )}

        {data && (
          <div className="space-y-8">
            {/* TOP ASYMMETRIC DOSSIER SPLIT */}
            <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Left 7 Cols: Dossier Masthead + Scope Integrity Notice */}
              <div className="reticle-frame flex flex-col justify-between border border-white/12 bg-[#0E1014] p-6 sm:p-8 lg:col-span-7">
                <div>
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[10.5px] tracking-[0.14em] uppercase">
                    <span className="border border-[#5CA374]/45 bg-[#5CA374]/12 px-2 py-0.5 text-[#7CC494]">
                      ENVIRONMENTAL HAZARD &amp; RESOURCE NEXUS DOSSIER
                    </span>
                    <span className="border border-white/15 bg-white/[0.03] px-2 py-0.5 text-white/60">
                      NO SYNTHETIC GEOLOCATION
                    </span>
                    <span className="border border-[#D4943A]/40 bg-[#D4943A]/10 px-2 py-0.5 text-[#E6AE5C]">
                      NO COMPOSITE RISK SCORE
                    </span>
                  </div>

                  <h1 className="mt-4 text-3xl font-semibold tracking-[-0.03em] text-[#F2F3F0] sm:text-4xl">
                    Climate Security News Monitor
                  </h1>
                  <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/70">
                    Structured topical dispatch wire monitoring environmental stress, resource
                    scarcity, agricultural shocks, and climate-policy negotiations. Every headline
                    is deterministically tagged by hazard domain without synthetic risk indices or
                    fabricated coordinates.
                  </p>
                </div>

                {/* Strict NO COMPOSITE RISK SCORE Notice */}
                <div className="mt-6 border-l-2 border-[#5CA374] bg-[#090A0C] p-4">
                  <div className="flex items-start gap-3">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#5CA374]" />
                    <div className="space-y-1">
                      <p className="font-mono text-[10.5px] font-semibold tracking-[0.14em] text-[#7CC494] uppercase">
                        STRICT SCOPE BOUNDARY // NO COMPOSITE RISK SCORE
                      </p>
                      <p className="text-xs leading-relaxed text-white/70">
                        {data.meta.methodology.limit}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Stats Readout Strip */}
                <div className="mt-6 grid grid-cols-2 gap-px border border-white/12 bg-white/12 sm:grid-cols-4">
                  {data.stats.map((st) => (
                    <div key={st.label} className="bg-[#090A0C] p-3.5">
                      <p className="font-mono text-[10px] tracking-[0.1em] text-white/45 uppercase">
                        {st.label}
                      </p>
                      <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#F2F3F0]">
                        {st.value}
                      </p>
                    </div>
                  ))}
                  <div className="bg-[#090A0C] p-3.5">
                    <p className="font-mono text-[10px] tracking-[0.1em] text-white/45 uppercase">
                      Published Wire
                    </p>
                    <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#7CC494]">
                      {classified.length}
                    </p>
                  </div>
                  <div className="bg-[#090A0C] p-3.5">
                    <p className="font-mono text-[10px] tracking-[0.1em] text-white/45 uppercase">
                      Geo Status
                    </p>
                    <p className="mt-1 font-mono text-xs font-semibold tracking-[0.06em] text-white/75 uppercase">
                      {data.integrity.syntheticGeoRemoved ? 'UNVERIFIED / OFF' : 'VERIFIED'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Right 5 Cols: Deterministic Hazard-Keyword Classifier Breakdown */}
              <div className="flex flex-col justify-between border border-white/12 bg-[#0E1014] p-6 lg:col-span-5">
                <div>
                  <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
                    <div>
                      <p className="font-mono text-[10px] tracking-[0.14em] text-[#7CC494] uppercase">
                        DETERMINISTIC TITLE CLASSIFIER
                      </p>
                      <h2 className="mt-0.5 text-base font-semibold text-[#F2F3F0]">
                        Hazard-Keyword Nexus Breakdown
                      </h2>
                    </div>
                    <Flame className="h-4 w-4 text-[#5CA374]" />
                  </div>

                  <p className="mt-3 font-mono text-[10.5px] leading-relaxed text-white/45">
                    Multi-label lexical matching computed client-side directly from upstream RSS
                    headlines. Shares may exceed 100% when a single dispatch spans multiple nexus
                    domains.
                  </p>

                  <div className="mt-5">
                    <HorizontalBarChart items={chartItems} maxValue={100} unit="%" />
                  </div>
                </div>

                <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 font-mono text-[10px] text-white/45 uppercase">
                  <span>RETENTION: {data.integrity.retentionPolicy}</span>
                  {idiomFlagCount > 0 && (
                    <span className="text-[#E6AE5C]">
                      {idiomFlagCount} NON-CLIMATE IDIOM NOTE{idiomFlagCount > 1 ? 'S' : ''}
                    </span>
                  )}
                </div>
              </div>
            </section>

            {/* FILTER BAR & SEARCH */}
            <section className="border border-white/12 bg-[#0E1014] p-4">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedHazard('all')}
                    className={`inline-flex items-center gap-1.5 border px-3 py-1.5 font-mono text-[11px] uppercase transition-colors ${
                      selectedHazard === 'all'
                        ? 'border-[#5CA374] bg-[#5CA374]/20 text-[#F2F3F0]'
                        : 'border-white/12 bg-[#090A0C] text-white/60 hover:border-white/30 hover:text-white'
                    }`}
                  >
                    <span>All Dispatches</span>
                    <span className="tabular-nums text-white/50">{classified.length}</span>
                  </button>

                  {HAZARD_BUCKETS.map((b) => {
                    const active = selectedHazard === b.key;
                    return (
                      <button
                        key={b.key}
                        type="button"
                        onClick={() => setSelectedHazard(b.key)}
                        className={`inline-flex items-center gap-1.5 border px-3 py-1.5 font-mono text-[11px] uppercase transition-colors ${
                          active
                            ? 'border-[#5CA374] bg-[#5CA374]/20 text-[#F2F3F0]'
                            : 'border-white/12 bg-[#090A0C] text-white/60 hover:border-white/30 hover:text-white'
                        }`}
                      >
                        <span className={active ? 'text-[#7CC494]' : 'text-white/40'}>
                          {hazardIcon(b.key)}
                        </span>
                        <span>{b.label}</span>
                        <span className="tabular-nums text-white/45">{bucketCounts[b.key]}</span>
                      </button>
                    );
                  })}

                  {bucketCounts.general > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedHazard('general')}
                      className={`inline-flex items-center gap-1.5 border px-3 py-1.5 font-mono text-[11px] uppercase transition-colors ${
                        selectedHazard === 'general'
                          ? 'border-[#5CA374] bg-[#5CA374]/20 text-[#F2F3F0]'
                          : 'border-white/12 bg-[#090A0C] text-white/60 hover:border-white/30 hover:text-white'
                      }`}
                    >
                      <span>Unclassified</span>
                      <span className="tabular-nums text-white/45">{bucketCounts.general}</span>
                    </button>
                  )}
                </div>

                <div className="relative w-full lg:w-72">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-white/40" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Filter headlines or matched terms..."
                    className="w-full border border-white/15 bg-[#090A0C] py-1.5 pr-3 pl-8 font-mono text-xs text-[#F2F3F0] placeholder:text-white/35 focus:border-[#5CA374] focus:outline-none"
                  />
                </div>
              </div>
            </section>

            {/* TWO-COLUMN EDITORIAL DISPATCH GRID */}
            <section>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-white/50 uppercase">
                <span>
                  EDITORIAL DISPATCH GRID // SHOWING {filtered.length} OF {classified.length} WIRE
                  RECORDS
                </span>
                <button
                  type="button"
                  onClick={() => setShowMethodDrawer((v) => !v)}
                  className="inline-flex items-center gap-1.5 border border-white/15 px-2.5 py-1 text-[10px] text-white/70 hover:border-[#5CA374] hover:text-[#7CC494]"
                >
                  <Info className="h-3 w-3" />
                  <span>{showMethodDrawer ? 'Hide Query Provenance' : 'Query Provenance'}</span>
                </button>
              </div>

              {showMethodDrawer && (
                <div className="mb-5 grid grid-cols-1 gap-4 border border-[#5CA374]/35 bg-[#0E1014] p-4 font-mono text-[11px] md:grid-cols-3">
                  <div>
                    <p className="text-white/40 uppercase">Upstream RSS Query</p>
                    <p className="mt-1 text-[#7CC494]">{data.meta.methodology.query}</p>
                  </div>
                  <div>
                    <p className="text-white/40 uppercase">Feed Source &amp; Sample Cap</p>
                    <p className="mt-1 text-white/80">
                      {data.meta.methodology.source} · Limit {data.meta.methodology.sample_limit}
                    </p>
                  </div>
                  <div>
                    <p className="text-white/40 uppercase">Snapshot Generated</p>
                    <p className="mt-1 text-white/80">{formatUtcStamp(data.meta.generated)}</p>
                  </div>
                </div>
              )}

              {filtered.length === 0 ? (
                <div className="border border-white/12 bg-[#0E1014] p-10 text-center font-mono text-xs text-white/50 uppercase">
                  NO CLIMATE DISPATCHES MATCH CURRENT FILTER CRITERIA
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {filtered.map((item) => (
                    <article
                      key={`${item.index}-${item.event.url}`}
                      className="group flex flex-col justify-between border border-white/12 border-l-2 border-l-[#5CA374] bg-[#0E1014] p-5 transition-colors hover:border-white/25 hover:border-l-[#7CC494]"
                    >
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] uppercase">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="tabular-nums text-white/40">
                              CS-{String(item.index + 1).padStart(2, '0')}
                            </span>
                            {item.matchedHazards.map((hk) => (
                              <span
                                key={hk}
                                className="inline-flex items-center gap-1 border border-[#5CA374]/35 bg-[#5CA374]/10 px-1.5 py-0.5 text-[#7CC494]"
                              >
                                {hazardIcon(hk)}
                                <span>{hazardLabel(hk)}</span>
                              </span>
                            ))}
                            {item.possibleNonClimateIdiom && (
                              <span className="border border-[#D4943A]/40 bg-[#D4943A]/10 px-1.5 py-0.5 text-[#E6AE5C]">
                                KEYWORD IDIOM REVIEW
                              </span>
                            )}
                          </div>
                          <span className="text-white/40">{item.event.source}</span>
                        </div>

                        <h3 className="mt-3 text-base leading-snug font-semibold text-[#F2F3F0] group-hover:text-white">
                          {item.event.title}
                        </h3>

                        {item.matchedTerms.length > 0 && (
                          <div className="mt-3 flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-white/45">
                            <span className="uppercase">LEXICAL HITS:</span>
                            {item.matchedTerms.map((term) => (
                              <span
                                key={term}
                                className="border border-white/10 bg-[#090A0C] px-1.5 py-0.5 text-white/65"
                              >
                                {term}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3 font-mono text-[10px] uppercase">
                        <div className="flex flex-wrap items-center gap-3 text-white/45">
                          <span className="inline-flex items-center gap-1">
                            <MapPinOff className="h-3 w-3 text-white/35" />
                            <span>NO SYNTHETIC GEO</span>
                          </span>
                          <span>
                            {item.event.date
                              ? formatUtcStamp(item.event.date)
                              : `SNAPSHOT ${formatUtcStamp(data.meta.generated)}`}
                          </span>
                        </div>

                        <a
                          href={item.event.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 border border-[#5CA374]/40 bg-[#5CA374]/10 px-2.5 py-1 text-[#7CC494] transition-colors hover:bg-[#5CA374]/20 hover:text-white"
                        >
                          <span>Source Wire</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
