import { Link } from 'react-router-dom';
import { ArrowDown, ArrowRight, ArrowUpRight } from 'lucide-react';
import { SYSTEMS, type DomainCluster } from '../data/systems';
import { formatUtcStamp, type CountryReading, type NormalizedFeed } from '../lib/dataIntegrity';
import { TacticalGlobe } from '../components/TacticalGlobe';

interface HomePageProps {
  wti: NormalizedFeed | null;
  selectedCountry: CountryReading | null;
  onSelectCountry: (country: CountryReading) => void;
}

const DOMAIN_ROWS: Array<{
  index: string;
  key: DomainCluster;
  name: string;
  statement: string;
}> = [
  {
    index: '/0.1',
    key: 'geopolitics-threat',
    name: 'Geopolitics',
    statement: 'Global threat pressure, regional conflict wires, and election monitoring across 195 nations.',
  },
  {
    index: '/0.2',
    key: 'maritime-energy',
    name: 'Maritime & Energy',
    statement: 'Corridor warning, strait transit flows, port congestion, and nuclear generation shares.',
  },
  {
    index: '/0.3',
    key: 'economics-finance',
    name: 'Economics',
    statement: 'Tactical city atlases, trade matrices, industrial supply networks, and macro sentiment radars.',
  },
  {
    index: '/0.4',
    key: 'defense-specialized',
    name: 'Defense & Signal',
    statement: 'Acquisition tracking, RF packet decoding, cyber threat wires, and structural forecasting.',
  },
];

export function HomePage({ wti, selectedCountry, onSelectCountry }: HomePageProps) {
  const wtiCountries = wti?.countries ?? [];
  const activeCountry =
    selectedCountry ?? wtiCountries.find((c) => c.code === 'TR') ?? wtiCountries[0] ?? null;

  return (
    <main className="pt-16">
      {/* =====================================================================
          BAND 1 — CINEMATIC FULL-BLEED HERO (Zero UI Clutter)
      ===================================================================== */}
      <section className="relative flex min-h-[calc(100svh-4rem)] flex-col justify-between overflow-hidden bg-[#090A0C]">
        {/* Full-bleed Interactive 3D Globe */}
        <div className="pointer-events-auto absolute inset-0 z-0">
          <TacticalGlobe
            countries={wtiCountries}
            selectedCountry={activeCountry}
            onSelectCountry={onSelectCountry}
          />
        </div>

        {/* Clean Directional Vignette for Maximum Typographic Clarity */}
        <div
          className="pointer-events-none absolute inset-0 z-10"
          style={{
            background:
              'linear-gradient(90deg, rgba(9,10,12,0.92) 0%, rgba(9,10,12,0.68) 38%, rgba(9,10,12,0.12) 72%, rgba(9,10,12,0.35) 100%)',
          }}
        />

        {/* Top Spacer */}
        <div className="pointer-events-none relative z-20 mx-auto w-full max-w-[1440px] px-5 pt-8 sm:px-8 lg:px-10">
          <p className="font-mono text-[11px] tracking-[0.2em] text-white/45 uppercase">
            MONARCH CASTLE TECHNOLOGIES · SDCOFA
          </p>
        </div>

        {/* Center-Left Monumental Headline — Only 3 Elements */}
        <div className="pointer-events-none relative z-20 mx-auto my-auto w-full max-w-[1440px] px-5 py-12 sm:px-8 lg:px-10">
          <div className="pointer-events-auto max-w-2xl">
            <h1 className="text-[clamp(3.1rem,7.2vw,6.8rem)] font-semibold leading-[0.93] tracking-[-0.045em] text-[#F2F3F0]">
              Data. Context.
              <br />
              Intelligence.
            </h1>

            <p className="mt-6 max-w-lg text-base leading-relaxed text-white/62 sm:text-lg">
              Open geopolitical, maritime, energy, and economic intelligence—anchored to inspectable
              public sources.
            </p>

            <div className="mt-9 flex items-center gap-7">
              <Link
                to="/systems"
                className="group inline-flex items-center gap-2.5 border-b border-[#F2F3F0] pb-1.5 text-sm font-medium tracking-[0.02em] text-[#F2F3F0] transition-colors hover:border-white/50 hover:text-white/80"
              >
                <span>Explore 25 Systems</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </Link>

              <Link
                to="/the-keep"
                className="group inline-flex items-center gap-1.5 text-sm text-white/55 transition-colors hover:text-[#F2F3F0]"
              >
                <span>Open The Keep</span>
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>

        {/* Whisper-Quiet Bottom Anchor (Palantir style) */}
        <div className="pointer-events-none relative z-20 mx-auto flex w-full max-w-[1440px] items-center justify-between px-5 pb-7 sm:px-8 lg:px-10">
          <a
            href="#domains"
            aria-label="Scroll to intelligence domains"
            className="pointer-events-auto inline-flex items-center gap-2 font-mono text-[10.5px] tracking-[0.16em] text-white/40 uppercase transition-colors hover:text-white/80"
          >
            <ArrowDown className="h-3.5 w-3.5" />
            <span>Scroll</span>
          </a>

          <div className="font-mono text-[10.5px] tracking-[0.14em] text-white/40 uppercase tabular-nums">
            {activeCountry && activeCountry.index !== null
              ? `${activeCountry.name.toUpperCase()} · WTI ${activeCountry.index.toFixed(2)} · ${activeCountry.status}`
              : wti?.meta.generatedAt
                ? formatUtcStamp(wti.meta.generatedAt)
                : 'ORBITAL TELEMETRY'}
          </div>
        </div>
      </section>

      {/* =====================================================================
          BAND 2 — PALANTIR NUMBERED DOMAINS (/0.1 – /0.4 on Stark Bone #F2F3F0)
      ===================================================================== */}
      <section
        id="domains"
        className="bg-[#F2F3F0] py-24 text-[#0B0C0E] sm:py-32"
        aria-labelledby="domains-heading"
      >
        <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-10">
          {/* Editorial Thesis Statement */}
          <div className="max-w-4xl pb-16 sm:pb-20">
            <p className="font-mono text-[11px] tracking-[0.18em] text-[#0B0C0E]/45 uppercase">
              Our Systems
            </p>
            <h2
              id="domains-heading"
              className="mt-4 text-[clamp(2rem,4.5vw,4rem)] font-semibold leading-[1.04] tracking-[-0.035em] text-[#0B0C0E]"
            >
              Twenty-five independent instruments across four operational domains.
            </h2>
          </div>

          {/* 4 Minimal Full-Width Hairline Rows (Palantir /0.1 - /0.4 rhythm) */}
          <div className="divide-y divide-[#0B0C0E]/16 border-y border-[#0B0C0E]/16">
            {DOMAIN_ROWS.map((row) => {
              const count = SYSTEMS.filter((s) => s.domain === row.key).length;
              return (
                <Link
                  key={row.key}
                  to={`/systems?domain=${row.key}`}
                  className="group grid grid-cols-1 items-baseline gap-4 py-9 transition-colors hover:bg-[#0B0C0E]/[0.03] sm:py-11 lg:grid-cols-12 lg:gap-8"
                >
                  <div className="font-mono text-xs tracking-[0.12em] text-[#0B0C0E]/40 lg:col-span-2">
                    {row.index}
                  </div>

                  <div className="lg:col-span-4">
                    <h3 className="text-3xl font-semibold tracking-[-0.03em] text-[#0B0C0E] sm:text-4xl">
                      {row.name}
                    </h3>
                  </div>

                  <div className="lg:col-span-4">
                    <p className="text-sm leading-relaxed text-[#0B0C0E]/68 sm:text-[15px]">
                      {row.statement}
                    </p>
                  </div>

                  <div className="flex items-center justify-start gap-2 font-mono text-xs tracking-[0.08em] text-[#0B0C0E]/55 uppercase lg:col-span-2 lg:justify-end">
                    <span className="transition-colors group-hover:text-[#0B0C0E]">
                      {count} Systems
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1 group-hover:text-[#0B0C0E]" />
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* =====================================================================
          BAND 3 — ANDURIL-STYLE FLAGSHIP SHOWCASE BENTO (Obsidian, 4 Tiles Only)
      ===================================================================== */}
      <section className="bg-[#090A0C] py-24 text-[#F2F3F0] sm:py-32" aria-label="Flagship Systems">
        <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-10">
          <div className="mb-12 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="font-mono text-[11px] tracking-[0.18em] text-white/40 uppercase">
                Flagship Instruments
              </p>
              <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-[#F2F3F0] sm:text-5xl">
                Built for direct inspection.
              </h2>
            </div>

            <Link
              to="/systems"
              className="group inline-flex items-center gap-2 font-mono text-xs tracking-[0.12em] text-white/60 uppercase transition-colors hover:text-[#F2F3F0]"
            >
              <span>All 25 Systems</span>
              <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </Link>
          </div>

          {/* Clean Asymmetric 4-Tile Bento (Anduril restraint: visual space + title + 4-word tagline) */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Tile 1: World Threat Index (Wide Feature) */}
            <Link
              to="/systems/wti"
              className="group relative flex min-h-[340px] flex-col justify-between overflow-hidden border border-white/10 bg-[#0E1014] p-8 transition-colors hover:border-white/30 lg:col-span-7"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 640 320"
                className="pointer-events-none absolute inset-0 h-full w-full opacity-30 transition-opacity duration-500 group-hover:opacity-50"
                fill="none"
              >
                <circle cx="470" cy="140" r="140" stroke="white" strokeOpacity="0.14" strokeWidth="1" />
                <circle cx="470" cy="140" r="92" stroke="white" strokeOpacity="0.1" strokeDasharray="3 5" />
                <ellipse cx="470" cy="140" rx="140" ry="52" stroke="white" strokeOpacity="0.12" />
                <ellipse cx="470" cy="140" rx="58" ry="140" stroke="white" strokeOpacity="0.1" />
                <path d="M360 175 Q450 65 555 122" stroke="#D44B4B" strokeOpacity="0.7" strokeWidth="1.2" />
                <circle cx="360" cy="175" r="3.5" fill="#D4943A" />
                <circle cx="555" cy="122" r="4" fill="#D44B4B" />
                <circle cx="482" cy="105" r="2.5" fill="#5CA374" />
              </svg>
              <div className="relative z-10 flex items-center justify-between font-mono text-[11px] tracking-[0.14em] text-white/45 uppercase">
                <span>SDC-01 // LIVE</span>
                <span className="tabular-nums text-white/75">
                  WTI {wti?.meta.mainIndex !== null && wti?.meta.mainIndex !== undefined ? wti.meta.mainIndex.toFixed(2) : '—'} · 195 NATIONS
                </span>
              </div>

              <div className="relative z-10 flex items-end justify-between gap-4">
                <div>
                  <h3 className="text-3xl font-semibold tracking-[-0.03em] text-[#F2F3F0] sm:text-4xl">
                    World Threat Index
                  </h3>
                  <p className="mt-2 text-sm text-white/55">
                    Global news-flow geopolitical pressure.
                  </p>
                </div>
                <ArrowUpRight className="h-5 w-5 shrink-0 text-white/40 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-white" />
              </div>
            </Link>

            {/* Tile 2: The Keep (Tall Command Center) */}
            <Link
              to="/the-keep"
              className="group relative flex min-h-[340px] flex-col justify-between overflow-hidden border border-white/10 bg-[#101318] p-8 transition-colors hover:border-white/30 lg:col-span-5"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 440 320"
                className="pointer-events-none absolute inset-0 h-full w-full opacity-25 transition-opacity duration-500 group-hover:opacity-45"
                fill="none"
              >
                <line x1="36" y1="96" x2="404" y2="96" stroke="white" strokeOpacity="0.16" />
                <line x1="36" y1="132" x2="404" y2="132" stroke="white" strokeOpacity="0.1" />
                <line x1="36" y1="168" x2="404" y2="168" stroke="white" strokeOpacity="0.1" />
                <line x1="36" y1="204" x2="404" y2="204" stroke="white" strokeOpacity="0.1" />
                <rect x="330" y="108" width="54" height="12" fill="#D44B4B" fillOpacity="0.45" />
                <rect x="330" y="144" width="54" height="12" fill="#D4943A" fillOpacity="0.45" />
                <rect x="330" y="180" width="54" height="12" fill="#5CA374" fillOpacity="0.45" />
              </svg>
              <div className="relative z-10 flex items-center justify-between font-mono text-[11px] tracking-[0.14em] text-white/45 uppercase">
                <span>WORKSPACE // FREE ACCESS</span>
                <span className="text-[#7CC494]">JSON EXPORT</span>
              </div>

              <div className="relative z-10 flex items-end justify-between gap-4">
                <div>
                  <h3 className="text-3xl font-semibold tracking-[-0.03em] text-[#F2F3F0] sm:text-4xl">
                    The Keep
                  </h3>
                  <p className="mt-2 text-sm text-white/55">
                    Every published country reading in one table.
                  </p>
                </div>
                <ArrowUpRight className="h-5 w-5 shrink-0 text-white/40 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-white" />
              </div>
            </Link>

            {/* Tile 3: Caspian & Black Sea Monitor */}
            <Link
              to="/systems/caspian-black-sea-monitor"
              className="group relative flex min-h-[290px] flex-col justify-between overflow-hidden border border-white/10 bg-[#0E1014] p-8 transition-colors hover:border-white/30 lg:col-span-5"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 440 280"
                className="pointer-events-none absolute inset-0 h-full w-full opacity-30 transition-opacity duration-500 group-hover:opacity-50"
                fill="none"
              >
                <path d="M50 175 C130 110, 230 155, 385 95" stroke="#4E8CA8" strokeWidth="1.4" strokeOpacity="0.8" />
                <path d="M85 190 C170 140, 260 170, 395 130" stroke="white" strokeDasharray="3 5" strokeOpacity="0.18" />
                <circle cx="165" cy="136" r="18" stroke="#4E8CA8" strokeOpacity="0.35" />
                <circle cx="165" cy="136" r="3" fill="#4E8CA8" />
                <circle cx="322" cy="116" r="14" stroke="#D4943A" strokeOpacity="0.35" />
                <circle cx="322" cy="116" r="3" fill="#D4943A" />
              </svg>
              <div className="relative z-10 flex items-center justify-between font-mono text-[11px] tracking-[0.14em] text-white/45 uppercase">
                <span>MCT-01 // MARITIME</span>
                <span>EVERY 6H</span>
              </div>

              <div className="relative z-10 flex items-end justify-between gap-4">
                <div>
                  <h3 className="text-2xl font-semibold tracking-[-0.025em] text-[#F2F3F0] sm:text-3xl">
                    Caspian &amp; Black Sea
                  </h3>
                  <p className="mt-2 text-sm text-white/55">
                    Corridor early warning &amp; AIS flows.
                  </p>
                </div>
                <ArrowUpRight className="h-5 w-5 shrink-0 text-white/40 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-white" />
              </div>
            </Link>

            {/* Tile 4: EconMap */}
            <Link
              to="/systems/econmap"
              className="group relative flex min-h-[290px] flex-col justify-between overflow-hidden border border-white/10 bg-[#0E1014] p-8 transition-colors hover:border-white/30 lg:col-span-7"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 640 280"
                className="pointer-events-none absolute inset-0 h-full w-full opacity-25 transition-opacity duration-500 group-hover:opacity-45"
                fill="none"
              >
                <g stroke="white" strokeOpacity="0.09">
                  <line x1="280" y1="40" x2="600" y2="40" />
                  <line x1="280" y1="85" x2="600" y2="85" />
                  <line x1="280" y1="130" x2="600" y2="130" />
                  <line x1="280" y1="175" x2="600" y2="175" />
                  <line x1="340" y1="20" x2="340" y2="210" />
                  <line x1="420" y1="20" x2="420" y2="210" />
                  <line x1="500" y1="20" x2="500" y2="210" />
                  <line x1="580" y1="20" x2="580" y2="210" />
                </g>
                <polyline
                  points="290,155 340,132 420,142 500,88 580,68"
                  stroke="#D4943A"
                  strokeWidth="1.4"
                  strokeOpacity="0.75"
                />
                <circle cx="500" cy="88" r="3.5" fill="#F2F3F0" />
              </svg>
              <div className="relative z-10 flex items-center justify-between font-mono text-[11px] tracking-[0.14em] text-white/45 uppercase">
                <span>MCT-06 // ECONOMIC OSINT</span>
                <span>30 PUBLISHED DATASETS</span>
              </div>

              <div className="relative z-10 flex items-end justify-between gap-4">
                <div>
                  <h3 className="text-2xl font-semibold tracking-[-0.025em] text-[#F2F3F0] sm:text-3xl">
                    EconMap
                  </h3>
                  <p className="mt-2 text-sm text-white/55">
                    Multi-layer tactical atlas for ports, rail, and cities.
                  </p>
                </div>
                <ArrowUpRight className="h-5 w-5 shrink-0 text-white/40 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-white" />
              </div>
            </Link>
          </div>
        </div>
      </section>

      {/* =====================================================================
          BAND 4 — EDITORIAL INTEGRITY SPLIT (Palantir Stark Bone #F2F3F0)
      ===================================================================== */}
      <section className="bg-[#F2F3F0] py-24 text-[#0B0C0E] sm:py-32">
        <div className="mx-auto grid max-w-[1440px] grid-cols-1 items-end gap-12 px-5 sm:px-8 lg:grid-cols-12 lg:px-10">
          <div className="lg:col-span-7">
            <p className="font-mono text-[11px] tracking-[0.18em] text-[#0B0C0E]/45 uppercase">
              Publication Standard
            </p>
            <h2 className="mt-4 text-[clamp(2.2rem,4.6vw,4.2rem)] font-semibold leading-[1.03] tracking-[-0.035em] text-[#0B0C0E]">
              Every signal carries its source, timestamp, and method.
            </h2>
          </div>

          <div className="lg:col-span-5">
            <p className="text-base leading-relaxed text-[#0B0C0E]/70">
              All 25 Monarch Castle and SDCofA instruments run live on inspectable public pipelines—
              disclosing exact observation dates, baseline forecast skill, and upstream citations
              with zero synthetic coordinates.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-7">
              <Link
                to="/integrity"
                className="group inline-flex items-center gap-2 border-b border-[#0B0C0E] pb-1 text-sm font-medium text-[#0B0C0E] transition-colors hover:opacity-65"
              >
                <span>Integrity &amp; Methods</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </Link>

              <a
                href="https://github.com/SDCofA"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-sm text-[#0B0C0E]/55 hover:text-[#0B0C0E]"
              >
                <span>SDCofA Unit</span>
                <ArrowUpRight className="h-4 w-4" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          BAND 5 — DUAL CLOSING CTA SPLIT + COMPACT OBSIDIAN FOOTER
      ===================================================================== */}
      <section className="border-t border-white/10 bg-[#090A0C]">
        <div className="mx-auto grid max-w-[1440px] grid-cols-1 divide-y divide-white/10 md:grid-cols-2 md:divide-x md:divide-y-0">
          <Link
            to="/the-keep"
            className="group flex items-center justify-between px-5 py-14 transition-colors hover:bg-white/[0.03] sm:px-8 lg:px-10 lg:py-20"
          >
            <div>
              <p className="font-mono text-[10.5px] tracking-[0.16em] text-white/40 uppercase">
                Public Workspace
              </p>
              <p className="mt-2 text-2xl font-semibold tracking-[-0.025em] text-[#F2F3F0] sm:text-3xl">
                Enter The Keep
              </p>
            </div>
            <ArrowRight className="h-6 w-6 text-white/40 transition-transform group-hover:translate-x-1.5 group-hover:text-white" />
          </Link>

          <Link
            to="/systems"
            className="group flex items-center justify-between px-5 py-14 transition-colors hover:bg-white/[0.03] sm:px-8 lg:px-10 lg:py-20"
          >
            <div>
              <p className="font-mono text-[10.5px] tracking-[0.16em] text-white/40 uppercase">
                Complete Portfolio
              </p>
              <p className="mt-2 text-2xl font-semibold tracking-[-0.025em] text-[#F2F3F0] sm:text-3xl">
                Explore All 25 Systems
              </p>
            </div>
            <ArrowRight className="h-6 w-6 text-white/40 transition-transform group-hover:translate-x-1.5 group-hover:text-white" />
          </Link>
        </div>
      </section>

      {/* Compact Anduril-Style Footer */}
      <footer className="border-t border-white/10 bg-[#090A0C] py-14 text-[#F2F3F0]">
        <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-10">
          <div className="flex flex-col justify-between gap-10 md:flex-row md:items-start">
            <div className="flex items-center gap-3">
              <img
                src="/assets/brand/mct-logo.png"
                alt="Monarch Castle"
                className="h-6 w-6 object-contain opacity-90"
              />
              <div>
                <p className="text-xs font-semibold tracking-[0.16em] uppercase">
                  Monarch Castle Technologies
                </p>
                <p className="mt-1 text-xs text-white/40">
                  SDCofA is the endorsed analytical unit.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-x-14 gap-y-6 text-xs text-white/55 sm:grid-cols-3">
              <div className="space-y-2.5">
                <p className="font-mono text-[10px] tracking-[0.16em] text-white/35 uppercase">
                  Platform
                </p>
                <div>
                  <Link to="/systems" className="hover:text-white">
                    All 25 Systems
                  </Link>
                </div>
                <div>
                  <Link to="/the-keep" className="hover:text-white">
                    The Keep
                  </Link>
                </div>
                <div>
                  <Link to="/integrity" className="hover:text-white">
                    Integrity &amp; FAQ
                  </Link>
                </div>
              </div>

              <div className="space-y-2.5">
                <p className="font-mono text-[10px] tracking-[0.16em] text-white/35 uppercase">
                  Repositories
                </p>
                <div>
                  <a
                    href="https://github.com/MonarchCastleTech"
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-white"
                  >
                    MonarchCastleTech ↗
                  </a>
                </div>
                <div>
                  <a
                    href="https://github.com/SDCofA"
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-white"
                  >
                    SDCofA ↗
                  </a>
                </div>
              </div>

              <div className="space-y-2.5">
                <p className="font-mono text-[10px] tracking-[0.16em] text-white/35 uppercase">
                  Governance
                </p>
                <div>
                  <a
                    href="https://github.com/MonarchCastleTech/.github/blob/main/SECURITY.md"
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-white"
                  >
                    Security ↗
                  </a>
                </div>
                <div>
                  <a
                    href="https://github.com/MonarchCastleTech/MonarchCastleTech.github.io/blob/main/LICENSE"
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-white"
                  >
                    License ↗
                  </a>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-6 font-mono text-[10px] tracking-[0.12em] text-white/35 uppercase">
            <span>MONARCHCASTLE.COM · FREE PUBLIC OPEN INTELLIGENCE</span>
            <span>UPSTREAM DATA SUBJECT TO ORIGINAL SOURCE TERMS</span>
          </div>
        </div>
      </footer>
    </main>
  );
}
