import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Cpu,
  ExternalLink,
  KeyRound,
  MapPinOff,
  Search,
  Shield,
  Terminal,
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

interface CyberPayload {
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

type CyberFilterKey = 'all' | 'cve' | 'ransomware' | 'infra' | 'policy';

interface CyberLogRow {
  seq: string;
  index: number;
  event: SignalEvent;
  cveIds: string[];
  tags: string[];
  buckets: CyberFilterKey[];
}

const FILTER_PILLS: Array<{ key: CyberFilterKey; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'cve', label: 'Vulnerability/CVE' },
  { key: 'ransomware', label: 'Ransomware/Breach' },
  { key: 'infra', label: 'Critical Infra' },
  { key: 'policy', label: 'Policy' },
];

const TAG_RULES: Array<{ tag: string; regex: RegExp; bucket: CyberFilterKey }> = [
  { tag: 'CVE', regex: /\bCVE-\d{4}-\d{4,7}\b/i, bucket: 'cve' },
  { tag: 'ZERO-DAY', regex: /\bzero[- ]?day\b|\b0[- ]?day\b/i, bucket: 'cve' },
  { tag: 'VULN', regex: /\bvulnerabilit|\buse-after-free\b|\bexploit\b|\bnginx\b|\bhttp\/2\b/i, bucket: 'cve' },
  { tag: 'RANSOMWARE', regex: /\bransomware\b/i, bucket: 'ransomware' },
  { tag: 'DATA-BREACH', regex: /\bstolen\b|\bexposing\b|\bcompromised\b|\bsource code\b|\bpassword\b|\bhackers\b/i, bucket: 'ransomware' },
  { tag: 'GOV/MIL', regex: /\bair force\b|\bgovernment\b|\bgov't\b|\bdepartment\b|\bpensions\b|\bu\.k\.\b|\bu\.s\.\b/i, bucket: 'infra' },
  { tag: 'DISRUPTION', regex: /\boffline\b|\bshuts down\b|\bdisrupts\b|\bservices\b|\bplatform\b/i, bucket: 'infra' },
  { tag: 'AI-THREAT', regex: /\bai\b|\bstate[- ]?actor\b|\bnation[- ]?state\b/i, bucket: 'policy' },
  { tag: 'STRATEGIC', regex: /\btimeline\b|\bsurge\b|\bpolicy\b|\bregulation\b|\bfifa\b|\bsap\b/i, bucket: 'policy' },
];

function parseCyberRow(event: SignalEvent, index: number): CyberLogRow {
  const text = `${event.title} ${event.summary}`;
  const cveMatches = Array.from(text.matchAll(/\bCVE-\d{4}-\d{4,7}\b/gi)).map((m) =>
    m[0].toUpperCase(),
  );
  const cveIds = Array.from(new Set(cveMatches));

  const tags: string[] = [];
  const buckets = new Set<CyberFilterKey>();

  for (const rule of TAG_RULES) {
    if (rule.regex.test(text)) {
      if (!tags.includes(rule.tag)) tags.push(rule.tag);
      buckets.add(rule.bucket);
    }
  }

  if (tags.length === 0) {
    tags.push('INCIDENT');
  }

  return {
    seq: `CYB-${String(index + 1).padStart(3, '0')}`,
    index,
    event,
    cveIds,
    tags,
    buckets: Array.from(buckets),
  };
}

export default function CyberThreatApp() {
  const { data, loading, error } = useSystemData<CyberPayload>('cyber-exposure-map');
  const [activeFilter, setActiveFilter] = useState<CyberFilterKey>('all');
  const [search, setSearch] = useState('');
  const [selectedSeq, setSelectedSeq] = useState<string | null>(null);

  const rows = useMemo(() => {
    if (!data?.events) return [];
    return data.events.map((ev, i) => parseCyberRow(ev, i));
  }, [data]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (activeFilter !== 'all' && !row.buckets.includes(activeFilter)) return false;
      if (!q) return true;
      return (
        row.event.title.toLowerCase().includes(q) ||
        row.seq.toLowerCase().includes(q) ||
        row.cveIds.some((c) => c.toLowerCase().includes(q)) ||
        row.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [rows, activeFilter, search]);

  const activeRow = useMemo(() => {
    if (filteredRows.length === 0) return null;
    return filteredRows.find((r) => r.seq === selectedSeq) ?? filteredRows[0];
  }, [filteredRows, selectedSeq]);

  const totalCveExtracted = useMemo(
    () => Array.from(new Set(rows.flatMap((r) => r.cveIds))).length,
    [rows],
  );

  const tagFrequencyChart = useMemo(() => {
    const total = Math.max(rows.length, 1);
    const counts = new Map<string, number>();
    for (const r of rows) {
      for (const t of r.tags) {
        counts.set(t, (counts.get(t) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([tag, count]) => ({
        label: tag,
        value: (count / total) * 100,
        sublabel: `${count} of ${rows.length} terminal rows`,
        color: '#6C98B8',
      }));
  }, [rows]);

  // Keyboard navigation across log rows (ArrowUp / ArrowDown / Home / End / Enter)
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (filteredRows.length === 0) return;

      const currentIdx = Math.max(
        0,
        filteredRows.findIndex((r) => r.seq === activeRow?.seq),
      );

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        const next = filteredRows[Math.min(filteredRows.length - 1, currentIdx + 1)];
        if (next) setSelectedSeq(next.seq);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const prev = filteredRows[Math.max(0, currentIdx - 1)];
        if (prev) setSelectedSeq(prev.seq);
      } else if (e.key === 'Home') {
        e.preventDefault();
        setSelectedSeq(filteredRows[0].seq);
      } else if (e.key === 'End') {
        e.preventDefault();
        setSelectedSeq(filteredRows[filteredRows.length - 1].seq);
      } else if (e.key === 'Enter' && activeRow) {
        window.open(activeRow.event.url, '_blank', 'noopener,noreferrer');
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [filteredRows, activeRow]);

  return (
    <div className="min-h-screen bg-[#090A0C] pt-16 text-[#F2F3F0]">
      <SystemSubHeader
        slug="cyber-exposure-map"
        rightSlot={
          data ? (
            <span className="text-[#8FB8D6]">
              SYNCED {formatUtcStamp(data.integrity.syncedAt)}
            </span>
          ) : null
        }
      />

      <main className="mx-auto max-w-[1440px] px-5 py-6 sm:px-8 lg:px-10">
        {loading && (
          <div className="border border-white/12 bg-[#0E1014] p-10 font-mono text-xs text-white/55 uppercase">
            INITIALIZING CVE &amp; CRITICAL INFRASTRUCTURE INCIDENT TERMINAL...
          </div>
        )}

        {error && (
          <div className="border border-[#D44B4B]/45 bg-[#D44B4B]/10 p-6 font-mono text-xs text-[#F5A3A3]">
            TERMINAL FEED ERROR // {error}
          </div>
        )}

        {data && (
          <div className="space-y-4">
            {/* COMPACT SOC TERMINAL HEADER */}
            <section className="reticle-frame border border-white/12 bg-[#0E1014] p-5">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[10.5px] tracking-[0.14em] uppercase">
                    <span className="inline-flex items-center gap-1.5 border border-[#6C98B8]/45 bg-[#6C98B8]/15 px-2 py-0.5 text-[#9BC2DF]">
                      <Terminal className="h-3 w-3" />
                      <span>SOC INCIDENT TERMINAL // SDC-10</span>
                    </span>
                    <span className="inline-flex items-center gap-1 border border-white/15 bg-[#090A0C] px-2 py-0.5 text-white/70">
                      <MapPinOff className="h-3 w-3 text-[#6C98B8]" />
                      <span>NO SYNTHETIC GEOLOCATION · GEO-PINNING REMOVED</span>
                    </span>
                  </div>
                  <h1 className="mt-2.5 text-2xl font-semibold tracking-[-0.03em] text-[#F2F3F0] sm:text-3xl">
                    Cyber Threat News Monitor
                  </h1>
                </div>

                {/* Dense Monospace Counters */}
                <div className="grid grid-cols-2 gap-px border border-white/12 bg-white/12 sm:grid-cols-4">
                  {data.stats.map((st) => (
                    <div key={st.label} className="bg-[#090A0C] px-3.5 py-2.5">
                      <p className="font-mono text-[9.5px] text-white/40 uppercase">{st.label}</p>
                      <p className="font-mono text-base font-semibold tabular-nums text-[#F2F3F0]">
                        {st.value}
                      </p>
                    </div>
                  ))}
                  <div className="bg-[#090A0C] px-3.5 py-2.5">
                    <p className="font-mono text-[9.5px] text-white/40 uppercase">Log Rows</p>
                    <p className="font-mono text-base font-semibold tabular-nums text-[#9BC2DF]">
                      {rows.length}
                    </p>
                  </div>
                  <div className="bg-[#090A0C] px-3.5 py-2.5">
                    <p className="font-mono text-[9.5px] text-white/40 uppercase">Explicit CVEs</p>
                    <p className="font-mono text-base font-semibold tabular-nums text-[#9BC2DF]">
                      {totalCveExtracted}
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* INSTANT KEYWORD FILTER PILLS + SEARCH + KEYBOARD HINT */}
            <section className="flex flex-col gap-3 border border-white/12 bg-[#0E1014] px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-1.5">
                {FILTER_PILLS.map((pill) => {
                  const active = activeFilter === pill.key;
                  const count =
                    pill.key === 'all'
                      ? rows.length
                      : rows.filter((r) => r.buckets.includes(pill.key)).length;
                  return (
                    <button
                      key={pill.key}
                      type="button"
                      onClick={() => setActiveFilter(pill.key)}
                      className={`border px-2.5 py-1 font-mono text-[11px] uppercase transition-colors ${
                        active
                          ? 'border-[#6C98B8] bg-[#6C98B8]/20 text-[#F2F3F0]'
                          : 'border-white/12 bg-[#090A0C] text-white/60 hover:border-white/30 hover:text-white'
                      }`}
                    >
                      <span>{pill.label}</span>{' '}
                      <span className="tabular-nums text-white/45">[{count}]</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <span className="hidden font-mono text-[10px] text-white/40 uppercase xl:inline">
                  [↑/↓] SELECT ROW · [ENTER] OPEN SOURCE
                </span>
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-white/40" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="grep CVE, vendor, tag..."
                    className="w-full border border-white/15 bg-[#090A0C] py-1.5 pr-3 pl-8 font-mono text-xs text-[#F2F3F0] placeholder:text-white/35 focus:border-[#6C98B8] focus:outline-none"
                  />
                </div>
              </div>
            </section>

            {/* SPLIT WORKSPACE: DENSE MONOSPACE LOG TABLE (7) + INLINE INCIDENT INSPECTOR (5) */}
            <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* Log Table */}
              <div className="border border-white/12 bg-[#0E1014] lg:col-span-7">
                <div className="grid grid-cols-12 border-b border-white/12 bg-[#090A0C] px-3 py-2 font-mono text-[10px] tracking-[0.1em] text-white/45 uppercase">
                  <div className="col-span-2">SEQ</div>
                  <div className="col-span-3">EXTRACTED TAGS</div>
                  <div className="col-span-6">INCIDENT HEADLINE</div>
                  <div className="col-span-1 text-right">GEO</div>
                </div>

                <div className="tactical-scroll max-h-[640px] divide-y divide-white/[0.07] overflow-y-auto">
                  {filteredRows.length === 0 ? (
                    <div className="p-8 text-center font-mono text-xs text-white/45 uppercase">
                      0 LOG ROWS MATCHING FILTER
                    </div>
                  ) : (
                    filteredRows.map((row) => {
                      const selected = activeRow?.seq === row.seq;
                      return (
                        <button
                          key={`${row.seq}-${row.event.url}`}
                          type="button"
                          onClick={() => setSelectedSeq(row.seq)}
                          className={`grid w-full grid-cols-12 items-start gap-2 border-l-2 px-3 py-2.5 text-left font-mono transition-colors ${
                            selected
                              ? 'border-l-[#6C98B8] bg-[#6C98B8]/[0.12] text-[#F2F3F0]'
                              : 'border-l-transparent bg-transparent text-white/75 hover:bg-white/[0.03]'
                          }`}
                        >
                          <div className="col-span-2 pt-0.5 text-[11px] tabular-nums text-[#8FB8D6]">
                            {row.seq}
                          </div>

                          <div className="col-span-3 flex flex-wrap gap-1">
                            {row.cveIds.map((cve) => (
                              <span
                                key={cve}
                                className="border border-[#6C98B8]/60 bg-[#6C98B8]/25 px-1 py-0.5 text-[9.5px] font-semibold text-[#CBE2F2]"
                              >
                                {cve}
                              </span>
                            ))}
                            {row.tags
                              .filter((t) => t !== 'CVE')
                              .slice(0, 2)
                              .map((tag) => (
                                <span
                                  key={tag}
                                  className="border border-white/15 bg-[#090A0C] px-1 py-0.5 text-[9.5px] text-white/65"
                                >
                                  {tag}
                                </span>
                              ))}
                          </div>

                          <div className="col-span-6 font-sans text-xs leading-snug text-[#F2F3F0]">
                            {row.event.title}
                          </div>

                          <div className="col-span-1 pt-0.5 text-right text-[9.5px] text-white/35">
                            NULL
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>

                <div className="flex items-center justify-between border-t border-white/12 bg-[#090A0C] px-3 py-2 font-mono text-[10px] text-white/45 uppercase">
                  <span>
                    SHOWING {filteredRows.length} / {rows.length} LOG ENTRIES
                  </span>
                  <span>SOURCE: {data.meta.methodology.source}</span>
                </div>
              </div>

              {/* Inline Incident Inspection Pane */}
              <div className="flex flex-col gap-4 lg:col-span-5">
                <div className="border border-white/12 bg-[#0E1014] p-5">
                  <div className="flex items-center justify-between border-b border-white/10 pb-3 font-mono text-[10.5px] uppercase">
                    <span className="inline-flex items-center gap-1.5 text-[#9BC2DF]">
                      <Cpu className="h-3.5 w-3.5 text-[#6C98B8]" />
                      <span>INCIDENT INSPECTION PANE</span>
                    </span>
                    <span className="tabular-nums text-white/50">{activeRow?.seq ?? 'NONE'}</span>
                  </div>

                  {activeRow ? (
                    <div className="mt-4 space-y-4">
                      <div>
                        <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
                          {activeRow.cveIds.map((cve) => (
                            <span
                              key={cve}
                              className="inline-flex items-center gap-1 border border-[#6C98B8]/60 bg-[#6C98B8]/20 px-2 py-0.5 font-semibold text-[#CBE2F2]"
                            >
                              <KeyRound className="h-3 w-3" />
                              <span>{cve}</span>
                            </span>
                          ))}
                          {activeRow.tags.map((tag) => (
                            <span
                              key={tag}
                              className="border border-white/15 bg-[#090A0C] px-2 py-0.5 text-white/70"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>

                        <h2 className="mt-3 text-base leading-snug font-semibold text-[#F2F3F0]">
                          {activeRow.event.title}
                        </h2>
                      </div>

                      {/* Structured Monospace Metadata Block */}
                      <div className="divide-y divide-white/10 border border-white/12 bg-[#090A0C] font-mono text-[11px]">
                        <div className="flex items-center justify-between px-3 py-2">
                          <span className="text-white/45 uppercase">Origin Feed</span>
                          <span className="text-white/85">{activeRow.event.source}</span>
                        </div>
                        <div className="flex items-center justify-between px-3 py-2">
                          <span className="text-white/45 uppercase">Geolocation</span>
                          <span className="text-[#9BC2DF]">
                            {activeRow.event.verifiedGeo
                              ? 'VERIFIED'
                              : 'UNVERIFIED (SYNTHETIC PINNING REMOVED)'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between px-3 py-2">
                          <span className="text-white/45 uppercase">Exploit Verification</span>
                          <span className="text-white/75">HEADLINE SIGNAL ONLY</span>
                        </div>
                        <div className="flex items-center justify-between px-3 py-2">
                          <span className="text-white/45 uppercase">Snapshot UTC</span>
                          <span className="tabular-nums text-white/80">
                            {formatUtcStamp(data.meta.generated)}
                          </span>
                        </div>
                      </div>

                      <a
                        href={activeRow.event.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex w-full items-center justify-center gap-2 border border-[#6C98B8] bg-[#6C98B8]/20 px-4 py-2.5 font-mono text-xs font-semibold text-[#F2F3F0] uppercase transition-colors hover:bg-[#6C98B8]/30"
                      >
                        <span>Inspect Primary Source Article</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  ) : (
                    <p className="mt-4 font-mono text-xs text-white/45">
                      SELECT A TERMINAL ROW TO INSPECT INCIDENT METADATA.
                    </p>
                  )}
                </div>

                {/* Threat Tag Distribution */}
                <div className="border border-white/12 bg-[#0E1014] p-5">
                  <div className="mb-3 flex items-center justify-between font-mono text-[10px] tracking-[0.14em] text-white/55 uppercase">
                    <span>TAG FREQUENCY IN WIRE</span>
                    <Shield className="h-3.5 w-3.5 text-[#6C98B8]" />
                  </div>
                  <HorizontalBarChart items={tagFrequencyChart} maxValue={100} unit="%" />
                </div>

                {/* Explicit Integrity & Scope Caveat */}
                <div className="border border-[#6C98B8]/35 bg-[#090A0C] p-4 font-mono text-[10.5px] leading-relaxed text-white/60">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#6C98B8]" />
                    <div className="space-y-1">
                      <p className="text-[10px] font-semibold tracking-[0.12em] text-[#9BC2DF] uppercase">
                        INTEGRITY AUDIT // SYNTHETIC GEO-PINNING REMOVED
                      </p>
                      <p>{data.meta.methodology.limit}</p>
                      <p className="text-white/40">QUERY: {data.meta.methodology.query}</p>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
