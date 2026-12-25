import { useMemo, useState } from 'react';
import {
  Globe2,
  Layers,
  Plus,
  X,
  Search,
  Database,
  TrendingUp,
  TrendingDown,
  MapPin,
  Scale,
  AlertCircle,
} from 'lucide-react';
import { useSystemData } from '../../hooks/useSystemData';
import { SystemSubHeader } from '../../components/viz/SystemHeaderBar';
import { TacticalMap, type MapMarker } from '../../components/viz/TacticalMap';
import { Sparkline } from '../../components/viz/TelemetryCharts';
import { CountryCrossLinkBar } from '../../components/viz/CountryCrossLinkBar';
import { formatUtcStamp } from '../../lib/dataIntegrity';

interface GlobalCountry {
  id: string;
  slug: string;
  iso2: string;
  iso3: string;
  name: string;
  flag: string;
  capital: string;
  region: string;
  subregion: string;
  latitude: number;
  longitude: number;
  currencyCode: string;
  currencyName: string;
  creditRating: string;
  blocs: string[];
  showcase: boolean;
  trendProfile: string;
}

interface WbObservation {
  entityId: string;
  indicatorId: string;
  year: number;
  value: number;
  sourceId: string;
}

interface EconMapPayload {
  slug: string;
  integrity?: {
    status: string;
    syncedAt?: string;
    scopeNote?: string;
  };
  globalCountries: GlobalCountry[];
  worldBankCore: {
    schemaVersion: string;
    generatedAt: string;
    latestYear: number;
    historyYears: number[];
    observations: WbObservation[];
  };
}

interface CoreEconomyMeta {
  slug: string;
  iso2: string;
  iso3: string;
  name: string;
  capital: string;
  region: string;
  lat: number;
  lon: number;
}

/**
 * Verified capital coordinates for the 28 World Bank Core Series economies
 * published inside worldBankCore.observations (stored separately from the 189 globalCountries rows).
 */
const CORE_ECONOMY_CATALOG: CoreEconomyMeta[] = [
  { slug: 'united-states', iso2: 'US', iso3: 'USA', name: 'United States', capital: 'Washington, D.C.', region: 'North America', lat: 38.9072, lon: -77.0369 },
  { slug: 'canada', iso2: 'CA', iso3: 'CAN', name: 'Canada', capital: 'Ottawa', region: 'North America', lat: 45.4215, lon: -75.6972 },
  { slug: 'mexico', iso2: 'MX', iso3: 'MEX', name: 'Mexico', capital: 'Mexico City', region: 'Latin America', lat: 19.4326, lon: -99.1332 },
  { slug: 'brazil', iso2: 'BR', iso3: 'BRA', name: 'Brazil', capital: 'Brasília', region: 'Latin America', lat: -15.7975, lon: -47.8919 },
  { slug: 'argentina', iso2: 'AR', iso3: 'ARG', name: 'Argentina', capital: 'Buenos Aires', region: 'Latin America', lat: -34.6037, lon: -58.3816 },
  { slug: 'chile', iso2: 'CL', iso3: 'CHL', name: 'Chile', capital: 'Santiago', region: 'Latin America', lat: -33.4489, lon: -70.6693 },
  { slug: 'germany', iso2: 'DE', iso3: 'DEU', name: 'Germany', capital: 'Berlin', region: 'Europe & Central Asia', lat: 52.52, lon: 13.405 },
  { slug: 'france', iso2: 'FR', iso3: 'FRA', name: 'France', capital: 'Paris', region: 'Europe & Central Asia', lat: 48.8566, lon: 2.3522 },
  { slug: 'united-kingdom', iso2: 'GB', iso3: 'GBR', name: 'United Kingdom', capital: 'London', region: 'Europe & Central Asia', lat: 51.5074, lon: -0.1278 },
  { slug: 'italy', iso2: 'IT', iso3: 'ITA', name: 'Italy', capital: 'Rome', region: 'Europe & Central Asia', lat: 41.9028, lon: 12.4964 },
  { slug: 'spain', iso2: 'ES', iso3: 'ESP', name: 'Spain', capital: 'Madrid', region: 'Europe & Central Asia', lat: 40.4168, lon: -3.7038 },
  { slug: 'poland', iso2: 'PL', iso3: 'POL', name: 'Poland', capital: 'Warsaw', region: 'Europe & Central Asia', lat: 52.2297, lon: 21.0122 },
  { slug: 'sweden', iso2: 'SE', iso3: 'SWE', name: 'Sweden', capital: 'Stockholm', region: 'Europe & Central Asia', lat: 59.3293, lon: 18.0686 },
  { slug: 'turkiye', iso2: 'TR', iso3: 'TUR', name: 'Türkiye', capital: 'Ankara', region: 'Europe & Central Asia', lat: 39.9334, lon: 32.8597 },
  { slug: 'russia', iso2: 'RU', iso3: 'RUS', name: 'Russia', capital: 'Moscow', region: 'Europe & Central Asia', lat: 55.7558, lon: 37.6173 },
  { slug: 'saudi-arabia', iso2: 'SA', iso3: 'SAU', name: 'Saudi Arabia', capital: 'Riyadh', region: 'Middle East & North Africa', lat: 24.7136, lon: 46.6753 },
  { slug: 'united-arab-emirates', iso2: 'AE', iso3: 'ARE', name: 'United Arab Emirates', capital: 'Abu Dhabi', region: 'Middle East & North Africa', lat: 24.4539, lon: 54.3773 },
  { slug: 'egypt', iso2: 'EG', iso3: 'EGY', name: 'Egypt', capital: 'Cairo', region: 'Middle East & North Africa', lat: 30.0444, lon: 31.2357 },
  { slug: 'south-africa', iso2: 'ZA', iso3: 'ZAF', name: 'South Africa', capital: 'Pretoria', region: 'Sub-Saharan Africa', lat: -25.7479, lon: 28.2293 },
  { slug: 'nigeria', iso2: 'NG', iso3: 'NGA', name: 'Nigeria', capital: 'Abuja', region: 'Sub-Saharan Africa', lat: 9.0765, lon: 7.3986 },
  { slug: 'india', iso2: 'IN', iso3: 'IND', name: 'India', capital: 'New Delhi', region: 'South Asia', lat: 28.6139, lon: 77.209 },
  { slug: 'china', iso2: 'CN', iso3: 'CHN', name: 'China', capital: 'Beijing', region: 'East Asia & Pacific', lat: 39.9042, lon: 116.4074 },
  { slug: 'indonesia', iso2: 'ID', iso3: 'IDN', name: 'Indonesia', capital: 'Jakarta', region: 'East Asia & Pacific', lat: -6.2088, lon: 106.8456 },
  { slug: 'japan', iso2: 'JP', iso3: 'JPN', name: 'Japan', capital: 'Tokyo', region: 'East Asia & Pacific', lat: 35.6762, lon: 139.6503 },
  { slug: 'south-korea', iso2: 'KR', iso3: 'KOR', name: 'South Korea', capital: 'Seoul', region: 'East Asia & Pacific', lat: 37.5665, lon: 126.978 },
  { slug: 'australia', iso2: 'AU', iso3: 'AUS', name: 'Australia', capital: 'Canberra', region: 'East Asia & Pacific', lat: -35.2809, lon: 149.13 },
  { slug: 'vietnam', iso2: 'VN', iso3: 'VNM', name: 'Vietnam', capital: 'Hanoi', region: 'East Asia & Pacific', lat: 21.0285, lon: 105.8542 },
  { slug: 'thailand', iso2: 'TH', iso3: 'THA', name: 'Thailand', capital: 'Bangkok', region: 'East Asia & Pacific', lat: 13.7563, lon: 100.5018 },
];

interface IndicatorDef {
  id: string;
  label: string;
  short: string;
  group: 'Macro' | 'Prices & Labor' | 'Trade & Policy' | 'Structural';
  format: (v: number) => string;
  higherIsRisk?: boolean;
}

const INDICATOR_DEFS: IndicatorDef[] = [
  { id: 'gdp-current-usd', label: 'GDP (Current USD)', short: 'GDP', group: 'Macro', format: formatUsdCompact },
  { id: 'gdp-growth', label: 'GDP Growth (%)', short: 'GDP Δ%', group: 'Macro', format: (v) => `${v.toFixed(1)}%` },
  { id: 'gdp-per-capita', label: 'GDP per Capita (USD)', short: 'GDP/Cap', group: 'Macro', format: (v) => `$${Math.round(v).toLocaleString('en-US')}` },
  { id: 'inflation-cpi', label: 'CPI Inflation (%)', short: 'CPI', group: 'Prices & Labor', format: (v) => `${v.toFixed(1)}%`, higherIsRisk: true },
  { id: 'unemployment', label: 'Unemployment (%)', short: 'Unemp', group: 'Prices & Labor', format: (v) => `${v.toFixed(1)}%`, higherIsRisk: true },
  { id: 'policy-rate', label: 'Policy Interest Rate (%)', short: 'Policy Rate', group: 'Trade & Policy', format: (v) => `${v.toFixed(2)}%`, higherIsRisk: true },
  { id: 'debt-to-gdp', label: 'Public Debt (% GDP)', short: 'Debt/GDP', group: 'Trade & Policy', format: (v) => `${v.toFixed(1)}%`, higherIsRisk: true },
  { id: 'exports-usd', label: 'Exports (USD)', short: 'Exports', group: 'Trade & Policy', format: formatUsdCompact },
  { id: 'imports-usd', label: 'Imports (USD)', short: 'Imports', group: 'Trade & Policy', format: formatUsdCompact },
  { id: 'population', label: 'Population', short: 'Pop', group: 'Structural', format: formatCountCompact },
  { id: 'renewables-share', label: 'Renewables Share (%)', short: 'Renewables', group: 'Structural', format: (v) => `${v.toFixed(1)}%` },
  { id: 'emissions-per-capita', label: 'CO₂ / Capita (t)', short: 'CO₂/Cap', group: 'Structural', format: (v) => `${v.toFixed(1)}t`, higherIsRisk: true },
  { id: 'logistics-score', label: 'Logistics Index', short: 'Logistics', group: 'Structural', format: (v) => v.toFixed(2) },
  { id: 'internet-penetration', label: 'Internet Penetration (%)', short: 'Internet', group: 'Structural', format: (v) => `${v.toFixed(1)}%` },
  { id: 'urbanization', label: 'Urbanization (%)', short: 'Urban', group: 'Structural', format: (v) => `${v.toFixed(1)}%` },
  { id: 'gini', label: 'Gini Coefficient', short: 'Gini', group: 'Prices & Labor', format: (v) => v.toFixed(1), higherIsRisk: true },
  { id: 'inflation-ppi', label: 'PPI Inflation (%)', short: 'PPI', group: 'Prices & Labor', format: (v) => `${v.toFixed(1)}%`, higherIsRisk: true },
  { id: 'labor-force-participation', label: 'Labor Participation (%)', short: 'Labor Part.', group: 'Prices & Labor', format: (v) => `${v.toFixed(1)}%` },
  { id: 'exchange-rate', label: 'FX Rate (Local / USD)', short: 'FX/USD', group: 'Trade & Policy', format: (v) => v.toFixed(2) },
  { id: 'median-age', label: 'Median Age (yrs)', short: 'Med. Age', group: 'Structural', format: (v) => `${v.toFixed(1)}y` },
  { id: 'fertility', label: 'Fertility Rate', short: 'Fertility', group: 'Structural', format: (v) => v.toFixed(2) },
  { id: 'electricity-access', label: 'Electricity Access (%)', short: 'Elec.', group: 'Structural', format: (v) => `${v.toFixed(1)}%` },
  { id: 'business-climate', label: 'Business Climate Score', short: 'Biz Climate', group: 'Structural', format: (v) => v.toFixed(1) },
];

const COMPARE_PALETTE = ['#7CC494', '#58A6CE', '#E6AE5C', '#D46B6B'];

function formatUsdCompact(v: number): string {
  const abs = Math.abs(v);
  if (abs >= 1e12) return `$${(v / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `$${(v / 1e9).toFixed(1)}B`;
  if (abs >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
  return `$${v.toFixed(0)}`;
}

function formatCountCompact(v: number): string {
  if (v >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `${(v / 1e6).toFixed(1)}M`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
  return v.toFixed(0);
}

interface UnifiedEntity {
  slug: string;
  iso2: string;
  iso3: string;
  name: string;
  capital: string;
  region: string;
  subregion: string;
  lat: number;
  lon: number;
  hasCoreSeries: boolean;
  creditRating: string;
  trendProfile: string;
  flag: string;
}

export default function EconMapApp() {
  const { data, loading, error } = useSystemData<EconMapPayload>('econmap');
  const [selectedIndicator, setSelectedIndicator] = useState<string>('gdp-current-usd');
  const [layerMode, setLayerMode] = useState<'core' | 'all'>('all');
  const [selectedSlug, setSelectedSlug] = useState<string>('turkiye');
  const [compareBasket, setCompareBasket] = useState<string[]>([
    'united-states',
    'germany',
    'turkiye',
    'japan',
  ]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [regionFilter, setRegionFilter] = useState<string>('ALL');

  const indicatorMap = useMemo(() => {
    const map = new Map<string, IndicatorDef>();
    INDICATOR_DEFS.forEach((d) => map.set(d.id, d));
    return map;
  }, []);

  // Index observations: entityId -> indicatorId -> sorted WbObservation[]
  const obsIndex = useMemo(() => {
    const idx = new Map<string, Map<string, WbObservation[]>>();
    if (!data?.worldBankCore?.observations) return idx;
    for (const obs of data.worldBankCore.observations) {
      let byInd = idx.get(obs.entityId);
      if (!byInd) {
        byInd = new Map<string, WbObservation[]>();
        idx.set(obs.entityId, byInd);
      }
      let arr = byInd.get(obs.indicatorId);
      if (!arr) {
        arr = [];
        byInd.set(obs.indicatorId, arr);
      }
      arr.push(obs);
    }
    for (const byInd of idx.values()) {
      for (const arr of byInd.values()) {
        arr.sort((a, b) => a.year - b.year);
      }
    }
    return idx;
  }, [data]);

  // Unified 217-jurisdiction catalog (28 Core Series + 189 Global Atlas countries)
  const entities = useMemo<UnifiedEntity[]>(() => {
    if (!data) return [];
    const seen = new Set<string>();
    const list: UnifiedEntity[] = [];

    for (const c of CORE_ECONOMY_CATALOG) {
      if (obsIndex.has(c.slug)) {
        seen.add(c.slug);
        list.push({
          slug: c.slug,
          iso2: c.iso2,
          iso3: c.iso3,
          name: c.name,
          capital: c.capital,
          region: c.region,
          subregion: 'World Bank Core 28',
          lat: c.lat,
          lon: c.lon,
          hasCoreSeries: true,
          creditRating: 'CORE SERIES',
          trendProfile: 'world-bank-core',
          flag: '',
        });
      }
    }

    for (const g of data.globalCountries) {
      if (seen.has(g.slug)) continue;
      seen.add(g.slug);
      list.push({
        slug: g.slug,
        iso2: g.iso2,
        iso3: g.iso3,
        name: g.name,
        capital: g.capital || '—',
        region: (g.region || 'Unclassified').trim(),
        subregion: (g.subregion || '').trim(),
        lat: g.latitude,
        lon: g.longitude,
        hasCoreSeries: obsIndex.has(g.slug),
        creditRating: g.creditRating || 'NR',
        trendProfile: g.trendProfile || 'global',
        flag: g.flag || '',
      });
    }

    return list;
  }, [data, obsIndex]);

  const entityBySlug = useMemo(() => {
    const m = new Map<string, UnifiedEntity>();
    entities.forEach((e) => m.set(e.slug, e));
    return m;
  }, [entities]);

  const regions = useMemo(() => {
    const s = new Set<string>();
    entities.forEach((e) => {
      if (e.region) s.add(e.region);
    });
    return ['ALL', ...Array.from(s).sort()];
  }, [entities]);

  const activeIndicator = indicatorMap.get(selectedIndicator) ?? INDICATOR_DEFS[0];

  // Min / max of active indicator across latest year for marker color scale
  const activeStats = useMemo(() => {
    const vals: number[] = [];
    for (const byInd of obsIndex.values()) {
      const series = byInd.get(selectedIndicator);
      if (series && series.length > 0) {
        vals.push(series[series.length - 1].value);
      }
    }
    if (vals.length === 0) return { min: 0, max: 1, count: 0 };
    return { min: Math.min(...vals), max: Math.max(...vals), count: vals.length };
  }, [obsIndex, selectedIndicator]);

  const filteredEntities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entities.filter((e) => {
      if (layerMode === 'core' && !e.hasCoreSeries) return false;
      if (regionFilter !== 'ALL' && e.region !== regionFilter) return false;
      if (q) {
        return (
          e.name.toLowerCase().includes(q) ||
          e.iso2.toLowerCase().includes(q) ||
          e.iso3.toLowerCase().includes(q) ||
          e.capital.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [entities, layerMode, regionFilter, searchQuery]);

  const mapMarkers = useMemo<MapMarker[]>(() => {
    const span = activeStats.max - activeStats.min || 1;
    return filteredEntities
      .filter((e) => Number.isFinite(e.lat) && Number.isFinite(e.lon) && !(e.lat === 0 && e.lon === 0))
      .map((e) => {
        const series = obsIndex.get(e.slug)?.get(selectedIndicator);
        const latest = series && series.length > 0 ? series[series.length - 1] : null;
        let color = '#475569';
        let size = 7;
        let detail = `${e.region} · Atlas Metadata Only`;

        if (latest) {
          const norm = Math.max(0, Math.min(1, (latest.value - activeStats.min) / span));
          if (activeIndicator.higherIsRisk) {
            color = norm > 0.66 ? '#D44B4B' : norm > 0.33 ? '#D4943A' : '#5CA374';
          } else {
            color = norm > 0.66 ? '#7CC494' : norm > 0.33 ? '#58A6CE' : '#8C9EB0';
          }
          size = 10 + Math.round(norm * 6);
          detail = `${activeIndicator.short} (${latest.year}): ${activeIndicator.format(latest.value)}`;
        }

        if (compareBasket.includes(e.slug)) {
          const bIdx = compareBasket.indexOf(e.slug);
          color = COMPARE_PALETTE[bIdx % COMPARE_PALETTE.length];
          size = Math.max(size, 13);
        }

        return {
          id: e.slug,
          label: `${e.name} (${e.iso3})`,
          lon: e.lon,
          lat: e.lat,
          color,
          size,
          detail,
        };
      });
  }, [filteredEntities, obsIndex, selectedIndicator, activeStats, activeIndicator, compareBasket]);

  const selectedEntity = entityBySlug.get(selectedSlug) ?? entities[0] ?? null;
  const selectedSeriesMap = selectedEntity ? obsIndex.get(selectedEntity.slug) : undefined;

  const toggleCompare = (slug: string) => {
    setCompareBasket((prev) => {
      if (prev.includes(slug)) return prev.filter((s) => s !== slug);
      if (prev.length >= 4) return [...prev.slice(1), slug];
      return [...prev, slug];
    });
  };

  const quickIndicatorIds = [
    'gdp-current-usd',
    'gdp-growth',
    'inflation-cpi',
    'unemployment',
    'policy-rate',
    'debt-to-gdp',
    'exports-usd',
    'renewables-share',
  ];

  return (
    <div className="min-h-screen bg-[#090A0C] pt-16 text-[#F2F3F0]">
      <SystemSubHeader
        slug="econmap"
        rightSlot={
          data ? (
            <span className="text-white/45">
              WB CORE {data.worldBankCore.latestYear} · {data.worldBankCore.observations.length.toLocaleString('en-US')} OBS
            </span>
          ) : null
        }
      />

      {loading && (
        <div className="mx-auto max-w-[1440px] px-5 py-20 font-mono text-xs text-white/50 sm:px-8 lg:px-10">
          LOADING TACTICAL ECONOMIC ATLAS PAYLOAD...
        </div>
      )}

      {error && (
        <div className="mx-auto max-w-[1440px] px-5 py-12 sm:px-8 lg:px-10">
          <div className="border border-[#D44B4B]/40 bg-[#D44B4B]/10 p-5 font-mono text-xs text-[#E88B8B]">
            TELEMETRY ERROR: {error}
          </div>
        </div>
      )}

      {data && (
        <div className="mx-auto max-w-[1440px] space-y-6 px-5 py-6 sm:px-8 lg:px-10">
          {/* Top Command Header & Indicator Selector Ribbon */}
          <div className="border border-white/12 bg-[#0E1014] p-5">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4">
              <div>
                <div className="flex items-center gap-2 font-mono text-[10.5px] tracking-[0.16em] text-[#8C9EB0] uppercase">
                  <Globe2 className="h-3.5 w-3.5" />
                  <span>MULTI-LAYER TACTICAL ECONOMIC ATLAS // ZERO SYNTHETIC SERIES</span>
                </div>
                <h1 className="mt-1.5 text-2xl font-medium tracking-tight text-[#F2F3F0]">
                  EconMap — Global Macro & Jurisdiction Telemetry
                </h1>
              </div>

              <div className="grid grid-cols-2 gap-3 font-mono sm:grid-cols-4">
                <div className="border border-white/10 bg-[#090A0C] px-3 py-2">
                  <div className="text-[9.5px] text-white/40 uppercase">Atlas Jurisdictions</div>
                  <div className="mt-0.5 text-sm font-semibold tabular-nums text-white">
                    {data.globalCountries.length} + {CORE_ECONOMY_CATALOG.length}
                  </div>
                </div>
                <div className="border border-white/10 bg-[#090A0C] px-3 py-2">
                  <div className="text-[9.5px] text-white/40 uppercase">WB Observations</div>
                  <div className="mt-0.5 text-sm font-semibold tabular-nums text-[#7CC494]">
                    {data.worldBankCore.observations.length.toLocaleString('en-US')}
                  </div>
                </div>
                <div className="border border-white/10 bg-[#090A0C] px-3 py-2">
                  <div className="text-[9.5px] text-white/40 uppercase">History Window</div>
                  <div className="mt-0.5 text-sm font-semibold tabular-nums text-white">
                    {data.worldBankCore.historyYears[0]}–{data.worldBankCore.latestYear}
                  </div>
                </div>
                <div className="border border-white/10 bg-[#090A0C] px-3 py-2">
                  <div className="text-[9.5px] text-white/40 uppercase">Synced</div>
                  <div className="mt-0.5 text-[11px] font-medium tabular-nums text-white/75">
                    {formatUtcStamp(data.integrity?.syncedAt ?? data.worldBankCore.generatedAt)}
                  </div>
                </div>
              </div>
            </div>

            {/* Indicator & Layer Controls */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {quickIndicatorIds.map((id) => {
                  const def = indicatorMap.get(id);
                  if (!def) return null;
                  const active = selectedIndicator === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setSelectedIndicator(id)}
                      className={`border px-2.5 py-1 font-mono text-[11px] uppercase transition-colors ${
                        active
                          ? 'border-[#8C9EB0] bg-[#8C9EB0]/20 text-white'
                          : 'border-white/10 bg-[#090A0C] text-white/55 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      {def.short}
                    </button>
                  );
                })}
                <select
                  aria-label="All Economic Indicators"
                  value={selectedIndicator}
                  onChange={(e) => setSelectedIndicator(e.target.value)}
                  className="border border-white/15 bg-[#090A0C] px-2.5 py-1 font-mono text-[11px] text-white/85 uppercase focus:border-[#8C9EB0] focus:outline-none"
                >
                  {INDICATOR_DEFS.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.group.toUpperCase()} · {d.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex border border-white/12 bg-[#090A0C]">
                  <button
                    type="button"
                    onClick={() => setLayerMode('core')}
                    className={`px-2.5 py-1 font-mono text-[10.5px] uppercase ${
                      layerMode === 'core' ? 'bg-white/12 text-white' : 'text-white/45 hover:text-white'
                    }`}
                  >
                    WB Core ({CORE_ECONOMY_CATALOG.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setLayerMode('all')}
                    className={`px-2.5 py-1 font-mono text-[10.5px] uppercase ${
                      layerMode === 'all' ? 'bg-white/12 text-white' : 'text-white/45 hover:text-white'
                    }`}
                  >
                    All Atlas ({entities.length})
                  </button>
                </div>

                <select
                  aria-label="Filter Region"
                  value={regionFilter}
                  onChange={(e) => setRegionFilter(e.target.value)}
                  className="border border-white/12 bg-[#090A0C] px-2.5 py-1 font-mono text-[10.5px] text-white/75 uppercase focus:outline-none"
                >
                  {regions.map((r) => (
                    <option key={r} value={r}>
                      {r === 'ALL' ? 'ALL REGIONS' : r}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Main Atlas Workspace: Left Tactical Map + Directory / Right Country Dossier Drawer */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left 8 Cols: Tactical Map + Searchable Jurisdiction Strip */}
            <div className="space-y-4 lg:col-span-8">
              <div className="relative border border-white/12 bg-[#0E1014]">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-2.5 font-mono text-[10.5px]">
                  <div className="flex items-center gap-2 text-white/80 uppercase">
                    <Layers className="h-3.5 w-3.5 text-[#8C9EB0]" />
                    <span>ACTIVE LAYER: {activeIndicator.label}</span>
                  </div>
                  <div className="flex items-center gap-3 text-[10px] text-white/50">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="inline-block h-2.5 w-2.5 bg-[#7CC494]" />
                      Core Series ({activeStats.count})
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="inline-block h-2.5 w-2.5 bg-[#475569]" />
                      Atlas Metadata ({data.globalCountries.length})
                    </span>
                    <span className="tabular-nums text-white/70">
                      PLOTTED: {mapMarkers.length}
                    </span>
                  </div>
                </div>

                <TacticalMap
                  center={[18, 22]}
                  zoom={1.55}
                  markers={mapMarkers}
                  selectedId={selectedEntity?.slug ?? null}
                  onSelectMarker={(m) => setSelectedSlug(m.id)}
                  className="h-[440px] w-full border-0"
                />

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#090A0C] px-4 py-2 font-mono text-[10px] text-white/45">
                  <span>
                    CLICK ANY JURISDICTION MARKER TO OPEN DOSSIER · RANGE:{' '}
                    <span className="text-white/80 tabular-nums">
                      {activeIndicator.format(activeStats.min)} → {activeIndicator.format(activeStats.max)}
                    </span>
                  </span>
                  <span className="uppercase">{data.integrity?.scopeNote}</span>
                </div>
              </div>

              {/* Searchable Jurisdiction Table */}
              <div className="border border-white/12 bg-[#0E1014]">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
                  <div className="flex items-center gap-2 font-mono text-[11px] uppercase text-white/75">
                    <Database className="h-3.5 w-3.5 text-[#8C9EB0]" />
                    <span>Jurisdiction Directory ({filteredEntities.length})</span>
                  </div>
                  <div className="relative w-full sm:w-64">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-white/35" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter country, ISO, capital..."
                      className="w-full border border-white/12 bg-[#090A0C] py-1.5 pr-3 pl-8 font-mono text-[11px] text-white placeholder:text-white/30 focus:border-[#8C9EB0] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="max-h-[260px] overflow-y-auto">
                  <table className="w-full border-collapse font-mono text-xs">
                    <thead className="sticky top-0 bg-[#090A0C] text-[10px] text-white/45 uppercase">
                      <tr className="border-b border-white/10">
                        <th className="px-4 py-2 text-left font-normal">Economy</th>
                        <th className="px-3 py-2 text-left font-normal">Region</th>
                        <th className="px-3 py-2 text-right font-normal">{activeIndicator.short}</th>
                        <th className="px-3 py-2 text-center font-normal">Basket</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {filteredEntities.slice(0, 80).map((e) => {
                        const series = obsIndex.get(e.slug)?.get(selectedIndicator);
                        const latest = series && series.length > 0 ? series[series.length - 1] : null;
                        const isSelected = selectedEntity?.slug === e.slug;
                        const inBasket = compareBasket.includes(e.slug);
                        return (
                          <tr
                            key={e.slug}
                            onClick={() => setSelectedSlug(e.slug)}
                            className={`cursor-pointer transition-colors ${
                              isSelected ? 'bg-white/[0.08]' : 'hover:bg-white/[0.03]'
                            }`}
                          >
                            <td className="px-4 py-2">
                              <div className="flex items-center gap-2">
                                <span className="text-[10px] text-white/40">{e.iso3}</span>
                                <span className="font-sans text-xs font-medium text-white/90">
                                  {e.name}
                                </span>
                                {e.hasCoreSeries && (
                                  <span className="border border-[#5CA374]/35 bg-[#5CA374]/10 px-1 py-0.5 text-[9px] text-[#7CC494]">
                                    WB
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-3 py-2 text-[11px] text-white/45">{e.region}</td>
                            <td className="px-3 py-2 text-right tabular-nums text-white/85">
                              {latest ? activeIndicator.format(latest.value) : '—'}
                            </td>
                            <td className="px-3 py-2 text-center">
                              {e.hasCoreSeries ? (
                                <button
                                  type="button"
                                  onClick={(ev) => {
                                    ev.stopPropagation();
                                    toggleCompare(e.slug);
                                  }}
                                  className={`inline-flex items-center gap-1 border px-2 py-0.5 text-[10px] uppercase ${
                                    inBasket
                                      ? 'border-[#7CC494]/50 bg-[#7CC494]/15 text-[#7CC494]'
                                      : 'border-white/15 text-white/50 hover:border-white/35 hover:text-white'
                                  }`}
                                >
                                  {inBasket ? 'IN BASKET' : '+ COMPARE'}
                                </button>
                              ) : (
                                <span className="text-[10px] text-white/25">META ONLY</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Right 4 Cols: Country Dossier Drawer */}
            <aside className="border border-white/12 bg-[#0E1014] lg:col-span-4">
              {selectedEntity ? (
                <div className="flex h-full flex-col">
                  <div className="border-b border-white/10 p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 font-mono text-[10px] tracking-[0.14em] text-[#8C9EB0] uppercase">
                          <MapPin className="h-3 w-3" />
                          <span>COUNTRY DOSSIER // {selectedEntity.iso3}</span>
                        </div>
                        <h2 className="mt-1 text-xl font-medium text-[#F2F3F0]">
                          {selectedEntity.flag ? `${selectedEntity.flag} ` : ''}
                          {selectedEntity.name}
                        </h2>
                        <p className="mt-0.5 font-mono text-[11px] text-white/50">
                          CAPITAL: {selectedEntity.capital} · {selectedEntity.region}
                        </p>
                      </div>

                      {selectedEntity.hasCoreSeries && (
                        <button
                          type="button"
                          onClick={() => toggleCompare(selectedEntity.slug)}
                          className={`inline-flex items-center gap-1 border px-2.5 py-1.5 font-mono text-[10px] uppercase ${
                            compareBasket.includes(selectedEntity.slug)
                              ? 'border-[#7CC494]/50 bg-[#7CC494]/15 text-[#7CC494]'
                              : 'border-white/15 bg-[#090A0C] text-white/75 hover:border-white/35'
                          }`}
                        >
                          {compareBasket.includes(selectedEntity.slug) ? (
                            <>
                              <X className="h-3 w-3" />
                              <span>Remove</span>
                            </>
                          ) : (
                            <>
                              <Plus className="h-3 w-3" />
                              <span>Basket</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>

                    <div className="mt-4">
                      <CountryCrossLinkBar iso3={selectedEntity.iso3} currentApp="econmap" />
                    </div>

                    <div className="mt-4 grid grid-cols-3 gap-2 font-mono text-[10px]">
                      <div className="border border-white/10 bg-[#090A0C] p-2">
                        <div className="text-white/40">COORDS</div>
                        <div className="mt-0.5 tabular-nums text-white/85">
                          {selectedEntity.lat.toFixed(1)}°, {selectedEntity.lon.toFixed(1)}°
                        </div>
                      </div>
                      <div className="border border-white/10 bg-[#090A0C] p-2">
                        <div className="text-white/40">PROFILE</div>
                        <div className="mt-0.5 truncate text-white/85 uppercase">
                          {selectedEntity.trendProfile}
                        </div>
                      </div>
                      <div className="border border-white/10 bg-[#090A0C] p-2">
                        <div className="text-white/40">SERIES</div>
                        <div className="mt-0.5 text-white/85">
                          {selectedSeriesMap ? `${selectedSeriesMap.size} INDICATORS` : 'METADATA'}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Active Indicator Trend inside Dossier */}
                  {selectedSeriesMap ? (
                    <div className="flex-1 space-y-5 overflow-y-auto p-5">
                      {(() => {
                        const activeObs = selectedSeriesMap.get(selectedIndicator) ?? [];
                        const first = activeObs[0];
                        const last = activeObs[activeObs.length - 1];
                        const delta = first && last ? last.value - first.value : null;
                        return (
                          <div className="border border-white/10 bg-[#090A0C] p-3.5">
                            <div className="flex items-baseline justify-between gap-2 font-mono">
                              <span className="text-[10px] text-white/45 uppercase">
                                {activeIndicator.label} ({first?.year}–{last?.year})
                              </span>
                              <span className="text-[10px] text-[#8C9EB0] uppercase">
                                {last?.sourceId ?? 'world-bank'}
                              </span>
                            </div>
                            <div className="mt-1.5 flex items-baseline justify-between gap-3 font-mono">
                              <span className="text-xl font-semibold tabular-nums text-white">
                                {last ? activeIndicator.format(last.value) : 'N/A'}
                              </span>
                              {delta !== null && (
                                <span
                                  className={`inline-flex items-center gap-1 text-[11px] tabular-nums ${
                                    delta >= 0 ? 'text-[#7CC494]' : 'text-[#E88B8B]'
                                  }`}
                                >
                                  {delta >= 0 ? (
                                    <TrendingUp className="h-3 w-3" />
                                  ) : (
                                    <TrendingDown className="h-3 w-3" />
                                  )}
                                  {delta >= 0 ? '+' : ''}
                                  {activeIndicator.format(delta)} vs {first.year}
                                </span>
                              )}
                            </div>
                            <div className="mt-3">
                              <Sparkline
                                values={activeObs.map((o) => o.value)}
                                color="#7CC494"
                                height={72}
                              />
                            </div>
                          </div>
                        );
                      })()}

                      {/* All Verified World Bank Core Indicators */}
                      <div>
                        <div className="mb-2.5 flex items-center justify-between font-mono text-[10px] text-white/45 uppercase">
                          <span>ALL VERIFIED SERIES ({data.worldBankCore.latestYear})</span>
                          <span>SOURCE</span>
                        </div>
                        <div className="divide-y divide-white/[0.06] border border-white/10 bg-[#090A0C]">
                          {INDICATOR_DEFS.map((def) => {
                            const arr = selectedSeriesMap.get(def.id);
                            const latest = arr && arr.length > 0 ? arr[arr.length - 1] : null;
                            if (!latest) return null;
                            const isCurrent = def.id === selectedIndicator;
                            return (
                              <button
                                key={def.id}
                                type="button"
                                onClick={() => setSelectedIndicator(def.id)}
                                className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left font-mono text-[11px] transition-colors ${
                                  isCurrent ? 'bg-[#8C9EB0]/15 text-white' : 'hover:bg-white/[0.03]'
                                }`}
                              >
                                <span className="truncate text-white/70">{def.label}</span>
                                <div className="flex shrink-0 items-center gap-2.5">
                                  <span className="tabular-nums font-medium text-white">
                                    {def.format(latest.value)}
                                  </span>
                                  <span className="w-16 truncate text-right text-[9.5px] text-white/35 uppercase">
                                    {latest.sourceId}
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="p-5">
                      <div className="border border-[#D4943A]/35 bg-[#D4943A]/[0.07] p-4 font-mono text-xs text-[#E6AE5C]">
                        <div className="flex items-start gap-2.5">
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                          <div className="space-y-1.5">
                            <div className="font-semibold uppercase">
                              TIME-SERIES NOT IN CORE 28 BUNDLE
                            </div>
                            <p className="font-sans text-xs leading-relaxed text-white/70">
                              {selectedEntity.name} is verified in the 189-jurisdiction Global Atlas
                              geographic metadata table ({selectedEntity.subregion || selectedEntity.region}),
                              but is outside the 28-economy World Bank Core observation slice. Values are
                              intentionally withheld rather than synthesized.
                            </p>
                          </div>
                        </div>
                      </div>
                      <dl className="mt-4 space-y-2 border border-white/10 bg-[#090A0C] p-4 font-mono text-xs">
                        <div className="flex justify-between">
                          <dt className="text-white/45">ISO2 / ISO3</dt>
                          <dd className="text-white">{selectedEntity.iso2} / {selectedEntity.iso3}</dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-white/45">SUBREGION</dt>
                          <dd className="text-right text-white/80">{selectedEntity.subregion || '—'}</dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-white/45">CREDIT RATING</dt>
                          <dd className="text-white">{selectedEntity.creditRating}</dd>
                        </div>
                      </dl>
                    </div>
                  )}
                </div>
              ) : null}
            </aside>
          </div>

          {/* Multi-Country Compare Basket (up to 4 economies side-by-side) */}
          <section className="border border-white/12 bg-[#0E1014] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3.5">
              <div>
                <div className="flex items-center gap-2 font-mono text-[10.5px] tracking-[0.14em] text-[#7CC494] uppercase">
                  <Scale className="h-3.5 w-3.5" />
                  <span>MULTI-COUNTRY COMPARE BASKET ({compareBasket.length}/4)</span>
                </div>
                <h2 className="mt-1 text-base font-medium text-white">
                  Side-by-Side {activeIndicator.label} Trajectory ({data.worldBankCore.historyYears[0]}–{data.worldBankCore.latestYear})
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Add economy to compare basket"
                  value=""
                  onChange={(e) => {
                    if (e.target.value) toggleCompare(e.target.value);
                  }}
                  className="border border-white/15 bg-[#090A0C] px-2.5 py-1.5 font-mono text-[11px] text-white/80 uppercase focus:outline-none"
                >
                  <option value="">+ ADD CORE ECONOMY...</option>
                  {CORE_ECONOMY_CATALOG.filter((c) => !compareBasket.includes(c.slug)).map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.name} ({c.iso3})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {compareBasket.length === 0 ? (
              <div className="py-10 text-center font-mono text-xs text-white/40 uppercase">
                SELECT UP TO 4 CORE ECONOMIES FROM THE ATLAS OR DROPDOWN TO COMPARE MULTI-YEAR SERIES.
              </div>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {compareBasket.map((slug, idx) => {
                  const ent = entityBySlug.get(slug);
                  const series = obsIndex.get(slug)?.get(selectedIndicator) ?? [];
                  const first = series[0];
                  const last = series[series.length - 1];
                  const color = COMPARE_PALETTE[idx % COMPARE_PALETTE.length];
                  const pctChange =
                    first && last && first.value !== 0
                      ? ((last.value - first.value) / Math.abs(first.value)) * 100
                      : null;

                  return (
                    <div
                      key={slug}
                      className="flex flex-col justify-between border border-white/12 bg-[#090A0C] p-4"
                      style={{ borderTop: `2px solid ${color}` }}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedSlug(slug)}
                            className="text-left"
                          >
                            <div className="font-mono text-[10px] text-white/45 uppercase">
                              {ent?.iso3 ?? slug} · {ent?.region}
                            </div>
                            <div className="mt-0.5 text-sm font-medium text-white hover:underline">
                              {ent?.name ?? slug}
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleCompare(slug)}
                            aria-label={`Remove ${ent?.name ?? slug}`}
                            className="p-1 text-white/35 hover:text-white"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="mt-3 flex items-baseline justify-between font-mono">
                          <span className="text-lg font-semibold tabular-nums text-white">
                            {last ? activeIndicator.format(last.value) : '—'}
                          </span>
                          {pctChange !== null && (
                            <span
                              className="text-[11px] tabular-nums"
                              style={{ color }}
                            >
                              {pctChange >= 0 ? '+' : ''}
                              {pctChange.toFixed(1)}% ({first.year}→{last.year})
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="mt-3">
                        <Sparkline values={series.map((s) => s.value)} color={color} height={64} />
                        <div className="mt-1.5 flex justify-between font-mono text-[9.5px] text-white/35 tabular-nums">
                          <span>{first ? `${first.year}: ${activeIndicator.format(first.value)}` : ''}</span>
                          <span>{last ? `${last.year}: ${activeIndicator.format(last.value)}` : ''}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
