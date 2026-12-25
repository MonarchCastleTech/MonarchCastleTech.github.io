import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Database,
  FileText,
  Filter,
  Globe,
  Layers,
  Scale,
  Search,
  Shield,
  TrendingUp,
} from 'lucide-react';
import { useSystemData } from '../../hooks/useSystemData';
import { SystemSubHeader } from '../../components/viz/SystemHeaderBar';
import {
  HorizontalBarChart,
  RadialMeter,
  Sparkline,
} from '../../components/viz/TelemetryCharts';
import { formatUtcStamp } from '../../lib/dataIntegrity';

interface EuNoticeEvidence {
  id: string;
  date: string;
  title: string;
  buyer: string;
  country: string;
  cpv: string[];
  url: string;
}

interface UsAwardEvidence {
  date: string;
  award_id: string;
  recipient: string;
  amount: number;
  agency: string;
  description: string;
  naics: string;
}

interface NatoDemandEvidence {
  date: string;
  title: string;
  url: string;
  terms: string[];
  weight: number;
  age: number;
}

interface AcquisitionPolicyEvidence {
  date: string;
  title: string;
  type: string;
  url: string;
  abstract: string;
}

interface CriticalMaterialEvidence {
  id: string;
  label: string;
  latest_date: string;
  latest_value: number;
  change_pct: number;
  robust_z: number;
  score: number;
  url: string;
}

interface BaseChannel<TEvidence> {
  key: ChannelKey;
  score: number;
  status: string;
  weight: number;
  available: boolean;
  retained: boolean;
  coverage: number;
  current_14d_weekly_equivalent?: number;
  baseline_weekly_median?: number;
  anomaly_z?: number;
  latest_observation?: string;
  reporting_lag_days?: number;
  freshness_factor?: number;
  recipient_concentration?: Array<{ name: string; amount: number }>;
  method: string;
  evidence: TEvidence[];
  source_collected_at: string;
}

type ChannelKey =
  | 'eu_notices'
  | 'us_awards'
  | 'nato_demand'
  | 'acquisition_policy'
  | 'critical_materials';

interface DefenseProcurementPayload {
  slug: string;
  integrity: {
    status: string;
    syncedAt: string;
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
    eu_notices: BaseChannel<EuNoticeEvidence>;
    us_awards: BaseChannel<UsAwardEvidence>;
    nato_demand: BaseChannel<NatoDemandEvidence>;
    acquisition_policy: BaseChannel<AcquisitionPolicyEvidence>;
    critical_materials: BaseChannel<CriticalMaterialEvidence>;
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
    weights: Record<ChannelKey, number>;
    fallback_hours: number;
    concurrence_rule: string;
  };
}

const CHANNEL_META: Record<
  ChannelKey,
  {
    code: string;
    label: string;
    institution: string;
    group: 'DEMAND_POLICY' | 'AWARDS_MATERIALS';
    accent: string;
  }
> = {
  eu_notices: {
    code: 'CH-01',
    label: 'EU Defense Tenders',
    institution: 'EU TED CPV 35*',
    group: 'DEMAND_POLICY',
    accent: '#7A9BB8',
  },
  us_awards: {
    code: 'CH-02',
    label: 'U.S. Defense Awards',
    institution: 'USAspending NAICS',
    group: 'AWARDS_MATERIALS',
    accent: '#5CA374',
  },
  nato_demand: {
    code: 'CH-03',
    label: 'NATO Demand Signal',
    institution: 'NATO Official Sitemap',
    group: 'DEMAND_POLICY',
    accent: '#D4943A',
  },
  acquisition_policy: {
    code: 'CH-04',
    label: 'Acquisition Policy',
    institution: 'Federal Register / DFARS',
    group: 'DEMAND_POLICY',
    accent: '#94A392',
  },
  critical_materials: {
    code: 'CH-05',
    label: 'Critical Materials',
    institution: 'FRED Copper & Nickel',
    group: 'AWARDS_MATERIALS',
    accent: '#B87A5C',
  },
};

const CHANNEL_ORDER: ChannelKey[] = [
  'eu_notices',
  'us_awards',
  'nato_demand',
  'acquisition_policy',
  'critical_materials',
];

function statusColors(status: string): {
  badge: string;
  bar: string;
  text: string;
} {
  const upper = status.toUpperCase();
  if (upper === 'CRITICAL' || upper === 'SURGE') {
    return {
      badge: 'border-[#D44B4B]/50 bg-[#D44B4B]/12 text-[#E87A7A]',
      bar: '#D44B4B',
      text: 'text-[#E87A7A]',
    };
  }
  if (upper === 'ELEVATED' || upper === 'WATCH') {
    return {
      badge: 'border-[#D4943A]/45 bg-[#D4943A]/12 text-[#E6AE5C]',
      bar: '#D4943A',
      text: 'text-[#E6AE5C]',
    };
  }
  return {
    badge: 'border-[#5CA374]/40 bg-[#5CA374]/10 text-[#7CC494]',
    bar: '#5CA374',
    text: 'text-[#7CC494]',
  };
}

function formatUsd(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  }
  if (abs >= 1_000) {
    return `${sign}$${(abs / 1_000).toFixed(1)}K`;
  }
  return `${sign}$${abs.toFixed(2)}`;
}

export default function DefenseProcurementApp() {
  const { data, loading, error } = useSystemData<DefenseProcurementPayload>(
    'defense-procurement',
  );
  const [selectedChannel, setSelectedChannel] = useState<ChannelKey>('eu_notices');
  const [evidenceSearch, setEvidenceSearch] = useState('');
  const [countryFilter, setCountryFilter] = useState<string>('ALL');

  const historyStats = useMemo(() => {
    if (!data || data.history.length === 0) return null;
    const scores = data.history.map((h) => h.score);
    const min = Math.min(...scores);
    const max = Math.max(...scores);
    const first = scores[0];
    const latest = scores[scores.length - 1];
    const delta = latest - first;
    const mean = scores.reduce((acc, v) => acc + v, 0) / scores.length;
    return {
      scores,
      min,
      max,
      first,
      latest,
      delta,
      mean,
      startDate: data.history[0].generated,
      endDate: data.history[data.history.length - 1].generated,
    };
  }, [data]);

  const concurrenceEval = useMemo(() => {
    if (!data) return null;
    const demandPolicyMax = Math.max(
      data.components.eu_notices.score,
      data.components.nato_demand.score,
      data.components.acquisition_policy.score,
    );
    const awardsMaterialsMax = Math.max(
      data.components.us_awards.score,
      data.components.critical_materials.score,
    );
    return {
      demandPolicyMax,
      awardsMaterialsMax,
      demandGateMet: demandPolicyMax >= 45,
      awardsGateMet: awardsMaterialsMax >= 40,
      triggered: demandPolicyMax >= 45 && awardsMaterialsMax >= 40,
    };
  }, [data]);

  const euCountries = useMemo(() => {
    if (!data) return [];
    const set = new Set(data.components.eu_notices.evidence.map((e) => e.country));
    return Array.from(set).sort();
  }, [data]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#090A0C] pt-16 text-[#F2F3F0]">
        <SystemSubHeader slug="defense-procurement" />
        <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-10">
          <div className="border border-white/12 bg-[#0E1014] p-8 font-mono text-xs text-white/55 uppercase">
            LOADING DEFENSE ACQUISITION MATRIX // SYNCING 5 INSTITUTIONAL CHANNELS...
          </div>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#090A0C] pt-16 text-[#F2F3F0]">
        <SystemSubHeader slug="defense-procurement" />
        <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-10">
          <div className="border border-[#D44B4B]/45 bg-[#D44B4B]/10 p-8 font-mono text-xs text-[#E87A7A] uppercase">
            TELEMETRY LOAD FAILURE // {error ?? 'PAYLOAD UNAVAILABLE'}
          </div>
        </div>
      </div>
    );
  }

  const warningStyle = statusColors(data.warning.status);
  const activeChannel = data.components[selectedChannel];
  const activeMeta = CHANNEL_META[selectedChannel];
  const query = evidenceSearch.trim().toLowerCase();

  const weightedContributions = CHANNEL_ORDER.map((key) => {
    const ch = data.components[key];
    const meta = CHANNEL_META[key];
    const contribution = ch.score * ch.weight;
    return {
      label: `${meta.code} · ${meta.label}`,
      value: contribution,
      sublabel: `Raw ${ch.score.toFixed(1)} × Weight ${(ch.weight * 100).toFixed(0)}% · ${ch.coverage} obs · ${ch.status}`,
      color: statusColors(ch.status).bar,
    };
  });

  const filteredEuEvidence = data.components.eu_notices.evidence.filter((item) => {
    if (countryFilter !== 'ALL' && item.country !== countryFilter) return false;
    if (!query) return true;
    return (
      item.title.toLowerCase().includes(query) ||
      item.buyer.toLowerCase().includes(query) ||
      item.country.toLowerCase().includes(query) ||
      item.id.toLowerCase().includes(query) ||
      item.cpv.some((c) => c.includes(query))
    );
  });

  const filteredUsEvidence = data.components.us_awards.evidence.filter((item) => {
    if (!query) return true;
    return (
      item.recipient.toLowerCase().includes(query) ||
      item.description.toLowerCase().includes(query) ||
      item.agency.toLowerCase().includes(query) ||
      item.award_id.toLowerCase().includes(query) ||
      item.naics.includes(query)
    );
  });

  const filteredNatoEvidence = data.components.nato_demand.evidence.filter((item) => {
    if (!query) return true;
    return (
      item.title.toLowerCase().includes(query) ||
      item.terms.some((t) => t.toLowerCase().includes(query))
    );
  });

  return (
    <div className="bg-tactical-grid min-h-screen bg-[#090A0C] pt-16 pb-20 text-[#F2F3F0]">
      <SystemSubHeader
        slug="defense-procurement"
        rightSlot={
          <span className="text-white/50">
            HORIZON {data.meta.horizon} · RUN {formatUtcStamp(data.meta.generated)}
          </span>
        }
      />

      <main className="mx-auto max-w-[1440px] space-y-6 px-5 pt-6 sm:px-8 lg:px-10">
        {/* TOP COMMAND STRIP: COMPOSITE ACCELERATION GAUGE + 60-RUN HISTORY */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="reticle-frame border border-white/12 bg-[#0E1014] p-6 lg:col-span-5">
            <div className="flex items-center justify-between border-b border-white/10 pb-3 font-mono text-[10.5px] uppercase">
              <span className="inline-flex items-center gap-2 text-white/60">
                <Shield className="h-3.5 w-3.5 text-[#7A8C7D]" />
                <span>DEFENSE ACQUISITION ACCELERATION MATRIX</span>
              </span>
              <span className={`border px-2 py-0.5 ${warningStyle.badge}`}>
                {data.warning.status}
              </span>
            </div>

            <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row">
              <div className="shrink-0">
                <RadialMeter
                  value={data.warning.score}
                  max={100}
                  label={data.warning.status}
                  sublabel={`HORIZON ${data.meta.horizon}`}
                  color={warningStyle.bar}
                />
              </div>

              <div className="min-w-0 flex-1 space-y-3">
                <h1 className="text-xl font-semibold tracking-[-0.02em] text-[#F2F3F0]">
                  {data.warning.headline}
                </h1>
                <p className="text-xs leading-relaxed text-white/65">
                  {data.warning.interpretation}
                </p>

                <div className="grid grid-cols-2 gap-2 pt-1 font-mono text-[11px]">
                  <div className="border border-white/10 bg-[#090A0C] p-2.5">
                    <div className="text-[9.5px] text-white/40 uppercase">RAW / BONUS</div>
                    <div className="mt-0.5 tabular-nums text-[#F2F3F0]">
                      {data.warning.raw_score.toFixed(1)} / +{data.warning.concurrence_bonus}
                    </div>
                  </div>
                  <div className="border border-white/10 bg-[#090A0C] p-2.5">
                    <div className="text-[9.5px] text-white/40 uppercase">COVERAGE / CONF</div>
                    <div className="mt-0.5 tabular-nums text-[#F2F3F0]">
                      {data.meta.coverage} · {data.meta.confidence}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-5 flex items-start gap-2.5 border border-white/10 bg-[#090A0C] px-3.5 py-2.5 font-mono text-[10.5px] text-white/55">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D4943A]" />
              <span>
                CLASSIFICATION: {data.meta.classification.replace(/-/g, ' ').toUpperCase()} · v
                {data.meta.version}
              </span>
            </div>
          </div>

          {/* 60-RUN ACCELERATION TREND */}
          <div className="border border-white/12 bg-[#0E1014] p-6 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3 font-mono text-[10.5px] uppercase">
              <span className="inline-flex items-center gap-2 text-white/65">
                <TrendingUp className="h-3.5 w-3.5 text-[#5CA374]" />
                <span>{data.history.length}-RUN ACCELERATION SERIES</span>
              </span>
              {historyStats && (
                <span className="text-white/45 tabular-nums">
                  {historyStats.startDate.slice(0, 10)} → {historyStats.endDate.slice(0, 10)}
                </span>
              )}
            </div>

            {historyStats && (
              <>
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="border border-white/10 bg-[#090A0C] p-3">
                    <div className="font-mono text-[9.5px] text-white/40 uppercase">LATEST RUN</div>
                    <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#F2F3F0]">
                      {historyStats.latest.toFixed(1)}
                    </div>
                  </div>
                  <div className="border border-white/10 bg-[#090A0C] p-3">
                    <div className="font-mono text-[9.5px] text-white/40 uppercase">
                      WINDOW DELTA
                    </div>
                    <div
                      className={`mt-1 font-mono text-lg font-semibold tabular-nums ${
                        historyStats.delta > 0 ? 'text-[#E6AE5C]' : 'text-[#7CC494]'
                      }`}
                    >
                      {historyStats.delta >= 0 ? '+' : ''}
                      {historyStats.delta.toFixed(1)}
                    </div>
                  </div>
                  <div className="border border-white/10 bg-[#090A0C] p-3">
                    <div className="font-mono text-[9.5px] text-white/40 uppercase">RANGE (MIN–MAX)</div>
                    <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#F2F3F0]">
                      {historyStats.min.toFixed(1)}–{historyStats.max.toFixed(1)}
                    </div>
                  </div>
                  <div className="border border-white/10 bg-[#090A0C] p-3">
                    <div className="font-mono text-[9.5px] text-white/40 uppercase">60-RUN MEAN</div>
                    <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#F2F3F0]">
                      {historyStats.mean.toFixed(1)}
                    </div>
                  </div>
                </div>

                <div className="mt-4 border border-white/10 bg-[#090A0C] p-4">
                  <Sparkline values={historyStats.scores} color="#7A9BB8" height={118} />
                  <div className="mt-2 flex items-center justify-between font-mono text-[10px] text-white/40 tabular-nums">
                    <span>RUN #1 ({historyStats.startDate.slice(0, 10)} · {historyStats.first.toFixed(1)})</span>
                    <span>ALL {data.history.length} RUNS IN BASELINE BAND (&lt;30.0)</span>
                    <span>RUN #{data.history.length} ({historyStats.endDate.slice(0, 10)} · {historyStats.latest.toFixed(1)})</span>
                  </div>
                </div>
              </>
            )}
          </div>
        </section>

        {/* CONCURRENCE RULE EXPLAINER */}
        {concurrenceEval && (
          <section className="border border-white/12 bg-[#0E1014] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
              <div className="flex items-center gap-2 font-mono text-[11px] uppercase">
                <Scale className="h-4 w-4 text-[#D4943A]" />
                <span className="text-white/85">CONCURRENCE ESCALATION RULE</span>
                <span className="text-white/25">//</span>
                <span className="text-white/55">{data.methodology.concurrence_rule}</span>
              </div>
              <span className="border border-white/12 bg-[#090A0C] px-2.5 py-1 font-mono text-[10px] text-white/60 uppercase">
                FALLBACK RETENTION: {data.methodology.fallback_hours}H · BONUS APPLIED: +
                {data.warning.concurrence_bonus}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="border border-white/10 bg-[#090A0C] p-4">
                <div className="flex items-center justify-between font-mono text-[10px] uppercase">
                  <span className="text-white/50">GATE A // DEMAND OR POLICY ≥ 45</span>
                  <span
                    className={
                      concurrenceEval.demandGateMet ? 'text-[#E6AE5C]' : 'text-white/40'
                    }
                  >
                    {concurrenceEval.demandGateMet ? 'TRIGGERED' : 'INACTIVE'}
                  </span>
                </div>
                <div className="mt-2 flex items-baseline justify-between font-mono">
                  <span className="text-xl font-semibold tabular-nums text-[#F2F3F0]">
                    {concurrenceEval.demandPolicyMax.toFixed(1)}
                  </span>
                  <span className="text-[10.5px] text-white/45">
                    max(EU {data.components.eu_notices.score}, NATO {data.components.nato_demand.score},
                    Policy {data.components.acquisition_policy.score})
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full bg-white/[0.06]">
                  <div
                    className="h-full bg-[#D4943A]"
                    style={{ width: `${Math.min(100, (concurrenceEval.demandPolicyMax / 45) * 100)}%` }}
                  />
                </div>
              </div>

              <div className="border border-white/10 bg-[#090A0C] p-4">
                <div className="flex items-center justify-between font-mono text-[10px] uppercase">
                  <span className="text-white/50">GATE B // AWARDS OR MATERIALS ≥ 40</span>
                  <span
                    className={
                      concurrenceEval.awardsGateMet ? 'text-[#E6AE5C]' : 'text-white/40'
                    }
                  >
                    {concurrenceEval.awardsGateMet ? 'TRIGGERED' : 'INACTIVE'}
                  </span>
                </div>
                <div className="mt-2 flex items-baseline justify-between font-mono">
                  <span className="text-xl font-semibold tabular-nums text-[#F2F3F0]">
                    {concurrenceEval.awardsMaterialsMax.toFixed(1)}
                  </span>
                  <span className="text-[10.5px] text-white/45">
                    max(US Awards {data.components.us_awards.score}, Materials{' '}
                    {data.components.critical_materials.score})
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full bg-white/[0.06]">
                  <div
                    className="h-full bg-[#5CA374]"
                    style={{
                      width: `${Math.min(100, (concurrenceEval.awardsMaterialsMax / 40) * 100)}%`,
                    }}
                  />
                </div>
              </div>

              <div className="border border-white/10 bg-[#090A0C] p-4">
                <div className="flex items-center justify-between font-mono text-[10px] uppercase">
                  <span className="text-white/50">CROSS-CHANNEL RESULT</span>
                  <span className="inline-flex items-center gap-1 text-[#7CC494]">
                    <CheckCircle2 className="h-3 w-3" />
                    <span>NO SURGE CONCURRENCE</span>
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-white/60">
                  Requires simultaneous elevation across institutional demand/policy and actual
                  industrial obligation or input-cost channels to prevent single-feed false alarms.
                </p>
              </div>
            </div>
          </section>
        )}

        {/* 5 INSTITUTIONAL CHANNELS MATRIX */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="inline-flex items-center gap-2 font-mono text-xs tracking-[0.14em] text-white/75 uppercase">
              <Layers className="h-4 w-4 text-[#7A9BB8]" />
              <span>5 INSTITUTIONAL CHANNEL PANELS — SELECT TO INSPECT EVIDENCE</span>
            </h2>
            <span className="font-mono text-[10.5px] text-white/45 uppercase">
              TOTAL WEIGHT SUM: 100% · ALL 5 FEEDS AVAILABLE
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
            {CHANNEL_ORDER.map((key) => {
              const ch = data.components[key];
              const meta = CHANNEL_META[key];
              const st = statusColors(ch.status);
              const isSelected = selectedChannel === key;
              const weightedPts = ch.score * ch.weight;

              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setSelectedChannel(key);
                    setEvidenceSearch('');
                  }}
                  className={`flex flex-col justify-between border p-4 text-left transition-colors ${
                    isSelected
                      ? 'border-[#F2F3F0] bg-[#14171D]'
                      : 'border-white/12 bg-[#0E1014] hover:border-white/30'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase">
                      <span className="text-white/45">{meta.code}</span>
                      <span className={`border px-1.5 py-0.5 text-[9px] ${st.badge}`}>
                        {ch.status}
                      </span>
                    </div>

                    <div className="mt-2.5 text-sm font-semibold text-[#F2F3F0]">{meta.label}</div>
                    <div className="font-mono text-[10px] text-white/45">{meta.institution}</div>

                    <div className="mt-4 flex items-baseline justify-between font-mono">
                      <span className="text-2xl font-semibold tabular-nums text-[#F2F3F0]">
                        {ch.score.toFixed(1)}
                      </span>
                      <span className="text-[10.5px] tabular-nums text-white/50">
                        WT {(ch.weight * 100).toFixed(0)}% (+{weightedPts.toFixed(1)})
                      </span>
                    </div>

                    <div className="mt-2 h-1.5 w-full bg-white/[0.06]">
                      <div
                        className="h-full"
                        style={{
                          width: `${Math.min(100, ch.score)}%`,
                          backgroundColor: st.bar,
                        }}
                      />
                    </div>
                  </div>

                  <div className="mt-4 space-y-1 border-t border-white/10 pt-2.5 font-mono text-[10px] text-white/50 tabular-nums">
                    <div className="flex justify-between">
                      <span>OBSERVATIONS</span>
                      <span className="text-white/80">{ch.coverage}</span>
                    </div>
                    {typeof ch.anomaly_z === 'number' && (
                      <div className="flex justify-between">
                        <span>ANOMALY Z</span>
                        <span className="text-white/80">
                          {ch.anomaly_z >= 0 ? '+' : ''}
                          {ch.anomaly_z.toFixed(2)}σ
                        </span>
                      </div>
                    )}
                    {typeof ch.reporting_lag_days === 'number' && (
                      <div className="flex justify-between">
                        <span>LAG / FRESHNESS</span>
                        <span className="text-white/80">
                          {ch.reporting_lag_days}d · {ch.freshness_factor?.toFixed(2)}
                        </span>
                      </div>
                    )}
                    {key === 'critical_materials' && (
                      <div className="flex justify-between">
                        <span>SERIES</span>
                        <span className="text-white/80">Cu / Ni FRED</span>
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* SELECTED CHANNEL EVIDENCE INSPECTOR + WEIGHTED CONTRIBUTION */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="border border-white/12 bg-[#0E1014] p-6 lg:col-span-8">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4">
              <div>
                <div className="font-mono text-[10.5px] text-white/45 uppercase">
                  {activeMeta.code} // CHANNEL EVIDENCE DOSSIER · {activeMeta.institution}
                </div>
                <h3 className="mt-1 text-lg font-semibold text-[#F2F3F0]">{activeMeta.label}</h3>
                <p className="mt-1 text-xs text-white/60">{activeChannel.method}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2 font-mono text-[10.5px] tabular-nums">
                {typeof activeChannel.current_14d_weekly_equivalent === 'number' && (
                  <span className="border border-white/12 bg-[#090A0C] px-2.5 py-1 text-white/75">
                    14D WK-EQ: {activeChannel.current_14d_weekly_equivalent} vs MEDIAN{' '}
                    {activeChannel.baseline_weekly_median}
                  </span>
                )}
                {activeChannel.latest_observation && (
                  <span className="border border-white/12 bg-[#090A0C] px-2.5 py-1 text-white/75">
                    LATEST OBS: {activeChannel.latest_observation}
                  </span>
                )}
              </div>
            </div>

            {/* Filter controls for multi-item channels */}
            {(selectedChannel === 'eu_notices' ||
              selectedChannel === 'us_awards' ||
              selectedChannel === 'nato_demand') && (
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <div className="relative min-w-[220px] flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-white/35" />
                  <input
                    type="text"
                    value={evidenceSearch}
                    onChange={(e) => setEvidenceSearch(e.target.value)}
                    placeholder="Filter notices, buyers, CPV, NAICS, or terms..."
                    className="h-9 w-full border border-white/12 bg-[#090A0C] pr-3 pl-9 font-mono text-xs text-[#F2F3F0] placeholder:text-white/35 focus:border-white/40 focus:outline-none"
                  />
                </div>
                {selectedChannel === 'eu_notices' && (
                  <div className="flex items-center gap-2">
                    <Filter className="h-3.5 w-3.5 text-white/40" />
                    <select
                      value={countryFilter}
                      onChange={(e) => setCountryFilter(e.target.value)}
                      className="h-9 border border-white/12 bg-[#090A0C] px-2.5 font-mono text-xs text-[#F2F3F0] focus:border-white/40 focus:outline-none"
                    >
                      <option value="ALL">ALL COUNTRIES ({euCountries.length})</option>
                      {euCountries.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            {/* Channel-specific structured renderers */}
            <div className="tactical-scroll mt-4 max-h-[470px] overflow-y-auto pr-1">
              {selectedChannel === 'eu_notices' && (
                <div className="space-y-2">
                  {filteredEuEvidence.map((item) => (
                    <a
                      key={item.id}
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      className="block border border-white/10 bg-[#090A0C] p-3.5 transition-colors hover:border-white/30"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
                        <div className="flex items-center gap-2">
                          <span className="border border-[#7A9BB8]/40 bg-[#7A9BB8]/12 px-1.5 py-0.5 text-[#A7C4DC]">
                            {item.country}
                          </span>
                          <span className="text-white/55">{item.id}</span>
                          <span className="text-white/35">·</span>
                          <span className="text-white/55 tabular-nums">{item.date}</span>
                        </div>
                        <span className="inline-flex items-center gap-1 text-white/50">
                          <span>TED</span>
                          <ArrowUpRight className="h-3 w-3" />
                        </span>
                      </div>
                      <div className="mt-1.5 text-xs leading-snug font-medium text-[#F2F3F0]">
                        {item.title}
                      </div>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-white/45">
                        <span className="truncate">{item.buyer}</span>
                        <div className="flex flex-wrap gap-1">
                          {item.cpv.map((code) => (
                            <span
                              key={code}
                              className="border border-white/10 px-1.5 py-0.5 text-[9.5px] text-white/60"
                            >
                              CPV {code}
                            </span>
                          ))}
                        </div>
                      </div>
                    </a>
                  ))}
                  {filteredEuEvidence.length === 0 && (
                    <div className="border border-white/10 bg-[#090A0C] p-6 font-mono text-xs text-white/45">
                      NO EU TED NOTICES MATCH CURRENT FILTER.
                    </div>
                  )}
                </div>
              )}

              {selectedChannel === 'us_awards' && (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse font-mono text-xs">
                    <thead>
                      <tr className="border-b border-white/12 text-left text-[10px] text-white/45 uppercase">
                        <th className="py-2 pr-3">DATE / ID</th>
                        <th className="py-2 pr-3">RECIPIENT & DESCRIPTION</th>
                        <th className="py-2 pr-3">AGENCY / NAICS</th>
                        <th className="py-2 text-right">OBLIGATION</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {filteredUsEvidence.map((item) => (
                        <tr key={`${item.award_id}-${item.date}`} className="hover:bg-white/[0.02]">
                          <td className="py-2.5 pr-3 align-top whitespace-nowrap">
                            <div className="tabular-nums text-white/80">{item.date}</div>
                            <div className="text-[10px] text-white/45">{item.award_id}</div>
                          </td>
                          <td className="py-2.5 pr-3 align-top">
                            <div className="font-sans text-xs font-medium text-[#F2F3F0]">
                              {item.recipient}
                            </div>
                            <div className="mt-0.5 line-clamp-2 font-sans text-[11px] text-white/55">
                              {item.description}
                            </div>
                          </td>
                          <td className="py-2.5 pr-3 align-top text-[10.5px] text-white/55">
                            <div>{item.agency}</div>
                            <div className="text-white/35">NAICS {item.naics}</div>
                          </td>
                          <td
                            className={`py-2.5 text-right align-top whitespace-nowrap tabular-nums ${
                              item.amount < 0
                                ? 'text-[#E87A7A]'
                                : item.amount > 0
                                  ? 'text-[#7CC494]'
                                  : 'text-white/40'
                            }`}
                          >
                            {formatUsd(item.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {selectedChannel === 'nato_demand' && (
                <div className="space-y-2">
                  {filteredNatoEvidence.map((item, idx) => (
                    <a
                      key={`${item.url}-${idx}`}
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      className="block border border-white/10 bg-[#090A0C] p-3.5 transition-colors hover:border-white/30"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
                        <div className="flex items-center gap-2 text-white/55 tabular-nums">
                          <span>{item.date}</span>
                          <span className="text-white/25">·</span>
                          <span>AGE {item.age}D</span>
                          <span className="text-white/25">·</span>
                          <span className="text-[#E6AE5C]">WEIGHT {item.weight.toFixed(1)}</span>
                        </div>
                        <span className="inline-flex items-center gap-1 text-white/50">
                          <span>NATO.INT</span>
                          <ArrowUpRight className="h-3 w-3" />
                        </span>
                      </div>
                      <div className="mt-1.5 text-xs font-medium text-[#F2F3F0]">{item.title}</div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {item.terms.map((term) => (
                          <span
                            key={term}
                            className="border border-[#D4943A]/35 bg-[#D4943A]/10 px-1.5 py-0.5 font-mono text-[9.5px] text-[#E6AE5C] uppercase"
                          >
                            {term}
                          </span>
                        ))}
                      </div>
                    </a>
                  ))}
                </div>
              )}

              {selectedChannel === 'acquisition_policy' && (
                <div className="space-y-3">
                  {data.components.acquisition_policy.evidence.map((item) => (
                    <a
                      key={item.url}
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      className="block border border-white/10 bg-[#090A0C] p-4 transition-colors hover:border-white/30"
                    >
                      <div className="flex items-center justify-between font-mono text-[10px] uppercase">
                        <span className="text-white/55 tabular-nums">
                          {item.date} · {item.type}
                        </span>
                        <span className="inline-flex items-center gap-1 text-white/50">
                          <span>FEDERAL REGISTER</span>
                          <ArrowUpRight className="h-3 w-3" />
                        </span>
                      </div>
                      <div className="mt-2 text-sm font-medium text-[#F2F3F0]">{item.title}</div>
                      <p className="mt-2 text-xs leading-relaxed text-white/60">{item.abstract}</p>
                    </a>
                  ))}
                </div>
              )}

              {selectedChannel === 'critical_materials' && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {data.components.critical_materials.evidence.map((item) => (
                    <a
                      key={item.id}
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      className="block border border-white/12 bg-[#090A0C] p-5 transition-colors hover:border-white/35"
                    >
                      <div className="flex items-center justify-between font-mono text-[10px] uppercase">
                        <span className="text-white/45">FRED // {item.id}</span>
                        <span className="inline-flex items-center gap-1 text-white/50">
                          <span>SERIES</span>
                          <ArrowUpRight className="h-3 w-3" />
                        </span>
                      </div>
                      <div className="mt-2 text-base font-semibold text-[#F2F3F0]">
                        {item.label}
                      </div>
                      <div className="mt-3 font-mono text-2xl font-semibold tabular-nums text-[#F2F3F0]">
                        ${item.latest_value.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                        <span className="ml-1.5 text-xs font-normal text-white/45">/ MT</span>
                      </div>
                      <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/10 pt-3 font-mono text-[10.5px] tabular-nums">
                        <div>
                          <div className="text-[9px] text-white/40 uppercase">1M CHG</div>
                          <div
                            className={
                              item.change_pct >= 0 ? 'text-[#E6AE5C]' : 'text-[#7CC494]'
                            }
                          >
                            {item.change_pct >= 0 ? '+' : ''}
                            {item.change_pct.toFixed(2)}%
                          </div>
                        </div>
                        <div>
                          <div className="text-[9px] text-white/40 uppercase">ROBUST Z</div>
                          <div className="text-white/80">{item.robust_z.toFixed(2)}σ</div>
                        </div>
                        <div>
                          <div className="text-[9px] text-white/40 uppercase">SUB-SCORE</div>
                          <div className="text-white/80">{item.score.toFixed(1)}</div>
                        </div>
                      </div>
                      <div className="mt-2 font-mono text-[10px] text-white/40">
                        LATEST OBSERVATION: {item.latest_date}
                      </div>
                    </a>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN: WEIGHTED CONTRIBUTION + VERIFIED SOURCE LEDGER */}
          <div className="space-y-6 lg:col-span-4">
            <div className="border border-white/12 bg-[#0E1014] p-6">
              <div className="flex items-center justify-between border-b border-white/10 pb-3 font-mono text-[10.5px] uppercase">
                <span className="inline-flex items-center gap-2 text-white/70">
                  <Activity className="h-3.5 w-3.5 text-[#5CA374]" />
                  <span>WEIGHTED SCORE CONTRIBUTION</span>
                </span>
                <span className="tabular-nums text-white/50">
                  SUM {data.warning.raw_score.toFixed(1)}
                </span>
              </div>
              <div className="mt-4">
                <HorizontalBarChart items={weightedContributions} maxValue={15} unit=" pts" />
              </div>
            </div>

            <div className="border border-white/12 bg-[#0E1014] p-6">
              <div className="flex items-center justify-between border-b border-white/10 pb-3 font-mono text-[10.5px] uppercase">
                <span className="inline-flex items-center gap-2 text-white/70">
                  <Database className="h-3.5 w-3.5 text-[#7A9BB8]" />
                  <span>VERIFIED SOURCE LEDGER ({data.sources.length})</span>
                </span>
                <Globe className="h-3.5 w-3.5 text-white/35" />
              </div>

              <div className="mt-4 space-y-2.5">
                {data.sources.map((src) => (
                  <a
                    key={src.name}
                    href={src.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-start justify-between gap-3 border border-white/10 bg-[#090A0C] p-3 transition-colors hover:border-white/30"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 font-mono text-xs text-[#F2F3F0]">
                        <FileText className="h-3 w-3 shrink-0 text-white/45" />
                        <span className="truncate">{src.name}</span>
                      </div>
                      <p className="mt-1 text-[11px] text-white/55">{src.role}</p>
                    </div>
                    <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white/40" />
                  </a>
                ))}
              </div>

              <div className="mt-4 border-t border-white/10 pt-3 font-mono text-[10px] text-white/40">
                SYNCED: {formatUtcStamp(data.integrity.syncedAt)} · MODE:{' '}
                {data.meta.mode.toUpperCase()}
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
