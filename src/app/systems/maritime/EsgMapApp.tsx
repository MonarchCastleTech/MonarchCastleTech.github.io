import { useMemo, useState } from 'react';
import {
  Globe,
  Info,
  Leaf,
  RotateCcw,
  Scale,
  Search,
  Shield,
  Sliders,
} from 'lucide-react';
import { useSystemData } from '../../hooks/useSystemData';
import { SystemSubHeader } from '../../components/viz/SystemHeaderBar';
import { Sparkline } from '../../components/viz/TelemetryCharts';
import { CountryCrossLinkBar } from '../../components/viz/CountryCrossLinkBar';
import { formatUtcStamp } from '../../lib/dataIntegrity';

interface EsgCountryRecord {
  name: string;
  match: string;
  iso3: string;
  region: string;
  tier: 'rich' | 'base';
  capital: string | null;
  renewable: number;
  carbon: number;
  co2pc: number;
  energy: number;
  mix: {
    hydro: number;
    wind: number;
    solar: number;
    nuclear: number;
    fossil: number;
    other: number;
  };
  pm25: number;
  forest: number;
  climate: number;
  ev: number | null;
  paris: string | null;
  parisYear: number | null;
  ndc: string | null;
  netZero: number | null;
  ifrsS1: string | null;
  ifrsS2: string | null;
  esg: string | null;
  years: {
    renewable: number;
    carbon: number;
    co2pc: number;
    energy: number;
    forest: number;
    pm25: number;
  };
  history: {
    years: number[];
    renewable: number[];
    carbon: number[];
    interpolated: {
      renewable: boolean[];
      carbon: boolean[];
    };
  };
  gapFilled: boolean;
  lastRealYear: {
    renewable: number;
    carbon: number;
  };
  score: number;
  subscores: {
    renew: number;
    carbon: number;
    co2: number;
    disclosure: number | null;
    climate: number;
  };
  subscoresUsed: string[];
}

interface EsgMapPayload {
  slug: string;
  integrity: { status: string; syncedAt: string };
  index: {
    dataset: string;
    version: string;
    generatedAt: string;
    license: string;
    base: string;
  };
  countries: Array<{
    meta: { version: string; generatedAt: string; license: string };
    country: EsgCountryRecord;
  }>;
}

interface ScoredCountry {
  country: EsgCountryRecord;
  envScore: number;
  socScore: number;
  govScore: number | null;
  liveComposite: number;
  deltaFromPublished: number;
  rank: number;
}

type SortBy = 'liveComposite' | 'published' | 'renewable' | 'carbon' | 'co2pc';

interface PillarWeights {
  env: number;
  soc: number;
  gov: number;
}

const DEFAULT_WEIGHTS: PillarWeights = { env: 45, soc: 30, gov: 25 };

const PRESETS: Array<{ label: string; weights: PillarWeights }> = [
  { label: 'Editorial 45/30/25', weights: { env: 45, soc: 30, gov: 25 } },
  { label: 'Carbon-First 70/15/15', weights: { env: 70, soc: 15, gov: 15 } },
  { label: 'Governance 25/25/50', weights: { env: 25, soc: 25, gov: 50 } },
  { label: 'Climate Resilience 25/55/20', weights: { env: 25, soc: 55, gov: 20 } },
];

function rebalanceWeights(
  current: PillarWeights,
  changed: keyof PillarWeights,
  nextVal: number,
): PillarWeights {
  const clamped = Math.max(0, Math.min(100, Math.round(nextVal)));
  const remaining = 100 - clamped;
  const others = (['env', 'soc', 'gov'] as const).filter((k) => k !== changed);
  const [a, b] = others;
  const sumOthers = current[a] + current[b];

  let nextA: number;
  let nextB: number;
  if (sumOthers === 0) {
    nextA = Math.floor(remaining / 2);
    nextB = remaining - nextA;
  } else {
    nextA = Math.round((current[a] / sumOthers) * remaining);
    nextB = remaining - nextA;
  }

  return {
    ...current,
    [changed]: clamped,
    [a]: nextA,
    [b]: nextB,
  };
}

function scoreColor(val: number): string {
  if (val >= 72) return '#5CA374';
  if (val >= 50) return '#4E8CA8';
  if (val >= 35) return '#D4943A';
  return '#D44B4B';
}

export default function EsgMapApp() {
  const { data, loading, error } = useSystemData<EsgMapPayload>('esgmap');
  const [weights, setWeights] = useState<PillarWeights>(DEFAULT_WEIGHTS);
  const [search, setSearch] = useState('');
  const [regionFilter, setRegionFilter] = useState<string>('ALL');
  const [tierFilter, setTierFilter] = useState<'ALL' | 'rich' | 'base'>('ALL');
  const [sortBy, setSortBy] = useState<SortBy>('liveComposite');
  const [selectedIso3, setSelectedIso3] = useState<string>('DNK');
  const [historyMetric, setHistoryMetric] = useState<'renewable' | 'carbon'>('renewable');

  const regions = useMemo(() => {
    if (!data) return ['ALL'];
    const set = new Set<string>();
    data.countries.forEach((item) => set.add(item.country.region));
    return ['ALL', ...Array.from(set).sort()];
  }, [data]);

  const rankedCountries = useMemo<ScoredCountry[]>(() => {
    if (!data) return [];
    const computed = data.countries.map(({ country }) => {
      const envScore = (country.subscores.renew + country.subscores.carbon + country.subscores.co2) / 3;
      const airQualityScore = Math.max(0, Math.min(100, 100 - (country.pm25 / 80) * 100));
      const socScore = (country.subscores.climate + airQualityScore) / 2;
      const govScore = country.subscores.disclosure;

      let liveComposite: number;
      if (govScore !== null) {
        liveComposite =
          (envScore * weights.env + socScore * weights.soc + govScore * weights.gov) / 100;
      } else {
        const esDenom = weights.env + weights.soc;
        liveComposite =
          esDenom > 0
            ? (envScore * weights.env + socScore * weights.soc) / esDenom
            : (envScore + socScore) / 2;
      }

      return {
        country,
        envScore,
        socScore,
        govScore,
        liveComposite,
        deltaFromPublished: liveComposite - country.score,
        rank: 0,
      };
    });

    computed.sort((a, b) => b.liveComposite - a.liveComposite);
    computed.forEach((row, idx) => {
      row.rank = idx + 1;
    });
    return computed;
  }, [data, weights]);

  const filteredCountries = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = rankedCountries.filter((row) => {
      if (regionFilter !== 'ALL' && row.country.region !== regionFilter) return false;
      if (tierFilter !== 'ALL' && row.country.tier !== tierFilter) return false;
      if (!q) return true;
      return (
        row.country.name.toLowerCase().includes(q) ||
        row.country.iso3.toLowerCase().includes(q) ||
        (row.country.capital?.toLowerCase().includes(q) ?? false) ||
        (row.country.esg?.toLowerCase().includes(q) ?? false)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'liveComposite') return b.liveComposite - a.liveComposite;
      if (sortBy === 'published') return b.country.score - a.country.score;
      if (sortBy === 'renewable') return b.country.renewable - a.country.renewable;
      if (sortBy === 'carbon') return a.country.carbon - b.country.carbon; // lower intensity first
      return a.country.co2pc - b.country.co2pc; // lower per capita first
    });
  }, [rankedCountries, search, regionFilter, tierFilter, sortBy]);

  const selectedRecord = useMemo(() => {
    return (
      rankedCountries.find((r) => r.country.iso3 === selectedIso3) ??
      filteredCountries[0] ??
      rankedCountries[0] ??
      null
    );
  }, [rankedCountries, filteredCountries, selectedIso3]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#090A0C] pt-16 text-[#F2F3F0]">
        <SystemSubHeader slug="esgmap" />
        <div className="mx-auto max-w-[1440px] px-5 py-16 sm:px-8 lg:px-10">
          <div className="border border-white/12 bg-[#0E1014] p-10 font-mono text-xs tracking-[0.14em] text-white/50 uppercase">
            LOADING 94-COUNTRY EDITORIAL ESG SCORECARD DATASET...
          </div>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#090A0C] pt-16 text-[#F2F3F0]">
        <SystemSubHeader slug="esgmap" />
        <div className="mx-auto max-w-[1440px] px-5 py-16 sm:px-8 lg:px-10">
          <div className="border border-[#D44B4B]/45 bg-[#D44B4B]/10 p-8 font-mono text-xs text-[#F08080]">
            DATASET LOAD FAILURE: {error ?? 'Empty payload'}
          </div>
        </div>
      </div>
    );
  }

  const richCount = rankedCountries.filter((r) => r.country.tier === 'rich').length;
  const baseCount = rankedCountries.length - richCount;
  const topCountry = rankedCountries[0];

  return (
    <div className="min-h-screen bg-[#090A0C] pt-16 pb-20 text-[#F2F3F0]">
      <SystemSubHeader
        slug="esgmap"
        rightSlot={
          <span className="text-white/50">
            VER {data.index.version} · {rankedCountries.length} COUNTRIES · {data.index.license}
          </span>
        }
      />

      <main className="mx-auto max-w-[1440px] space-y-6 px-5 pt-6 sm:px-8 lg:px-10">
        {/* LIVE PILLAR WEIGHT SLIDERS & EDITORIAL COMPOSITE DISCLOSURE */}
        <section className="border border-white/12 bg-[#0E1014]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#0B0D10] px-5 py-3">
            <div className="flex flex-wrap items-center gap-2.5 font-mono text-[11px]">
              <span className="inline-flex items-center gap-1.5 text-[#7CC494] uppercase">
                <Sliders className="h-3.5 w-3.5" />
                LIVE PILLAR WEIGHT ENGINE
              </span>
              <span className="border border-[#D4943A]/50 bg-[#D4943A]/12 px-2 py-0.5 text-[10px] text-[#F0B462] uppercase">
                OPENLY WEIGHTED EDITORIAL COMPOSITE — NOT AN OFFICIAL RATING
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
              {PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => setWeights(p.weights)}
                  className="border border-white/12 bg-[#090A0C] px-2.5 py-1 text-white/65 uppercase hover:border-[#5CA374]/60 hover:text-white"
                >
                  {p.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setWeights(DEFAULT_WEIGHTS)}
                className="inline-flex items-center gap-1 border border-white/12 bg-[#090A0C] px-2 py-1 text-white/55 uppercase hover:text-white"
              >
                <RotateCcw className="h-3 w-3" /> Reset
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 p-5 lg:grid-cols-12">
            {/* 3 Interactive Pillar Sliders */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:col-span-8">
              {/* Environmental */}
              <div className="border border-white/10 bg-[#090A0C] p-4">
                <div className="flex items-center justify-between font-mono text-xs">
                  <span className="inline-flex items-center gap-1.5 text-[#7CC494] uppercase">
                    <Leaf className="h-3.5 w-3.5" /> Environmental (E)
                  </span>
                  <span className="text-base font-semibold tabular-nums text-white">{weights.env}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={weights.env}
                  aria-label="Environmental pillar weight"
                  onChange={(e) => setWeights((w) => rebalanceWeights(w, 'env', Number(e.target.value)))}
                  className="mt-3 w-full cursor-pointer accent-[#5CA374]"
                />
                <p className="mt-2 font-mono text-[10px] leading-relaxed text-white/45">
                  Mean of renewable share, grid carbon intensity, and CO₂/capita subscores.
                </p>
              </div>

              {/* Social & Climate Exposure */}
              <div className="border border-white/10 bg-[#090A0C] p-4">
                <div className="flex items-center justify-between font-mono text-xs">
                  <span className="inline-flex items-center gap-1.5 text-[#7FC0DD] uppercase">
                    <Shield className="h-3.5 w-3.5" /> Social &amp; Exposure (S)
                  </span>
                  <span className="text-base font-semibold tabular-nums text-white">{weights.soc}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={weights.soc}
                  aria-label="Social and climate exposure pillar weight"
                  onChange={(e) => setWeights((w) => rebalanceWeights(w, 'soc', Number(e.target.value)))}
                  className="mt-3 w-full cursor-pointer accent-[#4E8CA8]"
                />
                <p className="mt-2 font-mono text-[10px] leading-relaxed text-white/45">
                  Climate resilience subscore combined with PM2.5 clean-air exposure index.
                </p>
              </div>

              {/* Governance & Disclosure */}
              <div className="border border-white/10 bg-[#090A0C] p-4">
                <div className="flex items-center justify-between font-mono text-xs">
                  <span className="inline-flex items-center gap-1.5 text-[#F0B462] uppercase">
                    <Scale className="h-3.5 w-3.5" /> Governance (G)
                  </span>
                  <span className="text-base font-semibold tabular-nums text-white">{weights.gov}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={weights.gov}
                  aria-label="Governance and disclosure pillar weight"
                  onChange={(e) => setWeights((w) => rebalanceWeights(w, 'gov', Number(e.target.value)))}
                  className="mt-3 w-full cursor-pointer accent-[#D4943A]"
                />
                <p className="mt-2 font-mono text-[10px] leading-relaxed text-white/45">
                  Policy &amp; IFRS S1/S2 disclosure subscore ({richCount} rich-tier; {baseCount} base-tier re-weighted over E+S).
                </p>
              </div>
            </div>

            {/* Live Ranking Summary */}
            <div className="flex flex-col justify-between border border-white/10 bg-[#090A0C] p-4 font-mono lg:col-span-4">
              <div className="flex items-center justify-between text-[10px] text-white/45 uppercase">
                <span>WEIGHT SUM CHECK</span>
                <span className="text-[#7CC494] tabular-nums">
                  {weights.env + weights.soc + weights.gov}% EXACT
                </span>
              </div>

              <div className="my-3 grid grid-cols-2 gap-3 tabular-nums">
                <div>
                  <div className="text-[9.5px] text-white/40 uppercase">#1 UNDER CURRENT WEIGHTS</div>
                  <div className="mt-0.5 text-sm font-semibold text-white">
                    {topCountry?.country.name ?? '—'}
                  </div>
                  <div className="text-xs text-[#7CC494]">
                    {topCountry ? topCountry.liveComposite.toFixed(1) : '—'} / 100
                  </div>
                </div>
                <div>
                  <div className="text-[9.5px] text-white/40 uppercase">COVERAGE TIERS</div>
                  <div className="mt-0.5 text-sm font-semibold text-white">
                    {richCount} Rich · {baseCount} Base
                  </div>
                  <div className="text-[10px] text-white/45">Snapshot {data.index.generatedAt}</div>
                </div>
              </div>

              <div className="border-t border-white/10 pt-2.5 text-[10px] leading-relaxed text-white/50">
                <Info className="mr-1 inline h-3 w-3 text-[#D4943A]" />
                Scores reflect your chosen editorial weights over source-linked indicators. Missing governance fields are never defaulted to zero.
              </div>
            </div>
          </div>
        </section>

        {/* MAIN EXPLORER: 7-COL SEARCHABLE COUNTRY TABLE + 5-COL BREAKDOWN DRAWER */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left: Country Table */}
          <div className="flex flex-col border border-white/12 bg-[#0E1014] lg:col-span-7">
            {/* Search & Filters */}
            <div className="space-y-3 border-b border-white/10 p-4">
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-white/40" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search country, ISO3, capital, or ESG framework..."
                    className="w-full border border-white/12 bg-[#090A0C] py-2 pr-3 pl-9 font-mono text-xs text-white placeholder:text-white/35 focus:border-[#5CA374] focus:outline-none"
                  />
                </div>

                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortBy)}
                  aria-label="Sort countries by"
                  className="border border-white/12 bg-[#090A0C] px-3 py-2 font-mono text-xs text-white/85 focus:border-[#5CA374] focus:outline-none"
                >
                  <option value="liveComposite">Sort: Live Editorial Score</option>
                  <option value="published">Sort: Published ESGMap Score</option>
                  <option value="renewable">Sort: Renewable Share %</option>
                  <option value="carbon">Sort: Lowest Grid Carbon</option>
                  <option value="co2pc">Sort: Lowest CO₂ / Capita</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
                <div className="flex flex-wrap gap-1">
                  {regions.map((reg) => (
                    <button
                      key={reg}
                      type="button"
                      onClick={() => setRegionFilter(reg)}
                      className={`border px-2 py-1 uppercase transition-colors ${
                        regionFilter === reg
                          ? 'border-[#5CA374] bg-[#5CA374]/20 text-white'
                          : 'border-white/10 bg-[#090A0C] text-white/55 hover:text-white'
                      }`}
                    >
                      {reg}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1">
                  {(['ALL', 'rich', 'base'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTierFilter(t)}
                      className={`border px-2 py-1 uppercase ${
                        tierFilter === t
                          ? 'border-[#4E8CA8] bg-[#4E8CA8]/20 text-white'
                          : 'border-white/10 bg-[#090A0C] text-white/50 hover:text-white'
                      }`}
                    >
                      {t === 'ALL' ? 'ALL TIERS' : `${t} TIER`}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Table */}
            <div className="max-h-[760px] overflow-y-auto">
              <table className="w-full border-collapse font-mono text-xs">
                <thead className="sticky top-0 z-10 bg-[#0B0D10]">
                  <tr className="border-b border-white/12 text-left text-[10px] tracking-[0.08em] text-white/45 uppercase">
                    <th className="py-2.5 pr-2 pl-4">Rk</th>
                    <th className="py-2.5 pr-3">Country</th>
                    <th className="py-2.5 pr-3 text-right">Live Score</th>
                    <th className="py-2.5 pr-3 text-right">Pub.</th>
                    <th className="py-2.5 pr-3 text-right">Renew</th>
                    <th className="py-2.5 pr-3 text-right">gCO₂</th>
                    <th className="py-2.5 pr-4 text-right">Gov</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] tabular-nums">
                  {filteredCountries.map((row) => {
                    const isSel = selectedRecord?.country.iso3 === row.country.iso3;
                    return (
                      <tr
                        key={row.country.iso3}
                        onClick={() => setSelectedIso3(row.country.iso3)}
                        className={`cursor-pointer transition-colors ${
                          isSel ? 'bg-[#5CA374]/14' : 'hover:bg-white/[0.03]'
                        }`}
                      >
                        <td className="py-2.5 pr-2 pl-4 text-white/45">
                          {String(row.rank).padStart(2, '0')}
                        </td>
                        <td className="py-2.5 pr-3">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-white">{row.country.name}</span>
                            <span className="text-[10px] text-white/40">{row.country.iso3}</span>
                          </div>
                          <div className="text-[10px] text-white/45">
                            {row.country.region}
                            {row.country.tier === 'base' ? ' · base tier' : ''}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            <div className="hidden h-1.5 w-14 bg-white/[0.07] sm:block">
                              <div
                                className="h-full"
                                style={{
                                  width: `${Math.min(100, row.liveComposite)}%`,
                                  backgroundColor: scoreColor(row.liveComposite),
                                }}
                              />
                            </div>
                            <span
                              className="font-semibold"
                              style={{ color: scoreColor(row.liveComposite) }}
                            >
                              {row.liveComposite.toFixed(1)}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 pr-3 text-right text-white/55">{row.country.score}</td>
                        <td className="py-2.5 pr-3 text-right text-white/85">
                          {row.country.renewable.toFixed(1)}%
                        </td>
                        <td className="py-2.5 pr-3 text-right text-white/65">{row.country.carbon}</td>
                        <td className="py-2.5 pr-4 text-right text-white/60">
                          {row.govScore !== null ? row.govScore.toFixed(0) : 'NA'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between border-t border-white/10 bg-[#0B0D10] px-4 py-2.5 font-mono text-[10px] text-white/45 uppercase">
              <span>
                SHOWING {filteredCountries.length} OF {rankedCountries.length} JURISDICTIONS
              </span>
              <span>SYNCED {formatUtcStamp(data.integrity.syncedAt)}</span>
            </div>
          </div>

          {/* Right: Sticky Country Metric Breakdown Drawer */}
          <div className="lg:col-span-5">
            {selectedRecord && (
              <div className="sticky top-20 space-y-5 border border-white/12 bg-[#0E1014] p-5">
                {/* Drawer Header */}
                <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-4">
                  <div>
                    <div className="flex items-center gap-2 font-mono text-[10px] uppercase">
                      <Globe className="h-3.5 w-3.5 text-[#5CA374]" />
                      <span className="text-[#7CC494]">{selectedRecord.country.iso3}</span>
                      <span className="text-white/30">·</span>
                      <span className="text-white/55">{selectedRecord.country.region}</span>
                      {selectedRecord.country.capital && (
                        <>
                          <span className="text-white/30">·</span>
                          <span className="text-white/55">{selectedRecord.country.capital}</span>
                        </>
                      )}
                    </div>
                    <h2 className="mt-1 text-xl font-medium text-white">{selectedRecord.country.name}</h2>
                  </div>
                  <span
                    className={`border px-2 py-0.5 font-mono text-[10px] uppercase ${
                      selectedRecord.country.tier === 'rich'
                        ? 'border-[#5CA374]/45 bg-[#5CA374]/12 text-[#80C997]'
                        : 'border-white/15 bg-white/[0.04] text-white/60'
                    }`}
                  >
                    {selectedRecord.country.tier} TIER · RK #{selectedRecord.rank}
                  </span>
                </div>

                <CountryCrossLinkBar iso3={selectedRecord.country.iso3} currentApp="esgmap" />

                {/* Live Editorial vs Published Score */}
                <div className="grid grid-cols-2 gap-3 font-mono tabular-nums">
                  <div className="border border-[#5CA374]/35 bg-[#5CA374]/[0.07] p-3.5">
                    <div className="text-[9.5px] text-[#80C997] uppercase">LIVE EDITORIAL COMPOSITE</div>
                    <div className="mt-1 flex items-baseline gap-2">
                      <span className="text-3xl font-semibold text-white">
                        {selectedRecord.liveComposite.toFixed(1)}
                      </span>
                      <span className="text-[11px] text-white/50">
                        ({selectedRecord.deltaFromPublished >= 0 ? '+' : ''}
                        {selectedRecord.deltaFromPublished.toFixed(1)} vs pub)
                      </span>
                    </div>
                  </div>
                  <div className="border border-white/10 bg-[#090A0C] p-3.5">
                    <div className="text-[9.5px] text-white/45 uppercase">PUBLISHED ESGMAP SCORE</div>
                    <div className="mt-1 flex items-baseline gap-2">
                      <span className="text-3xl font-semibold text-white/90">
                        {selectedRecord.country.score}
                      </span>
                      <span className="text-[11px] text-white/40">/ 100</span>
                    </div>
                  </div>
                </div>

                {/* E / S / G Pillar Breakdown */}
                <div className="grid grid-cols-3 gap-2 font-mono text-xs tabular-nums">
                  <div className="border border-white/10 bg-[#090A0C] p-2.5">
                    <div className="text-[9.5px] text-[#7CC494] uppercase">ENV (E)</div>
                    <div className="mt-0.5 text-base font-semibold text-white">
                      {selectedRecord.envScore.toFixed(1)}
                    </div>
                  </div>
                  <div className="border border-white/10 bg-[#090A0C] p-2.5">
                    <div className="text-[9.5px] text-[#7FC0DD] uppercase">SOC (S)</div>
                    <div className="mt-0.5 text-base font-semibold text-white">
                      {selectedRecord.socScore.toFixed(1)}
                    </div>
                  </div>
                  <div className="border border-white/10 bg-[#090A0C] p-2.5">
                    <div className="text-[9.5px] text-[#F0B462] uppercase">GOV (G)</div>
                    <div className="mt-0.5 text-base font-semibold text-white">
                      {selectedRecord.govScore !== null ? selectedRecord.govScore.toFixed(1) : 'NA'}
                    </div>
                  </div>
                </div>

                {/* Power Generation Mix */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between font-mono text-[10px] text-white/50 uppercase">
                    <span>ELECTRICITY GENERATION MIX</span>
                    <span>OBS YEAR {selectedRecord.country.years.renewable}</span>
                  </div>
                  <div className="flex h-3 w-full overflow-hidden border border-white/12">
                    <div
                      style={{ width: `${selectedRecord.country.mix.hydro}%`, backgroundColor: '#4E8CA8' }}
                      title={`Hydro ${selectedRecord.country.mix.hydro}%`}
                    />
                    <div
                      style={{ width: `${selectedRecord.country.mix.wind}%`, backgroundColor: '#5CA374' }}
                      title={`Wind ${selectedRecord.country.mix.wind}%`}
                    />
                    <div
                      style={{ width: `${selectedRecord.country.mix.solar}%`, backgroundColor: '#D4943A' }}
                      title={`Solar ${selectedRecord.country.mix.solar}%`}
                    />
                    <div
                      style={{ width: `${selectedRecord.country.mix.nuclear}%`, backgroundColor: '#9E7BB5' }}
                      title={`Nuclear ${selectedRecord.country.mix.nuclear}%`}
                    />
                    <div
                      style={{ width: `${selectedRecord.country.mix.fossil}%`, backgroundColor: '#525B66' }}
                      title={`Fossil ${selectedRecord.country.mix.fossil}%`}
                    />
                    <div
                      style={{ width: `${selectedRecord.country.mix.other}%`, backgroundColor: '#8B949E' }}
                      title={`Other ${selectedRecord.country.mix.other}%`}
                    />
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 font-mono text-[10px] text-white/60 tabular-nums">
                    <span>Hydro {selectedRecord.country.mix.hydro}%</span>
                    <span>Wind {selectedRecord.country.mix.wind}%</span>
                    <span>Solar {selectedRecord.country.mix.solar}%</span>
                    <span>Nuclear {selectedRecord.country.mix.nuclear}%</span>
                    <span>Fossil {selectedRecord.country.mix.fossil}%</span>
                    <span>Other {selectedRecord.country.mix.other}%</span>
                  </div>
                </div>

                {/* Exact Source Indicators Grid */}
                <div className="space-y-2">
                  <div className="font-mono text-[10px] tracking-[0.12em] text-white/50 uppercase">
                    VERIFIED SOURCE INDICATORS
                  </div>
                  <div className="grid grid-cols-2 gap-2 font-mono text-xs tabular-nums">
                    <div className="border border-white/10 bg-[#090A0C] p-2.5">
                      <div className="flex justify-between text-[9.5px] text-white/40">
                        <span>RENEWABLE SHARE</span>
                        <span>{selectedRecord.country.years.renewable}</span>
                      </div>
                      <div className="mt-0.5 font-semibold text-white">
                        {selectedRecord.country.renewable.toFixed(1)}%
                      </div>
                    </div>
                    <div className="border border-white/10 bg-[#090A0C] p-2.5">
                      <div className="flex justify-between text-[9.5px] text-white/40">
                        <span>CARBON INTENSITY</span>
                        <span>{selectedRecord.country.years.carbon}</span>
                      </div>
                      <div className="mt-0.5 font-semibold text-white">
                        {selectedRecord.country.carbon} gCO₂/kWh
                      </div>
                    </div>
                    <div className="border border-white/10 bg-[#090A0C] p-2.5">
                      <div className="flex justify-between text-[9.5px] text-white/40">
                        <span>CO₂ PER CAPITA</span>
                        <span>{selectedRecord.country.years.co2pc}</span>
                      </div>
                      <div className="mt-0.5 font-semibold text-white">
                        {selectedRecord.country.co2pc.toFixed(1)} t
                      </div>
                    </div>
                    <div className="border border-white/10 bg-[#090A0C] p-2.5">
                      <div className="flex justify-between text-[9.5px] text-white/40">
                        <span>ENERGY / CAPITA</span>
                        <span>{selectedRecord.country.years.energy}</span>
                      </div>
                      <div className="mt-0.5 font-semibold text-white">
                        {selectedRecord.country.energy.toLocaleString()} kWh
                      </div>
                    </div>
                    <div className="border border-white/10 bg-[#090A0C] p-2.5">
                      <div className="flex justify-between text-[9.5px] text-white/40">
                        <span>PM2.5 EXPOSURE</span>
                        <span>{selectedRecord.country.years.pm25}</span>
                      </div>
                      <div className="mt-0.5 font-semibold text-white">
                        {selectedRecord.country.pm25.toFixed(1)} µg/m³
                      </div>
                    </div>
                    <div className="border border-white/10 bg-[#090A0C] p-2.5">
                      <div className="flex justify-between text-[9.5px] text-white/40">
                        <span>FOREST COVER</span>
                        <span>{selectedRecord.country.years.forest}</span>
                      </div>
                      <div className="mt-0.5 font-semibold text-white">
                        {selectedRecord.country.forest.toFixed(1)}%
                      </div>
                    </div>
                    <div className="border border-white/10 bg-[#090A0C] p-2.5">
                      <div className="text-[9.5px] text-white/40">CLIMATE EXPOSURE</div>
                      <div className="mt-0.5 font-semibold text-white">
                        {selectedRecord.country.climate} / 100
                      </div>
                    </div>
                    <div className="border border-white/10 bg-[#090A0C] p-2.5">
                      <div className="text-[9.5px] text-white/40">EV SALES SHARE</div>
                      <div className="mt-0.5 font-semibold text-white">
                        {selectedRecord.country.ev !== null ? `${selectedRecord.country.ev}%` : 'NA'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2000-2025 Trajectory */}
                <div className="space-y-2 border-t border-white/10 pt-3">
                  <div className="flex items-center justify-between font-mono text-[10px]">
                    <span className="text-white/55 uppercase">
                      2000–2025 TRAJECTORY
                      {selectedRecord.country.gapFilled
                        ? ` (LAST REAL: ${selectedRecord.country.lastRealYear[historyMetric]})`
                        : ''}
                    </span>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => setHistoryMetric('renewable')}
                        className={`border px-2 py-0.5 uppercase ${
                          historyMetric === 'renewable'
                            ? 'border-[#5CA374] bg-[#5CA374]/20 text-white'
                            : 'border-white/12 text-white/50'
                        }`}
                      >
                        Renew %
                      </button>
                      <button
                        type="button"
                        onClick={() => setHistoryMetric('carbon')}
                        className={`border px-2 py-0.5 uppercase ${
                          historyMetric === 'carbon'
                            ? 'border-[#D4943A] bg-[#D4943A]/20 text-white'
                            : 'border-white/12 text-white/50'
                        }`}
                      >
                        Carbon
                      </button>
                    </div>
                  </div>
                  <Sparkline
                    values={selectedRecord.country.history[historyMetric]}
                    color={historyMetric === 'renewable' ? '#5CA374' : '#D4943A'}
                    height={68}
                    showArea
                  />
                </div>

                {/* Governance & Policy Disclosure Regime */}
                <div className="border-t border-white/10 pt-3 font-mono text-[11px]">
                  <div className="mb-2 text-[10px] tracking-[0.12em] text-white/45 uppercase">
                    GOVERNANCE &amp; DISCLOSURE FRAMEWORK
                  </div>
                  {selectedRecord.country.tier === 'rich' ? (
                    <div className="space-y-1.5 text-white/75">
                      <div className="flex justify-between gap-3">
                        <span className="text-white/45">ESG REGIME</span>
                        <span className="text-right text-white">{selectedRecord.country.esg ?? 'NA'}</span>
                      </div>
                      <div className="flex justify-between gap-3">
                        <span className="text-white/45">IFRS S1 / S2</span>
                        <span className="text-right uppercase text-[#7CC494]">
                          {selectedRecord.country.ifrsS1 ?? 'NA'} / {selectedRecord.country.ifrsS2 ?? 'NA'}
                        </span>
                      </div>
                      <div className="flex justify-between gap-3">
                        <span className="text-white/45">PARIS AGREEMENT</span>
                        <span className="text-right uppercase">
                          {selectedRecord.country.paris ?? 'NA'}
                          {selectedRecord.country.parisYear ? ` (${selectedRecord.country.parisYear})` : ''}
                        </span>
                      </div>
                      <div className="flex justify-between gap-3">
                        <span className="text-white/45">NET ZERO TARGET</span>
                        <span className="text-right">
                          {selectedRecord.country.netZero ?? 'Not specified'}
                        </span>
                      </div>
                      <div className="flex justify-between gap-3">
                        <span className="text-white/45">NDC PLEDGE</span>
                        <span className="text-right text-white/90">{selectedRecord.country.ndc ?? 'NA'}</span>
                      </div>
                    </div>
                  ) : (
                    <div className="border border-white/10 bg-[#090A0C] p-3 text-[10.5px] leading-relaxed text-white/50">
                      Base-tier coverage record: IFRS S1/S2, Paris NDC, and national disclosure regime fields are not recorded in this snapshot. Live score re-normalizes cleanly over Environmental + Social pillars.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
