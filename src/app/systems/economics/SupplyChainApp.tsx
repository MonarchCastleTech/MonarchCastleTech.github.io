import { useMemo, useState } from 'react';
import {
  Network,
  Search,
  ExternalLink,
  AlertTriangle,
  ShieldCheck,
  Building2,
  FileText,
  Layers,
} from 'lucide-react';
import { useSystemData } from '../../hooks/useSystemData';
import { SystemSubHeader } from '../../components/viz/SystemHeaderBar';
import { formatUtcStamp } from '../../lib/dataIntegrity';

interface TopCompanyNode {
  id: string;
  l: string;
  y: number;
  c: string;
  d: string;
  s: string;
  bn: boolean;
  z: number;
  rank: number;
  marketcap: number;
  symbol: string;
  company: string;
  country: string;
}

interface ProfileNode {
  id: string;
  l: string;
  tier: number;
  kind: string;
  c: string;
  d: string;
  s: string;
  z: number;
  sourceId?: string;
  confidence?: string;
}

interface ProfileLink {
  s: string;
  t: string;
  v: number;
  k: string;
  cf?: string;
  sf?: string;
  n?: string;
}

interface ProfileSource {
  id: string;
  title: string;
  url: string;
  note: string;
}

interface CompanyProfile {
  symbol: string;
  company: string;
  rank: number;
  category: string;
  layers?: Record<string, string>;
  nodes: ProfileNode[];
  links: ProfileLink[];
  sources: ProfileSource[];
}

interface FitchRatingEntry {
  symbol: string;
  company: string;
  fitch: null | {
    entityName: string;
    permalink?: string;
    longTerm?: {
      code: string;
      outlook?: string;
      effectiveDate?: string;
      type?: string;
    };
    shortTerm?: {
      code: string;
      outlook?: string;
      effectiveDate?: string;
      type?: string;
    };
    matchScore?: number;
  };
  spGlobal: null;
  moodys: null;
  coverage: string;
}

interface SupplyChainPayload {
  slug: string;
  integrity?: {
    status: string;
    syncedAt?: string;
    scopeNote?: string;
  };
  meta: {
    generatedAt: string;
    lastUpdated: string;
    source: string;
    count: number;
    profileCount: number;
  };
  sectors: {
    sectors: Array<{
      id: string;
      name: string;
      description: string;
      hsCodes: string[];
    }>;
  };
  nodes: TopCompanyNode[];
  profiles: Record<string, CompanyProfile>;
  ratings: {
    meta: {
      generatedAt: string;
      source: string;
      universeCount: number;
      fitchCoverageCount: number;
      notes: string[];
    };
    ratingsBySymbol: Record<string, FitchRatingEntry>;
  };
}

const DEFAULT_LAYERS: Record<string, string> = {
  '-2': 'Upstream Inputs',
  '-1': 'Services & Risk',
  '0': 'Anchor Company',
  '1': 'Channels',
  '2': 'Demand',
};

const KIND_STYLE: Record<string, { fill: string; stroke: string; text: string }> = {
  company: { fill: '#1A2420', stroke: '#7CC494', text: '#F2F3F0' },
  supplier: { fill: '#121821', stroke: '#58A6CE', text: '#DCEBF4' },
  service: { fill: '#181A22', stroke: '#8E88C7', text: '#E2E0F5' },
  channel: { fill: '#1B1D16', stroke: '#B5B86E', text: '#EFF0D5' },
  demand: { fill: '#15201C', stroke: '#5CA374', text: '#D9F0E2' },
  risk: { fill: '#221515', stroke: '#D45B5B', text: '#F5D6D6' },
};

function fmtMcap(v: number): string {
  if (v >= 1e12) return `$${(v / 1e12).toFixed(2)}T`;
  if (v >= 1e9) return `$${(v / 1e9).toFixed(1)}B`;
  return `$${(v / 1e6).toFixed(0)}M`;
}

function getSectorTag(node: TopCompanyNode): string {
  return node.d.split('.')[0]?.trim() || 'Unclassified';
}

export default function SupplyChainApp() {
  const { data, loading, error } = useSystemData<SupplyChainPayload>('supplychain');
  const [selectedSymbol, setSelectedSymbol] = useState<string>('AAPL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sectorFilter, setSectorFilter] = useState<string>('ALL');
  const [coverageFilter, setCoverageFilter] = useState<'ALL' | 'VERIFIED' | 'PENDING' | 'RATED'>('ALL');
  const [selectedNodeId, setSelectedNodeId] = useState<string>('company');

  const companySectors = useMemo(() => {
    if (!data) return ['ALL'];
    const s = new Set<string>();
    data.nodes.forEach((n) => s.add(getSectorTag(n)));
    return ['ALL', ...Array.from(s).sort()];
  }, [data]);

  const coverageStats = useMemo(() => {
    if (!data) return { verified: 0, pending: 0, rated: 0 };
    let verified = 0;
    let pending = 0;
    Object.values(data.profiles).forEach((p) => {
      if (p.category.toLowerCase().includes('pending') || p.links.length === 0) pending += 1;
      else verified += 1;
    });
    return {
      verified,
      pending,
      rated: data.ratings?.meta?.fitchCoverageCount ?? 0,
    };
  }, [data]);

  const filteredCompanies = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.nodes.filter((n) => {
      const prof = data.profiles[n.symbol];
      const isPending = !prof || prof.category.toLowerCase().includes('pending') || prof.links.length === 0;
      const hasFitch = Boolean(data.ratings?.ratingsBySymbol?.[n.symbol]?.fitch);

      if (sectorFilter !== 'ALL' && getSectorTag(n) !== sectorFilter) return false;
      if (coverageFilter === 'VERIFIED' && isPending) return false;
      if (coverageFilter === 'PENDING' && !isPending) return false;
      if (coverageFilter === 'RATED' && !hasFitch) return false;
      if (q) {
        return (
          n.company.toLowerCase().includes(q) ||
          n.symbol.toLowerCase().includes(q) ||
          n.country.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [data, searchQuery, sectorFilter, coverageFilter]);

  const activeCompanyNode = useMemo(() => {
    if (!data) return null;
    return data.nodes.find((n) => n.symbol === selectedSymbol) ?? data.nodes[0] ?? null;
  }, [data, selectedSymbol]);

  const activeProfile = useMemo(() => {
    if (!data || !activeCompanyNode) return null;
    return data.profiles[activeCompanyNode.symbol] ?? null;
  }, [data, activeCompanyNode]);

  const activeRating = useMemo(() => {
    if (!data || !activeCompanyNode) return null;
    return data.ratings?.ratingsBySymbol?.[activeCompanyNode.symbol] ?? null;
  }, [data, activeCompanyNode]);

  // Compute deterministic multi-tier SVG node layout from activeProfile.layers & activeProfile.nodes
  const graphLayout = useMemo(() => {
    if (!activeProfile) return null;
    const layerDefs = activeProfile.layers ?? DEFAULT_LAYERS;
    const tierOrder = [-2, -1, 0, 1, 2];
    const byTier = new Map<number, ProfileNode[]>();
    tierOrder.forEach((t) => byTier.set(t, []));

    for (const node of activeProfile.nodes) {
      const t = tierOrder.includes(node.tier) ? node.tier : 0;
      byTier.get(t)?.push(node);
    }

    const activeTiers = tierOrder.filter((t) => (byTier.get(t)?.length ?? 0) > 0);
    const width = 960;
    const maxNodesInTier = Math.max(1, ...Array.from(byTier.values()).map((a) => a.length));
    const height = Math.max(410, maxNodesInTier * 68 + 90);
    const colPadding = 92;
    const colStep = activeTiers.length > 1 ? (width - colPadding * 2) / (activeTiers.length - 1) : 0;

    const positions = new Map<string, { x: number; y: number; node: ProfileNode }>();
    const columns: Array<{ tier: number; label: string; x: number; count: number }> = [];

    activeTiers.forEach((tier, colIdx) => {
      const x = activeTiers.length === 1 ? width / 2 : colPadding + colIdx * colStep;
      const tierNodes = byTier.get(tier) ?? [];
      columns.push({
        tier,
        label: layerDefs[String(tier)] ?? DEFAULT_LAYERS[String(tier)] ?? `Tier ${tier}`,
        x,
        count: tierNodes.length,
      });

      const usableH = height - 96;
      tierNodes.forEach((node, rowIdx) => {
        const y =
          tierNodes.length === 1
            ? 56 + usableH / 2
            : 64 + (rowIdx / (tierNodes.length - 1)) * (usableH - 24);
        positions.set(node.id, { x, y, node });
      });
    });

    return { width, height, columns, positions };
  }, [activeProfile]);

  const inspectedNode = useMemo(() => {
    if (!activeProfile) return null;
    return activeProfile.nodes.find((n) => n.id === selectedNodeId) ?? activeProfile.nodes[0] ?? null;
  }, [activeProfile, selectedNodeId]);

  const isResearchPending = Boolean(
    activeProfile &&
      (activeProfile.category.toLowerCase().includes('pending') || activeProfile.links.length === 0)
  );

  const handleSelectCompany = (sym: string) => {
    setSelectedSymbol(sym);
    setSelectedNodeId('company');
  };

  return (
    <div className="min-h-screen bg-[#090A0C] pt-16 text-[#F2F3F0]">
      <SystemSubHeader
        slug="supplychain"
        rightSlot={
          data ? (
            <span className="text-white/45">
              {coverageStats.verified}/{data.meta.count} SOURCE-BACKED · {coverageStats.rated} FITCH RATED
            </span>
          ) : null
        }
      />

      {loading && (
        <div className="mx-auto max-w-[1440px] px-5 py-20 font-mono text-xs text-white/50 sm:px-8 lg:px-10">
          LOADING INDUSTRIAL DEPENDENCY GRAPH & CORPORATE PROFILES...
        </div>
      )}

      {error && (
        <div className="mx-auto max-w-[1440px] px-5 py-12 sm:px-8 lg:px-10">
          <div className="border border-[#D44B4B]/40 bg-[#D44B4B]/10 p-5 font-mono text-xs text-[#E88B8B]">
            TELEMETRY ERROR: {error}
          </div>
        </div>
      )}

      {data && activeCompanyNode && activeProfile && (
        <div className="mx-auto max-w-[1440px] space-y-6 px-5 py-6 sm:px-8 lg:px-10">
          {/* Masthead */}
          <div className="border border-white/12 bg-[#0E1014] p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 font-mono text-[10.5px] tracking-[0.15em] text-[#94A392] uppercase">
                  <Network className="h-3.5 w-3.5" />
                  <span>INDUSTRIAL DEPENDENCY GRAPH & CORPORATE INTELLIGENCE WORKBENCH</span>
                </div>
                <h1 className="mt-1.5 text-2xl font-medium tracking-tight text-white">
                  Supply Chain Intelligence — Top 100 Global Corporations
                </h1>
              </div>

              <div className="grid grid-cols-3 gap-2.5 font-mono">
                <div className="border border-white/10 bg-[#090A0C] px-3 py-2">
                  <div className="text-[9.5px] text-white/40 uppercase">Source-Backed</div>
                  <div className="mt-0.5 text-sm font-semibold tabular-nums text-[#7CC494]">
                    {coverageStats.verified} / 100
                  </div>
                </div>
                <div className="border border-white/10 bg-[#090A0C] px-3 py-2">
                  <div className="text-[9.5px] text-white/40 uppercase">Research Gap</div>
                  <div className="mt-0.5 text-sm font-semibold tabular-nums text-[#E6AE5C]">
                    {coverageStats.pending} Pending
                  </div>
                </div>
                <div className="border border-white/10 bg-[#090A0C] px-3 py-2">
                  <div className="text-[9.5px] text-white/40 uppercase">Fitch Ratings</div>
                  <div className="mt-0.5 text-sm font-semibold tabular-nums text-white">
                    {coverageStats.rated} / 100
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Asymmetric Workbench Grid: Left Company Navigator (3 cols) + Right Graph & Dossier (9 cols) */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left Corporate Universe Picker */}
            <aside className="flex flex-col border border-white/12 bg-[#0E1014] lg:col-span-3">
              <div className="space-y-2.5 border-b border-white/10 p-3.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-white/35" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Ticker, company, country..."
                    className="w-full border border-white/12 bg-[#090A0C] py-1.5 pr-3 pl-8 font-mono text-[11px] text-white placeholder:text-white/30 focus:border-[#94A392] focus:outline-none"
                  />
                </div>

                <select
                  aria-label="Filter industrial sector"
                  value={sectorFilter}
                  onChange={(e) => setSectorFilter(e.target.value)}
                  className="w-full border border-white/12 bg-[#090A0C] px-2.5 py-1.5 font-mono text-[10.5px] text-white/80 uppercase focus:outline-none"
                >
                  {companySectors.map((sec) => (
                    <option key={sec} value={sec}>
                      {sec === 'ALL' ? 'ALL INDUSTRIAL SECTORS' : sec}
                    </option>
                  ))}
                </select>

                <div className="grid grid-cols-4 gap-1 font-mono text-[9.5px]">
                  {(['ALL', 'VERIFIED', 'PENDING', 'RATED'] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setCoverageFilter(tab)}
                      className={`border py-1 uppercase ${
                        coverageFilter === tab
                          ? 'border-[#94A392] bg-[#94A392]/20 text-white'
                          : 'border-white/10 bg-[#090A0C] text-white/45 hover:text-white'
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
              </div>

              <div className="max-h-[680px] flex-1 divide-y divide-white/[0.06] overflow-y-auto">
                {filteredCompanies.map((c) => {
                  const prof = data.profiles[c.symbol];
                  const pending = !prof || prof.links.length === 0;
                  const fitch = data.ratings?.ratingsBySymbol?.[c.symbol]?.fitch;
                  const active = c.symbol === activeCompanyNode.symbol;
                  return (
                    <button
                      key={c.symbol}
                      type="button"
                      onClick={() => handleSelectCompany(c.symbol)}
                      className={`w-full px-3.5 py-2.5 text-left transition-colors ${
                        active ? 'bg-white/[0.09]' : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 font-mono text-[10.5px]">
                        <span className="font-semibold text-white">
                          #{c.rank} {c.symbol}
                        </span>
                        <span className="tabular-nums text-white/60">{fmtMcap(c.marketcap)}</span>
                      </div>
                      <div className="mt-0.5 truncate text-xs text-white/80">{c.company}</div>
                      <div className="mt-1 flex items-center justify-between gap-1 font-mono text-[9.5px]">
                        <span className="truncate text-white/40">{c.country}</span>
                        <div className="flex shrink-0 items-center gap-1">
                          {fitch?.longTerm?.code && (
                            <span className="border border-[#58A6CE]/40 bg-[#58A6CE]/10 px-1 text-[#89C7E8]">
                              {fitch.longTerm.code}
                            </span>
                          )}
                          {pending ? (
                            <span className="border border-[#D4943A]/40 bg-[#D4943A]/10 px-1 text-[#E6AE5C]">
                              GAP
                            </span>
                          ) : (
                            <span className="border border-[#5CA374]/35 bg-[#5CA374]/10 px-1 text-[#7CC494]">
                              {prof.nodes.length}N
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </aside>

            {/* Right Multi-Tier Network Diagram + Corporate Dossier */}
            <div className="space-y-5 lg:col-span-9">
              {/* Selected Company Header + Fitch Credit Rating Badge */}
              <div className="grid grid-cols-1 gap-4 border border-white/12 bg-[#0E1014] p-5 md:grid-cols-12">
                <div className="md:col-span-8">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[10.5px] text-white/50 uppercase">
                    <Building2 className="h-3.5 w-3.5 text-[#94A392]" />
                    <span>RANK #{activeCompanyNode.rank}</span>
                    <span>·</span>
                    <span>{activeCompanyNode.country}</span>
                    <span>·</span>
                    <span>{getSectorTag(activeCompanyNode)}</span>
                  </div>
                  <h2 className="mt-1.5 text-xl font-medium text-white">
                    {activeCompanyNode.company}{' '}
                    <span className="font-mono text-sm text-white/50">({activeCompanyNode.symbol})</span>
                  </h2>
                  <p className="mt-1 font-mono text-xs text-[#94A392]">
                    {activeProfile.category} · MARKET CAP {fmtMcap(activeCompanyNode.marketcap)}
                  </p>
                </div>

                {/* Fitch Rating Badge */}
                <div className="border border-white/12 bg-[#090A0C] p-3.5 font-mono md:col-span-4">
                  <div className="flex items-center justify-between text-[10px] text-white/45 uppercase">
                    <span>Fitch Credit Rating</span>
                    <ShieldCheck className="h-3.5 w-3.5 text-[#58A6CE]" />
                  </div>
                  {activeRating?.fitch ? (
                    <div className="mt-1.5">
                      <div className="flex items-baseline gap-2.5">
                        <span className="text-xl font-semibold text-[#89C7E8]">
                          {activeRating.fitch.longTerm?.code ?? 'NR'}
                        </span>
                        {activeRating.fitch.shortTerm?.code && (
                          <span className="text-xs text-white/60">
                            ST: {activeRating.fitch.shortTerm.code}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[10px] text-white/60">
                        {activeRating.fitch.longTerm?.outlook ?? 'Outlook not reported'}
                      </div>
                      <div className="mt-1 text-[9.5px] text-white/35">
                        {activeRating.fitch.entityName}
                        {activeRating.fitch.matchScore
                          ? ` · MATCH ${activeRating.fitch.matchScore.toFixed(0)}%`
                          : ''}
                      </div>
                    </div>
                  ) : (
                    <div className="mt-2 text-[11px] text-white/45">
                      NOT COVERED IN FITCH PUBLIC SEARCH SNAPSHOT
                      <div className="mt-1 text-[9.5px] text-white/30">
                        S&amp;P / MOODY&apos;S: PLACEHOLDER ONLY
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Explicit Research-Gap Disclosure for Pending Profiles */}
              {isResearchPending && (
                <div className="border border-[#D4943A]/45 bg-[#D4943A]/[0.08] p-4 font-mono text-xs text-[#E6AE5C]">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <div className="space-y-1">
                      <div className="font-semibold uppercase">
                        EXPLICIT RESEARCH GAP // UNVERIFIED LINKS WITHHELD
                      </div>
                      <p className="font-sans text-xs leading-relaxed text-white/80">
                        {activeCompanyNode.company} ({activeCompanyNode.symbol}) currently has no
                        source-verified supplier or downstream dependency filings published in this
                        workspace. Unverified links have been intentionally omitted rather than
                        inferred.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Custom SVG Multi-Tier Supply Network Diagram */}
              {graphLayout && (
                <div className="border border-white/12 bg-[#0E1014]">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-2.5 font-mono text-[10.5px]">
                    <div className="flex items-center gap-2 text-white/80 uppercase">
                      <Layers className="h-3.5 w-3.5 text-[#94A392]" />
                      <span>
                        MULTI-TIER DEPENDENCY TOPOLOGY ({activeProfile.nodes.length} NODES ·{' '}
                        {activeProfile.links.length} VERIFIED EDGES)
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-[10px] text-white/50">
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 bg-[#58A6CE]" /> Supplier
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 bg-[#8E88C7]" /> Service
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 bg-[#7CC494]" /> Anchor
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 bg-[#B5B86E]" /> Channel
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 bg-[#D45B5B]" /> Risk
                      </span>
                    </div>
                  </div>

                  <div className="overflow-x-auto bg-[#090A0C] p-3">
                    <svg
                      viewBox={`0 0 ${graphLayout.width} ${graphLayout.height}`}
                      className="min-w-[720px] w-full"
                      role="img"
                      aria-label={`${activeCompanyNode.company} Multi-Tier Supply Network`}
                    >
                      {/* Tier column guidelines & headers */}
                      {graphLayout.columns.map((col) => (
                        <g key={col.tier}>
                          <line
                            x1={col.x}
                            y1={36}
                            x2={col.x}
                            y2={graphLayout.height - 16}
                            stroke="rgba(255,255,255,0.06)"
                            strokeDasharray="3 4"
                          />
                          <text
                            x={col.x}
                            y={22}
                            textAnchor="middle"
                            fill="rgba(255,255,255,0.5)"
                            fontSize="10"
                            fontFamily="IBM Plex Mono, monospace"
                          >
                            {`T${col.tier >= 0 ? `+${col.tier}` : col.tier} · ${col.label.toUpperCase()}`}
                          </text>
                        </g>
                      ))}

                      {/* Curved Bezier Dependency Edges */}
                      {activeProfile.links.map((lk, i) => {
                        const from = graphLayout.positions.get(lk.s);
                        const to = graphLayout.positions.get(lk.t);
                        if (!from || !to) return null;
                        const isHighlighted =
                          selectedNodeId === lk.s || selectedNodeId === lk.t;
                        const midX = (from.x + to.x) / 2;
                        const d = `M ${from.x} ${from.y} C ${midX} ${from.y}, ${midX} ${to.y}, ${to.x} ${to.y}`;
                        const edgeColor =
                          lk.k.includes('risk')
                            ? '#D45B5B'
                            : lk.k.includes('supplier')
                            ? '#58A6CE'
                            : lk.k.includes('demand') || lk.k.includes('channel')
                            ? '#7CC494'
                            : '#8E88C7';
                        return (
                          <path
                            key={`${lk.s}-${lk.t}-${i}`}
                            d={d}
                            fill="none"
                            stroke={edgeColor}
                            strokeWidth={isHighlighted ? 2.2 : 1.15}
                            strokeOpacity={isHighlighted ? 0.9 : 0.32}
                          />
                        );
                      })}

                      {/* Interactive Nodes */}
                      {Array.from(graphLayout.positions.values()).map(({ x, y, node }) => {
                        const st = KIND_STYLE[node.kind] ?? KIND_STYLE.service;
                        const isSelected = inspectedNode?.id === node.id;
                        const titleLine = node.l.split('\n')[0];
                        const shortLabel =
                          titleLine.length > 22 ? `${titleLine.slice(0, 20)}…` : titleLine;
                        const boxW = node.kind === 'company' ? 154 : 144;
                        const boxH = node.kind === 'company' ? 46 : 38;

                        return (
                          <g
                            key={node.id}
                            transform={`translate(${x - boxW / 2}, ${y - boxH / 2})`}
                            onClick={() => setSelectedNodeId(node.id)}
                            className="cursor-pointer"
                          >
                            <rect
                              width={boxW}
                              height={boxH}
                              fill={st.fill}
                              stroke={isSelected ? '#F2F3F0' : st.stroke}
                              strokeWidth={isSelected ? 2 : 1}
                            />
                            <text
                              x={8}
                              y={16}
                              fill={st.text}
                              fontSize="10.5"
                              fontWeight={node.kind === 'company' ? '600' : '500'}
                              fontFamily="IBM Plex Mono, monospace"
                            >
                              {shortLabel}
                            </text>
                            <text
                              x={8}
                              y={30}
                              fill="rgba(255,255,255,0.48)"
                              fontSize="8.5"
                              fontFamily="IBM Plex Mono, monospace"
                            >
                              {`${node.kind.toUpperCase()} · ${node.c || 'GLOBAL'}`}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                </div>
              )}

              {/* Bottom Split: Node Evidence Inspector + Source Citations & Disclosure */}
              <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
                {/* Node Evidence Inspector */}
                <div className="border border-white/12 bg-[#0E1014] p-4 md:col-span-5">
                  <div className="font-mono text-[10px] tracking-[0.14em] text-white/45 uppercase">
                    SELECTED NODE INSPECTOR
                  </div>
                  {inspectedNode ? (
                    <div className="mt-2.5 space-y-2.5">
                      <div className="text-sm font-medium text-white">
                        {inspectedNode.l.split('\n')[0]}
                      </div>
                      <p className="text-xs leading-relaxed text-white/75">{inspectedNode.d}</p>
                      <p className="font-mono text-[11px] text-white/55">{inspectedNode.s}</p>
                      <div className="flex flex-wrap gap-2 pt-1 font-mono text-[10px]">
                        <span className="border border-white/15 bg-[#090A0C] px-2 py-0.5 text-white/75 uppercase">
                          TIER {inspectedNode.tier} · {inspectedNode.kind}
                        </span>
                        {inspectedNode.confidence && (
                          <span className="border border-[#5CA374]/35 bg-[#5CA374]/10 px-2 py-0.5 text-[#7CC494]">
                            {inspectedNode.confidence}
                          </span>
                        )}
                      </div>
                    </div>
                  ) : null}
                </div>

                {/* Source Citations Ledger */}
                <div className="border border-white/12 bg-[#0E1014] p-4 md:col-span-7">
                  <div className="flex items-center justify-between font-mono text-[10px] tracking-[0.14em] text-white/45 uppercase">
                    <span className="inline-flex items-center gap-1.5">
                      <FileText className="h-3.5 w-3.5 text-[#94A392]" />
                      <span>SOURCE CITATIONS ({activeProfile.sources.length})</span>
                    </span>
                    <span>UPDATED {formatUtcStamp(data.meta.generatedAt)}</span>
                  </div>

                  {activeProfile.sources.length > 0 ? (
                    <div className="mt-3 space-y-2">
                      {activeProfile.sources.map((src) => (
                        <a
                          key={src.id}
                          href={src.url}
                          target="_blank"
                          rel="noreferrer"
                          className="block border border-white/10 bg-[#090A0C] p-3 transition-colors hover:border-white/30"
                        >
                          <div className="flex items-center justify-between gap-2 font-mono text-xs text-white">
                            <span>{src.title}</span>
                            <ExternalLink className="h-3.5 w-3.5 shrink-0 text-white/45" />
                          </div>
                          <p className="mt-1 text-[11px] leading-snug text-white/55">{src.note}</p>
                        </a>
                      ))}
                    </div>
                  ) : (
                    <div className="mt-3 border border-white/10 bg-[#090A0C] p-3 font-mono text-[11px] text-white/45">
                      NO CORPORATE FILING CITATIONS ATTACHED YET FOR {activeCompanyNode.symbol}.
                    </div>
                  )}

                  {/* Workspace Ratings Coverage Disclosure */}
                  {data.ratings?.meta?.notes?.length > 0 && (
                    <div className="mt-3 border-t border-white/10 pt-2.5 font-mono text-[10px] text-white/40">
                      {data.ratings.meta.notes.join(' · ')}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
