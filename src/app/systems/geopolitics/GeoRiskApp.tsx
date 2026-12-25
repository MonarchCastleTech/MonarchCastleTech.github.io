import { useMemo, useState } from 'react';
import { Activity, BarChart3, Clock, Globe2, Search, ShieldCheck } from 'lucide-react';
import { useSystemData } from '../../hooks/useSystemData';
import { SystemSubHeader } from '../../components/viz/SystemHeaderBar';
import { TacticalMap, type MapMarker } from '../../components/viz/TacticalMap';
import { HorizontalBarChart } from '../../components/viz/TelemetryCharts';
import { formatUtcStamp } from '../../lib/dataIntegrity';

interface GeoRiskCountry {
  iso3: string;
  country_name: string;
  region_name: string | null;
  score: number;
  delta: number;
  forecast_as_of: string;
  freshness_tier: string;
  rank: number;
  summary?: string | null;
  top_drivers?: string[];
  chronology?: string[];
  centre?: [number, number] | null;
}

interface GeoRiskPayload {
  slug: string;
  integrity: {
    status: string;
    syncedAt: string;
    origin?: string;
    snapshotNote?: string;
  };
  forecastSnapshot?: {
    forecast_as_of?: string;
    lead_country_iso3?: string;
    lead_country_name?: string;
    primary_target?: string;
    alert_type?: string;
    no_clear_leader?: boolean;
    coverage_count?: number;
    predicted_conflict?: {
      label?: string;
      summary?: string;
      horizon_days?: number;
      target_name?: string;
    };
    countries?: GeoRiskCountry[];
  };
  status?: {
    published_at?: string;
    forecast_as_of?: string;
    coverage_count?: number;
    model_status?: string;
    alert_type?: string;
    publish_threshold?: number;
  };
  modelCard?: {
    model_name?: string;
    model_version?: string;
    target_name?: string;
    horizon_days?: number;
    published_at?: string;
    stale_after?: string;
    model_status?: string;
    metrics?: Record<string, number | string | null>;
  };
  backtest?: {
    primary_model?: string;
    baseline_model?: string;
    top_model_name?: string;
    episode_recall?: number;
    publish_threshold?: number;
    alert_threshold?: number;
    no_clear_leader?: boolean;
  };
}

export default function GeoRiskApp() {
  const { data, loading, error } = useSystemData<GeoRiskPayload>('georisk');
  const [query, setQuery] = useState('');
  const [selectedIso, setSelectedIso] = useState<string | null>(null);

  const countries = useMemo(
    () => [...(data?.forecastSnapshot?.countries ?? [])].sort((a, b) => a.rank - b.rank),
    [data],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return countries;
    return countries.filter(
      (c) =>
        c.country_name.toLowerCase().includes(q) ||
        c.iso3.toLowerCase().includes(q) ||
        (c.region_name ?? '').toLowerCase().includes(q),
    );
  }, [countries, query]);

  const selected = useMemo(
    () => countries.find((c) => c.iso3 === selectedIso) ?? countries[0] ?? null,
    [countries, selectedIso],
  );

  const markers = useMemo<MapMarker[]>(() => {
    return countries
      .filter((c) => Array.isArray(c.centre) && c.centre.length === 2)
      .map((c) => ({
        id: c.iso3,
        label: `${c.country_name} (#${c.rank})`,
        lon: c.centre![0],
        lat: c.centre![1],
        color: c.rank <= 5 ? '#D4943A' : '#5CA374',
        size: c.rank <= 5 ? 11 : 8,
        detail: `Onset prob ${(c.score * 100).toFixed(2)}% · ${c.region_name ?? 'Global'}`,
      }));
  }, [countries]);

  const topTen = countries.slice(0, 10);

  return (
    <main className="min-h-screen bg-[#090A0C] pt-16 text-[#F2F3F0]">
      <SystemSubHeader
        slug="georisk"
        rightSlot={
          <span className="text-white/50">
            FORECAST AS OF {data?.forecastSnapshot?.forecast_as_of ?? '—'}
          </span>
        }
      />

      <div className="mx-auto max-w-[1440px] px-5 py-8 sm:px-8 lg:px-10">
        {loading && (
          <div className="border border-white/12 bg-[#0E1014] p-12 text-center font-mono text-xs text-white/45 uppercase">
            LOADING GEORISK 30-DAY ONSET FORECAST SNAPSHOT...
          </div>
        )}

        {error && (
          <div className="border border-[#D44B4B]/40 bg-[#D44B4B]/10 p-6 font-mono text-xs text-[#E57373]">
            {error}
          </div>
        )}

        {data && (
          <div className="space-y-8">
            {/* Hero Header & Live Snapshot Strip */}
            <div className="grid grid-cols-1 gap-px border border-white/12 bg-white/12 lg:grid-cols-12">
              <div className="bg-[#0E1014] p-6 lg:col-span-6">
                <div className="flex items-center gap-2 font-mono text-[10.5px] tracking-[0.16em] text-[#D4943A] uppercase">
                  <Globe2 className="h-3.5 w-3.5" />
                  <span>SDC-05 // STRUCTURAL CONFLICT-ONSET LOGIT</span>
                </div>
                <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">
                  GeoRisk 30-Day Onset Monitor
                </h1>
                <p className="mt-2.5 text-sm leading-relaxed text-white/65">
                  {data.forecastSnapshot?.predicted_conflict?.summary ??
                    'Probabilistic 30-day country-week conflict onset estimates built on trailing ACLED, GDELT, and food-price inputs.'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-px bg-white/12 font-mono lg:col-span-6 sm:grid-cols-4">
                <div className="bg-[#090A0C] p-5">
                  <p className="text-[10px] text-white/40 uppercase">COVERAGE</p>
                  <p className="mt-2 text-2xl font-semibold tabular-nums">{countries.length}</p>
                  <p className="mt-1 text-[10px] text-white/45">JURISDICTIONS</p>
                </div>
                <div className="bg-[#090A0C] p-5">
                  <p className="text-[10px] text-white/40 uppercase">HORIZON</p>
                  <p className="mt-2 text-2xl font-semibold tabular-nums">
                    {data.modelCard?.horizon_days ?? 30}d
                  </p>
                  <p className="mt-1 text-[10px] text-white/45">ONSET WINDOW</p>
                </div>
                <div className="bg-[#090A0C] p-5">
                  <p className="text-[10px] text-white/40 uppercase">ALERT REGIME</p>
                  <p className="mt-2 text-sm font-semibold text-[#D4943A]">
                    {data.forecastSnapshot?.alert_type ?? 'Monitoring'}
                  </p>
                  <p className="mt-1 text-[10px] text-white/45">
                    {data.status?.model_status ?? 'monitoring_only'}
                  </p>
                </div>
                <div className="bg-[#090A0C] p-5">
                  <p className="text-[10px] text-white/40 uppercase">SNAPSHOT DATE</p>
                  <p className="mt-2 text-base font-semibold tabular-nums">
                    {data.forecastSnapshot?.forecast_as_of ?? '—'}
                  </p>
                  <p className="mt-1 text-[10px] text-white/45">UPSTREAM RUN</p>
                </div>
              </div>
            </div>

            {/* Map + Top 10 Probability Bars */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="border border-white/12 bg-[#0E1014] p-5 lg:col-span-7">
                <div className="mb-3 flex items-center justify-between font-mono text-[10.5px] tracking-[0.14em] text-white/55 uppercase">
                  <span>{countries.length}-NATION MONITORED COVERAGE MAP</span>
                  <span>{markers.length} GEO-VERIFIED NODES</span>
                </div>
                <TacticalMap
                  center={[22, 18]}
                  zoom={1.45}
                  markers={markers}
                  selectedId={selected?.iso3 ?? null}
                  onSelectMarker={(m) => setSelectedIso(m.id)}
                  className="h-[360px] w-full"
                />
              </div>

              <div className="border border-white/12 bg-[#0E1014] p-6 lg:col-span-5">
                <div className="mb-4 flex items-center justify-between font-mono text-[10.5px] tracking-[0.14em] text-white/55 uppercase">
                  <span className="inline-flex items-center gap-1.5">
                    <BarChart3 className="h-3.5 w-3.5 text-[#D4943A]" />
                    TOP 10 ONSET PROBABILITIES (%)
                  </span>
                  <span>THRESHOLD {((data.backtest?.publish_threshold ?? 0.0088) * 100).toFixed(2)}%</span>
                </div>
                <HorizontalBarChart
                  maxValue={Math.max(...topTen.map((c) => c.score * 100), 1)}
                  unit="%"
                  items={topTen.map((c) => ({
                    label: `#${c.rank} ${c.country_name} (${c.iso3})`,
                    value: c.score * 100,
                    color: c.rank <= 3 ? '#D4943A' : '#5CA374',
                  }))}
                />
              </div>
            </div>

            {/* 30-Country Table + Country Drivers Drawer */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="border border-white/12 bg-[#0E1014] lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 p-4">
                  <span className="font-mono text-[11px] tracking-[0.14em] text-white/65 uppercase">
                    PUBLISHED COUNTRY SNAPSHOTS ({filtered.length})
                  </span>
                  <div className="flex items-center gap-2 border border-white/15 bg-[#090A0C] px-3 py-1.5">
                    <Search className="h-3.5 w-3.5 text-white/40" />
                    <input
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Filter country or ISO3..."
                      className="w-48 bg-transparent font-mono text-xs text-[#F2F3F0] placeholder:text-white/35 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="tactical-scroll max-h-[430px] overflow-auto">
                  <table className="w-full border-collapse text-left">
                    <thead className="sticky top-0 border-b border-white/10 bg-[#090A0C] font-mono text-[10px] tracking-[0.14em] text-white/45 uppercase">
                      <tr>
                        <th className="px-4 py-2.5">Rank</th>
                        <th className="px-4 py-2.5">Country</th>
                        <th className="px-4 py-2.5">Region</th>
                        <th className="px-4 py-2.5 text-right">Onset Prob</th>
                        <th className="px-4 py-2.5 text-right">Delta</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06] text-sm">
                      {filtered.map((c) => {
                        const isSel = selected?.iso3 === c.iso3;
                        return (
                          <tr
                            key={c.iso3}
                            onClick={() => setSelectedIso(c.iso3)}
                            className={`cursor-pointer transition-colors ${
                              isSel ? 'bg-white/[0.08]' : 'hover:bg-white/[0.035]'
                            }`}
                          >
                            <td className="px-4 py-2.5 font-mono text-xs text-white/50 tabular-nums">
                              #{c.rank}
                            </td>
                            <td className="px-4 py-2.5">
                              <span className="font-mono text-[10.5px] text-white/40 mr-2">{c.iso3}</span>
                              <span className="font-medium text-[#F2F3F0]">{c.country_name}</span>
                            </td>
                            <td className="px-4 py-2.5 font-mono text-xs text-white/50">
                              {c.region_name ?? '—'}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-[#F2F3F0]">
                              {(c.score * 100).toFixed(3)}%
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-white/50">
                              {c.delta >= 0 ? `+${(c.delta * 100).toFixed(2)}%` : `${(c.delta * 100).toFixed(2)}%`}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Selected Country Dossier + Model Card */}
              <aside className="space-y-6 lg:col-span-5">
                {selected && (
                  <div className="border border-white/12 bg-[#0E1014] p-6">
                    <div className="flex items-center justify-between border-b border-white/10 pb-3 font-mono text-[10px] text-white/45 uppercase">
                      <span>COUNTRY DOSSIER // {selected.iso3}</span>
                      <span>RANK #{selected.rank}</span>
                    </div>
                    <h2 className="mt-4 text-2xl font-semibold">{selected.country_name}</h2>
                    <p className="mt-2 text-xs leading-relaxed text-white/65">
                      {selected.summary ??
                        `Monitored under ${data.modelCard?.model_version ?? 'country_week_onset_logit_30d'} (${selected.forecast_as_of}).`}
                    </p>

                    {(selected.top_drivers ?? []).length > 0 && (
                      <div className="mt-4 border-t border-white/10 pt-3">
                        <p className="font-mono text-[10px] tracking-[0.14em] text-white/45 uppercase">
                          MODEL INPUT DRIVERS
                        </p>
                        <ul className="mt-2 space-y-1.5 font-mono text-xs text-white/80">
                          {selected.top_drivers!.map((d, i) => (
                            <li key={i}>• {d}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {(selected.chronology ?? []).length > 0 && (
                      <div className="mt-4 border-t border-white/10 pt-3">
                        <p className="font-mono text-[10px] tracking-[0.14em] text-white/45 uppercase">
                          TRAILING CHRONOLOGY
                        </p>
                        <ul className="mt-2 space-y-1.5 text-xs text-white/65">
                          {selected.chronology!.map((line, i) => (
                            <li key={i}>{line}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                {/* Model Card & Backtest Telemetry */}
                <div className="border border-white/12 bg-[#0E1014] p-6 font-mono text-xs">
                  <div className="flex items-center gap-2 text-[10.5px] tracking-[0.14em] text-[#5CA374] uppercase">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>MODEL CARD &amp; BACKTEST</span>
                  </div>
                  <div className="mt-4 space-y-2 text-[11px] text-white/70">
                    <div className="flex justify-between">
                      <span className="text-white/45">MODEL VERSION</span>
                      <span>{data.modelCard?.model_version ?? 'logit_30d'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-white/45">BASELINE</span>
                      <span>{data.backtest?.baseline_model ?? 'prior_rate'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-white/45">EPISODE RECALL</span>
                      <span className="tabular-nums">
                        {data.backtest?.episode_recall !== undefined
                          ? `${(data.backtest.episode_recall * 100).toFixed(0)}%`
                          : '—'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-white/45">PUBLISHED AT</span>
                      <span>{formatUtcStamp(data.status?.published_at ?? null)}</span>
                    </div>
                  </div>
                  <p className="mt-4 flex items-center gap-1.5 border-t border-white/10 pt-3 text-[10px] text-white/45">
                    <Clock className="h-3 w-3" />
                    <span>
                      Origin: {data.integrity.origin ?? 'github-live'} ·{' '}
                      <Activity className="inline h-3 w-3 text-[#5CA374]" /> Paths scrubbed
                    </span>
                  </p>
                </div>
              </aside>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
