import { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  Filter,
  MapPinOff,
  Radio,
  Search,
  ShieldCheck,
  X,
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

interface ConflictPayload {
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

type SignalTag = 'armed' | 'unrest' | 'humanitarian' | 'border-militia' | 'general';

interface EnrichedConflictEvent {
  id: string;
  index: number;
  event: SignalEvent;
  publisherLabel: string;
  signalTag: SignalTag;
  matchedTerms: string[];
}

const SIGNAL_TAG_META: Record<SignalTag, { label: string; patterns: RegExp[] }> = {
  armed: {
    label: 'Armed / Kinetic',
    patterns: [/\bair attack/i, /\bwar\b/i, /\bkilled\b/i, /\bkyiv\b/i, /\bmyanmar\b/i, /\bconflict\b/i],
  },
  unrest: {
    label: 'Civil Unrest',
    patterns: [/\bunrest\b/i, /\bvigilante/i, /\bprotest/i, /\bfrance\b/i, /\bbangladesh\b/i],
  },
  humanitarian: {
    label: 'Humanitarian',
    patterns: [/\bocha\b/i, /\bhumanity\b/i, /\bshattered\b/i, /\bviolence against women\b/i, /\benvironmental toll\b/i],
  },
  'border-militia': {
    label: 'Border / Militia',
    patterns: [/\bmilitia\b/i, /\bborder\b/i, /\binsurgenc/i, /\bbelarus\b/i, /\bstrait of hormuz\b/i],
  },
  general: {
    label: 'General Wire',
    patterns: [],
  },
};

function extractAttribution(event: SignalEvent): string {
  const pipeIdx = event.title.lastIndexOf('|');
  if (pipeIdx > 8 && pipeIdx < event.title.length - 2) {
    return event.title.slice(pipeIdx + 1).trim();
  }
  const agencyMatch = event.title.match(/^(OCHA|UN|NATO|AFP|Reuters):/i);
  if (agencyMatch) {
    return `${agencyMatch[1].toUpperCase()} (via ${event.source})`;
  }
  return event.source || 'GoogleNews';
}

function classifyConflictEvent(event: SignalEvent, index: number): EnrichedConflictEvent {
  const text = event.title;
  const matchedTerms: string[] = [];
  let signalTag: SignalTag = 'general';

  const orderedTags: SignalTag[] = ['border-militia', 'humanitarian', 'unrest', 'armed'];
  for (const tag of orderedTags) {
    for (const rx of SIGNAL_TAG_META[tag].patterns) {
      const m = text.match(rx);
      if (m) {
        if (signalTag === 'general') signalTag = tag;
        const token = m[0].toLowerCase();
        if (!matchedTerms.includes(token)) matchedTerms.push(token);
      }
    }
  }

  return {
    id: `CW-${String(index + 1).padStart(2, '0')}`,
    index,
    event,
    publisherLabel: extractAttribution(event),
    signalTag,
    matchedTerms,
  };
}

export default function ConflictWarningApp() {
  const { data, loading, error } = useSystemData<ConflictPayload>('conflict-early-warning');
  const [search, setSearch] = useState('');
  const [activeTag, setActiveTag] = useState<'all' | SignalTag>('all');
  const [chartMode, setChartMode] = useState<'source' | 'signal'>('source');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const enriched = useMemo(() => {
    if (!data?.events) return [];
    return data.events.map((ev, i) => classifyConflictEvent(ev, i));
  }, [data]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched.filter((item) => {
      if (activeTag !== 'all' && item.signalTag !== activeTag) return false;
      if (!q) return true;
      return (
        item.event.title.toLowerCase().includes(q) ||
        item.publisherLabel.toLowerCase().includes(q) ||
        item.matchedTerms.some((t) => t.includes(q))
      );
    });
  }, [enriched, search, activeTag]);

  const sourceChartItems = useMemo(() => {
    const total = Math.max(enriched.length, 1);
    const counts = new Map<string, number>();
    for (const item of enriched) {
      counts.set(item.publisherLabel, (counts.get(item.publisherLabel) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([label, count]) => ({
        label,
        value: (count / total) * 100,
        sublabel: `${count} of ${enriched.length} published wire entries`,
        color: '#D44B4B',
      }));
  }, [enriched]);

  const signalChartItems = useMemo(() => {
    const total = Math.max(enriched.length, 1);
    const tags: SignalTag[] = ['armed', 'unrest', 'humanitarian', 'border-militia', 'general'];
    return tags
      .map((tag) => {
        const count = enriched.filter((e) => e.signalTag === tag).length;
        return {
          label: SIGNAL_TAG_META[tag].label,
          value: (count / total) * 100,
          sublabel: `${count} of ${enriched.length} wire dispatches`,
          color: '#D44B4B',
        };
      })
      .filter((row) => row.value > 0);
  }, [enriched]);

  const activeDrawerItem = useMemo(
    () => enriched.find((item) => item.id === expandedId) ?? null,
    [enriched, expandedId],
  );

  function handleCopyCitation(item: EnrichedConflictEvent) {
    const stamp = data ? formatUtcStamp(data.meta.generated) : 'SNAPSHOT';
    const text = `[${item.id}] ${item.event.title} (${item.publisherLabel} · ${stamp}) ${item.event.url}`;
    void navigator.clipboard?.writeText(text);
    setCopiedId(item.id);
    window.setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 1800);
  }

  return (
    <div className="min-h-screen bg-[#090A0C] pt-16 text-[#F2F3F0]">
      <SystemSubHeader
        slug="conflict-early-warning"
        rightSlot={
          data ? (
            <span className="text-[#E67A7A]">
              SYNCED {formatUtcStamp(data.integrity.syncedAt)}
            </span>
          ) : null
        }
      />

      {/* TOP P0 NOISE-FILTER AUDIT STRIP */}
      {data && (
        <div className="border-b border-[#D44B4B]/35 bg-[#D44B4B]/[0.08]">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-5 py-3 font-mono text-[11px] sm:px-8 lg:px-10">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5 border border-[#D44B4B]/55 bg-[#D44B4B]/20 px-2 py-0.5 font-semibold text-[#F5A3A3] uppercase">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>P0 NOISE-FILTER AUDIT</span>
              </span>
              <span className="text-white/85">
                <strong className="tabular-nums text-[#F5A3A3]">
                  {data.integrity.removedNoiseCount}
                </strong>{' '}
                non-conflict item{data.integrity.removedNoiseCount === 1 ? '' : 's'} scrubbed
                upstream (e.g., gaming / off-topic headlines removed prior to publication)
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[10px] text-white/60 uppercase">
              <span className="inline-flex items-center gap-1 border border-white/15 bg-[#090A0C] px-2 py-0.5 text-white/75">
                <MapPinOff className="h-3 w-3 text-[#D44B4B]" />
                <span>NO SYNTHETIC GEOLOCATION</span>
              </span>
              <span>{data.integrity.retentionPolicy}</span>
            </div>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-[1440px] px-5 py-8 sm:px-8 lg:px-10">
        {loading && (
          <div className="border border-white/12 bg-[#0E1014] p-10 font-mono text-xs text-white/55 uppercase">
            SYNCHRONIZING TACTICAL CONFLICT WIRE...
          </div>
        )}

        {error && (
          <div className="border border-[#D44B4B]/45 bg-[#D44B4B]/10 p-6 font-mono text-xs text-[#F5A3A3]">
            WIRE LOAD FAILURE // {error}
          </div>
        )}

        {data && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* LEFT SIDEBAR: WIRE CONTROLS, TELEMETRY & SOURCE FREQUENCY */}
            <aside className="space-y-5 lg:col-span-4">
              <div className="reticle-frame border border-white/12 bg-[#0E1014] p-5">
                <div className="flex items-center gap-2 font-mono text-[10.5px] tracking-[0.15em] text-[#E67A7A] uppercase">
                  <Radio className="h-3.5 w-3.5 text-[#D44B4B]" />
                  <span>SDC-06 // TACTICAL CONFLICT WIRE</span>
                </div>
                <h1 className="mt-2 text-2xl font-semibold tracking-[-0.03em] text-[#F2F3F0]">
                  Conflict News Monitor
                </h1>
                <p className="mt-2 text-xs leading-relaxed text-white/65">
                  Chronological security and unrest headline feed audited for non-conflict noise.
                  Synthetic map pinning is disabled; every dispatch links directly to upstream
                  coverage.
                </p>

                <div className="mt-4 grid grid-cols-2 gap-px border border-white/12 bg-white/12">
                  {data.stats.map((st) => (
                    <div key={st.label} className="bg-[#090A0C] p-3">
                      <p className="font-mono text-[9.5px] text-white/45 uppercase">{st.label}</p>
                      <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-[#F2F3F0]">
                        {st.value}
                      </p>
                    </div>
                  ))}
                  <div className="bg-[#090A0C] p-3">
                    <p className="font-mono text-[9.5px] text-white/45 uppercase">Noise Scrubbed</p>
                    <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-[#D44B4B]">
                      {data.integrity.removedNoiseCount}
                    </p>
                  </div>
                  <div className="bg-[#090A0C] p-3">
                    <p className="font-mono text-[9.5px] text-white/45 uppercase">Wire Entries</p>
                    <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-[#F2F3F0]">
                      {enriched.length}
                    </p>
                  </div>
                </div>
              </div>

              {/* Live Search & Tactical Tag Filter */}
              <div className="border border-white/12 bg-[#0E1014] p-5">
                <label
                  htmlFor="conflict-wire-search"
                  className="flex items-center gap-1.5 font-mono text-[10px] tracking-[0.14em] text-white/50 uppercase"
                >
                  <Filter className="h-3 w-3 text-[#D44B4B]" />
                  <span>Live Wire Search</span>
                </label>
                <div className="relative mt-2">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-white/40" />
                  <input
                    id="conflict-wire-search"
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Country, actor, keyword, source..."
                    className="w-full border border-white/15 bg-[#090A0C] py-2 pr-8 pl-8 font-mono text-xs text-[#F2F3F0] placeholder:text-white/35 focus:border-[#D44B4B] focus:outline-none"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      aria-label="Clear search"
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 text-white/45 hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {(['all', 'armed', 'unrest', 'humanitarian', 'border-militia', 'general'] as const).map(
                    (tag) => {
                      const active = activeTag === tag;
                      const count =
                        tag === 'all'
                          ? enriched.length
                          : enriched.filter((e) => e.signalTag === tag).length;
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => setActiveTag(tag)}
                          className={`border px-2.5 py-1 font-mono text-[10px] uppercase transition-colors ${
                            active
                              ? 'border-[#D44B4B] bg-[#D44B4B]/20 text-[#F2F3F0]'
                              : 'border-white/12 bg-[#090A0C] text-white/55 hover:border-white/30 hover:text-white'
                          }`}
                        >
                          {tag === 'all' ? 'All' : SIGNAL_TAG_META[tag].label}{' '}
                          <span className="tabular-nums text-white/45">{count}</span>
                        </button>
                      );
                    },
                  )}
                </div>
              </div>

              {/* Publisher / Source Frequency Breakdown */}
              <div className="border border-white/12 bg-[#0E1014] p-5">
                <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
                  <div>
                    <p className="font-mono text-[10px] tracking-[0.14em] text-[#E67A7A] uppercase">
                      FREQUENCY TELEMETRY
                    </p>
                    <h2 className="mt-0.5 text-sm font-semibold text-[#F2F3F0]">
                      {chartMode === 'source'
                        ? 'Publisher / Source Breakdown'
                        : 'Tactical Signal Classes'}
                    </h2>
                  </div>
                  <div className="flex border border-white/15 font-mono text-[9.5px] uppercase">
                    <button
                      type="button"
                      onClick={() => setChartMode('source')}
                      className={`px-2 py-1 ${
                        chartMode === 'source'
                          ? 'bg-[#D44B4B]/25 text-white'
                          : 'bg-[#090A0C] text-white/50 hover:text-white'
                      }`}
                    >
                      Source
                    </button>
                    <button
                      type="button"
                      onClick={() => setChartMode('signal')}
                      className={`px-2 py-1 ${
                        chartMode === 'signal'
                          ? 'bg-[#D44B4B]/25 text-white'
                          : 'bg-[#090A0C] text-white/50 hover:text-white'
                      }`}
                    >
                      Class
                    </button>
                  </div>
                </div>

                <div className="mt-4">
                  <HorizontalBarChart
                    items={chartMode === 'source' ? sourceChartItems : signalChartItems}
                    maxValue={100}
                    unit="%"
                  />
                </div>

                <p className="mt-4 border-t border-white/10 pt-3 font-mono text-[10px] leading-relaxed text-white/45">
                  Upstream sample covers {data.stats.find((s) => s.label.toLowerCase().includes('domain'))?.value ?? 'N/A'}{' '}
                  distinct news domains via {data.meta.methodology.source}; RSS wire rows preserve
                  aggregator attribution unless an outlet suffix appears in the headline.
                </p>
              </div>

              {/* Methodology Scope Caveat */}
              <div className="border border-white/12 bg-[#090A0C] p-4 font-mono text-[10.5px] leading-relaxed text-white/55">
                <p className="text-[10px] font-semibold tracking-[0.12em] text-white/75 uppercase">
                  SCOPE LIMITATION
                </p>
                <p className="mt-1.5">{data.meta.methodology.limit}</p>
                <p className="mt-2 text-white/40">QUERY: {data.meta.methodology.query}</p>
              </div>
            </aside>

            {/* RIGHT MAIN: CHRONOLOGICAL TACTICAL DISPATCH TIMELINE + EXPANDABLE READER DRAWER */}
            <section className="space-y-4 lg:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-2 border border-white/12 bg-[#0E1014] px-5 py-3 font-mono text-[11px] uppercase">
                <span className="text-white/75">
                  CHRONOLOGICAL TACTICAL DISPATCH TIMELINE //{' '}
                  <strong className="tabular-nums text-[#F2F3F0]">{filtered.length}</strong> ACTIVE
                </span>
                <span className="text-white/45">
                  SNAPSHOT {formatUtcStamp(data.meta.generated)} · CLICK ROW FOR READER DRAWER
                </span>
              </div>

              {/* Active Sticky Reader Drawer Summary when an entry is opened */}
              {activeDrawerItem && (
                <div className="border border-[#D44B4B]/50 bg-[#0E1014] p-5">
                  <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-3">
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[10.5px] uppercase">
                      <span className="bg-[#D44B4B]/20 px-2 py-0.5 font-semibold text-[#F5A3A3]">
                        READER DRAWER // {activeDrawerItem.id}
                      </span>
                      <span className="border border-white/15 px-2 py-0.5 text-white/70">
                        {SIGNAL_TAG_META[activeDrawerItem.signalTag].label}
                      </span>
                      <span className="text-white/45">{activeDrawerItem.publisherLabel}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setExpandedId(null)}
                      aria-label="Close reader drawer"
                      className="border border-white/15 p-1 text-white/55 hover:border-white/40 hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <h3 className="mt-3 text-lg leading-snug font-semibold text-[#F2F3F0]">
                    {activeDrawerItem.event.title}
                  </h3>

                  <div className="mt-4 grid grid-cols-1 gap-3 border border-white/10 bg-[#090A0C] p-3.5 font-mono text-[10.5px] sm:grid-cols-3">
                    <div>
                      <p className="text-white/40 uppercase">Geolocation Audit</p>
                      <p className="mt-0.5 text-[#F5A3A3]">NO SYNTHETIC GEOLOCATION</p>
                    </div>
                    <div>
                      <p className="text-white/40 uppercase">Severity / Forecast</p>
                      <p className="mt-0.5 text-white/75">
                        {activeDrawerItem.event.severity ?? 'UNSCORED HEADLINE WIRE'}
                      </p>
                    </div>
                    <div>
                      <p className="text-white/40 uppercase">Timestamp Provenance</p>
                      <p className="mt-0.5 text-white/75">
                        {activeDrawerItem.event.date
                          ? formatUtcStamp(activeDrawerItem.event.date)
                          : `CAPTURED ${formatUtcStamp(data.meta.generated)}`}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                      <span className="text-white/40 uppercase">SIGNAL TOKENS:</span>
                      {activeDrawerItem.matchedTerms.length > 0 ? (
                        activeDrawerItem.matchedTerms.map((term) => (
                          <span
                            key={term}
                            className="border border-[#D44B4B]/35 bg-[#D44B4B]/10 px-1.5 py-0.5 text-[#F5A3A3]"
                          >
                            {term}
                          </span>
                        ))
                      ) : (
                        <span className="text-white/45">UPSTREAM RSS QUERY MATCH</span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 font-mono text-[11px] uppercase">
                      <button
                        type="button"
                        onClick={() => handleCopyCitation(activeDrawerItem)}
                        className="inline-flex items-center gap-1.5 border border-white/20 bg-[#090A0C] px-3 py-1.5 text-white/75 hover:border-white/45 hover:text-white"
                      >
                        {copiedId === activeDrawerItem.id ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-[#5CA374]" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>Copy Citation</span>
                          </>
                        )}
                      </button>
                      <a
                        href={activeDrawerItem.event.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 border border-[#D44B4B] bg-[#D44B4B]/20 px-3 py-1.5 text-[#F2F3F0] hover:bg-[#D44B4B]/35"
                      >
                        <span>Open Original Wire</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>
                </div>
              )}

              {/* Vertical Tactical Timeline */}
              {filtered.length === 0 ? (
                <div className="border border-white/12 bg-[#0E1014] p-10 text-center font-mono text-xs text-white/50 uppercase">
                  NO CONFLICT WIRE ENTRIES MATCH CURRENT SEARCH
                </div>
              ) : (
                <div className="relative border-l border-white/15 pl-5">
                  <div className="space-y-2.5">
                    {filtered.map((item) => {
                      const isOpen = expandedId === item.id;
                      return (
                        <div
                          key={`${item.id}-${item.event.url}`}
                          className={`relative border transition-colors ${
                            isOpen
                              ? 'border-[#D44B4B]/60 bg-[#14171D]'
                              : 'border-white/12 bg-[#0E1014] hover:border-white/25'
                          }`}
                        >
                          {/* Square timeline node */}
                          <span
                            className={`absolute top-5 -left-[25px] h-2.5 w-2.5 border ${
                              isOpen
                                ? 'border-[#D44B4B] bg-[#D44B4B]'
                                : 'border-[#D44B4B]/70 bg-[#090A0C]'
                            }`}
                          />

                          <button
                            type="button"
                            onClick={() => setExpandedId(isOpen ? null : item.id)}
                            className="flex w-full items-start justify-between gap-4 p-4 text-left"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase">
                                <span className="tabular-nums font-semibold text-[#E67A7A]">
                                  {item.id}
                                </span>
                                <span className="border border-white/12 bg-[#090A0C] px-1.5 py-0.5 text-white/65">
                                  {SIGNAL_TAG_META[item.signalTag].label}
                                </span>
                                <span className="text-white/40">{item.publisherLabel}</span>
                                <span className="text-white/25">·</span>
                                <span className="text-white/40">NO SYNTHETIC GEO</span>
                              </div>
                              <p className="mt-2 text-sm leading-snug font-medium text-[#F2F3F0]">
                                {item.event.title}
                              </p>
                            </div>

                            <div className="mt-1 shrink-0 text-white/45">
                              {isOpen ? (
                                <ChevronDown className="h-4 w-4 text-[#D44B4B]" />
                              ) : (
                                <ChevronRight className="h-4 w-4" />
                              )}
                            </div>
                          </button>

                          {isOpen && (
                            <div className="border-t border-white/10 bg-[#090A0C] px-4 py-3 font-mono text-[10.5px]">
                              <div className="flex flex-wrap items-center justify-between gap-3">
                                <span className="text-white/50">
                                  CATEGORY: {item.event.category.toUpperCase()} · GEO:{' '}
                                  {item.event.verifiedGeo ? 'VERIFIED' : 'UNVERIFIED (NULL)'}
                                </span>
                                <a
                                  href={item.event.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-[#F5A3A3] hover:text-white"
                                >
                                  <span>LAUNCH SOURCE ARTICLE</span>
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
