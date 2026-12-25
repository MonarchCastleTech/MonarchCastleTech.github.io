export type OperationalStatus = 'LIVE' | 'PAUSED' | 'WITHHELD' | 'STALE';

export interface ThreatEvent {
  title: string;
  translated_title?: string | null;
  link: string;
  date: string;
  category: string;
  weight: number;
}

export interface CountryReading {
  source: 'WTI' | 'MENA' | 'BNTI';
  code: string;
  name: string;
  index: number | null;
  status: 'CRITICAL' | 'ELEVATED' | 'STABLE' | 'WITHHELD';
  events: number | null;
  confidence?: number | null;
  centre: [number, number] | null;
  event: ThreatEvent | null;
}

export interface IndexFeedMeta {
  source: 'WTI' | 'MENA' | 'BNTI';
  label: string;
  operationalStatus: OperationalStatus;
  mainIndex: number | null;
  statusLabel: string;
  generatedAt: string | null;
  nextUpdate: string | null;
  countriesTotal: number;
  disclosureNote?: string;
}

export interface NormalizedFeed {
  meta: IndexFeedMeta;
  countries: CountryReading[];
}

export interface RawCompactFeed {
  meta?: {
    generated_at?: string;
    main_index?: number;
    status?: string;
    countries_total?: number;
    next_update?: string;
  };
  countries?: Array<{
    code?: string;
    name: string;
    index?: number;
    status?: string;
    events?: number;
    confidence?: number;
    centre?: [number, number] | null;
    event?: ThreatEvent | null;
  }>;
}

/**
 * Strict coordinate validator — rejects missing, NaN, out-of-range, or [0,0] placeholder points.
 * Never fabricates lat/lon coordinates from array indices.
 */
export function validateCentre(centre: unknown): [number, number] | null {
  if (!Array.isArray(centre) || centre.length !== 2) return null;
  const [lon, lat] = centre;
  if (typeof lon !== 'number' || typeof lat !== 'number') return null;
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null;
  if (lon < -180 || lon > 180 || lat < -90 || lat > 90) return null;
  if (lon === 0 && lat === 0) return null;
  return [lon, lat];
}

function deriveThreatStatus(index: number | null, rawStatus?: string): CountryReading['status'] {
  if (index === null) return 'WITHHELD';
  const upper = rawStatus?.toUpperCase();
  if (upper === 'CRITICAL' || upper === 'ELEVATED' || upper === 'STABLE') {
    return upper;
  }
  if (index >= 7.0) return 'CRITICAL';
  if (index >= 4.0) return 'ELEVATED';
  return 'STABLE';
}

function makeCode(name: string, code?: string): string {
  if (code && code.trim().length > 0) return code.trim().toUpperCase();
  return name
    .replace(/[^A-Za-z]/g, '')
    .slice(0, 3)
    .toUpperCase();
}

/**
 * Normalizes live upstream feeds (WTI, MENA, BNTI) while enforcing strict coordinate validation
 * and transparent methodology/horizon disclosures.
 */
export function normalizeFeed(source: 'WTI' | 'MENA' | 'BNTI', raw: RawCompactFeed): NormalizedFeed {
  const rawCountries = raw.countries ?? [];
  const countries: CountryReading[] = rawCountries.map((c) => {
    const indexVal = typeof c.index === 'number' && Number.isFinite(c.index) ? c.index : null;
    return {
      source,
      code: makeCode(c.name, c.code),
      name: c.name,
      index: indexVal,
      status: deriveThreatStatus(indexVal, c.status),
      events: typeof c.events === 'number' ? c.events : null,
      confidence: typeof c.confidence === 'number' ? c.confidence : null,
      centre: validateCentre(c.centre),
      event: c.event ?? null,
    };
  });

  if (source === 'BNTI') {
    return {
      meta: {
        source: 'BNTI',
        label: 'Border Neighbor Threat Index',
        operationalStatus: 'LIVE',
        mainIndex: typeof raw.meta?.main_index === 'number' ? raw.meta.main_index : null,
        statusLabel: (raw.meta?.status ?? 'ELEVATED').toUpperCase(),
        generatedAt: raw.meta?.generated_at ?? null,
        nextUpdate: raw.meta?.next_update ?? null,
        countriesTotal: countries.length,
        disclosureNote:
          'Border-corridor news pressure across Türkiye’s 7 immediate land neighbors using LLM country attribution and weighted event taxonomy.',
      },
      countries,
    };
  }

  if (source === 'MENA') {
    return {
      meta: {
        source: 'MENA',
        label: 'MENA Threat Index',
        operationalStatus: 'LIVE',
        mainIndex: typeof raw.meta?.main_index === 'number' ? raw.meta.main_index : null,
        statusLabel: (raw.meta?.status ?? 'STABLE').toUpperCase(),
        generatedAt: raw.meta?.generated_at ?? null,
        nextUpdate: raw.meta?.next_update ?? null,
        countriesTotal: countries.length,
        disclosureNote:
          '24-hour forecast horizon. Evaluated across timestamped runs against naive persistence; benchmark skill is disclosed alongside observations.',
      },
      countries,
    };
  }

  return {
    meta: {
      source: 'WTI',
      label: 'World Threat Index',
      operationalStatus: 'LIVE',
      mainIndex: typeof raw.meta?.main_index === 'number' ? raw.meta.main_index : null,
      statusLabel: (raw.meta?.status ?? 'STABLE').toUpperCase(),
      generatedAt: raw.meta?.generated_at ?? null,
      nextUpdate: raw.meta?.next_update ?? null,
      countriesTotal: raw.meta?.countries_total ?? countries.length,
      disclosureNote:
        'News-flow threat pressure across 195 jurisdictions using disclosed heuristic classification and source-linked evidence records.',
    },
    countries,
  };
}

export function formatUtcStamp(iso: string | null): string {
  if (!iso) return 'TIMESTAMP UNAVAILABLE';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

export function formatCoord(centre: [number, number] | null): string {
  if (!centre) return 'NO VERIFIED COORD';
  const [lon, lat] = centre;
  const latStr = `${Math.abs(lat).toFixed(2)}° ${lat >= 0 ? 'N' : 'S'}`;
  const lonStr = `${Math.abs(lon).toFixed(2)}° ${lon >= 0 ? 'E' : 'W'}`;
  return `${latStr} · ${lonStr}`;
}
