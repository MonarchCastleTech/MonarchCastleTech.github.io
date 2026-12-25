import { useMemo, useState } from 'react';
import {
  ArrowDown,
  Download,
  ExternalLink,
  Search,
  Star,
} from 'lucide-react';
import { formatCoord, formatUtcStamp, type CountryReading, type NormalizedFeed } from '../lib/dataIntegrity';

interface KeepWorkspaceProps {
  wti: NormalizedFeed | null;
  mena: NormalizedFeed | null;
  bnti: NormalizedFeed | null;
  selectedCountry: CountryReading | null;
  onFocusCountry: (country: CountryReading) => void;
}

type SourceFilter = 'ALL' | 'WTI' | 'MENA' | 'BNTI';
type StatusFilter = 'ALL' | 'CRITICAL' | 'ELEVATED' | 'STABLE';
type SortField = 'index' | 'events' | 'name';

const WATCHLIST_KEY = 'mct_keep_watchlist_v1';

function loadWatchlist(): string[] {
  try {
    const raw = localStorage.getItem(WATCHLIST_KEY);
    return raw ? (JSON.parse(raw) as string[]) : ['Türkiye', 'Ukraine', 'Iran', 'Taiwan'];
  } catch {
    return ['Türkiye', 'Ukraine', 'Iran', 'Taiwan'];
  }
}

export function KeepWorkspace({
  wti,
  mena,
  bnti,
  selectedCountry,
  onFocusCountry,
}: KeepWorkspaceProps) {
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('WTI');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [watchlistOnly, setWatchlistOnly] = useState(false);
  const [sortField, setSortField] = useState<SortField>('index');
  const [sortAsc, setSortAsc] = useState(false);
  const [watchlist, setWatchlist] = useState<string[]>(loadWatchlist);
  const [inspected, setInspected] = useState<CountryReading | null>(null);

  const toggleWatchlist = (name: string) => {
    setWatchlist((prev) => {
      const next = prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name];
      try {
        localStorage.setItem(WATCHLIST_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota
      }
      return next;
    });
  };

  const rows = useMemo(() => {
    const combined: CountryReading[] = [];
    if (sourceFilter === 'ALL' || sourceFilter === 'WTI') {
      combined.push(...(wti?.countries ?? []));
    }
    if (sourceFilter === 'ALL' || sourceFilter === 'MENA') {
      combined.push(...(mena?.countries ?? []));
    }
    if (sourceFilter === 'ALL' || sourceFilter === 'BNTI') {
      combined.push(...(bnti?.countries ?? []));
    }

    const q = searchQuery.trim().toLowerCase();
    return combined
      .filter((row) => {
        if (watchlistOnly && !watchlist.includes(row.name)) return false;
        if (statusFilter !== 'ALL' && row.status !== statusFilter) return false;
        if (q) {
          const hitName = row.name.toLowerCase().includes(q);
          const hitCode = row.code.toLowerCase().includes(q);
          const hitEvent = row.event?.title.toLowerCase().includes(q) ?? false;
          if (!hitName && !hitCode && !hitEvent) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortField === 'name') {
          return sortAsc ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name);
        }
        if (sortField === 'events') {
          const av = a.events ?? -1;
          const bv = b.events ?? -1;
          return sortAsc ? av - bv : bv - av;
        }
        const av = a.index ?? -1;
        const bv = b.index ?? -1;
        return sortAsc ? av - bv : bv - av;
      });
  }, [wti, mena, bnti, sourceFilter, statusFilter, searchQuery, watchlistOnly, watchlist, sortField, sortAsc]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc((v) => !v);
    } else {
      setSortField(field);
      setSortAsc(field === 'name');
    }
  };

  const handleExport = () => {
    const payload = {
      exported_at: new Date().toISOString(),
      source_filter: sourceFilter,
      record_count: rows.length,
      integrity_policy: 'Monarch Castle Technologies — Open Provenance Export (paused indices withheld)',
      records: rows,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `monarch-keep-${sourceFilter.toLowerCase()}-records.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeInspection = useMemo(() => {
    if (inspected && (sourceFilter === 'ALL' || inspected.source === sourceFilter)) {
      return inspected;
    }
    if (
      selectedCountry &&
      (sourceFilter === 'ALL' || selectedCountry.source === sourceFilter)
    ) {
      return selectedCountry;
    }
    return rows[0] ?? null;
  }, [inspected, selectedCountry, sourceFilter, rows]);

  return (
    <section
      id="the-keep"
      className="border-t border-white/10 bg-[#0B0D10] py-20 sm:py-24"
      aria-labelledby="the-keep-heading"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        {/* Header Row */}
        <div className="flex flex-col justify-between gap-6 border-b border-white/12 pb-8 lg:flex-row lg:items-end">
          <div>
            <p className="font-mono text-[11px] tracking-[0.18em] text-[#5CA374] uppercase">
              03 // UNIFIED WORKSPACE
            </p>
            <h2
              id="the-keep-heading"
              className="mt-2 text-3xl font-semibold tracking-[-0.03em] text-[#F2F3F0] sm:text-5xl"
            >
              The Keep.
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/60 sm:text-base">
              Inspect published country readings across active geopolitical indices, track local
              watchlists, verify underlying news citations, and export machine-readable records
              with zero login friction.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex h-10 items-center gap-2 border border-white/20 bg-white/[0.03] px-4 font-mono text-[11px] tracking-[0.1em] text-[#F2F3F0] uppercase transition-colors hover:border-white/45 hover:bg-white/[0.08]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export JSON ({rows.length})</span>
            </button>
          </div>
        </div>

        {/* Control Bar */}
        <div className="grid grid-cols-1 gap-px border-x border-b border-white/12 bg-white/12 lg:grid-cols-12">
          {/* Source Selector Tabs */}
          <div className="flex flex-wrap items-center bg-[#090A0C] p-2 lg:col-span-5">
            {(
              [
                { id: 'WTI', label: `WTI [${wti?.countries.length ?? 0}]` },
                { id: 'MENA', label: `MENA [${mena?.countries.length ?? 0}]` },
                { id: 'BNTI', label: `BNTI [${bnti?.countries.length ?? 0}]` },
                { id: 'ALL', label: 'ALL FEEDS' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSourceFilter(tab.id)}
                className={`px-3 py-1.5 font-mono text-[11px] tracking-[0.1em] uppercase transition-colors ${
                  sourceFilter === tab.id
                    ? 'bg-[#F2F3F0] text-[#090A0C] font-semibold'
                    : 'text-white/55 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Search Input */}
          <div className="flex items-center gap-2.5 bg-[#090A0C] px-3.5 py-2 lg:col-span-4">
            <Search className="h-3.5 w-3.5 shrink-0 text-white/40" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter jurisdiction, ISO code, or headline..."
              className="w-full bg-transparent font-mono text-xs text-[#F2F3F0] placeholder:text-white/35 focus:outline-none"
            />
          </div>

          {/* Status & Watchlist Toggles */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#090A0C] px-3 py-2 lg:col-span-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              aria-label="Filter by threat tier"
              className="border border-white/15 bg-[#0E1014] px-2 py-1 font-mono text-[11px] text-white/80 uppercase focus:border-white/40 focus:outline-none"
            >
              <option value="ALL">All tiers</option>
              <option value="CRITICAL">Critical</option>
              <option value="ELEVATED">Elevated</option>
              <option value="STABLE">Stable</option>
            </select>

            <button
              type="button"
              onClick={() => setWatchlistOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 border px-2.5 py-1 font-mono text-[10.5px] uppercase transition-colors ${
                watchlistOnly
                  ? 'border-[#D4943A] bg-[#D4943A]/15 text-[#D4943A]'
                  : 'border-white/15 text-white/55 hover:text-white'
              }`}
            >
              <Star className="h-3 w-3" />
              <span>Watchlist ({watchlist.length})</span>
            </button>
          </div>
        </div>

        {/* BNTI Live Telemetry Strip */}
        {sourceFilter === 'BNTI' && bnti && (
          <div className="border-x border-b border-white/12 bg-white/[0.025] px-4 py-2.5 font-mono text-[11px] text-white/65">
            <span className="text-[#5CA374]">LIVE CORRIDOR FEED:</span> Composite{' '}
            <strong className="text-[#F2F3F0]">
              {bnti.meta.mainIndex !== null ? bnti.meta.mainIndex.toFixed(2) : '—'} ({bnti.meta.statusLabel})
            </strong>{' '}
            · Snapshot {formatUtcStamp(bnti.meta.generatedAt)} · {bnti.meta.disclosureNote}
          </div>
        )}

        {/* MENA Skill Disclosure Notice */}
        {sourceFilter === 'MENA' && mena?.meta.disclosureNote && (
          <div className="border-x border-b border-white/12 bg-white/[0.025] px-4 py-2.5 font-mono text-[11px] text-white/60">
            <span className="text-[#D4943A]">METHODOLOGY DISCLOSURE:</span> {mena.meta.disclosureNote}
          </div>
        )}

        {/* Main Split: Tactical Table (8 cols) + Live Evidence Drawer (4 cols) */}
        <div className="grid grid-cols-1 border-x border-b border-white/12 lg:grid-cols-12">
          {/* Table */}
          <div className="tactical-scroll max-h-[540px] overflow-auto lg:col-span-8 lg:border-r lg:border-white/12">
            <table className="w-full border-collapse text-left">
              <thead className="sticky top-0 z-10 border-b border-white/12 bg-[#0E1014] font-mono text-[10px] tracking-[0.14em] text-white/45 uppercase">
                <tr>
                  <th className="w-10 px-3 py-3 text-center">★</th>
                  <th className="px-3 py-3">
                    <button
                      type="button"
                      onClick={() => handleSort('name')}
                      className="inline-flex items-center gap-1 hover:text-white"
                    >
                      Jurisdiction
                      {sortField === 'name' && <ArrowDown className={`h-3 w-3 ${sortAsc ? 'rotate-180' : ''}`} />}
                    </button>
                  </th>
                  <th className="px-3 py-3">Feed</th>
                  <th className="px-3 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('index')}
                      className="inline-flex items-center gap-1 hover:text-white"
                    >
                      Index
                      {sortField === 'index' && <ArrowDown className={`h-3 w-3 ${sortAsc ? 'rotate-180' : ''}`} />}
                    </button>
                  </th>
                  <th className="px-3 py-3">Status</th>
                  <th className="hidden px-3 py-3 text-right sm:table-cell">
                    <button
                      type="button"
                      onClick={() => handleSort('events')}
                      className="inline-flex items-center gap-1 hover:text-white"
                    >
                      Signals
                      {sortField === 'events' && <ArrowDown className={`h-3 w-3 ${sortAsc ? 'rotate-180' : ''}`} />}
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-sm">
                {rows.slice(0, 80).map((row) => {
                  const isStarred = watchlist.includes(row.name);
                  const isActive =
                    activeInspection?.name === row.name && activeInspection?.source === row.source;
                  return (
                    <tr
                      key={`${row.source}-${row.code}-${row.name}`}
                      onClick={() => {
                        setInspected(row);
                        if (row.centre && row.index !== null) onFocusCountry(row);
                      }}
                      className={`cursor-pointer transition-colors ${
                        isActive ? 'bg-white/[0.08]' : 'hover:bg-white/[0.035]'
                      }`}
                    >
                      <td className="px-3 py-2.5 text-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleWatchlist(row.name);
                          }}
                          aria-label={`Toggle ${row.name} watchlist`}
                          className={isStarred ? 'text-[#D4943A]' : 'text-white/20 hover:text-white/60'}
                        >
                          <Star className={`h-3.5 w-3.5 ${isStarred ? 'fill-current' : ''}`} />
                        </button>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-[10.5px] text-white/40">{row.code}</span>
                          <span className="font-medium text-[#F2F3F0]">{row.name}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[10.5px] text-white/45">
                        {row.source}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-sm tabular-nums text-[#F2F3F0]">
                        {row.index !== null ? row.index.toFixed(2) : '—'}
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`inline-block border px-1.5 py-0.5 font-mono text-[10px] tracking-[0.08em] uppercase ${
                            row.status === 'CRITICAL'
                              ? 'border-[#D44B4B]/40 bg-[#D44B4B]/12 text-[#E57373]'
                              : row.status === 'ELEVATED'
                                ? 'border-[#D4943A]/40 bg-[#D4943A]/12 text-[#E6AE5C]'
                                : row.status === 'WITHHELD'
                                  ? 'border-white/20 bg-white/[0.05] text-white/55'
                                  : 'border-[#5CA374]/35 bg-[#5CA374]/10 text-[#7CC494]'
                          }`}
                        >
                          {row.status}
                        </span>
                      </td>
                      <td className="hidden px-3 py-2.5 text-right font-mono text-xs tabular-nums text-white/55 sm:table-cell">
                        {row.events !== null ? row.events : '—'}
                      </td>
                    </tr>
                  );
                })}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center font-mono text-xs text-white/40">
                      NO RECORDS MATCH CURRENT FILTER CRITERIA.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Evidence Inspector Panel */}
          <aside className="flex flex-col justify-between bg-[#090A0C] p-5 lg:col-span-4">
            {activeInspection ? (
              <div>
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <span className="font-mono text-[10px] tracking-[0.16em] text-white/45 uppercase">
                    EVIDENCE RECORD // {activeInspection.source}
                  </span>
                  <span className="font-mono text-[10px] text-white/45">
                    {formatCoord(activeInspection.centre)}
                  </span>
                </div>

                <div className="mt-5 flex items-baseline justify-between gap-4">
                  <h3 className="text-2xl font-semibold tracking-[-0.02em] text-[#F2F3F0]">
                    {activeInspection.name}
                  </h3>
                  <div className="text-right font-mono tabular-nums">
                    <span className="text-2xl font-semibold text-[#F2F3F0]">
                      {activeInspection.index !== null ? activeInspection.index.toFixed(2) : 'WITHHELD'}
                    </span>
                    {activeInspection.index !== null && (
                      <span className="ml-1 text-xs text-white/40">/10</span>
                    )}
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-px border border-white/10 bg-white/10 font-mono text-[11px]">
                  <div className="bg-[#0E1014] p-3">
                    <p className="text-[9.5px] text-white/40 uppercase">Classification</p>
                    <p className="mt-1 text-white/90">{activeInspection.status}</p>
                  </div>
                  <div className="bg-[#0E1014] p-3">
                    <p className="text-[9.5px] text-white/40 uppercase">Observed Signals</p>
                    <p className="mt-1 tabular-nums text-white/90">
                      {activeInspection.events !== null ? `${activeInspection.events} articles` : 'Withheld'}
                    </p>
                  </div>
                </div>

                <div className="mt-5 border border-white/10 bg-[#0E1014] p-4">
                  <p className="font-mono text-[10px] tracking-[0.14em] text-white/45 uppercase">
                    Primary Sourced Evidence
                  </p>
                  {activeInspection.event ? (
                    <>
                      <p className="mt-2.5 text-sm leading-relaxed text-[#F2F3F0]">
                        {activeInspection.event.title}
                      </p>
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 font-mono text-[10.5px] text-white/45">
                        <span>{activeInspection.event.category.replace(/_/g, ' ').toUpperCase()}</span>
                        <span>{activeInspection.event.date}</span>
                      </div>
                      <a
                        href={activeInspection.event.link}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-4 inline-flex items-center gap-1.5 font-mono text-[11px] text-[#5CA374] uppercase hover:underline"
                      >
                        <span>Inspect Upstream Source</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </>
                  ) : (
                    <p className="mt-2.5 font-mono text-xs text-white/45">
                      No headline citation available for this status gate or observation window.
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="font-mono text-xs text-white/45">Select a row to inspect provenance.</div>
            )}

            <div className="mt-6 border-t border-white/10 pt-4 font-mono text-[10.5px] text-white/40">
              <div className="flex items-center justify-between">
                <span>WTI SNAPSHOT</span>
                <span>{formatUtcStamp(wti?.meta.generatedAt ?? null)}</span>
              </div>
              <div className="mt-1 flex items-center justify-between">
                <span>MENA SNAPSHOT</span>
                <span>{formatUtcStamp(mena?.meta.generatedAt ?? null)}</span>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}
