import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Layers } from 'lucide-react';

export interface UnifiedCountryEntry {
  iso3: string;
  name?: string;
  wb?: {
    gdpGrowth?: { value: number; year: string };
    inflation?: { value: number; year: string };
    unemployment?: { value: number; year: string };
    tradePctGdp?: { value: number; year: string };
    renewablePct?: { value: number; year: string };
  };
  trade?: {
    topExportPartner?: string;
    topExportUsdM?: number;
    partnerCount?: number;
  };
  esg?: {
    environmental?: number | null;
    social?: number | null;
    governance?: number | null;
    tier?: string;
  };
  georisk?: {
    score?: number;
    rank?: number;
    forecastAsOf?: string;
  };
}

interface UnifiedDossierPayload {
  generatedAt: string;
  worldBankLive: boolean;
  countryCount: number;
  countries: Record<string, UnifiedCountryEntry>;
}

let cachedPromise: Promise<UnifiedDossierPayload | null> | null = null;

function loadDossier(): Promise<UnifiedDossierPayload | null> {
  if (!cachedPromise) {
    cachedPromise = fetch('/data/systems/country-dossier.json')
      .then((r) => (r.ok ? (r.json() as Promise<UnifiedDossierPayload>) : null))
      .catch(() => null);
  }
  return cachedPromise;
}

export function CountryCrossLinkBar({
  iso3,
  currentApp,
}: {
  iso3: string | null | undefined;
  currentApp: 'econmap' | 'macrointel' | 'esgmap';
}) {
  const [dossier, setDossier] = useState<UnifiedDossierPayload | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadDossier().then((d) => {
      if (!cancelled) setDossier(d);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!iso3 || !dossier) return null;
  const entry = dossier.countries[iso3.toUpperCase()];
  if (!entry) return null;

  const links = [
    { id: 'econmap', label: 'EconMap', to: '/systems/econmap' },
    { id: 'macrointel', label: 'MacroIntel', to: '/systems/macrointel' },
    { id: 'esgmap', label: 'ESGMap', to: '/systems/esgmap' },
    { id: 'georisk', label: 'GeoRisk', to: '/systems/georisk' },
  ].filter((l) => l.id !== currentApp);

  return (
    <div className="border border-white/12 bg-[#090A0C] p-4 font-mono text-[11px]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
        <span className="inline-flex items-center gap-1.5 tracking-[0.14em] text-[#5CA374] uppercase">
          <Layers className="h-3.5 w-3.5" />
          UNIFIED COUNTRY DOSSIER // {entry.iso3} {dossier.worldBankLive ? '· LIVE WB API v2' : ''}
        </span>
        <div className="flex flex-wrap items-center gap-3">
          {links.map((l) => (
            <Link
              key={l.id}
              to={l.to}
              className="inline-flex items-center gap-0.5 text-white/55 uppercase transition-colors hover:text-[#F2F3F0]"
            >
              <span>{l.label}</span>
              <ArrowUpRight className="h-3 w-3" />
            </Link>
          ))}
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div>
          <p className="text-[9.5px] text-white/40 uppercase">GDP GROWTH (WB LIVE)</p>
          <p className="mt-0.5 tabular-nums text-[#F2F3F0]">
            {entry.wb?.gdpGrowth
              ? `${entry.wb.gdpGrowth.value.toFixed(1)}% (${entry.wb.gdpGrowth.year})`
              : '—'}
          </p>
        </div>
        <div>
          <p className="text-[9.5px] text-white/40 uppercase">CPI INFLATION (WB LIVE)</p>
          <p className="mt-0.5 tabular-nums text-[#F2F3F0]">
            {entry.wb?.inflation
              ? `${entry.wb.inflation.value.toFixed(1)}% (${entry.wb.inflation.year})`
              : '—'}
          </p>
        </div>
        <div>
          <p className="text-[9.5px] text-white/40 uppercase">TOP TRADE PARTNER</p>
          <p className="mt-0.5 truncate text-[#F2F3F0]">
            {entry.trade?.topExportPartner ?? '—'}
          </p>
        </div>
        <div>
          <p className="text-[9.5px] text-white/40 uppercase">ESG / GEORISK</p>
          <p className="mt-0.5 tabular-nums text-[#F2F3F0]">
            {entry.esg?.environmental != null
              ? `E:${Math.round(entry.esg.environmental)} S:${Math.round(entry.esg.social ?? 0)}`
              : '—'}
            {entry.georisk?.score != null ? ` · GR ${(entry.georisk.score * 100).toFixed(1)}%` : ''}
          </p>
        </div>
      </div>
    </div>
  );
}
