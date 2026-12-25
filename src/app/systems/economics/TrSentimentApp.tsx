import { useMemo, useState } from 'react';
import {
  Activity,
  ExternalLink,
  AlertTriangle,
  TrendingUp,
  Newspaper,
  Database,
  ShieldAlert,
} from 'lucide-react';
import { useSystemData } from '../../hooks/useSystemData';
import { SystemSubHeader } from '../../components/viz/SystemHeaderBar';
import { RadialMeter, Sparkline } from '../../components/viz/TelemetryCharts';
import { formatUtcStamp } from '../../lib/dataIntegrity';

interface MetricEvidence {
  label?: string;
  value?: number;
  date?: string;
  url: string;
  title?: string;
  source?: string;
  published?: string;
  terms?: string[];
  weight?: number;
}

interface StrainChannel {
  key: string;
  score: number;
  status: string;
  weight: number;
  available: boolean;
  retained: boolean;
  coverage: number;
  latest_date?: string;
  latest_value?: number;
  change_5d_pct?: number;
  change_1m_pct?: number;
  adverse_3m_pct?: number;
  return_z?: number;
  change_z?: number;
  volatility_20d?: number;
  volatility_z?: number;
  matched?: number;
  weighted_density?: number;
  method: string;
  evidence: MetricEvidence[];
  source_collected_at: string;
}

interface TrSentimentPayload {
  slug: string;
  integrity?: {
    status: string;
    syncedAt?: string;
  };
  meta: {
    project: string;
    generated: string;
    mode: string;
    version: string;
    horizon: string;
    classification: string;
    coverage: string;
    confidence: string;
    source_notes: string[];
  };
  warning: {
    score: number;
    raw_score: number;
    concurrence_bonus: number;
    status: string;
    headline: string;
    interpretation: string;
  };
  components: {
    lira_dislocation: StrainChannel;
    imported_energy: StrainChannel;
    reserve_buffer: StrainChannel;
    consumer_confidence: StrainChannel;
    narrative_strain: StrainChannel;
  };
  history: Array<{
    generated: string;
    score: number;
    status: string;
  }>;
  sources: Array<{
    name: string;
    role: string;
    url: string;
  }>;
  methodology: {
    weights: Record<string, number>;
    fallback_hours: number;
    concurrence_rule: string;
  };
  fx_history: Array<{
    date: string;
    value: number;
  }>;
}

const CHANNEL_LABELS: Record<
  keyof TrSentimentPayload['components'],
  { en: string; tr: string; unit: string; kind: 'MARKET' | 'MACRO' | 'NARRATIVE' }
> = {
  lira_dislocation: { en: 'Lira Dislocation', tr: 'Kur Ayrışması (USD/TRY)', unit: 'TRY', kind: 'MARKET' },
  imported_energy: { en: 'Imported Energy', tr: 'İthal Enerji (Brent TRY)', unit: 'TRY/bbl', kind: 'MARKET' },
  reserve_buffer: { en: 'Reserve Buffer', tr: 'Döviz Rezerv Tamponu', unit: 'USD mn', kind: 'MACRO' },
  consumer_confidence: { en: 'Consumer Confidence', tr: 'Tüketici Güven Endeksi', unit: 'OECD idx', kind: 'MACRO' },
  narrative_strain: { en: 'Narrative Strain', tr: 'Ekonomi Basın Stresi', unit: 'density', kind: 'NARRATIVE' },
};

function statusAccent(status: string): { hex: string; badge: string } {
  const s = status.toUpperCase();
  if (s === 'SEVERE' || s === 'CRITICAL') {
    return { hex: '#D44B4B', badge: 'border-[#D44B4B]/45 bg-[#D44B4B]/15 text-[#F08C8C]' };
  }
  if (s === 'ELEVATED' || s === 'HIGH') {
    return { hex: '#D4943A', badge: 'border-[#D4943A]/45 bg-[#D4943A]/15 text-[#E6AE5C]' };
  }
  if (s === 'WATCH') {
    return { hex: '#C9A44C', badge: 'border-[#C9A44C]/40 bg-[#C9A44C]/12 text-[#E5C97B]' };
  }
  return { hex: '#5CA374', badge: 'border-[#5CA374]/35 bg-[#5CA374]/10 text-[#7CC494]' };
}

export default function TrSentimentApp() {
  const { data, loading, error } = useSystemData<TrSentimentPayload>('tr-economic-sentiment');
  const [lang, setLang] = useState<'BILINGUAL' | 'TR' | 'EN'>('BILINGUAL');

  const fxStats = useMemo(() => {
    const pts = data?.fx_history ?? [];
    if (pts.length === 0) return null;
    const vals = pts.map((p) => p.value);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const first = pts[0];
    const last = pts[pts.length - 1];
    const changePct = first.value > 0 ? ((last.value - first.value) / first.value) * 100 : 0;
    return { min, max, first, last, changePct, values: vals };
  }, [data]);

  const historyStats = useMemo(() => {
    const hist = data?.history ?? [];
    if (hist.length === 0) return null;
    const vals = hist.map((h) => h.score);
    const counts: Record<string, number> = {};
    hist.forEach((h) => {
      counts[h.status] = (counts[h.status] ?? 0) + 1;
    });
    return {
      min: Math.min(...vals),
      max: Math.max(...vals),
      latest: hist[hist.length - 1],
      first: hist[0],
      values: vals,
      counts,
    };
  }, [data]);

  const channelEntries = useMemo(() => {
    if (!data) return [];
    const keys: Array<keyof TrSentimentPayload['components']> = [
      'lira_dislocation',
      'imported_energy',
      'reserve_buffer',
      'consumer_confidence',
      'narrative_strain',
    ];
    return keys.map((k) => ({ key: k, meta: CHANNEL_LABELS[k], data: data.components[k] }));
  }, [data]);

  const warningTone = data ? statusAccent(data.warning.status) : statusAccent('BASELINE');

  return (
    <div className="min-h-screen bg-[#090A0C] pt-16 text-[#F2F3F0]">
      <SystemSubHeader
        slug="tr-economic-sentiment"
        rightSlot={
          data ? (
            <span className="text-white/45">
              V{data.meta.version} · COVERAGE {data.meta.coverage} · {formatUtcStamp(data.meta.generated)}
            </span>
          ) : null
        }
      />

      {loading && (
        <div className="mx-auto max-w-[1440px] px-5 py-20 font-mono text-xs text-white/50 sm:px-8 lg:px-10">
          LOADING TÜRKİYE ECONOMIC STRAIN & FX RADAR...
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
          {/* Hero Strain Command Strip */}
          <section className="grid grid-cols-1 gap-6 border border-white/12 bg-[#0E1014] p-5 lg:grid-cols-12">
            {/* Radial Meter Column */}
            <div className="flex flex-col items-center justify-center border border-white/10 bg-[#090A0C] p-5 lg:col-span-3">
              <RadialMeter
                value={data.warning.score}
                max={100}
                label={data.warning.status}
                sublabel={`RAW ${data.warning.raw_score.toFixed(1)} · BONUS +${data.warning.concurrence_bonus}`}
                color={warningTone.hex}
              />
              <span className={`mt-3 border px-2.5 py-0.5 font-mono text-[10.5px] uppercase ${warningTone.badge}`}>
                {data.warning.status} // {data.meta.horizon}
              </span>
            </div>

            {/* Headline, Bilingual Switch & Scope Gate */}
            <div className="flex flex-col justify-between space-y-4 lg:col-span-9">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 font-mono text-[10.5px] tracking-[0.14em] text-[#C27E5A] uppercase">
                    <Activity className="h-3.5 w-3.5" />
                    <span>
                      {lang === 'TR'
                        ? 'TÜRKİYE EKONOMİK BASKI & KUR RADARI'
                        : lang === 'EN'
                        ? 'TÜRKİYE ECONOMIC STRAIN & FX RADAR'
                        : 'TÜRKİYE ECONOMIC STRAIN & FX RADAR // EKONOMİK BASKI RADARI'}
                    </span>
                  </div>

                  <div className="flex border border-white/12 bg-[#090A0C] font-mono text-[10px]">
                    {(['BILINGUAL', 'EN', 'TR'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setLang(m)}
                        className={`px-2.5 py-1 uppercase ${
                          lang === m ? 'bg-white/15 text-white' : 'text-white/45 hover:text-white'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>

                <h1 className="mt-2 text-2xl font-medium tracking-tight text-white">
                  {data.warning.headline}
                </h1>
                <p className="mt-2 max-w-3xl text-sm leading-relaxed text-white/75">
                  {data.warning.interpretation}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 font-mono sm:grid-cols-4">
                <div className="border border-white/10 bg-[#090A0C] p-3">
                  <div className="text-[9.5px] text-white/40 uppercase">Confidence // Güven</div>
                  <div className="mt-1 text-sm font-semibold text-[#7CC494]">{data.meta.confidence}</div>
                </div>
                <div className="border border-white/10 bg-[#090A0C] p-3">
                  <div className="text-[9.5px] text-white/40 uppercase">Active Channels</div>
                  <div className="mt-1 text-sm font-semibold tabular-nums text-white">{data.meta.coverage}</div>
                </div>
                <div className="border border-white/10 bg-[#090A0C] p-3">
                  <div className="text-[9.5px] text-white/40 uppercase">Horizon // Ufuk</div>
                  <div className="mt-1 text-sm font-semibold text-white">{data.meta.horizon}</div>
                </div>
                <div className="border border-white/10 bg-[#090A0C] p-3">
                  <div className="text-[9.5px] text-white/40 uppercase">Concurrence Bonus</div>
                  <div className="mt-1 text-sm font-semibold tabular-nums text-white">
                    +{data.warning.concurrence_bonus} pts
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-2 border border-white/10 bg-[#090A0C] px-3.5 py-2.5 font-mono text-[10.5px] text-white/55">
                <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C27E5A]" />
                <span>
                  CONCURRENCE RULE: {data.methodology.concurrence_rule} · FALLBACK RETENTION:{' '}
                  {data.methodology.fallback_hours}H
                </span>
              </div>
            </div>
          </section>

          {/* 5 Weighted Channel Cards */}
          <section>
            <div className="mb-3 flex items-center justify-between font-mono text-[11px] text-white/55 uppercase">
              <span>5 WEIGHTED STRAIN CHANNELS // 5 AĞIRLIKLI BASKI KANALI</span>
              <span>SUM OF WEIGHTS = 100%</span>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
              {channelEntries.map(({ key, meta, data: ch }) => {
                const tone = statusAccent(ch.status);
                const weightPct = Math.round(ch.weight * 100);
                const label =
                  lang === 'TR' ? meta.tr : lang === 'EN' ? meta.en : `${meta.en}`;
                const subLabel = lang === 'BILINGUAL' ? meta.tr : meta.kind;
                const primaryEvidence = ch.evidence[0];

                return (
                  <div
                    key={key}
                    className="flex flex-col justify-between border border-white/12 bg-[#0E1014] p-4"
                    style={{ borderTop: `2px solid ${tone.hex}` }}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 font-mono">
                        <span className="border border-white/10 bg-[#090A0C] px-1.5 py-0.5 text-[9.5px] text-white/55">
                          W: {weightPct}% · {meta.kind}
                        </span>
                        <span className={`border px-1.5 py-0.5 text-[9.5px] uppercase ${tone.badge}`}>
                          {ch.status}
                        </span>
                      </div>

                      <h3 className="mt-2.5 text-sm font-medium text-white">{label}</h3>
                      <p className="font-mono text-[10px] text-white/45">{subLabel}</p>

                      {/* Score bar */}
                      <div className="mt-3 flex items-baseline justify-between font-mono">
                        <span className="text-2xl font-semibold tabular-nums text-white">
                          {ch.score.toFixed(1)}
                        </span>
                        <span className="text-[10px] text-white/40">/ 100</span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full bg-white/[0.06]">
                        <div
                          className="h-full"
                          style={{ width: `${Math.min(100, ch.score)}%`, backgroundColor: tone.hex }}
                        />
                      </div>

                      {/* Key Telemetry Metrics */}
                      <dl className="mt-3 space-y-1.5 border-t border-white/10 pt-3 font-mono text-[10.5px]">
                        {ch.latest_value !== undefined && (
                          <div className="flex justify-between gap-2">
                            <dt className="text-white/45">LATEST ({ch.latest_date})</dt>
                            <dd className="tabular-nums text-white">
                              {ch.latest_value.toLocaleString('en-US')}
                            </dd>
                          </div>
                        )}
                        {ch.change_5d_pct !== undefined && (
                          <div className="flex justify-between gap-2">
                            <dt className="text-white/45">5D Δ%</dt>
                            <dd className="tabular-nums text-white/80">
                              {ch.change_5d_pct >= 0 ? '+' : ''}
                              {ch.change_5d_pct.toFixed(2)}%
                            </dd>
                          </div>
                        )}
                        {ch.change_1m_pct !== undefined && (
                          <div className="flex justify-between gap-2">
                            <dt className="text-white/45">1M Δ%</dt>
                            <dd className="tabular-nums text-white/80">
                              {ch.change_1m_pct >= 0 ? '+' : ''}
                              {ch.change_1m_pct.toFixed(2)}%
                            </dd>
                          </div>
                        )}
                        {ch.adverse_3m_pct !== undefined && (
                          <div className="flex justify-between gap-2">
                            <dt className="text-white/45">3M ADVERSE</dt>
                            <dd className="tabular-nums text-[#E6AE5C]">
                              {ch.adverse_3m_pct.toFixed(2)}%
                            </dd>
                          </div>
                        )}
                        {(ch.return_z !== undefined || ch.change_z !== undefined) && (
                          <div className="flex justify-between gap-2">
                            <dt className="text-white/45">Z-SCORE</dt>
                            <dd className="tabular-nums text-white/80">
                              {(ch.return_z ?? ch.change_z ?? 0).toFixed(2)}σ
                            </dd>
                          </div>
                        )}
                        {ch.matched !== undefined && (
                          <div className="flex justify-between gap-2">
                            <dt className="text-white/45">MATCHED / TOTAL</dt>
                            <dd className="tabular-nums text-white">
                              {ch.matched} / {ch.coverage}
                            </dd>
                          </div>
                        )}
                      </dl>
                    </div>

                    <div className="mt-3 border-t border-white/10 pt-2.5">
                      <p className="text-[11px] leading-snug text-white/55">{ch.method}</p>
                      {primaryEvidence?.url && (
                        <a
                          href={primaryEvidence.url}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-2 inline-flex items-center gap-1 font-mono text-[10px] text-[#C27E5A] uppercase hover:underline"
                        >
                          <span>Inspect Source</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Two-Column Charts: USD/TRY 129-Point TCMB Chart & 60-Run Strain History */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* USD/TRY 129-Point Reference Rate */}
            {fxStats && (
              <div className="border border-white/12 bg-[#0E1014] p-5 lg:col-span-7">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-3.5">
                  <div>
                    <div className="flex items-center gap-2 font-mono text-[10.5px] tracking-[0.12em] text-[#C27E5A] uppercase">
                      <TrendingUp className="h-3.5 w-3.5" />
                      <span>TCMB USD/TRY REFERENCE RATE // {data.fx_history.length} OBSERVATIONS</span>
                    </div>
                    <h2 className="mt-1 text-base font-medium text-white">
                      Official Daily FX Trajectory ({fxStats.first.date} → {fxStats.last.date})
                    </h2>
                  </div>
                  <div className="text-right font-mono">
                    <div className="text-xl font-semibold tabular-nums text-white">
                      ₺{fxStats.last.value.toFixed(4)}
                    </div>
                    <div className="text-[10.5px] tabular-nums text-[#E6AE5C]">
                      {fxStats.changePct >= 0 ? '+' : ''}
                      {fxStats.changePct.toFixed(2)}% WINDOW Δ
                    </div>
                  </div>
                </div>

                <div className="mt-4">
                  <Sparkline values={fxStats.values} color="#C27E5A" height={150} />
                </div>

                <div className="mt-4 grid grid-cols-3 gap-3 border-t border-white/10 pt-3.5 font-mono text-xs">
                  <div className="border border-white/10 bg-[#090A0C] p-2.5">
                    <div className="text-[9.5px] text-white/40 uppercase">Window Min</div>
                    <div className="mt-0.5 tabular-nums text-white">₺{fxStats.min.toFixed(4)}</div>
                  </div>
                  <div className="border border-white/10 bg-[#090A0C] p-2.5">
                    <div className="text-[9.5px] text-white/40 uppercase">Window Max</div>
                    <div className="mt-0.5 tabular-nums text-white">₺{fxStats.max.toFixed(4)}</div>
                  </div>
                  <div className="border border-white/10 bg-[#090A0C] p-2.5">
                    <div className="text-[9.5px] text-white/40 uppercase">Latest ({fxStats.last.date})</div>
                    <div className="mt-0.5 tabular-nums text-[#C27E5A]">₺{fxStats.last.value.toFixed(4)}</div>
                  </div>
                </div>
              </div>
            )}

            {/* 60-Run Composite Strain History */}
            {historyStats && (
              <div className="border border-white/12 bg-[#0E1014] p-5 lg:col-span-5">
                <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3.5">
                  <div>
                    <div className="flex items-center gap-2 font-mono text-[10.5px] tracking-[0.12em] text-[#7CC494] uppercase">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      <span>STRAIN HISTORY // {data.history.length} SCHEDULED RUNS</span>
                    </div>
                    <h2 className="mt-1 text-base font-medium text-white">
                      Composite Anomaly Score Persistence
                    </h2>
                  </div>
                  <div className="text-right font-mono text-xs tabular-nums text-white/60">
                    RANGE {historyStats.min.toFixed(1)}–{historyStats.max.toFixed(1)}
                  </div>
                </div>

                <div className="mt-4">
                  <Sparkline values={historyStats.values} color={warningTone.hex} height={150} />
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3.5 font-mono text-[10.5px]">
                  <div className="flex flex-wrap gap-1.5">
                    {Object.entries(historyStats.counts).map(([st, cnt]) => {
                      const t = statusAccent(st);
                      return (
                        <span key={st} className={`border px-2 py-0.5 uppercase ${t.badge}`}>
                          {st}: {cnt} RUNS
                        </span>
                      );
                    })}
                  </div>
                  <span className="text-white/40">
                    SINCE {historyStats.first.generated.slice(0, 10)}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Narrative Strain Evidence Wire + Official Source Attribution */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Turkish Stress Headlines */}
            <div className="border border-white/12 bg-[#0E1014] p-5 lg:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div className="flex items-center gap-2 font-mono text-[10.5px] tracking-[0.14em] text-white/75 uppercase">
                  <Newspaper className="h-3.5 w-3.5 text-[#C27E5A]" />
                  <span>
                    NARRATIVE STRAIN EVIDENCE WIRE // TÜRKÇE EKONOMİ BASIN ÖRNEKLEMİ (
                    {data.components.narrative_strain.evidence.length} TOP MATCHES)
                  </span>
                </div>
                <span className="font-mono text-[10px] text-white/45">
                  DENSITY: {data.components.narrative_strain.weighted_density}
                </span>
              </div>

              <div className="mt-3 divide-y divide-white/[0.06]">
                {data.components.narrative_strain.evidence.slice(0, 10).map((ev, idx) => (
                  <a
                    key={`${ev.url}-${idx}`}
                    href={ev.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-start justify-between gap-4 py-3 transition-colors hover:bg-white/[0.02]"
                  >
                    <div className="space-y-1">
                      <div className="text-xs leading-snug text-white/90 hover:text-white">
                        {ev.title ?? ev.label}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] text-white/45">
                        <span>{ev.source ?? 'RSS'}</span>
                        <span>·</span>
                        <span>{ev.published ? formatUtcStamp(ev.published) : ev.date}</span>
                        {ev.terms?.map((term) => (
                          <span
                            key={term}
                            className="border border-[#C27E5A]/35 bg-[#C27E5A]/10 px-1.5 py-0.5 text-[9.5px] text-[#E0A382] uppercase"
                          >
                            {term}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2 font-mono text-[10.5px] text-white/60">
                      {ev.weight !== undefined && (
                        <span className="tabular-nums text-[#E6AE5C]">W:{ev.weight.toFixed(1)}</span>
                      )}
                      <ExternalLink className="h-3.5 w-3.5 text-white/35" />
                    </div>
                  </a>
                ))}
              </div>
            </div>

            {/* Official Source Attribution Ledger */}
            <div className="border border-white/12 bg-[#0E1014] p-5 lg:col-span-4">
              <div className="flex items-center gap-2 border-b border-white/10 pb-3 font-mono text-[10.5px] tracking-[0.14em] text-white/75 uppercase">
                <Database className="h-3.5 w-3.5 text-[#7CC494]" />
                <span>UPSTREAM DATA PROVENANCE // KAYNAKLAR</span>
              </div>

              <div className="mt-3 space-y-2.5">
                {data.sources.map((src) => (
                  <a
                    key={src.name}
                    href={src.url}
                    target="_blank"
                    rel="noreferrer"
                    className="block border border-white/10 bg-[#090A0C] p-3 transition-colors hover:border-white/30"
                  >
                    <div className="flex items-center justify-between font-mono text-xs font-medium text-white">
                      <span>{src.name}</span>
                      <ExternalLink className="h-3.5 w-3.5 text-white/40" />
                    </div>
                    <p className="mt-1 text-[11px] text-white/55">{src.role}</p>
                  </a>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
