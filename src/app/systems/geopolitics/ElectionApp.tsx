import { useMemo, useState } from 'react';
import {
  Calendar,
  ChevronRight,
  ExternalLink,
  Filter,
  Landmark,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useSystemData } from '../../hooks/useSystemData';
import { SystemSubHeader } from '../../components/viz/SystemHeaderBar';
import { formatUtcStamp } from '../../lib/dataIntegrity';

interface ElectionJurisdiction {
  id: string;
  name: string;
  iso3: string;
  region: string;
  eligibility: string;
  is_exception: boolean;
  forecast_enabled: boolean;
  coverage_status: string;
  blocking_reasons: string[];
  flag: string;
}

interface ElectionContestant {
  id: string;
  name: string;
  short_name: string;
  color: string;
  leader: string | null;
  incumbent: boolean;
  ideology: string;
  ballot_status: string;
  basis: string | null;
}

interface ElectionSource {
  source_id: string;
  label: string;
  url: string;
  authority: string;
  retrieved_at: string;
  license: string;
  license_url: string;
}

interface ElectionRecord {
  id: string;
  jurisdiction_id: string;
  name: string;
  election_date: string | null;
  date_confidence: string;
  system: string;
  seats_total: number | null;
  majority: number | null;
  threshold: number;
  status: string;
  last_updated: string;
  contestants: ElectionContestant[];
  potential_candidates: ElectionContestant[];
  sources: ElectionSource[];
}

interface ElectionPayload {
  slug: string;
  integrity: {
    status: string;
    syncedAt: string;
    policy: string;
    methodologyUrl: string;
  };
  catalogStatus: {
    schema_version: number;
    generated_at: string;
    eligibility_version: number;
    eligibility_year: number;
    eligibility_rule: string;
    eligibility_snapshot_sha256: string;
    eligible_jurisdictions: number;
    total_jurisdictions: number;
    forecast_ready: number;
    calendar_only: number;
    mechanics_blocked: number;
    sourced_calendars: number;
  };
  jurisdictions: ElectionJurisdiction[];
  elections: ElectionRecord[];
}

const METHODOLOGY_MASTER_URL = 'https://github.com/SDCofA/election/blob/master/README.md';

function formatSystemLabel(sys: string): string {
  switch (sys) {
    case 'presidential_runoff':
      return 'Presidential Runoff';
    case 'presidential_plurality':
      return 'Presidential Plurality';
    case 'electoral_college':
      return 'Electoral College';
    case 'mixed_member':
      return 'Mixed-Member PR';
    case 'fptp':
      return 'First-Past-the-Post';
    case 'institutional':
      return 'Indirect / Institutional';
    default:
      return 'System Unresolved';
  }
}

function eligibilityBucket(raw: string): string {
  if (raw.includes('liberal-democracy')) return 'V-Dem Liberal Democracy';
  if (raw.includes('electoral-democracy')) return 'V-Dem Electoral Democracy';
  if (raw.includes('configured-exception')) return 'Configured Exception';
  return 'Institutional / Calendar-Only';
}

function eligibilityBadgeClasses(raw: string): string {
  if (raw.includes('liberal-democracy')) {
    return 'border-[#5CA374]/40 bg-[#5CA374]/10 text-[#7CC494]';
  }
  if (raw.includes('electoral-democracy')) {
    return 'border-[#7A9BB8]/45 bg-[#7A9BB8]/12 text-[#A7C5DF]';
  }
  if (raw.includes('configured-exception')) {
    return 'border-[#D4943A]/45 bg-[#D4943A]/12 text-[#E6AE5C]';
  }
  return 'border-white/20 bg-white/[0.05] text-white/65';
}

function formatElectionDate(dateStr: string | null): string {
  if (!dateStr) return 'NO SCHEDULED DATE';
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    timeZone: 'UTC',
  });
}

export default function ElectionApp() {
  const { data, loading, error } = useSystemData<ElectionPayload>('election');
  const [regionFilter, setRegionFilter] = useState<string>('ALL');
  const [eligibilityFilter, setEligibilityFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [selectedElectionId, setSelectedElectionId] = useState<string | null>(null);

  const jurisdictionMap = useMemo(() => {
    const map = new Map<string, ElectionJurisdiction>();
    for (const j of data?.jurisdictions ?? []) {
      map.set(j.id, { ...j, region: j.region.trim() });
    }
    return map;
  }, [data]);

  const regions = useMemo(() => {
    const set = new Set<string>();
    for (const j of jurisdictionMap.values()) {
      set.add(j.region);
    }
    return ['ALL', ...Array.from(set).sort()];
  }, [jurisdictionMap]);

  const eligibilityBuckets = [
    'ALL',
    'V-Dem Liberal Democracy',
    'V-Dem Electoral Democracy',
    'Configured Exception',
    'Institutional / Calendar-Only',
  ];

  const enrichedElections = useMemo(() => {
    const list = (data?.elections ?? []).map((el) => ({
      election: el,
      jurisdiction: jurisdictionMap.get(el.jurisdiction_id) ?? null,
    }));

    return list.sort((a, b) => {
      const da = a.election.election_date;
      const db = b.election.election_date;
      if (!da && !db) return a.election.name.localeCompare(b.election.name);
      if (!da) return 1;
      if (!db) return -1;
      return da.localeCompare(db);
    });
  }, [data, jurisdictionMap]);

  const filteredElections = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedElections.filter(({ election, jurisdiction }) => {
      if (regionFilter !== 'ALL' && jurisdiction?.region !== regionFilter) return false;
      if (
        eligibilityFilter !== 'ALL' &&
        (!jurisdiction || eligibilityBucket(jurisdiction.eligibility) !== eligibilityFilter)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        election.name.toLowerCase().includes(q) ||
        (jurisdiction?.name.toLowerCase().includes(q) ?? false) ||
        (jurisdiction?.iso3.toLowerCase().includes(q) ?? false) ||
        election.system.toLowerCase().includes(q)
      );
    });
  }, [enrichedElections, regionFilter, eligibilityFilter, search]);

  const activeEntry = useMemo(() => {
    if (!selectedElectionId) return null;
    return enrichedElections.find((e) => e.election.id === selectedElectionId) ?? null;
  }, [enrichedElections, selectedElectionId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#090A0C] pt-16 text-[#F2F3F0]">
        <SystemSubHeader slug="election" />
        <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-10">
          <div className="border border-white/12 bg-[#0E1014] p-10 font-mono text-xs uppercase tracking-[0.16em] text-white/50">
            LOADING GLOBAL ELECTION CALENDAR &amp; STAGE DOSSIER...
          </div>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#090A0C] pt-16 text-[#F2F3F0]">
        <SystemSubHeader slug="election" />
        <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-10">
          <div className="border border-[#D44B4B]/45 bg-[#D44B4B]/10 p-8 font-mono text-xs text-[#EB7474]">
            ELECTION CATALOG LOAD FAILURE: {error ?? 'Empty payload'}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#090A0C] pt-16 text-[#F2F3F0]">
      <SystemSubHeader
        slug="election"
        rightSlot={
          <span className="text-white/45">
            CATALOG v{data.catalogStatus.schema_version} ·{' '}
            {formatUtcStamp(data.catalogStatus.generated_at)}
          </span>
        }
      />

      <main className="mx-auto max-w-[1440px] space-y-10 px-5 py-10 sm:px-8 lg:px-10">
        {/* === HEADER & EXPLICIT WIN PROBABILITIES WITHHELD NOTICE === */}
        <section className="space-y-6">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-3xl">
              <p className="font-mono text-[10.5px] tracking-[0.18em] text-[#7A9BB8] uppercase">
                SDC-04 // SOURCED GLOBAL ELECTION CALENDAR &amp; COUNTRY-STAGE DOSSIER
              </p>
              <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">
                {data.elections.length} Global Elections · {data.jurisdictions.length} Jurisdictions
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-white/70">
                Chronological electoral mechanics, constitutional date confidence, candidate
                staging, and primary authority links governed by V-Dem regime eligibility (
                <code className="font-mono text-white/90">{data.catalogStatus.eligibility_rule}</code>
                , {data.catalogStatus.eligibility_year} vintage).
              </p>
            </div>

            <a
              href={METHODOLOGY_MASTER_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex shrink-0 items-center gap-2 border border-white/25 bg-[#0E1014] px-4 py-2.5 font-mono text-[11px] text-white/85 uppercase hover:border-white/55 hover:text-white"
            >
              <span>Election Methodology (master)</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>

          {/* Policy Notice Banner */}
          <div className="reticle-frame border border-[#7A9BB8]/45 bg-[#7A9BB8]/[0.07] p-5">
            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
              <div className="flex items-start gap-3.5">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#A7C5DF]" />
                <div className="space-y-1">
                  <p className="font-mono text-[11px] font-semibold tracking-[0.16em] text-[#A7C5DF] uppercase">
                    PUBLICATION POLICY // WIN PROBABILITIES WITHHELD
                  </p>
                  <p className="max-w-3xl text-xs leading-relaxed text-white/80">
                    {data.integrity.policy} All {data.catalogStatus.calendar_only} tracked
                    jurisdictions currently operate in <strong className="text-white">calendar_only</strong>{' '}
                    mode ({data.catalogStatus.forecast_ready} forecast-ready) until source-vintage
                    polling and backtest gates are satisfied.
                  </p>
                </div>
              </div>
              <div className="shrink-0 border border-white/15 bg-[#090A0C] px-3 py-2 font-mono text-[10px] text-white/55">
                <p>ELIGIBLE (V-DEM): {data.catalogStatus.eligible_jurisdictions}/{data.catalogStatus.total_jurisdictions}</p>
                <p className="mt-0.5">
                  SHA256: {data.catalogStatus.eligibility_snapshot_sha256.slice(0, 14)}…
                </p>
              </div>
            </div>
          </div>

          {/* Catalog Status Summary Strip */}
          <div className="grid grid-cols-2 gap-px border border-white/12 bg-white/12 sm:grid-cols-4">
            <div className="bg-[#0E1014] p-4 font-mono">
              <p className="text-[9.5px] text-white/45 uppercase">SOURCED CALENDARS</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">
                {data.catalogStatus.sourced_calendars}
              </p>
            </div>
            <div className="bg-[#0E1014] p-4 font-mono">
              <p className="text-[9.5px] text-white/45 uppercase">V-DEM ELIGIBLE ({data.catalogStatus.eligibility_rule})</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-[#7CC494]">
                {data.catalogStatus.eligible_jurisdictions}
              </p>
            </div>
            <div className="bg-[#0E1014] p-4 font-mono">
              <p className="text-[9.5px] text-white/45 uppercase">CALENDAR ONLY</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-[#A7C5DF]">
                {data.catalogStatus.calendar_only}
              </p>
            </div>
            <div className="bg-[#0E1014] p-4 font-mono">
              <p className="text-[9.5px] text-white/45 uppercase">WIN PROBABILITIES</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-[#E6AE5C]">WITHHELD</p>
            </div>
          </div>
        </section>

        {/* === FILTER WORKBENCH (REGION + ELIGIBILITY + SEARCH) === */}
        <section className="space-y-4 border border-white/12 bg-[#0E1014] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-mono text-[10.5px] tracking-[0.16em] text-white/55 uppercase">
              <Filter className="h-3.5 w-3.5 text-[#7A9BB8]" />
              <span>FILTER BY REGION &amp; V-DEM ELIGIBILITY ({data.catalogStatus.eligibility_rule})</span>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-white/40" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search country, ISO3, system..."
                aria-label="Search elections"
                className="w-64 border border-white/15 bg-[#090A0C] py-1.5 pr-3 pl-8 font-mono text-xs text-white placeholder:text-white/35 focus:border-white/45 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 border-t border-white/10 pt-4 lg:grid-cols-2">
            <div>
              <p className="mb-2 font-mono text-[9.5px] text-white/40 uppercase">REGION</p>
              <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
                {regions.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRegionFilter(r)}
                    className={`border px-2.5 py-1 uppercase transition-colors ${
                      regionFilter === r
                        ? 'border-white/60 bg-white/12 text-white'
                        : 'border-white/12 bg-[#090A0C] text-white/55 hover:text-white'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-2 font-mono text-[9.5px] text-white/40 uppercase">
                ELIGIBILITY (v2x_regime)
              </p>
              <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
                {eligibilityBuckets.map((eb) => (
                  <button
                    key={eb}
                    type="button"
                    onClick={() => setEligibilityFilter(eb)}
                    className={`border px-2.5 py-1 uppercase transition-colors ${
                      eligibilityFilter === eb
                        ? 'border-[#7A9BB8] bg-[#7A9BB8]/20 text-white'
                        : 'border-white/12 bg-[#090A0C] text-white/55 hover:text-white'
                    }`}
                  >
                    {eb}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* === CHRONOLOGICAL TIMELINE CARDS === */}
        <section aria-labelledby="election-timeline-heading">
          <div className="mb-4 flex items-center justify-between font-mono text-[10.5px] text-white/45 uppercase">
            <h2 id="election-timeline-heading">
              CHRONOLOGICAL ELECTION SCHEDULE ({filteredElections.length} OF{' '}
              {enrichedElections.length})
            </h2>
            <span>CLICK ANY DOSSIER CARD TO INSPECT MECHANICS &amp; SOURCES</span>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredElections.map(({ election, jurisdiction }) => {
              const year = election.election_date ? election.election_date.slice(0, 4) : 'NONE';
              return (
                <article
                  key={election.id}
                  onClick={() => setSelectedElectionId(election.id)}
                  className="group flex cursor-pointer flex-col justify-between border border-white/12 bg-[#0E1014] p-5 transition-colors hover:border-white/35 hover:bg-[#12151B]"
                >
                  <div>
                    {/* Top Row: Country + Date */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2 font-mono text-[10.5px]">
                        <span className="border border-white/15 bg-[#090A0C] px-1.5 py-0.5 text-white/80">
                          {jurisdiction?.iso3 ?? election.jurisdiction_id.toUpperCase()}
                        </span>
                        <span className="text-white/50 uppercase">
                          {jurisdiction?.region ?? 'Global'}
                        </span>
                      </div>
                      <span className="font-mono text-xs font-semibold tabular-nums text-[#A7C5DF]">
                        {year}
                      </span>
                    </div>

                    <h3 className="mt-3 text-lg font-semibold tracking-[-0.02em] text-[#F2F3F0]">
                      {jurisdiction?.name ?? election.jurisdiction_id.toUpperCase()} —{' '}
                      {election.name}
                    </h3>

                    {/* Date & Confidence */}
                    <div className="mt-3 flex items-center gap-2 font-mono text-xs text-white/85">
                      <Calendar className="h-3.5 w-3.5 shrink-0 text-[#7A9BB8]" />
                      <span>{formatElectionDate(election.election_date)}</span>
                    </div>
                    <p className="mt-1 line-clamp-2 font-mono text-[10px] text-white/45">
                      CONFIDENCE: {election.date_confidence}
                    </p>

                    {/* Mechanics Grid */}
                    <div className="mt-4 grid grid-cols-3 gap-px border border-white/10 bg-white/10 font-mono text-[10px]">
                      <div className="bg-[#090A0C] p-2.5">
                        <span className="block text-white/40">SYSTEM</span>
                        <span className="mt-0.5 block truncate text-white/85">
                          {formatSystemLabel(election.system)}
                        </span>
                      </div>
                      <div className="bg-[#090A0C] p-2.5">
                        <span className="block text-white/40">SEATS / MAJ</span>
                        <span className="mt-0.5 block tabular-nums text-white/85">
                          {election.seats_total !== null
                            ? `${election.seats_total} / ${election.majority ?? '—'}`
                            : 'N/A'}
                        </span>
                      </div>
                      <div className="bg-[#090A0C] p-2.5">
                        <span className="block text-white/40">THRESHOLD</span>
                        <span className="mt-0.5 block tabular-nums text-white/85">
                          {election.threshold > 0
                            ? `${(election.threshold * 100).toFixed(1)}%`
                            : 'NONE'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Card Footer */}
                  <div className="mt-4 space-y-3 border-t border-white/10 pt-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[9.5px] uppercase">
                      {jurisdiction && (
                        <span
                          className={`border px-1.5 py-0.5 ${eligibilityBadgeClasses(
                            jurisdiction.eligibility,
                          )}`}
                        >
                          {eligibilityBucket(jurisdiction.eligibility)}
                        </span>
                      )}
                      <span className="border border-[#D4943A]/35 bg-[#D4943A]/10 px-1.5 py-0.5 text-[#E6AE5C]">
                        PROB: WITHHELD
                      </span>
                    </div>

                    <div className="flex items-center justify-between font-mono text-[10px] text-white/50 uppercase">
                      <span>
                        {election.contestants.length} CONTESTANTS · {election.sources.length}{' '}
                        SOURCES
                      </span>
                      <span className="inline-flex items-center gap-1 text-white/75 group-hover:text-white">
                        <span>DOSSIER</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {filteredElections.length === 0 && (
            <div className="border border-white/12 bg-[#0E1014] p-10 text-center font-mono text-xs text-white/45 uppercase">
              NO ELECTIONS MATCH CURRENT REGION OR ELIGIBILITY FILTERS
            </div>
          )}
        </section>
      </main>

      {/* === COUNTRY DETAIL INSPECTOR DRAWER === */}
      {activeEntry && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/70"
          onClick={() => setSelectedElectionId(null)}
        >
          <aside
            className="tactical-scroll h-full w-full max-w-xl overflow-y-auto border-l border-white/15 bg-[#090A0C] p-6 sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-white/12 pb-5">
              <div>
                <div className="flex items-center gap-2 font-mono text-[10px] text-[#A7C5DF] uppercase">
                  <Landmark className="h-3.5 w-3.5" />
                  <span>
                    COUNTRY-STAGE DOSSIER // {activeEntry.jurisdiction?.iso3 ?? activeEntry.election.jurisdiction_id.toUpperCase()}
                  </span>
                </div>
                <h3 className="mt-1.5 text-2xl font-semibold tracking-[-0.02em]">
                  {activeEntry.jurisdiction?.name} — {activeEntry.election.name}
                </h3>
                <p className="mt-1 font-mono text-[11px] text-white/50">
                  {formatElectionDate(activeEntry.election.election_date)} ·{' '}
                  {activeEntry.election.date_confidence}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedElectionId(null)}
                aria-label="Close country dossier drawer"
                className="border border-white/15 p-2 text-white/60 hover:border-white/40 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Withheld Notice & Blocking Reasons */}
            <div className="mt-5 border border-[#D4943A]/40 bg-[#D4943A]/[0.07] p-4">
              <p className="font-mono text-[10.5px] font-semibold tracking-[0.14em] text-[#E6AE5C] uppercase">
                WIN PROBABILITIES WITHHELD // {activeEntry.election.status}
              </p>
              {activeEntry.jurisdiction && activeEntry.jurisdiction.blocking_reasons.length > 0 && (
                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs leading-relaxed text-white/75">
                  {activeEntry.jurisdiction.blocking_reasons.map((reason, idx) => (
                    <li key={idx}>{reason}</li>
                  ))}
                </ul>
              )}
            </div>

            {/* Mechanics Specification */}
            <div className="mt-6">
              <p className="font-mono text-[10px] tracking-[0.16em] text-white/45 uppercase">
                ELECTORAL MECHANICS &amp; ELIGIBILITY
              </p>
              <dl className="mt-3 grid grid-cols-2 gap-px border border-white/12 bg-white/12 font-mono text-xs">
                <div className="bg-[#0E1014] p-3">
                  <dt className="text-[9.5px] text-white/45 uppercase">ELECTORAL SYSTEM</dt>
                  <dd className="mt-1 text-white/90">
                    {formatSystemLabel(activeEntry.election.system)}
                  </dd>
                </div>
                <div className="bg-[#0E1014] p-3">
                  <dt className="text-[9.5px] text-white/45 uppercase">V-DEM CLASSIFICATION</dt>
                  <dd className="mt-1 break-words text-white/90">
                    {activeEntry.jurisdiction?.eligibility ?? '—'}
                  </dd>
                </div>
                <div className="bg-[#0E1014] p-3">
                  <dt className="text-[9.5px] text-white/45 uppercase">SEATS / MAJORITY</dt>
                  <dd className="mt-1 tabular-nums text-white/90">
                    {activeEntry.election.seats_total !== null
                      ? `${activeEntry.election.seats_total} seats (${activeEntry.election.majority ?? '—'} majority)`
                      : 'Not seat-allocated'}
                  </dd>
                </div>
                <div className="bg-[#0E1014] p-3">
                  <dt className="text-[9.5px] text-white/45 uppercase">THRESHOLD / UPDATED</dt>
                  <dd className="mt-1 tabular-nums text-white/90">
                    {activeEntry.election.threshold > 0
                      ? `${(activeEntry.election.threshold * 100).toFixed(1)}%`
                      : '0%'}{' '}
                    · {activeEntry.election.last_updated.slice(0, 10)}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Contestants / Potential Candidates */}
            <div className="mt-6">
              <p className="font-mono text-[10px] tracking-[0.16em] text-white/45 uppercase">
                STAGED FIELD &amp; POTENTIAL CONTENDERS (NO PROBABILITIES)
              </p>
              {activeEntry.election.potential_candidates.length > 0 ? (
                <div className="mt-3 divide-y divide-white/10 border border-white/12 bg-[#0E1014]">
                  {activeEntry.election.potential_candidates.map((cand) => (
                    <div key={cand.id} className="p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="inline-block h-2.5 w-2.5 shrink-0"
                            style={{ backgroundColor: cand.color }}
                          />
                          <span className="text-sm font-medium text-[#F2F3F0]">{cand.name}</span>
                          <span className="font-mono text-[10px] text-white/45">
                            ({cand.short_name})
                          </span>
                        </div>
                        <span className="border border-white/15 bg-[#090A0C] px-2 py-0.5 font-mono text-[9.5px] text-white/70 uppercase">
                          {cand.ballot_status}
                        </span>
                      </div>
                      <p className="mt-1.5 font-mono text-[10px] text-white/45 uppercase">
                        {cand.ideology} {cand.incumbent ? '· INCUMBENT PATH' : ''}
                      </p>
                      {cand.basis && (
                        <p className="mt-2 text-xs leading-relaxed text-white/70">{cand.basis}</p>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="mt-3 border border-white/10 bg-[#0E1014] p-4 font-mono text-xs text-white/45">
                  NO COMPETITIVE NATIONAL BALLOT FIELD REGISTERED FOR THIS JURISDICTION.
                </div>
              )}
            </div>

            {/* Official & Sourced Citations */}
            <div className="mt-6">
              <p className="font-mono text-[10px] tracking-[0.16em] text-white/45 uppercase">
                PRIMARY AUTHORITY &amp; RESEARCH SOURCES ({activeEntry.election.sources.length})
              </p>
              <div className="mt-3 divide-y divide-white/10 border border-white/12 bg-[#0E1014]">
                {activeEntry.election.sources.map((src) => (
                  <a
                    key={src.source_id}
                    href={src.url}
                    target="_blank"
                    rel="noreferrer"
                    className="group flex items-start justify-between gap-3 p-3.5 transition-colors hover:bg-white/[0.04]"
                  >
                    <div>
                      <p className="text-xs font-medium text-white/85 group-hover:text-white">
                        {src.label}
                      </p>
                      <p className="mt-1 font-mono text-[10px] text-white/45 uppercase">
                        {src.authority} · {src.license} · RETRIEVED {src.retrieved_at.slice(0, 10)}
                      </p>
                    </div>
                    <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white/40 group-hover:text-white" />
                  </a>
                ))}
              </div>
            </div>

            <div className="mt-6 border-t border-white/10 pt-4 font-mono text-[10px] text-white/45">
              <a
                href={METHODOLOGY_MASTER_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-[#A7C5DF] hover:text-white uppercase"
              >
                <span>Inspect Full Election Methodology (master branch)</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
