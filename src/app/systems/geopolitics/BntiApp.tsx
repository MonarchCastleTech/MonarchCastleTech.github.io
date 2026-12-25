import { useMemo, useState } from 'react';
import { Activity, ExternalLink, Radar, Shield, SlidersHorizontal } from 'lucide-react';
import { useSystemData } from '../../hooks/useSystemData';
import { SystemSubHeader } from '../../components/viz/SystemHeaderBar';
import { TacticalMap, type MapMarker, type MapRouteLine } from '../../components/viz/TacticalMap';
import { HorizontalBarChart, RadialMeter } from '../../components/viz/TelemetryCharts';
import { formatCoord, formatUtcStamp } from '../../lib/dataIntegrity';

interface BntiEvent {
  title: string;
  originalTitle?: string;
  link: string;
  date: string;
  category: string;
  weight: number;
  confidence?: string | null;
  sourceCountry?: string;
}

interface BntiCountry {
  name: string;
  index: number | null;
  raw_score: number | null;
  status: string;
  events: number;
  event: {
    title: string;
    link: string;
    date: string;
    category: string;
    weight: number;
  } | null;
  allEvents?: BntiEvent[];
  centre: [number, number] | null;
}

interface BntiPayload {
  slug: string;
  integrity: {
    status: string;
    syncedAt: string;
    origin?: string;
    methodologyUrl: string;
    snapshotNote?: string;
  };
  meta: {
    generated_at?: string;
    main_index?: number;
    status?: string;
    next_update?: string;
    version?: string;
  };
  countries: BntiCountry[];
  early_warning?: {
    score?: number;
    level?: string;
    horizon?: string;
    confidence?: string;
    confidence_score?: number;
    components?: Array<{
      id: string;
      label: string;
      score: number;
      status?: string;
    }>;
  } | null;
  methodology?: {
    name?: string;
    description?: string;
    formula?: string;
    weights?: Record<string, number>;
  } | null;
}

const TURKEY_ANCHOR: [number, number] = [35.2, 39.0];

function statusAccent(status: string): string {
  const s = status.toUpperCase();
  if (s === 'CRITICAL') return '#D44B4B';
  if (s === 'ELEVATED') return '#D4943A';
  return '#5CA374';
}

export default function BntiApp() {
  const { data, loading, error } = useSystemData<BntiPayload>('bnti');
  const [selectedName, setSelectedName] = useState<string | null>(null);

  const countries = data?.countries ?? [];
  const selected = useMemo(
    () => countries.find((c) => c.name === selectedName) ?? countries[0] ?? null,
    [countries, selectedName],
  );

  const markers = useMemo<MapMarker[]>(() => {
    const out: MapMarker[] = [
      {
        id: 'TURKEY-ANCHOR',
        label: 'Türkiye (Reference Border)',
        lon: TURKEY_ANCHOR[0],
        lat: TURKEY_ANCHOR[1],
        color: '#F2F3F0',
        size: 11,
        detail: 'Monitored Perimeter Anchor',
      },
    ];
    for (const c of countries) {
      if (!c.centre) continue;
      out.push({
        id: c.name,
        label: c.name,
        lon: c.centre[0],
        lat: c.centre[1],
        color: statusAccent(c.status),
        size: c.status === 'CRITICAL' ? 13 : 10,
        detail: `${c.index !== null ? c.index.toFixed(2) : '—'} · ${c.status} (${c.events} events)`,
      });
    }
    return out;
  }, [countries]);

  const lines = useMemo<MapRouteLine[]>(() => {
    return countries
      .filter((c) => c.centre !== null)
      .map((c) => ({
        id: `corridor-${c.name}`,
        coordinates: [TURKEY_ANCHOR, c.centre!],
        color: statusAccent(c.status),
        dashed: c.status === 'STABLE',
      }));
  }, [countries]);

  const composite = data?.meta?.main_index ?? 0;
  const compositeStatus = (data?.meta?.status ?? 'ELEVATED').toUpperCase();

  return (
    <main className="min-h-screen bg-[#090A0C] pt-16 text-[#F2F3F0]">
      <SystemSubHeader
        slug="bnti"
        rightSlot={
          <span className="text-white/50">
            SNAPSHOT {formatUtcStamp(data?.meta?.generated_at ?? null)}
          </span>
        }
      />

      <div className="mx-auto max-w-[1440px] px-5 py-8 sm:px-8 lg:px-10">
        {loading && (
          <div className="border border-white/12 bg-[#0E1014] p-12 text-center font-mono text-xs text-white/45 uppercase">
            LOADING LIVE BNTI CORRIDOR TELEMETRY...
          </div>
        )}

        {error && (
          <div className="border border-[#D44B4B]/40 bg-[#D44B4B]/10 p-6 font-mono text-xs text-[#E57373]">
            {error}
          </div>
        )}

        {data && (
          <div className="space-y-8">
            {/* Top Command Grid: Perimeter Map + Composite Telemetry */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="border border-white/12 bg-[#0E1014] p-5 lg:col-span-8">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 font-mono text-[10.5px] tracking-[0.14em] uppercase">
                  <span className="inline-flex items-center gap-2 text-white/75">
                    <Radar className="h-3.5 w-3.5 text-[#D4943A]" />
                    BORDER PERIMETER CORRIDOR MAP // 7 LAND NEIGHBORS
                  </span>
                  <span className="text-white/40">CLICK NEIGHBOR NODE TO INSPECT EVIDENCE</span>
                </div>

                <TacticalMap
                  center={[36.5, 38.6]}
                  zoom={4.2}
                  markers={markers}
                  lines={lines}
                  selectedId={selected?.name ?? null}
                  onSelectMarker={(m) => {
                    if (m.id !== 'TURKEY-ANCHOR') setSelectedName(m.id);
                  }}
                  className="h-[400px] w-full"
                />

                <div className="mt-4 grid grid-cols-2 gap-px border border-white/10 bg-white/10 sm:grid-cols-4 lg:grid-cols-7">
                  {countries.map((c) => {
                    const active = selected?.name === c.name;
                    return (
                      <button
                        key={c.name}
                        type="button"
                        onClick={() => setSelectedName(c.name)}
                        className={`p-3 text-left transition-colors ${
                          active ? 'bg-white/[0.10]' : 'bg-[#090A0C] hover:bg-white/[0.04]'
                        }`}
                      >
                        <p className="truncate font-mono text-[10px] text-white/55 uppercase">
                          {c.name}
                        </p>
                        <p
                          className="mt-1 font-mono text-lg font-semibold tabular-nums"
                          style={{ color: statusAccent(c.status) }}
                        >
                          {c.index !== null ? c.index.toFixed(2) : '—'}
                        </p>
                        <p className="font-mono text-[9.5px] text-white/40">{c.events} EV</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Right Telemetry Column */}
              <div className="flex flex-col justify-between gap-5 border border-white/12 bg-[#0E1014] p-6 lg:col-span-4">
                <div>
                  <div className="flex items-center justify-between font-mono text-[10.5px] tracking-[0.14em] uppercase">
                    <span className="text-white/50">SDC-03 // COMPOSITE INDEX</span>
                    <span
                      className="border px-1.5 py-0.5 text-[10px]"
                      style={{
                        borderColor: `${statusAccent(compositeStatus)}66`,
                        color: statusAccent(compositeStatus),
                      }}
                    >
                      {compositeStatus}
                    </span>
                  </div>

                  <div className="my-5">
                    <RadialMeter
                      value={composite}
                      max={10}
                      label={compositeStatus}
                      sublabel="SCALE 1.00 – 10.00"
                      color={statusAccent(compositeStatus)}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-px border border-white/10 bg-white/10 font-mono text-xs">
                    <div className="bg-[#090A0C] p-3">
                      <p className="text-[9.5px] text-white/40 uppercase">CRITICAL CORRIDORS</p>
                      <p className="mt-1 text-lg font-semibold text-[#D44B4B] tabular-nums">
                        {countries.filter((c) => c.status === 'CRITICAL').length} / {countries.length}
                      </p>
                    </div>
                    <div className="bg-[#090A0C] p-3">
                      <p className="text-[9.5px] text-white/40 uppercase">PRECURSOR WATCH</p>
                      <p className="mt-1 text-lg font-semibold text-[#F2F3F0] tabular-nums">
                        {data.early_warning?.score !== undefined
                          ? `${data.early_warning.score.toFixed(1)} · ${data.early_warning.level ?? 'WATCH'}`
                          : 'LIVE'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Ranking Bar Chart */}
                <div className="border-t border-white/10 pt-5">
                  <p className="mb-3 font-mono text-[10px] tracking-[0.14em] text-white/45 uppercase">
                    NEIGHBOR PRESSURE RANKING
                  </p>
                  <HorizontalBarChart
                    maxValue={10}
                    items={countries.map((c) => ({
                      label: c.name,
                      value: c.index ?? 0,
                      color: statusAccent(c.status),
                    }))}
                  />
                </div>
              </div>
            </div>

            {/* Selected Neighbor Evidence Dossier + Methodology */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="border border-white/12 bg-[#0E1014] p-6 lg:col-span-8">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                  <div>
                    <p className="font-mono text-[10px] tracking-[0.16em] text-white/45 uppercase">
                      ATTRIBUTED CORRIDOR EVIDENCE WIRE
                    </p>
                    <h1 className="mt-1 text-2xl font-semibold tracking-[-0.02em]">
                      {selected?.name ?? 'Select a Neighbor'}{' '}
                      <span className="ml-2 font-mono text-base text-white/55 tabular-nums">
                        {selected?.index !== null && selected?.index !== undefined
                          ? `${selected.index.toFixed(2)} / 10`
                          : '—'}
                      </span>
                    </h1>
                  </div>
                  <div className="font-mono text-[10.5px] text-white/45">
                    {formatCoord(selected?.centre ?? null)} · RAW{' '}
                    {selected?.raw_score !== null && selected?.raw_score !== undefined
                      ? selected.raw_score.toFixed(2)
                      : '0.00'}
                  </div>
                </div>

                <div className="mt-4 divide-y divide-white/[0.07]">
                  {(selected?.allEvents ?? []).length > 0 ? (
                    selected!.allEvents!.map((ev, idx) => (
                      <article key={`${ev.link}-${idx}`} className="py-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] uppercase">
                          <span className="border border-white/15 px-1.5 py-0.5 text-white/70">
                            {ev.category.replace(/_/g, ' ')} (W={ev.weight})
                          </span>
                          <div className="flex items-center gap-3 text-white/40">
                            {ev.confidence && <span>LLM CONF: {ev.confidence}</span>}
                            <span>{ev.date}</span>
                          </div>
                        </div>
                        <p className="mt-2 text-sm leading-relaxed text-[#F2F3F0]">{ev.title}</p>
                        {ev.link && (
                          <a
                            href={ev.link}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-2 inline-flex items-center gap-1 font-mono text-[10.5px] text-[#5CA374] uppercase hover:underline"
                          >
                            <span>Inspect Source Article</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </article>
                    ))
                  ) : (
                    <p className="py-8 font-mono text-xs text-white/45">
                      Zero attributed threat articles recorded for {selected?.name} in the latest snapshot window.
                    </p>
                  )}
                </div>
              </div>

              {/* Methodology & Weights Audit Panel */}
              <aside className="space-y-6 lg:col-span-4">
                <div className="border border-white/12 bg-[#0E1014] p-6">
                  <div className="flex items-center gap-2 font-mono text-[10.5px] tracking-[0.14em] text-white/55 uppercase">
                    <SlidersHorizontal className="h-3.5 w-3.5 text-[#5CA374]" />
                    <span>TAXONOMY &amp; FORMULA</span>
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-white/65">
                    {data.methodology?.description ??
                      'Weighted geopolitical event scoring aggregated per land-border jurisdiction.'}
                  </p>
                  {data.methodology?.formula && (
                    <pre className="mt-4 overflow-x-auto border border-white/10 bg-[#090A0C] p-3 font-mono text-[11px] text-[#7CC494]">
                      {data.methodology.formula}
                    </pre>
                  )}
                  {data.methodology?.weights && (
                    <div className="mt-4 divide-y divide-white/[0.06] border-t border-white/10 font-mono text-[11px]">
                      {Object.entries(data.methodology.weights).map(([k, v]) => (
                        <div key={k} className="flex items-center justify-between py-2">
                          <span className="text-white/60">{k.replace(/_/g, ' ')}</span>
                          <span className="tabular-nums text-[#F2F3F0]">{v > 0 ? `+${v}` : v}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="border border-white/12 bg-[#0E1014] p-5 font-mono text-[11px] text-white/55">
                  <div className="flex items-center gap-2 text-white/80 uppercase">
                    <Shield className="h-3.5 w-3.5 text-[#5CA374]" />
                    <span>UPSTREAM PROVENANCE</span>
                  </div>
                  <p className="mt-2 leading-relaxed">
                    Origin: <span className="text-white/85">{data.integrity.origin ?? 'github-live'}</span>
                  </p>
                  <p className="mt-1">Synced: {formatUtcStamp(data.integrity.syncedAt)}</p>
                  <p className="mt-1 inline-flex items-center gap-1.5 text-[#7CC494]">
                    <Activity className="h-3 w-3" />
                    Version {data.meta?.version ?? '2.0.0'}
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
