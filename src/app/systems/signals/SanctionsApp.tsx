import { Fragment, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  FileSpreadsheet,
  MapPinOff,
  Scale,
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

interface SanctionsPayload {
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

type AuthorityKey = 'ofac-us' | 'eu' | 'un' | 'uk' | 'energy-trade' | 'bilateral';

interface AuthorityDef {
  key: AuthorityKey;
  label: string;
  short: string;
  patterns: RegExp[];
}

const AUTHORITIES: AuthorityDef[] = [
  {
    key: 'ofac-us',
    label: 'OFAC / US',
    short: 'OFAC/US',
    patterns: [/\bofac\b/i, /\bu\.s\.\b/i, /\bus\b/i, /\bwashington\b/i, /\btrump\b/i, /\bdollar\b/i, /\btreasury\b/i],
  },
  {
    key: 'eu',
    label: 'EU',
    short: 'EU',
    patterns: [/\beu\b/i, /\beu's\b/i, /\beurope\b/i, /\beuropean\b/i, /\bbulgaria\b/i, /\bbrussels\b/i],
  },
  {
    key: 'un',
    label: 'UN',
    short: 'UN',
    patterns: [/\bu\.n\.\b/i, /\bunited nations\b/i, /\bsecurity council\b/i, /\bicc\b/i],
  },
  {
    key: 'uk',
    label: 'UK',
    short: 'UK',
    patterns: [/\bu\.k\.\b/i, /\buk\b/i, /\bbritain\b/i, /\bbritish\b/i, /\bofsi\b/i, /\blondon\b/i],
  },
  {
    key: 'energy-trade',
    label: 'Energy / Trade',
    short: 'ENERGY/TRADE',
    patterns: [/\boil\b/i, /\benergy\b/i, /\bblockade\b/i, /\baviation\b/i, /\bcrypto\b/i, /\brial\b/i, /\bembargo\b/i, /\bsupplier/i, /\btrade\b/i, /\bmilitary[- ]industrial\b/i],
  },
];

interface LedgerRow {
  refId: string;
  index: number;
  event: SignalEvent;
  authorities: AuthorityKey[];
  matchedTerms: string[];
}

function classifyLedgerRow(event: SignalEvent, index: number): LedgerRow {
  const text = event.title;
  const authorities: AuthorityKey[] = [];
  const matchedTerms: string[] = [];

  for (const auth of AUTHORITIES) {
    let hit = false;
    for (const rx of auth.patterns) {
      const m = text.match(rx);
      if (m) {
        hit = true;
        const tok = m[0].toLowerCase();
        if (!matchedTerms.includes(tok)) matchedTerms.push(tok);
      }
    }
    if (hit) authorities.push(auth.key);
  }

  if (authorities.length === 0) {
    authorities.push('bilateral');
  }

  return {
    refId: `SNC-${String(index + 1).padStart(2, '0')}`,
    index,
    event,
    authorities,
    matchedTerms,
  };
}

function authorityLabel(key: AuthorityKey): string {
  if (key === 'bilateral') return 'Bilateral / National';
  return AUTHORITIES.find((a) => a.key === key)?.label ?? 'Bilateral / National';
}

export default function SanctionsApp() {
  const { data, loading, error } = useSystemData<SanctionsPayload>('sanctions-exposure-index');
  const [selectedAuthority, setSelectedAuthority] = useState<'all' | AuthorityKey>('all');
  const [search, setSearch] = useState('');
  const [expandedRef, setExpandedRef] = useState<string | null>(null);

  const ledger = useMemo(() => {
    if (!data?.events) return [];
    return data.events.map((ev, i) => classifyLedgerRow(ev, i));
  }, [data]);

  const authorityCounts = useMemo(() => {
    const counts: Record<AuthorityKey, number> = {
      'ofac-us': 0,
      eu: 0,
      un: 0,
      uk: 0,
      'energy-trade': 0,
      bilateral: 0,
    };
    for (const row of ledger) {
      for (const auth of row.authorities) {
        counts[auth] += 1;
      }
    }
    return counts;
  }, [ledger]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ledger.filter((row) => {
      if (selectedAuthority !== 'all' && !row.authorities.includes(selectedAuthority)) {
        return false;
      }
      if (!q) return true;
      return (
        row.event.title.toLowerCase().includes(q) ||
        row.refId.toLowerCase().includes(q) ||
        row.matchedTerms.some((t) => t.includes(q)) ||
        row.authorities.some((a) => authorityLabel(a).toLowerCase().includes(q))
      );
    });
  }, [ledger, selectedAuthority, search]);

  const authorityChartItems = useMemo(() => {
    const total = Math.max(ledger.length, 1);
    return AUTHORITIES.map((a) => {
      const count = authorityCounts[a.key];
      return {
        label: a.label,
        value: (count / total) * 100,
        sublabel: `${count} of ${ledger.length} ledger rows tagged`,
        color: '#B87A5C',
      };
    });
  }, [authorityCounts, ledger.length]);

  function handleExportJson() {
    if (!data) return;
    const payload = {
      system: data.slug,
      disclosure: 'HEADLINE WIRE ONLY — NO EXPOSURE INDEX',
      methodologyLimit: data.meta.methodology.limit,
      syntheticGeoRemoved: data.integrity.syntheticGeoRemoved,
      syncedAt: data.integrity.syncedAt,
      activeAuthorityFilter: selectedAuthority,
      searchQuery: search,
      exportedCount: filtered.length,
      rows: filtered.map((r) => ({
        refId: r.refId,
        title: r.event.title,
        detectedAuthorities: r.authorities.map(authorityLabel),
        matchedTerms: r.matchedTerms,
        source: r.event.source,
        url: r.event.url,
        verifiedGeo: r.event.verifiedGeo,
        snapshotGenerated: data.meta.generated,
      })),
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sanctions-ledger-${selectedAuthority}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  return (
    <div className="min-h-screen bg-[#090A0C] pt-16 text-[#F2F3F0]">
      <SystemSubHeader
        slug="sanctions-exposure-index"
        rightSlot={
          data ? (
            <span className="text-[#DBA082]">
              SYNCED {formatUtcStamp(data.integrity.syncedAt)}
            </span>
          ) : null
        }
      />

      <main className="mx-auto max-w-[1440px] px-5 py-8 sm:px-8 lg:px-10">
        {loading && (
          <div className="border border-white/12 bg-[#0E1014] p-10 font-mono text-xs text-white/55 uppercase">
            LOADING OFAC / EU / UN REGULATORY COMPLIANCE LEDGER...
          </div>
        )}

        {error && (
          <div className="border border-[#D44B4B]/45 bg-[#D44B4B]/10 p-6 font-mono text-xs text-[#F5A3A3]">
            LEDGER FEED ERROR // {error}
          </div>
        )}

        {data && (
          <div className="space-y-6">
            {/* TOP COMPLIANCE MASTHEAD + AUTHORITY COVERAGE */}
            <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="reticle-frame flex flex-col justify-between border border-white/12 bg-[#0E1014] p-6 lg:col-span-7">
                <div>
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[10.5px] tracking-[0.14em] uppercase">
                    <span className="inline-flex items-center gap-1.5 border border-[#B87A5C]/50 bg-[#B87A5C]/15 px-2 py-0.5 text-[#E8B197]">
                      <Scale className="h-3.5 w-3.5" />
                      <span>SDC-09 // REGULATORY COMPLIANCE LEDGER</span>
                    </span>
                    <span className="border border-[#D4943A]/45 bg-[#D4943A]/12 px-2 py-0.5 font-semibold text-[#E6AE5C]">
                      HEADLINE WIRE ONLY — NO EXPOSURE INDEX
                    </span>
                  </div>

                  <h1 className="mt-4 text-3xl font-semibold tracking-[-0.03em] text-[#F2F3F0]">
                    Sanctions News Monitor
                  </h1>
                  <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/65">
                    Structured compliance wire indexing designations, embargo actions, and trade
                    restrictions across OFAC/US, EU, UN, UK, and energy/trade regimes with
                    one-click JSON ledger export.
                  </p>
                </div>

                {/* Mandatory HEADLINE WIRE ONLY — NO EXPOSURE INDEX Disclosure */}
                <div className="mt-5 border border-[#B87A5C]/40 bg-[#090A0C] p-4">
                  <div className="flex items-start gap-3">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#B87A5C]" />
                    <div className="space-y-1">
                      <p className="font-mono text-[10.5px] font-semibold tracking-[0.14em] text-[#E8B197] uppercase">
                        HEADLINE WIRE ONLY — NO EXPOSURE INDEX · NO SYNTHETIC GEOLOCATION
                      </p>
                      <p className="text-xs leading-relaxed text-white/70">
                        {data.meta.methodology.limit}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Compliance Summary Strip */}
                <div className="mt-5 grid grid-cols-2 gap-px border border-white/12 bg-white/12 sm:grid-cols-4">
                  {data.stats.map((st) => (
                    <div key={st.label} className="bg-[#090A0C] p-3">
                      <p className="font-mono text-[9.5px] text-white/45 uppercase">{st.label}</p>
                      <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-[#F2F3F0]">
                        {st.value}
                      </p>
                    </div>
                  ))}
                  <div className="bg-[#090A0C] p-3">
                    <p className="font-mono text-[9.5px] text-white/45 uppercase">Filtered Rows</p>
                    <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-[#E8B197]">
                      {filtered.length}
                    </p>
                  </div>
                  <div className="bg-[#090A0C] p-3">
                    <p className="font-mono text-[9.5px] text-white/45 uppercase">Geo Pinning</p>
                    <p className="mt-0.5 font-mono text-xs font-semibold text-white/75 uppercase">
                      DISABLED
                    </p>
                  </div>
                </div>
              </div>

              {/* Right 5 Cols: Authority Detection Breakdown */}
              <div className="flex flex-col justify-between border border-white/12 bg-[#0E1014] p-6 lg:col-span-5">
                <div>
                  <div className="flex items-center justify-between border-b border-white/10 pb-3">
                    <div>
                      <p className="font-mono text-[10px] tracking-[0.14em] text-[#E8B197] uppercase">
                        DETERMINISTIC AUTHORITY TAGGING
                      </p>
                      <h2 className="mt-0.5 text-sm font-semibold text-[#F2F3F0]">
                        Mentioned Regulatory Regimes
                      </h2>
                    </div>
                    <FileSpreadsheet className="h-4 w-4 text-[#B87A5C]" />
                  </div>

                  <div className="mt-4">
                    <HorizontalBarChart items={authorityChartItems} maxValue={100} unit="%" />
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 font-mono text-[10px] text-white/45 uppercase">
                  <span>QUERY: {data.meta.methodology.query}</span>
                  <span>{data.integrity.retentionPolicy}</span>
                </div>
              </div>
            </section>

            {/* AUTHORITY FILTER TABS + LIVE SEARCH + JSON EXPORT */}
            <section className="border border-white/12 bg-[#0E1014]">
              <div className="flex flex-wrap items-center border-b border-white/12 bg-[#090A0C]">
                <button
                  type="button"
                  onClick={() => setSelectedAuthority('all')}
                  className={`border-r border-white/10 px-4 py-3 font-mono text-[11px] uppercase transition-colors ${
                    selectedAuthority === 'all'
                      ? 'border-b-2 border-b-[#B87A5C] bg-[#0E1014] text-[#F2F3F0]'
                      : 'text-white/55 hover:text-white'
                  }`}
                >
                  All Authorities <span className="tabular-nums text-white/45">({ledger.length})</span>
                </button>

                {AUTHORITIES.map((auth) => {
                  const active = selectedAuthority === auth.key;
                  const count = authorityCounts[auth.key];
                  return (
                    <button
                      key={auth.key}
                      type="button"
                      onClick={() => setSelectedAuthority(auth.key)}
                      className={`border-r border-white/10 px-4 py-3 font-mono text-[11px] uppercase transition-colors ${
                        active
                          ? 'border-b-2 border-b-[#B87A5C] bg-[#0E1014] text-[#F2F3F0]'
                          : 'text-white/55 hover:text-white'
                      }`}
                    >
                      {auth.label}{' '}
                      <span
                        className={`tabular-nums ${count > 0 ? 'text-[#E8B197]' : 'text-white/30'}`}
                      >
                        ({count})
                      </span>
                    </button>
                  );
                })}

                {authorityCounts.bilateral > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedAuthority('bilateral')}
                    className={`border-r border-white/10 px-4 py-3 font-mono text-[11px] uppercase transition-colors ${
                      selectedAuthority === 'bilateral'
                        ? 'border-b-2 border-b-[#B87A5C] bg-[#0E1014] text-[#F2F3F0]'
                        : 'text-white/55 hover:text-white'
                    }`}
                  >
                    Bilateral / National{' '}
                    <span className="tabular-nums text-white/45">
                      ({authorityCounts.bilateral})
                    </span>
                  </button>
                )}
              </div>

              <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative w-full sm:max-w-md">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-white/40" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter entity, jurisdiction, oil, aviation, crypto..."
                    className="w-full border border-white/15 bg-[#090A0C] py-2 pr-3 pl-9 font-mono text-xs text-[#F2F3F0] placeholder:text-white/35 focus:border-[#B87A5C] focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-3">
                  <span className="font-mono text-[10.5px] text-white/45 uppercase">
                    {filtered.length} OF {ledger.length} LEDGER ROWS
                  </span>
                  <button
                    type="button"
                    onClick={handleExportJson}
                    disabled={filtered.length === 0}
                    className="inline-flex items-center gap-2 border border-[#B87A5C] bg-[#B87A5C]/20 px-3.5 py-2 font-mono text-[11px] font-semibold text-[#F2F3F0] uppercase transition-colors hover:bg-[#B87A5C]/30 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export Filtered JSON</span>
                  </button>
                </div>
              </div>
            </section>

            {/* STRUCTURED COMPLIANCE LEDGER TABLE */}
            <section className="overflow-x-auto border border-white/12 bg-[#0E1014]">
              <table className="w-full min-w-[820px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-white/12 bg-[#090A0C] font-mono text-[10px] tracking-[0.12em] text-white/45 uppercase">
                    <th className="w-24 px-4 py-3 font-medium">Ref ID</th>
                    <th className="w-56 px-4 py-3 font-medium">Detected Authorities</th>
                    <th className="px-4 py-3 font-medium">Regulatory Dispatch Headline</th>
                    <th className="w-40 px-4 py-3 font-medium">Source / Geo</th>
                    <th className="w-36 px-4 py-3 text-right font-medium">Provenance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.08]">
                  {filtered.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-10 text-center font-mono text-xs text-white/50 uppercase"
                      >
                        NO SANCTIONS LEDGER ENTRIES MATCH SELECTED AUTHORITY / SEARCH FILTER
                      </td>
                    </tr>
                  ) : (
                    filtered.map((row) => {
                      const isExpanded = expandedRef === row.refId;
                      return (
                        <Fragment key={`${row.refId}-${row.event.url}`}>
                          <tr
                            className={`transition-colors ${
                              isExpanded ? 'bg-[#B87A5C]/[0.09]' : 'hover:bg-white/[0.03]'
                            }`}
                          >
                            <td className="px-4 py-3.5 align-top font-mono text-xs tabular-nums font-semibold text-[#E8B197]">
                              {row.refId}
                            </td>

                            <td className="px-4 py-3.5 align-top">
                              <div className="flex flex-wrap gap-1.5">
                                {row.authorities.map((auth) => (
                                  <span
                                    key={auth}
                                    className={`border px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                                      auth === 'bilateral'
                                        ? 'border-white/15 bg-[#090A0C] text-white/60'
                                        : 'border-[#B87A5C]/45 bg-[#B87A5C]/15 text-[#F0C2AB]'
                                    }`}
                                  >
                                    {authorityLabel(auth)}
                                  </span>
                                ))}
                              </div>
                            </td>

                            <td className="px-4 py-3.5 align-top">
                              <p className="text-sm leading-snug font-medium text-[#F2F3F0]">
                                {row.event.title}
                              </p>
                              {row.matchedTerms.length > 0 && (
                                <div className="mt-1.5 flex flex-wrap items-center gap-1 font-mono text-[9.5px] text-white/45">
                                  <span className="uppercase">TOKENS:</span>
                                  {row.matchedTerms.map((term) => (
                                    <span
                                      key={term}
                                      className="border border-white/10 bg-[#090A0C] px-1 py-0.5 text-white/65"
                                    >
                                      {term}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </td>

                            <td className="px-4 py-3.5 align-top font-mono text-[10.5px]">
                              <p className="text-white/80">{row.event.source}</p>
                              <p className="mt-1 inline-flex items-center gap-1 text-[9.5px] text-white/45 uppercase">
                                <MapPinOff className="h-3 w-3 text-white/35" />
                                <span>NO SYNTH GEO</span>
                              </p>
                            </td>

                            <td className="px-4 py-3.5 align-top text-right font-mono text-[10.5px] uppercase">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setExpandedRef(isExpanded ? null : row.refId)}
                                  className="inline-flex items-center gap-1 border border-white/15 bg-[#090A0C] px-2 py-1 text-white/70 hover:border-white/40 hover:text-white"
                                >
                                  <span>Audit</span>
                                  {isExpanded ? (
                                    <ChevronUp className="h-3 w-3" />
                                  ) : (
                                    <ChevronDown className="h-3 w-3" />
                                  )}
                                </button>
                                <a
                                  href={row.event.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 border border-[#B87A5C]/45 bg-[#B87A5C]/15 px-2 py-1 text-[#F0C2AB] hover:bg-[#B87A5C]/25 hover:text-white"
                                >
                                  <span>Wire</span>
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              </div>
                            </td>
                          </tr>

                          {isExpanded && (
                            <tr className="bg-[#090A0C]">
                              <td colSpan={5} className="px-4 py-3.5 font-mono text-[10.5px]">
                                <div className="grid grid-cols-1 gap-3 border-l-2 border-[#B87A5C] pl-4 sm:grid-cols-4">
                                  <div>
                                    <p className="text-white/40 uppercase">Compliance Status</p>
                                    <p className="mt-0.5 text-[#E8B197]">
                                      HEADLINE WIRE — NOT AN OFFICIAL LIST MATCH
                                    </p>
                                  </div>
                                  <div>
                                    <p className="text-white/40 uppercase">Snapshot Generated</p>
                                    <p className="mt-0.5 tabular-nums text-white/80">
                                      {formatUtcStamp(data.meta.generated)}
                                    </p>
                                  </div>
                                  <div>
                                    <p className="text-white/40 uppercase">Verified Coordinates</p>
                                    <p className="mt-0.5 text-white/75">
                                      {row.event.verifiedGeo ? 'PRESENT' : 'NULL (UNVERIFIED)'}
                                    </p>
                                  </div>
                                  <div className="sm:text-right">
                                    <p className="text-white/40 uppercase">Feed Category</p>
                                    <p className="mt-0.5 text-white/80 uppercase">
                                      {row.event.category}
                                    </p>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
