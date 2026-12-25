import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  ArrowDownLeft,
  ArrowUpDown,
  Globe,
  ShieldCheck,
  Factory,
  Search,
  BarChart3,
} from 'lucide-react';
import { useSystemData } from '../../hooks/useSystemData';
import { SystemSubHeader } from '../../components/viz/SystemHeaderBar';
import { HorizontalBarChart } from '../../components/viz/TelemetryCharts';
import { CountryCrossLinkBar } from '../../components/viz/CountryCrossLinkBar';
import { formatUtcStamp } from '../../lib/dataIntegrity';

interface MacroNode {
  iso2: string;
  iso3: string;
  country: string;
  gdpUsd: number | null;
  exportsUsd: number | null;
  importsUsd: number | null;
  exportsEstimated: boolean;
  importsEstimated: boolean;
  bubbleRadius: number;
  gdpYear: number | null;
  exportsYear: number | null;
  importsYear: number | null;
}

interface MacroLink {
  s: string;
  t: string;
  tradeUsd: number;
  year: number;
  direction: string;
  weight: number;
}

interface MacroSector {
  id: string;
  name: string;
  hsCodes: string[];
}

interface ProducerEntry {
  iso2: string;
  value: number;
  provenance?: string;
}

interface MacroIntelPayload {
  slug: string;
  integrity?: {
    status: string;
    syncedAt?: string;
    scopeNote?: string;
  };
  data: {
    meta: {
      generatedAt: string;
      snapshotDate: string;
      sources: Record<string, string>;
      linkYears: number[];
      sectorYears: number[];
      coverage: {
        countries: number;
        bilateralLinks: number;
        latestBilateralLinks: number;
        latestConnectedEconomies: number;
        note: string;
      };
      families: Record<
        string,
        {
          retrievedAt: string;
          observedYears: string;
          countries?: number;
          reporters?: number;
          links?: number;
        }
      >;
    };
    nodes: MacroNode[];
    links: MacroLink[];
    sectors: MacroSector[];
    topProducersBySectorYear: Record<string, Record<string, ProducerEntry[]>>;
    sectorValuesBySectorYear: Record<string, Record<string, Array<{ iso2: string; value: number }>>>;
  };
}

function fmtUsd(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return 'N/A';
  const abs = Math.abs(v);
  if (abs >= 1e12) return `$${(v / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `$${(v / 1e9).toFixed(1)}B`;
  if (abs >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
  return `$${v.toFixed(0)}`;
}

const QUICK_ECONOMIES = ['US', 'CN', 'DE', 'TR', 'JP', 'GB', 'KR', 'MX', 'FR', 'IN'];

type SortField = 'value' | 'share' | 'gdp' | 'country';

export default function MacroIntelApp() {
  const { data, loading, error } = useSystemData<MacroIntelPayload>('macrointel');
  const [selectedIso2, setSelectedIso2] = useState<string>('TR');
  const [selectedYear, setSelectedYear] = useState<number>(2025);
  const [selectedSector, setSelectedSector] = useState<string>('electronics');
  const [sortField, setSortField] = useState<SortField>('value');
  const [sortAsc, setSortAsc] = useState<boolean>(false);
  const [countrySearch, setCountrySearch] = useState<string>('');

  const nodeMap = useMemo(() => {
    const m = new Map<string, MacroNode>();
    data?.data.nodes.forEach((n) => m.set(n.iso2, n));
    return m;
  }, [data]);

  const sortedNodes = useMemo(() => {
    if (!data) return [];
    return [...data.data.nodes].sort((a, b) => (b.gdpUsd ?? 0) - (a.gdpUsd ?? 0));
  }, [data]);

  const selectedNode = nodeMap.get(selectedIso2) ?? sortedNodes[0] ?? null;

  // Bilateral links for selected year
  const yearLinks = useMemo(() => {
    if (!data) return [];
    return data.data.links.filter((l) => l.year === selectedYear);
  }, [data, selectedYear]);

  // Top Export Partners (s === selectedIso2)
  const exportPartners = useMemo(() => {
    if (!selectedNode) return [];
    return yearLinks
      .filter((l) => l.s === selectedNode.iso2)
      .sort((a, b) => b.tradeUsd - a.tradeUsd)
      .slice(0, 10);
  }, [yearLinks, selectedNode]);

  // Top Import Partners (Partner-Mirrored: t === selectedIso2 from partner export filings)
  const importPartners = useMemo(() => {
    if (!selectedNode) return [];
    return yearLinks
      .filter((l) => l.t === selectedNode.iso2)
      .sort((a, b) => b.tradeUsd - a.tradeUsd)
      .slice(0, 10);
  }, [yearLinks, selectedNode]);

  const bilateralExportSum = useMemo(
    () =>
      yearLinks
        .filter((l) => selectedNode && l.s === selectedNode.iso2)
        .reduce((acc, l) => acc + l.tradeUsd, 0),
    [yearLinks, selectedNode]
  );

  const bilateralImportSum = useMemo(
    () =>
      yearLinks
        .filter((l) => selectedNode && l.t === selectedNode.iso2)
        .reduce((acc, l) => acc + l.tradeUsd, 0),
    [yearLinks, selectedNode]
  );

  // Sector producer leaderboard
  const sectorRows = useMemo(() => {
    if (!data) return [];
    const yrKey = String(selectedYear);
    const fullList =
      data.data.sectorValuesBySectorYear?.[yrKey]?.[selectedSector] ??
      data.data.topProducersBySectorYear?.[yrKey]?.[selectedSector] ??
      [];
    const topProvMap = new Map<string, string>();
    (data.data.topProducersBySectorYear?.[yrKey]?.[selectedSector] ?? []).forEach((p) => {
      if (p.provenance) topProvMap.set(p.iso2, p.provenance);
    });

    const totalVal = fullList.reduce((acc, r) => acc + r.value, 0) || 1;
    const q = countrySearch.trim().toLowerCase();

    const rows = fullList
      .map((entry) => {
        const n = nodeMap.get(entry.iso2);
        return {
          iso2: entry.iso2,
          country: n?.country ?? entry.iso2,
          value: entry.value,
          share: (entry.value / totalVal) * 100,
          gdpUsd: n?.gdpUsd ?? 0,
          provenance: topProvMap.get(entry.iso2) ?? 'observed',
        };
      })
      .filter((r) => !q || r.country.toLowerCase().includes(q) || r.iso2.toLowerCase().includes(q));

    rows.sort((a, b) => {
      let cmp = 0;
      if (sortField === 'value') cmp = a.value - b.value;
      else if (sortField === 'share') cmp = a.share - b.share;
      else if (sortField === 'gdp') cmp = a.gdpUsd - b.gdpUsd;
      else cmp = a.country.localeCompare(b.country);
      return sortAsc ? cmp : -cmp;
    });

    return rows;
  }, [data, selectedYear, selectedSector, nodeMap, sortField, sortAsc, countrySearch]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc((v) => !v);
    } else {
      setSortField(field);
      setSortAsc(field === 'country');
    }
  };

  const activeSectorObj = data?.data.sectors.find((s) => s.id === selectedSector);
  const tradeBalance =
    selectedNode && selectedNode.exportsUsd !== null && selectedNode.importsUsd !== null
      ? selectedNode.exportsUsd - selectedNode.importsUsd
      : null;
  const openness =
    selectedNode &&
    selectedNode.gdpUsd &&
    selectedNode.exportsUsd !== null &&
    selectedNode.importsUsd !== null
      ? ((selectedNode.exportsUsd + selectedNode.importsUsd) / selectedNode.gdpUsd) * 100
      : null;

  return (
    <div className="min-h-screen bg-[#090A0C] pt-16 text-[#F2F3F0]">
      <SystemSubHeader
        slug="macrointel"
        rightSlot={
          data ? (
            <span className="text-white/45">
              SNAPSHOT {data.data.meta.snapshotDate} · {data.data.links.length.toLocaleString('en-US')} FLOWS
            </span>
          ) : null
        }
      />

      {loading && (
        <div className="mx-auto max-w-[1440px] px-5 py-20 font-mono text-xs text-white/50 sm:px-8 lg:px-10">
          LOADING BILATERAL TRADE & MACRO NETWORK PAYLOAD...
        </div>
      )}

      {error && (
        <div className="mx-auto max-w-[1440px] px-5 py-12 sm:px-8 lg:px-10">
          <div className="border border-[#D44B4B]/40 bg-[#D44B4B]/10 p-5 font-mono text-xs text-[#E88B8B]">
            TELEMETRY ERROR: {error}
          </div>
        </div>
      )}

      {data && selectedNode && (
        <div className="mx-auto max-w-[1440px] space-y-6 px-5 py-6 sm:px-8 lg:px-10">
          {/* Terminal Masthead + Partner-Mirrored Trade Disclosure */}
          <div className="border border-white/12 bg-[#0E1014] p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 font-mono text-[10.5px] tracking-[0.14em] text-[#7A8E9E] uppercase">
                  <Globe className="h-3.5 w-3.5" />
                  <span>BILATERAL GOODS TRADE & MACRO NETWORK TERMINAL</span>
                </div>
                <h1 className="mt-1.5 text-2xl font-medium tracking-tight text-white">
                  MacroIntel — World Bank & UN Comtrade Flow Matrix
                </h1>
              </div>

              {/* Partner-Mirrored Trade Disclosure Badge */}
              <div className="flex items-start gap-2.5 border border-[#D4943A]/40 bg-[#D4943A]/[0.08] px-3.5 py-2.5 font-mono text-[10.5px] text-[#E6AE5C] max-w-md">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <div className="font-semibold uppercase">PARTNER-MIRRORED IMPORT DISCLOSURE</div>
                  <p className="mt-0.5 font-sans text-[11px] leading-snug text-white/75">
                    Bilateral flows derive from UN Comtrade HS TOTAL annual export filings. Inbound
                    import rankings are explicitly partner-mirrored from exporting partners&apos; reports.
                  </p>
                </div>
              </div>
            </div>

            {/* Economy Picker + Year Selector Bar */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[10px] text-white/45 uppercase">INSPECT ECONOMY:</span>
                <select
                  aria-label="Select Economy"
                  value={selectedNode.iso2}
                  onChange={(e) => setSelectedIso2(e.target.value)}
                  className="border border-white/20 bg-[#090A0C] px-3 py-1.5 font-mono text-xs text-white focus:border-[#7A8E9E] focus:outline-none"
                >
                  {sortedNodes.map((n) => (
                    <option key={n.iso2} value={n.iso2}>
                      {n.country} ({n.iso3}) — GDP {fmtUsd(n.gdpUsd)}
                    </option>
                  ))}
                </select>

                <div className="hidden flex-wrap items-center gap-1 md:flex">
                  {QUICK_ECONOMIES.map((code) => {
                    const active = selectedNode.iso2 === code;
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => setSelectedIso2(code)}
                        className={`border px-2 py-1 font-mono text-[10.5px] transition-colors ${
                          active
                            ? 'border-[#7A8E9E] bg-[#7A8E9E]/25 text-white'
                            : 'border-white/10 bg-[#090A0C] text-white/50 hover:text-white'
                        }`}
                      >
                        {code}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-2 font-mono">
                <span className="text-[10px] text-white/45 uppercase">FLOW YEAR:</span>
                {data.data.meta.linkYears.map((yr) => (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => setSelectedYear(yr)}
                    className={`border px-3 py-1 text-xs tabular-nums ${
                      selectedYear === yr
                        ? 'border-white/45 bg-white/15 text-white'
                        : 'border-white/12 bg-[#090A0C] text-white/50 hover:text-white'
                    }`}
                  >
                    {yr}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Unified Country Cross-Link Dossier */}
          <CountryCrossLinkBar iso3={selectedNode.iso3} currentApp="macrointel" />

          {/* Selected Economy Macro KPI Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div className="border border-white/12 bg-[#0E1014] p-4">
              <div className="font-mono text-[10px] text-white/45 uppercase">
                Economy ({selectedNode.iso3})
              </div>
              <div className="mt-1 truncate text-base font-medium text-white">
                {selectedNode.country}
              </div>
              <div className="mt-1 font-mono text-[10px] text-white/40">
                GDP YR {selectedNode.gdpYear ?? '—'}
              </div>
            </div>

            <div className="border border-white/12 bg-[#0E1014] p-4">
              <div className="font-mono text-[10px] text-white/45 uppercase">Nominal GDP</div>
              <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-white">
                {fmtUsd(selectedNode.gdpUsd)}
              </div>
              <div className="mt-1 font-mono text-[10px] text-white/40">WORLD BANK WDI</div>
            </div>

            <div className="border border-white/12 bg-[#0E1014] p-4">
              <div className="font-mono text-[10px] text-white/45 uppercase">Total Exports</div>
              <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#7CC494]">
                {fmtUsd(selectedNode.exportsUsd)}
              </div>
              <div className="mt-1 font-mono text-[10px] text-white/40">
                YR {selectedNode.exportsYear ?? '—'} · {selectedNode.exportsEstimated ? 'EST' : 'OBS'}
              </div>
            </div>

            <div className="border border-white/12 bg-[#0E1014] p-4">
              <div className="font-mono text-[10px] text-white/45 uppercase">Total Imports</div>
              <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#58A6CE]">
                {fmtUsd(selectedNode.importsUsd)}
              </div>
              <div className="mt-1 font-mono text-[10px] text-white/40">
                YR {selectedNode.importsYear ?? '—'} · {selectedNode.importsEstimated ? 'EST' : 'OBS'}
              </div>
            </div>

            <div className="border border-white/12 bg-[#0E1014] p-4">
              <div className="font-mono text-[10px] text-white/45 uppercase">Goods & Svc Balance</div>
              <div
                className={`mt-1 font-mono text-lg font-semibold tabular-nums ${
                  tradeBalance !== null && tradeBalance >= 0 ? 'text-[#7CC494]' : 'text-[#E6AE5C]'
                }`}
              >
                {tradeBalance !== null ? `${tradeBalance >= 0 ? '+' : ''}${fmtUsd(tradeBalance)}` : 'N/A'}
              </div>
              <div className="mt-1 font-mono text-[10px] text-white/40">EXP − IMP</div>
            </div>

            <div className="border border-white/12 bg-[#0E1014] p-4">
              <div className="font-mono text-[10px] text-white/45 uppercase">Trade Openness</div>
              <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-white">
                {openness !== null ? `${openness.toFixed(1)}%` : 'N/A'}
              </div>
              <div className="mt-1 font-mono text-[10px] text-white/40">(EXP+IMP)/GDP</div>
            </div>
          </div>

          {/* Bilateral Partners Panel: Top Export Partners & Top Import Partners (Partner-Mirrored) */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Top Export Partners */}
            <div className="border border-white/12 bg-[#0E1014] p-5">
              <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3.5">
                <div>
                  <div className="flex items-center gap-2 font-mono text-[10.5px] tracking-[0.12em] text-[#7CC494] uppercase">
                    <ArrowUpRight className="h-3.5 w-3.5" />
                    <span>TOP EXPORT DESTINATIONS ({selectedYear})</span>
                  </div>
                  <h2 className="mt-1 text-base font-medium text-white">
                    {selectedNode.country} → Partner Markets
                  </h2>
                </div>
                <div className="text-right font-mono">
                  <div className="text-[10px] text-white/40 uppercase">Mapped Outbound</div>
                  <div className="text-sm font-semibold tabular-nums text-[#7CC494]">
                    {fmtUsd(bilateralExportSum)}
                  </div>
                </div>
              </div>

              <div className="mt-4">
                {exportPartners.length > 0 ? (
                  <>
                    <HorizontalBarChart
                      unit="B"
                      items={exportPartners.map((l) => {
                        const partner = nodeMap.get(l.t);
                        return {
                          label: `${partner?.country ?? l.t} (${l.t})`,
                          value: l.tradeUsd / 1e9,
                          color: '#5CA374',
                          sublabel: `Share of mapped exports: ${
                            bilateralExportSum > 0
                              ? ((l.tradeUsd / bilateralExportSum) * 100).toFixed(1)
                              : '0.0'
                          }%`,
                        };
                      })}
                    />
                    <div className="mt-4 flex flex-wrap gap-1.5 border-t border-white/10 pt-3">
                      <span className="font-mono text-[10px] text-white/40 uppercase">PIVOT TO PARTNER:</span>
                      {exportPartners.slice(0, 6).map((l) => (
                        <button
                          key={l.t}
                          type="button"
                          onClick={() => setSelectedIso2(l.t)}
                          className="border border-white/12 bg-[#090A0C] px-2 py-0.5 font-mono text-[10px] text-white/70 hover:border-[#7CC494] hover:text-white"
                        >
                          {l.t}
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <div className="border border-white/10 bg-[#090A0C] p-6 font-mono text-xs text-white/45">
                    NO DIRECT UN COMTRADE REPORTER EXPORTS FILED FOR {selectedNode.iso2} IN {selectedYear}. TRY SWITCHING YEAR TO 2024.
                  </div>
                )}
              </div>
            </div>

            {/* Top Import Partners (Partner-Mirrored) */}
            <div className="border border-white/12 bg-[#0E1014] p-5">
              <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3.5">
                <div>
                  <div className="flex items-center gap-2 font-mono text-[10.5px] tracking-[0.12em] text-[#58A6CE] uppercase">
                    <ArrowDownLeft className="h-3.5 w-3.5" />
                    <span>TOP IMPORT ORIGINS · PARTNER-MIRRORED ({selectedYear})</span>
                  </div>
                  <h2 className="mt-1 text-base font-medium text-white">
                    Exporting Partners → {selectedNode.country}
                  </h2>
                </div>
                <div className="text-right font-mono">
                  <div className="text-[10px] text-white/40 uppercase">Mirrored Inbound</div>
                  <div className="text-sm font-semibold tabular-nums text-[#58A6CE]">
                    {fmtUsd(bilateralImportSum)}
                  </div>
                </div>
              </div>

              <div className="mt-4">
                {importPartners.length > 0 ? (
                  <>
                    <HorizontalBarChart
                      unit="B"
                      items={importPartners.map((l) => {
                        const partner = nodeMap.get(l.s);
                        return {
                          label: `${partner?.country ?? l.s} (${l.s})`,
                          value: l.tradeUsd / 1e9,
                          color: '#4E8CA8',
                          sublabel: `Partner-mirrored share: ${
                            bilateralImportSum > 0
                              ? ((l.tradeUsd / bilateralImportSum) * 100).toFixed(1)
                              : '0.0'
                          }%`,
                        };
                      })}
                    />
                    <div className="mt-4 flex flex-wrap gap-1.5 border-t border-white/10 pt-3">
                      <span className="font-mono text-[10px] text-white/40 uppercase">PIVOT TO SUPPLIER:</span>
                      {importPartners.slice(0, 6).map((l) => (
                        <button
                          key={l.s}
                          type="button"
                          onClick={() => setSelectedIso2(l.s)}
                          className="border border-white/12 bg-[#090A0C] px-2 py-0.5 font-mono text-[10px] text-white/70 hover:border-[#58A6CE] hover:text-white"
                        >
                          {l.s}
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <div className="border border-white/10 bg-[#090A0C] p-6 font-mono text-xs text-white/45">
                    NO PARTNER-MIRRORED INBOUND FLOWS RECORDED FOR {selectedNode.iso2} IN {selectedYear}.
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Sector Selector & Sortable Global Producer Leaderboard */}
          <section className="border border-white/12 bg-[#0E1014]">
            <div className="border-b border-white/10 p-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 font-mono text-[10.5px] tracking-[0.14em] text-[#7A8E9E] uppercase">
                    <Factory className="h-3.5 w-3.5" />
                    <span>SECTOR EXPORT INTELLIGENCE // UN COMTRADE HS CHAPTERS ({selectedYear})</span>
                  </div>
                  <h2 className="mt-1 text-lg font-medium text-white">
                    Global Producer Leaderboard — {activeSectorObj?.name ?? selectedSector}
                    {activeSectorObj ? ` (HS ${activeSectorObj.hsCodes.join(', ')})` : ''}
                  </h2>
                </div>

                <div className="relative w-full sm:w-60">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-white/35" />
                  <input
                    type="text"
                    value={countrySearch}
                    onChange={(e) => setCountrySearch(e.target.value)}
                    placeholder="Filter producer..."
                    className="w-full border border-white/12 bg-[#090A0C] py-1.5 pr-3 pl-8 font-mono text-[11px] text-white placeholder:text-white/30 focus:border-[#7A8E9E] focus:outline-none"
                  />
                </div>
              </div>

              {/* 8 Sector Tabs */}
              <div className="mt-4 flex flex-wrap gap-1.5">
                {data.data.sectors.map((sec) => {
                  const active = selectedSector === sec.id;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => setSelectedSector(sec.id)}
                      className={`border px-3 py-1.5 font-mono text-[11px] uppercase transition-colors ${
                        active
                          ? 'border-[#7A8E9E] bg-[#7A8E9E]/20 text-white'
                          : 'border-white/10 bg-[#090A0C] text-white/55 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      {sec.name} <span className="text-white/35">HS-{sec.hsCodes[0]}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse font-mono text-xs">
                <thead className="border-b border-white/10 bg-[#090A0C] text-[10px] text-white/45 uppercase">
                  <tr>
                    <th className="px-4 py-3 text-left font-normal">#</th>
                    <th className="px-4 py-3 text-left font-normal">
                      <button
                        type="button"
                        onClick={() => handleSort('country')}
                        className="inline-flex items-center gap-1 hover:text-white"
                      >
                        <span>Economy</span>
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-4 py-3 text-right font-normal">
                      <button
                        type="button"
                        onClick={() => handleSort('value')}
                        className="inline-flex items-center gap-1 hover:text-white"
                      >
                        <span>Sector Exports ({selectedYear})</span>
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-4 py-3 text-right font-normal">
                      <button
                        type="button"
                        onClick={() => handleSort('share')}
                        className="inline-flex items-center gap-1 hover:text-white"
                      >
                        <span>Global Share</span>
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-4 py-3 text-right font-normal">
                      <button
                        type="button"
                        onClick={() => handleSort('gdp')}
                        className="inline-flex items-center gap-1 hover:text-white"
                      >
                        <span>Nominal GDP</span>
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-4 py-3 text-center font-normal">Provenance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {sectorRows.slice(0, 30).map((row, idx) => {
                    const isFocused = row.iso2 === selectedNode.iso2;
                    return (
                      <tr
                        key={row.iso2}
                        onClick={() => setSelectedIso2(row.iso2)}
                        className={`cursor-pointer transition-colors ${
                          isFocused ? 'bg-white/[0.08]' : 'hover:bg-white/[0.03]'
                        }`}
                      >
                        <td className="px-4 py-2.5 text-white/40 tabular-nums">
                          {String(idx + 1).padStart(2, '0')}
                        </td>
                        <td className="px-4 py-2.5">
                          <span className="font-sans text-xs font-medium text-white">
                            {row.country}
                          </span>
                          <span className="ml-2 text-[10px] text-white/40">{row.iso2}</span>
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-white">
                          {fmtUsd(row.value)}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <div className="inline-flex items-center gap-2">
                            <div className="hidden h-1.5 w-20 bg-white/[0.07] sm:block">
                              <div
                                className="h-full bg-[#7A8E9E]"
                                style={{ width: `${Math.min(100, row.share * 2.5)}%` }}
                              />
                            </div>
                            <span className="w-12 text-right tabular-nums text-white/80">
                              {row.share.toFixed(1)}%
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-white/60">
                          {row.gdpUsd > 0 ? fmtUsd(row.gdpUsd) : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-center">
                          <span className="border border-[#5CA374]/35 bg-[#5CA374]/10 px-1.5 py-0.5 text-[9.5px] text-[#7CC494] uppercase">
                            {row.provenance}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Source Provenance Footer */}
            <div className="grid grid-cols-1 gap-3 border-t border-white/10 bg-[#090A0C] p-4 font-mono text-[10.5px] text-white/50 sm:grid-cols-2 lg:grid-cols-4">
              {Object.entries(data.data.meta.sources).map(([k, src]) => (
                <div key={k} className="flex items-start gap-2">
                  <BarChart3 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#7A8E9E]" />
                  <div>
                    <div className="text-white/75 uppercase">{k}</div>
                    <div className="mt-0.5 text-[10px] text-white/45">{src}</div>
                  </div>
                </div>
              ))}
            </div>
            <div className="border-t border-white/10 bg-[#090A0C] px-4 py-2 font-mono text-[10px] text-white/40">
              {data.data.meta.coverage.note} · GENERATED {formatUtcStamp(data.data.meta.generatedAt)}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
