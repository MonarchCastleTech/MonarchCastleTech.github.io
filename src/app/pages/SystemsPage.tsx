import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, Layers } from 'lucide-react';
import {
  DOMAIN_LABELS,
  SYSTEMS,
  type DomainCluster,
  type SystemOwner,
} from '../data/systems';

export function SystemsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialDomain = (searchParams.get('domain') as DomainCluster | null) ?? 'ALL';
  const [domainFilter, setDomainFilter] = useState<'ALL' | DomainCluster>(
    initialDomain in DOMAIN_LABELS ? initialDomain : 'ALL',
  );
  const [ownerFilter, setOwnerFilter] = useState<'ALL' | SystemOwner>('ALL');
  const [query, setQuery] = useState('');

  const handleDomain = (next: 'ALL' | DomainCluster) => {
    setDomainFilter(next);
    if (next === 'ALL') {
      searchParams.delete('domain');
    } else {
      searchParams.set('domain', next);
    }
    setSearchParams(searchParams, { replace: true });
  };

  const filteredSystems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SYSTEMS.filter((sys) => {
      if (domainFilter !== 'ALL' && sys.domain !== domainFilter) return false;
      if (ownerFilter !== 'ALL' && sys.owner !== ownerFilter) return false;
      if (q) {
        return (
          sys.name.toLowerCase().includes(q) ||
          sys.summary.toLowerCase().includes(q) ||
          sys.code.toLowerCase().includes(q) ||
          sys.archetype.toLowerCase().includes(q) ||
          sys.familyLabel.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [domainFilter, ownerFilter, query]);

  return (
    <main className="min-h-screen bg-[#090A0C] pt-28 pb-24 text-[#F2F3F0]">
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-10">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div>
            <p className="font-mono text-[11px] tracking-[0.18em] text-[#5CA374] uppercase">
              Operational Portfolio
            </p>
            <h1 className="mt-2 text-4xl font-semibold tracking-[-0.035em] sm:text-5xl">
              All 25 Systems.
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/60 sm:text-base">
              15 Monarch Castle Technologies systems and 10 endorsed SDCofA instruments. Each runs
              as a distinct application under{' '}
              <code className="font-mono text-white/85">/systems/&lt;slug&gt;</code>.
            </p>
          </div>

          <div className="flex items-center gap-1 border border-white/14 bg-[#0E1014] p-1 font-mono text-[10.5px] uppercase">
            {(
              [
                { id: 'ALL', label: 'All [25]' },
                { id: 'MonarchCastleTech', label: 'MCT [15]' },
                { id: 'SDCofA', label: 'SDCofA [10]' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setOwnerFilter(opt.id)}
                className={`px-3 py-1.5 transition-colors ${
                  ownerFilter === opt.id
                    ? 'bg-[#F2F3F0] font-semibold text-[#090A0C]'
                    : 'text-white/55 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Filters */}
        <div className="mt-10 flex flex-col justify-between gap-4 border-y border-white/12 py-3 lg:flex-row lg:items-center">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleDomain('ALL')}
              className={`border px-3 py-1.5 font-mono text-[11px] tracking-[0.1em] uppercase transition-colors ${
                domainFilter === 'ALL'
                  ? 'border-[#F2F3F0] bg-[#F2F3F0] font-semibold text-[#090A0C]'
                  : 'border-white/12 text-white/60 hover:border-white/30 hover:text-white'
              }`}
            >
              All Domains [25]
            </button>
            {(Object.keys(DOMAIN_LABELS) as DomainCluster[]).map((key) => {
              const count = SYSTEMS.filter((s) => s.domain === key).length;
              const info = DOMAIN_LABELS[key];
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleDomain(key)}
                  className={`border px-3 py-1.5 font-mono text-[11px] tracking-[0.1em] uppercase transition-colors ${
                    domainFilter === key
                      ? 'border-[#F2F3F0] bg-[#F2F3F0] font-semibold text-[#090A0C]'
                      : 'border-white/12 text-white/60 hover:border-white/30 hover:text-white'
                  }`}
                >
                  {info.index} {info.short} [{count}]
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 border border-white/14 bg-[#0E1014] px-3 py-1.5 lg:w-72">
            <Layers className="h-3.5 w-3.5 text-white/40" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter systems..."
              className="w-full bg-transparent font-mono text-xs text-[#F2F3F0] placeholder:text-white/35 focus:outline-none"
            />
          </div>
        </div>

        {/* 25-System Architectural Grid */}
        <div className="mt-8 grid grid-cols-1 gap-px border border-white/12 bg-white/12 md:grid-cols-2 xl:grid-cols-3">
          {filteredSystems.map((sys) => (
            <article
              key={sys.slug}
              className="group flex flex-col justify-between bg-[#090A0C] p-6 transition-colors hover:bg-[#101318]"
            >
              <div>
                <div className="flex items-center justify-between gap-2 font-mono text-[10px] tracking-[0.14em] uppercase">
                  <div className="flex items-center gap-2">
                    <span
                      className="inline-block h-1.5 w-1.5"
                      style={{ backgroundColor: sys.status === 'LIVE' ? '#5CA374' : '#D4943A' }}
                    />
                    <span className="text-white/50">{sys.code}</span>
                    <span className="text-white/25">·</span>
                    <span className="text-white/55">{sys.owner}</span>
                  </div>
                  <span
                    className={`border px-1.5 py-0.5 text-[9.5px] ${
                      sys.status === 'LIVE'
                        ? 'border-white/14 text-white/65'
                        : 'border-[#D4943A]/45 bg-[#D4943A]/10 text-[#E6AE5C]'
                    }`}
                  >
                    {sys.cadence}
                  </span>
                </div>

                <div className="mt-5 flex items-start justify-between gap-4">
                  <div>
                    <p className="font-mono text-[10px] tracking-[0.14em] text-white/40 uppercase">
                      {sys.familyLabel}
                    </p>
                    <h2 className="mt-1 text-xl font-semibold tracking-[-0.02em] text-[#F2F3F0]">
                      <Link to={`/systems/${sys.slug}`}>{sys.name}</Link>
                    </h2>
                  </div>

                  {sys.logoPath && (
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center border border-white/10 bg-[#12151C] p-1.5">
                      <img src={sys.logoPath} alt="" loading="lazy" className="h-full w-full object-contain" />
                    </div>
                  )}
                </div>

                <p className="mt-3 text-sm leading-relaxed text-white/62">{sys.summary}</p>

                {sys.integrityNote && (
                  <p className="mt-3 border-l border-[#D4943A]/60 pl-2.5 font-mono text-[10.5px] text-[#E6AE5C]/90">
                    {sys.integrityNote}
                  </p>
                )}
              </div>

              <div className="mt-6 flex items-center justify-between border-t border-white/10 pt-4 font-mono text-[10.5px]">
                <span
                  className="border border-white/12 px-2 py-0.5 tracking-[0.1em] text-white/55 uppercase"
                  style={{ borderLeftColor: sys.accentHex, borderLeftWidth: '2px' }}
                >
                  {sys.archetype}
                </span>

                <div className="flex items-center gap-3">
                  <a
                    href={sys.methodologyUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-white/40 uppercase hover:text-white/80"
                  >
                    Methods
                  </a>
                  <Link
                    to={`/systems/${sys.slug}`}
                    className="inline-flex items-center gap-1 text-[#F2F3F0] uppercase hover:text-[#7CC494]"
                  >
                    <span>Launch</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </main>
  );
}
