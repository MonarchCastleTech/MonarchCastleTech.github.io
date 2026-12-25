import { useMemo, useState } from 'react';
import {
  Atom,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  FileCheck2,
  MapPinOff,
  Search,
  ShieldAlert,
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

interface NuclearPayload {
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

type StrategicTrackKey =
  | 'iaea-safeguards'
  | 'treaties-arms-control'
  | 'enrichment-materials'
  | 'deterrence-doctrine'
  | 'civil-energy';

interface TrackDef {
  key: StrategicTrackKey;
  code: string;
  label: string;
  description: string;
  patterns: RegExp[];
}

const STRATEGIC_TRACKS: TrackDef[] = [
  {
    key: 'iaea-safeguards',
    code: 'TRK-01',
    label: 'IAEA / Safeguards',
    description: 'IAEA statements, Zaporizhzhia safety corridors, and facility safeguards',
    patterns: [/\biaea\b/i, /\bsafeguard/i, /\bzaporizhzhia\b/i, /\binspect/i, /\bdirector general\b/i],
  },
  {
    key: 'treaties-arms-control',
    code: 'TRK-02',
    label: 'Treaties / Arms Control',
    description: 'Diplomatic overtures, ceasefires, non-proliferation pacts, and phaseout votes',
    patterns: [/\btreaty\b/i, /\barms control\b/i, /\bceasefire\b/i, /\boverture\b/i, /\breferendum\b/i, /\bphaseout\b/i, /\bnpt\b/i],
  },
  {
    key: 'enrichment-materials',
    code: 'TRK-03',
    label: 'Enrichment / Materials',
    description: 'Uranium enrichment, fissile stockpiles, fuel-cycle materials, and centrifuges',
    patterns: [/\benrich/i, /\buranium\b/i, /\bplutonium\b/i, /\bfissile\b/i, /\bcentrifuge/i, /\bstockpile/i, /\bmaterial/i],
  },
  {
    key: 'deterrence-doctrine',
    code: 'TRK-04',
    label: 'Deterrence / Doctrine',
    description: 'Arsenal expansion, orbital/ASAT nuclear posture, and strategic deterrence',
    patterns: [/\bweapon/i, /\barsenal\b/i, /\basat/i, /\bnuclear war\b/i, /\bdetonat/i, /\brestraint\b/i, /\bdeterrence\b/i, /\bspace\b/i],
  },
  {
    key: 'civil-energy',
    code: 'TRK-05',
    label: 'Civil Power & Reactors',
    description: 'Civil reactor siting, power-grid revivals, space reactors, and industry outlooks',
    patterns: [/\bnuclear power\b/i, /\breactor\b/i, /\batomic energy\b/i, /\bworld nuclear\b/i, /\brevival\b/i],
  },
];

interface TrackedNuclearDispatch {
  id: string;
  index: number;
  event: SignalEvent;
  primaryTrack: StrategicTrackKey;
  matchedTracks: StrategicTrackKey[];
  matchedTerms: string[];
}

function classifyNuclearDispatch(event: SignalEvent, index: number): TrackedNuclearDispatch {
  const text = event.title;
  const matchedTracks: StrategicTrackKey[] = [];
  const matchedTerms: string[] = [];

  for (const track of STRATEGIC_TRACKS) {
    let matched = false;
    for (const rx of track.patterns) {
      const m = text.match(rx);
      if (m) {
        matched = true;
        const tok = m[0].toLowerCase();
        if (!matchedTerms.includes(tok)) matchedTerms.push(tok);
      }
    }
    if (matched) matchedTracks.push(track.key);
  }

  const primaryTrack: StrategicTrackKey = matchedTracks[0] ?? 'civil-energy';

  return {
    id: `NP-${String(index + 1).padStart(2, '0')}`,
    index,
    event,
    primaryTrack,
    matchedTracks: matchedTracks.length > 0 ? matchedTracks : ['civil-energy'],
    matchedTerms,
  };
}

function trackMeta(key: StrategicTrackKey): TrackDef {
  return STRATEGIC_TRACKS.find((t) => t.key === key) ?? STRATEGIC_TRACKS[4];
}

export default function NuclearPolicyApp() {
  const { data, loading, error } = useSystemData<NuclearPayload>('nuclear-proliferation-watch');
  const [selectedTrack, setSelectedTrack] = useState<'all' | StrategicTrackKey>('all');
  const [search, setSearch] = useState('');
  const [activeId, setActiveId] = useState<string | null>(null);

  const dispatches = useMemo(() => {
    if (!data?.events) return [];
    return data.events.map((ev, i) => classifyNuclearDispatch(ev, i));
  }, [data]);

  const trackCounts = useMemo(() => {
    const counts: Record<StrategicTrackKey, number> = {
      'iaea-safeguards': 0,
      'treaties-arms-control': 0,
      'enrichment-materials': 0,
      'deterrence-doctrine': 0,
      'civil-energy': 0,
    };
    for (const d of dispatches) {
      for (const t of d.matchedTracks) {
        counts[t] += 1;
      }
    }
    return counts;
  }, [dispatches]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dispatches.filter((d) => {
      if (selectedTrack !== 'all' && !d.matchedTracks.includes(selectedTrack)) return false;
      if (!q) return true;
      return (
        d.event.title.toLowerCase().includes(q) ||
        d.matchedTerms.some((t) => t.includes(q)) ||
        trackMeta(d.primaryTrack).label.toLowerCase().includes(q)
      );
    });
  }, [dispatches, selectedTrack, search]);

  const activeDispatch = useMemo(() => {
    if (filtered.length === 0) return null;
    return filtered.find((d) => d.id === activeId) ?? filtered[0];
  }, [filtered, activeId]);

  const activePos = useMemo(() => {
    if (!activeDispatch) return -1;
    return filtered.findIndex((d) => d.id === activeDispatch.id);
  }, [filtered, activeDispatch]);

  const trackChartItems = useMemo(() => {
    const total = Math.max(dispatches.length, 1);
    return STRATEGIC_TRACKS.map((t) => {
      const count = trackCounts[t.key];
      return {
        label: t.label,
        value: (count / total) * 100,
        sublabel: `${count} of ${dispatches.length} active dispatches`,
        color: '#B89B5E',
      };
    });
  }, [dispatches.length, trackCounts]);

  function stepDispatch(delta: number) {
    if (filtered.length === 0 || activePos < 0) return;
    const nextIdx = (activePos + delta + filtered.length) % filtered.length;
    setActiveId(filtered[nextIdx].id);
  }

  return (
    <div className="min-h-screen bg-[#090A0C] pt-16 text-[#F2F3F0]">
      <SystemSubHeader
        slug="nuclear-proliferation-watch"
        rightSlot={
          data ? (
            <span className="text-[#D9C087]">
              SYNCED {formatUtcStamp(data.integrity.syncedAt)}
            </span>
          ) : null
        }
      />

      {/* 72-HOUR ACTIVE FRESHNESS RETENTION WINDOW BANNER */}
      {data && (
        <div className="border-b border-[#B89B5E]/35 bg-[#B89B5E]/[0.08]">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-5 py-3 font-mono text-[11px] sm:px-8 lg:px-10">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5 border border-[#B89B5E]/55 bg-[#B89B5E]/20 px-2 py-0.5 font-semibold text-[#EAD5A5] uppercase">
                <Clock className="h-3.5 w-3.5" />
                <span>FRESHNESS GATE</span>
              </span>
              <span className="text-white/85 uppercase">{data.integrity.retentionPolicy}</span>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-[10px] text-white/60 uppercase">
              <span className="inline-flex items-center gap-1">
                <MapPinOff className="h-3 w-3 text-[#B89B5E]" />
                <span>NO SYNTHETIC GEOLOCATION</span>
              </span>
              <span>SNAPSHOT {formatUtcStamp(data.meta.generated)}</span>
            </div>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-[1440px] px-5 py-8 sm:px-8 lg:px-10">
        {loading && (
          <div className="border border-white/12 bg-[#0E1014] p-10 font-mono text-xs text-white/55 uppercase">
            LOADING STRATEGIC SAFEGUARDS &amp; TREATY DISPATCH...
          </div>
        )}

        {error && (
          <div className="border border-[#D44B4B]/45 bg-[#D44B4B]/10 p-6 font-mono text-xs text-[#F5A3A3]">
            DISPATCH FEED ERROR // {error}
          </div>
        )}

        {data && (
          <div className="space-y-7">
            {/* EDITORIAL MASTHEAD + STRATEGIC TRACK CARDS */}
            <section className="space-y-4">
              <div className="flex flex-col gap-4 border-b border-white/12 pb-6 lg:flex-row lg:items-end lg:justify-between">
                <div>
                  <p className="inline-flex items-center gap-2 font-mono text-[10.5px] tracking-[0.16em] text-[#D9C087] uppercase">
                    <Atom className="h-3.5 w-3.5 text-[#B89B5E]" />
                    <span>SDC-07 // STRATEGIC SAFEGUARDS &amp; TREATY DISPATCH</span>
                  </p>
                  <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] text-[#F2F3F0] sm:text-4xl">
                    Nuclear Policy News Monitor
                  </h1>
                  <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/65">
                    Curated editorial reading desk organizing active 72-hour nuclear policy,
                    safeguards, arms-control, and deterrence reporting into deterministic strategic
                    tracks with full upstream provenance.
                  </p>
                </div>

                <div className="relative w-full lg:w-72">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-white/40" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search IAEA, treaty, actor..."
                    className="w-full border border-white/15 bg-[#0E1014] py-2 pr-3 pl-8 font-mono text-xs text-[#F2F3F0] placeholder:text-white/35 focus:border-[#B89B5E] focus:outline-none"
                  />
                </div>
              </div>

              {/* Strategic Track Selector Grid */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-6">
                <button
                  type="button"
                  onClick={() => setSelectedTrack('all')}
                  className={`flex flex-col justify-between border p-3.5 text-left transition-colors ${
                    selectedTrack === 'all'
                      ? 'border-[#B89B5E] bg-[#B89B5E]/15'
                      : 'border-white/12 bg-[#0E1014] hover:border-white/30'
                  }`}
                >
                  <span className="font-mono text-[9.5px] tracking-[0.12em] text-[#D9C087] uppercase">
                    ALL TRACKS
                  </span>
                  <div className="mt-2 flex items-baseline justify-between">
                    <span className="text-xs font-semibold text-[#F2F3F0]">Full Dispatch</span>
                    <span className="font-mono text-lg font-semibold tabular-nums text-[#F2F3F0]">
                      {dispatches.length}
                    </span>
                  </div>
                </button>

                {STRATEGIC_TRACKS.map((track) => {
                  const active = selectedTrack === track.key;
                  const count = trackCounts[track.key];
                  return (
                    <button
                      key={track.key}
                      type="button"
                      onClick={() => setSelectedTrack(track.key)}
                      className={`flex flex-col justify-between border p-3.5 text-left transition-colors ${
                        active
                          ? 'border-[#B89B5E] bg-[#B89B5E]/15'
                          : 'border-white/12 bg-[#0E1014] hover:border-white/30'
                      }`}
                    >
                      <span className="font-mono text-[9.5px] tracking-[0.12em] text-white/45 uppercase">
                        {track.code}
                      </span>
                      <div className="mt-2 flex items-baseline justify-between gap-2">
                        <span className="text-xs leading-tight font-semibold text-[#F2F3F0]">
                          {track.label}
                        </span>
                        <span
                          className={`font-mono text-lg font-semibold tabular-nums ${
                            count > 0 ? 'text-[#EAD5A5]' : 'text-white/30'
                          }`}
                        >
                          {count}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* PALANTIR-EDITORIAL READING VIEW (8) + SOURCE PROVENANCE SIDEBAR (4) */}
            <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Reading Desk */}
              <div className="space-y-5 lg:col-span-8">
                {/* Featured Dispatch Reader */}
                {activeDispatch ? (
                  <article className="reticle-frame border border-[#B89B5E]/40 bg-[#0E1014] p-6 sm:p-8">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[10.5px] uppercase">
                        <span className="inline-flex items-center gap-1.5 border border-[#B89B5E]/50 bg-[#B89B5E]/15 px-2 py-0.5 text-[#EAD5A5]">
                          <BookOpen className="h-3 w-3" />
                          <span>ACTIVE READING BRIEF // {activeDispatch.id}</span>
                        </span>
                        {activeDispatch.matchedTracks.map((tk) => (
                          <span
                            key={tk}
                            className="border border-white/15 bg-[#090A0C] px-2 py-0.5 text-white/75"
                          >
                            {trackMeta(tk).label}
                          </span>
                        ))}
                      </div>

                      <div className="flex items-center gap-1 font-mono text-[10.5px]">
                        <button
                          type="button"
                          onClick={() => stepDispatch(-1)}
                          aria-label="Previous dispatch"
                          className="border border-white/15 bg-[#090A0C] p-1.5 text-white/70 hover:border-[#B89B5E] hover:text-white"
                        >
                          <ChevronLeft className="h-3.5 w-3.5" />
                        </button>
                        <span className="px-2 tabular-nums text-white/50">
                          {activePos + 1} / {filtered.length}
                        </span>
                        <button
                          type="button"
                          onClick={() => stepDispatch(1)}
                          aria-label="Next dispatch"
                          className="border border-white/15 bg-[#090A0C] p-1.5 text-white/70 hover:border-[#B89B5E] hover:text-white"
                        >
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <h2 className="mt-5 text-2xl leading-snug font-semibold tracking-[-0.02em] text-[#F2F3F0]">
                      {activeDispatch.event.title}
                    </h2>

                    <p className="mt-3 text-sm leading-relaxed text-white/60">
                      {trackMeta(activeDispatch.primaryTrack).description}. Recorded inside the
                      active 72-hour rolling policy wire without facility geolocation synthesis or
                      proliferation probability scoring.
                    </p>

                    <div className="mt-5 grid grid-cols-1 gap-3 border border-white/10 bg-[#090A0C] p-4 font-mono text-[10.5px] sm:grid-cols-3">
                      <div>
                        <p className="text-white/40 uppercase">Primary Track</p>
                        <p className="mt-1 text-[#EAD5A5]">
                          {trackMeta(activeDispatch.primaryTrack).label}
                        </p>
                      </div>
                      <div>
                        <p className="text-white/40 uppercase">Source Aggregator</p>
                        <p className="mt-1 text-white/85">{activeDispatch.event.source}</p>
                      </div>
                      <div>
                        <p className="text-white/40 uppercase">Geolocation Gate</p>
                        <p className="mt-1 text-white/75">NO SYNTHETIC GEOLOCATION</p>
                      </div>
                    </div>

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                        <span className="text-white/40 uppercase">CLASSIFICATION TOKENS:</span>
                        {activeDispatch.matchedTerms.length > 0 ? (
                          activeDispatch.matchedTerms.map((term) => (
                            <span
                              key={term}
                              className="border border-[#B89B5E]/35 bg-[#B89B5E]/10 px-1.5 py-0.5 text-[#EAD5A5]"
                            >
                              {term}
                            </span>
                          ))
                        ) : (
                          <span className="text-white/45">CIVIL POLICY FALLBACK</span>
                        )}
                      </div>

                      <a
                        href={activeDispatch.event.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-2 border border-[#B89B5E] bg-[#B89B5E]/20 px-4 py-2 font-mono text-xs font-semibold text-[#F2F3F0] uppercase hover:bg-[#B89B5E]/30"
                      >
                        <span>Read Full Source Dispatch</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </article>
                ) : (
                  <div className="border border-white/12 bg-[#0E1014] p-10 text-center font-mono text-xs text-white/50 uppercase">
                    NO DISPATCHES IN THIS STRATEGIC TRACK WITHIN CURRENT 72-HOUR WINDOW
                  </div>
                )}

                {/* Editorial Dispatch Index */}
                <div className="border border-white/12 bg-[#0E1014]">
                  <div className="flex items-center justify-between border-b border-white/12 bg-[#090A0C] px-5 py-3 font-mono text-[10.5px] text-white/55 uppercase">
                    <span>STRATEGIC DISPATCH INDEX ({filtered.length})</span>
                    <span>SELECT ENTRY TO LOAD IN READING BRIEF</span>
                  </div>

                  <div className="divide-y divide-white/[0.08]">
                    {filtered.map((item) => {
                      const isSelected = activeDispatch?.id === item.id;
                      return (
                        <button
                          key={`${item.id}-${item.event.url}`}
                          type="button"
                          onClick={() => setActiveId(item.id)}
                          className={`flex w-full items-start justify-between gap-4 border-l-2 px-5 py-4 text-left transition-colors ${
                            isSelected
                              ? 'border-l-[#B89B5E] bg-[#B89B5E]/[0.09]'
                              : 'border-l-transparent hover:bg-white/[0.03]'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase">
                              <span className="tabular-nums font-semibold text-[#D9C087]">
                                {item.id}
                              </span>
                              <span className="border border-white/12 bg-[#090A0C] px-1.5 py-0.5 text-white/70">
                                {trackMeta(item.primaryTrack).label}
                              </span>
                              <span className="text-white/40">{item.event.source}</span>
                            </div>
                            <p className="mt-1.5 text-sm leading-snug font-medium text-[#F2F3F0]">
                              {item.event.title}
                            </p>
                          </div>

                          <span className="mt-1 shrink-0 font-mono text-[10px] text-white/40 uppercase">
                            {isSelected ? 'READING' : 'OPEN'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* RIGHT 4 COLS: SOURCE PROVENANCE SIDEBAR */}
              <aside className="space-y-5 lg:col-span-4">
                {/* Retention & Freshness Control Panel */}
                <div className="border border-white/12 bg-[#0E1014] p-5">
                  <div className="flex items-center justify-between border-b border-white/10 pb-3">
                    <span className="font-mono text-[10.5px] font-semibold tracking-[0.14em] text-[#EAD5A5] uppercase">
                      SOURCE PROVENANCE SIDEBAR
                    </span>
                    <FileCheck2 className="h-4 w-4 text-[#B89B5E]" />
                  </div>

                  <dl className="mt-4 divide-y divide-white/10 font-mono text-[11px]">
                    <div className="flex items-center justify-between py-2.5">
                      <dt className="text-white/45 uppercase">Retention Gate</dt>
                      <dd className="text-right text-[#EAD5A5]">72H ACTIVE WINDOW</dd>
                    </div>
                    <div className="flex items-center justify-between py-2.5">
                      <dt className="text-white/45 uppercase">Wire Sync</dt>
                      <dd className="tabular-nums text-white/85">
                        {formatUtcStamp(data.integrity.syncedAt)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between py-2.5">
                      <dt className="text-white/45 uppercase">Feed Generated</dt>
                      <dd className="tabular-nums text-white/85">
                        {formatUtcStamp(data.meta.generated)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between py-2.5">
                      <dt className="text-white/45 uppercase">Synthetic Geo</dt>
                      <dd className="text-white/85">
                        {data.integrity.syntheticGeoRemoved ? 'REMOVED / DISABLED' : 'PRESENT'}
                      </dd>
                    </div>
                    {data.stats.map((st) => (
                      <div key={st.label} className="flex items-center justify-between py-2.5">
                        <dt className="text-white/45 uppercase">{st.label}</dt>
                        <dd className="tabular-nums font-semibold text-[#F2F3F0]">{st.value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>

                {/* Strategic Track Distribution */}
                <div className="border border-white/12 bg-[#0E1014] p-5">
                  <p className="font-mono text-[10px] tracking-[0.14em] text-white/50 uppercase">
                    STRATEGIC TRACK MIX (72H WIRE)
                  </p>
                  <div className="mt-4">
                    <HorizontalBarChart items={trackChartItems} maxValue={100} unit="%" />
                  </div>
                </div>

                {/* Methodology & Evidence Caveat */}
                <div className="border border-[#B89B5E]/35 bg-[#090A0C] p-5 font-mono text-[10.5px] leading-relaxed text-white/65">
                  <div className="flex items-start gap-2.5">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#B89B5E]" />
                    <div className="space-y-1.5">
                      <p className="text-[10px] font-semibold tracking-[0.14em] text-[#EAD5A5] uppercase">
                        EVIDENTIARY BOUNDARY
                      </p>
                      <p>{data.meta.methodology.limit}</p>
                      <p className="text-white/40">
                        SOURCE: {data.meta.methodology.source} · QUERY:{' '}
                        {data.meta.methodology.query}
                      </p>
                    </div>
                  </div>
                </div>
              </aside>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
