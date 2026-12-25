import { useMemo, useState } from 'react';
import {
  FileText,
  ArrowRight,
  Cpu,
  Radio,
  ExternalLink,
  Search,
  AlertCircle,
  TrendingUp,
  TrendingDown,
  ShieldCheck,
} from 'lucide-react';
import { useSystemData } from '../../hooks/useSystemData';
import { SystemSubHeader } from '../../components/viz/SystemHeaderBar';
import { Sparkline } from '../../components/viz/TelemetryCharts';
import { formatUtcStamp } from '../../lib/dataIntegrity';

interface SignalArticle {
  id: string;
  title: string;
  url: string;
  source: string;
  sourceId: string;
  domain: string;
  publishedAt: string;
}

interface TopicForecast {
  id: string;
  label: string;
  range: string;
  title: string;
  text: string;
  tags: string[];
}

interface SignalTopic {
  id: string;
  name: string;
  short: string;
  icon: string;
  color: string;
  terms: string[];
  stress: string[];
  chain: string[];
  summary: string;
  turkey: string;
  global: string;
  invalidator: string;
  channels: Record<string, number>;
  forecasts: TopicForecast[];
  score: number;
  evidenceIds: string[];
  articleCount: number;
  sourceCount: number;
  stressHeadlines: number;
  coverage: string;
}

interface SignalSeries {
  id: string;
  name: string;
  unit: string;
  source: string;
  sourceUrl: string;
  points: Array<{ date: string; value: number }>;
  status: string;
  fetchedAt: string;
  latest: { date: string; value: number };
  stale: boolean;
  change: number;
}

interface SignalFeed {
  id: string;
  name: string;
  url: string;
  status: string;
  checkedAt: string;
  count: number;
}

interface MonarchSignalPayload {
  slug: string;
  integrity?: {
    status: string;
    syncedAt?: string;
  };
  generatedAt: string;
  windowHours: number;
  articles: SignalArticle[];
  topics: SignalTopic[];
  series: SignalSeries[];
  feeds: SignalFeed[];
  analysis: {
    summary: string;
    notes: Array<{
      topic: string;
      text: string;
      evidenceIds: string[];
    }>;
    status: string;
    provider: string;
    model: string;
    generatedAt: string;
    usage?: {
      totalTokens: number;
      cost: number;
    };
  };
  history: Array<{
    date: string;
    scores: Record<string, number>;
    articleCount: number;
  }>;
  editorial: {
    leadTopic: string;
    headline: string;
    summary: string;
    intro: string;
    timeline: TopicForecast[];
    watch: string[];
    evidenceIds: string[];
    origin: string;
  };
  methodologyVersion: string;
  forecastStatus: string;
  timezone: string;
}

export default function MonarchSignalApp() {
  const { data, loading, error } = useSystemData<MonarchSignalPayload>('monarch-signal');
  const [selectedTopicId, setSelectedTopicId] = useState<string>('energy');
  const [sourceFilter, setSourceFilter] = useState<string>('ALL');
  const [onlyEvidence, setOnlyEvidence] = useState<boolean>(false);
  const [articleQuery, setArticleQuery] = useState<string>('');

  const activeTopic = useMemo(() => {
    if (!data) return null;
    return data.topics.find((t) => t.id === selectedTopicId) ?? data.topics[0] ?? null;
  }, [data, selectedTopicId]);

  const evidenceIdSet = useMemo(() => {
    const s = new Set<string>();
    activeTopic?.evidenceIds.forEach((id) => s.add(id));
    return s;
  }, [activeTopic]);

  const filteredArticles = useMemo(() => {
    if (!data) return [];
    const q = articleQuery.trim().toLowerCase();
    return data.articles.filter((a) => {
      if (sourceFilter !== 'ALL' && a.sourceId !== sourceFilter) return false;
      if (onlyEvidence && !evidenceIdSet.has(a.id)) return false;
      if (q) {
        return a.title.toLowerCase().includes(q) || a.source.toLowerCase().includes(q);
      }
      return true;
    });
  }, [data, sourceFilter, onlyEvidence, evidenceIdSet, articleQuery]);

  const topicHistoryValues = useMemo(() => {
    if (!data || !activeTopic) return [];
    return data.history.map((h) => h.scores[activeTopic.id] ?? 0);
  }, [data, activeTopic]);

  return (
    <div className="min-h-screen bg-[#090A0C] pt-16 text-[#F2F3F0]">
      <SystemSubHeader
        slug="monarch-signal"
        rightSlot={
          data ? (
            <span className="text-white/45">
              TR BÜLTEN · {data.windowHours}S PENCERE · {formatUtcStamp(data.generatedAt)}
            </span>
          ) : null
        }
      />

      {loading && (
        <div className="mx-auto max-w-[1440px] px-5 py-20 font-mono text-xs text-white/50 sm:px-8 lg:px-10">
          MONARCH SIGNAL KARAR İSTİHBARATI BÜLTENİ YÜKLENİYOR...
        </div>
      )}

      {error && (
        <div className="mx-auto max-w-[1440px] px-5 py-12 sm:px-8 lg:px-10">
          <div className="border border-[#D44B4B]/40 bg-[#D44B4B]/10 p-5 font-mono text-xs text-[#E88B8B]">
            TELEMETRİ HATASI: {error}
          </div>
        </div>
      )}

      {data && activeTopic && (
        <div className="mx-auto max-w-[1440px] space-y-6 px-5 py-6 sm:px-8 lg:px-10">
          {/* Editorial Warm-Bone Front Page + AI Scenario Brief */}
          <section className="grid grid-cols-1 border border-white/15 lg:grid-cols-12">
            {/* Warm-Bone Turkish Editorial Lead Column */}
            <div className="bg-[#F2F3F0] p-6 text-[#0D0F12] sm:p-8 lg:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/15 pb-3 font-mono text-[10.5px] tracking-[0.14em] text-black/60 uppercase">
                <span className="inline-flex items-center gap-1.5 font-semibold text-black">
                  <FileText className="h-3.5 w-3.5" />
                  <span>MONARCH SIGNAL // KARAR İSTİHBARATI BÜLTENİ</span>
                </span>
                <span>
                  METODOLOJİ v{data.methodologyVersion} · {data.timezone}
                </span>
              </div>

              <h1 className="mt-5 text-2xl font-semibold leading-tight tracking-tight text-[#090A0C] sm:text-3xl">
                {data.editorial.headline}
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-[#22262C] sm:text-base">
                {data.editorial.summary}
              </p>

              {/* 3-Horizon Scenario Timeline */}
              <div className="mt-6 grid grid-cols-1 gap-3 border-t border-black/15 pt-5 md:grid-cols-3">
                {data.editorial.timeline.map((step) => (
                  <div key={step.id} className="border border-black/15 bg-white/70 p-3.5">
                    <div className="flex items-center justify-between font-mono text-[10px] text-black/55 uppercase">
                      <span className="font-semibold text-black">{step.label}</span>
                      <span>{step.range}</span>
                    </div>
                    <h3 className="mt-1.5 text-sm font-semibold text-[#090A0C]">{step.title}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-black/75">{step.text}</p>
                    <div className="mt-2.5 flex flex-wrap gap-1">
                      {step.tags.map((tag) => (
                        <span
                          key={tag}
                          className="border border-black/15 bg-black/[0.04] px-1.5 py-0.5 font-mono text-[9.5px] text-black/70"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {/* Watch Triggers */}
              {data.editorial.watch.length > 0 && (
                <div className="mt-5 border-t border-black/15 pt-4">
                  <div className="font-mono text-[10px] font-semibold tracking-[0.14em] text-black/60 uppercase">
                    İZLEME EŞİKLERİ (WATCH TRIGGERS)
                  </div>
                  <ul className="mt-2 space-y-1 text-xs text-black/80">
                    {data.editorial.watch.map((w, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="font-mono text-black/45">{String(i + 1).padStart(2, '0')}.</span>
                        <span>{w}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Dark Obsidian AI Scenario & Provenance Sidebar */}
            <div className="flex flex-col justify-between border-t border-white/12 bg-[#0E1014] p-6 lg:col-span-4 lg:border-t-0 lg:border-l">
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-white/10 pb-3 font-mono text-[10.5px] uppercase">
                  <span className="inline-flex items-center gap-1.5 text-[#D8D8D2]">
                    <Cpu className="h-3.5 w-3.5 text-[#7CC494]" />
                    <span>YAPAY ZEKA SENARYO ÖZETİ</span>
                  </span>
                  <span className="border border-[#5CA374]/35 bg-[#5CA374]/10 px-1.5 py-0.5 text-[9.5px] text-[#7CC494]">
                    {data.analysis.status}
                  </span>
                </div>

                <blockquote className="border-l-2 border-[#D8D8D2] pl-3.5 text-sm leading-relaxed text-[#F2F3F0]">
                  {data.analysis.summary}
                </blockquote>

                {data.analysis.notes.length > 0 && (
                  <div className="space-y-2.5 pt-1">
                    <div className="font-mono text-[10px] text-white/45 uppercase">
                      KAYNAK BAĞLANTILI ANALİZ NOTLARI
                    </div>
                    {data.analysis.notes.map((n, idx) => (
                      <div key={idx} className="border border-white/10 bg-[#090A0C] p-3">
                        <div className="flex items-center justify-between font-mono text-[10px] text-[#D8D8D2] uppercase">
                          <span>KONU: {n.topic}</span>
                          <span className="text-white/45">{n.evidenceIds.length} KANIT</span>
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-white/75">{n.text}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-6 space-y-2 border-t border-white/10 pt-4 font-mono text-[10px] text-white/50">
                <div className="flex items-center gap-1.5 text-[#E6AE5C]">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                  <span className="uppercase">DURUM: {data.forecastStatus}</span>
                </div>
                <div>SAĞLAYICI: {data.analysis.provider}</div>
                <div className="truncate">MODEL: {data.analysis.model}</div>
                {data.analysis.usage && (
                  <div>
                    TOKEN: {data.analysis.usage.totalTokens.toLocaleString('tr-TR')} · MALİYET: $
                    {data.analysis.usage.cost}
                  </div>
                )}
                <div>ÜRETİM: {formatUtcStamp(data.analysis.generatedAt)}</div>
              </div>
            </div>
          </section>

          {/* Interactive 5-Topic Stress & Causality Chain Matrix */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-white/55 uppercase">
              <span>5 KONU BAZLI STRES &amp; NEDENSELLİK ZİNCİRİ</span>
              <span>DETAYLI DOSYA İÇİN KONU SEÇİN</span>
            </div>

            {/* 5 Topic Selector Cards */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {data.topics.map((topic) => {
                const active = topic.id === activeTopic.id;
                return (
                  <button
                    key={topic.id}
                    type="button"
                    onClick={() => setSelectedTopicId(topic.id)}
                    className={`border p-4 text-left transition-colors ${
                      active
                        ? 'border-white/50 bg-[#15181F]'
                        : 'border-white/12 bg-[#0E1014] hover:border-white/25'
                    }`}
                    style={{ borderTop: `3px solid ${topic.color}` }}
                  >
                    <div className="flex items-center justify-between font-mono text-[10px]">
                      <span className="text-white/45">{topic.icon}</span>
                      <span className="border border-white/10 bg-[#090A0C] px-1.5 py-0.5 text-[9.5px] text-white/60 uppercase">
                        {topic.coverage}
                      </span>
                    </div>
                    <div className="mt-2 text-sm font-medium text-white">{topic.name}</div>
                    <div className="mt-3 flex items-baseline justify-between font-mono">
                      <span className="text-2xl font-semibold tabular-nums text-white">
                        {topic.score}
                      </span>
                      <span className="text-[10px] text-white/45">
                        {topic.articleCount} haber · {topic.stressHeadlines} stres
                      </span>
                    </div>
                    <div className="mt-2 h-1 w-full bg-white/[0.07]">
                      <div
                        className="h-full"
                        style={{ width: `${Math.min(100, topic.score)}%`, backgroundColor: topic.color }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Active Topic Causality Dossier */}
            <div className="grid grid-cols-1 gap-5 border border-white/12 bg-[#0E1014] p-5 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                  <div>
                    <div className="font-mono text-[10px] uppercase" style={{ color: activeTopic.color }}>
                      KONU DOSYASI // {activeTopic.icon} · KAPSAM: {activeTopic.coverage.toUpperCase()}
                    </div>
                    <h2 className="mt-0.5 text-xl font-medium text-white">{activeTopic.name}</h2>
                  </div>
                  <div className="font-mono text-xs tabular-nums text-white/60">
                    {activeTopic.articleCount} MAKALE · {activeTopic.sourceCount} KAYNAK
                  </div>
                </div>

                {/* Causality Chain */}
                <div>
                  <div className="mb-2 font-mono text-[10px] text-white/45 uppercase">
                    NEDENSELLİK ZİNCİRİ (CAUSALITY CHAIN)
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {activeTopic.chain.map((step, i) => (
                      <div key={step} className="flex items-center gap-2">
                        <div className="border border-white/15 bg-[#090A0C] px-3 py-1.5 font-mono text-xs text-white">
                          {step}
                        </div>
                        {i < activeTopic.chain.length - 1 && (
                          <ArrowRight className="h-3.5 w-3.5 text-white/40" />
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <p className="text-sm leading-relaxed text-white/80">{activeTopic.summary}</p>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="border border-white/10 bg-[#090A0C] p-3.5">
                    <div className="font-mono text-[10px] text-[#E6AE5C] uppercase">TÜRKİYE ETKİSİ</div>
                    <p className="mt-1.5 text-xs leading-relaxed text-white/75">
                      {activeTopic.turkey}
                    </p>
                  </div>
                  <div className="border border-white/10 bg-[#090A0C] p-3.5">
                    <div className="font-mono text-[10px] text-[#8C9EB0] uppercase">KÜRESEL ETKİ</div>
                    <p className="mt-1.5 text-xs leading-relaxed text-white/75">
                      {activeTopic.global}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 border border-white/10 bg-[#090A0C] p-3.5">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#7CC494]" />
                  <div>
                    <div className="font-mono text-[10px] text-[#7CC494] uppercase">
                      SENARYOYU ZAYIFLATAN KOŞUL (INVALIDATOR)
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-white/75">
                      {activeTopic.invalidator}
                    </p>
                  </div>
                </div>
              </div>

              {/* Channel Sensitivity Weights + 24-Day Topic History */}
              <div className="flex flex-col justify-between space-y-5 border-t border-white/10 pt-4 lg:col-span-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-5">
                <div>
                  <div className="mb-3 font-mono text-[10px] text-white/45 uppercase">
                    AKTARIM KANALLARI DUYARLILIĞI
                  </div>
                  <div className="space-y-2.5">
                    {Object.entries(activeTopic.channels).map(([label, weight]) => (
                      <div key={label} className="space-y-1 font-mono text-xs">
                        <div className="flex justify-between">
                          <span className="text-white/75">{label}</span>
                          <span className="tabular-nums text-white">{Math.round(weight * 100)}%</span>
                        </div>
                        <div className="h-1.5 w-full bg-white/[0.06]">
                          <div
                            className="h-full"
                            style={{ width: `${Math.round(weight * 100)}%`, backgroundColor: activeTopic.color }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="border-t border-white/10 pt-4">
                  <div className="mb-2 flex justify-between font-mono text-[10px] text-white/45 uppercase">
                    <span>24 GÜNLÜK KONU SKOR SEYRİ</span>
                    <span>
                      {data.history[0]?.date} → {data.history[data.history.length - 1]?.date}
                    </span>
                  </div>
                  <Sparkline values={topicHistoryValues} color={activeTopic.color} height={76} />
                </div>
              </div>
            </div>
          </section>

          {/* Macro Indicator Series Sparklines */}
          <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {data.series.map((s) => {
              const positive = s.change >= 0;
              return (
                <div key={s.id} className="border border-white/12 bg-[#0E1014] p-4">
                  <div className="flex items-start justify-between gap-2 font-mono">
                    <div>
                      <div className="text-[10px] text-white/45 uppercase">{s.source}</div>
                      <h3 className="mt-0.5 text-sm font-medium text-white">{s.name}</h3>
                    </div>
                    <a
                      href={s.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-white/40 hover:text-white"
                      aria-label={s.name}
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>

                  <div className="mt-2.5 flex items-baseline justify-between font-mono">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-2xl font-semibold tabular-nums text-white">
                        {s.latest.value.toFixed(2)}
                      </span>
                      <span className="text-[10.5px] text-white/45">{s.unit}</span>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 text-xs tabular-nums ${
                        positive ? 'text-[#E6AE5C]' : 'text-[#7CC494]'
                      }`}
                    >
                      {positive ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                      {positive ? '+' : ''}
                      {s.change.toFixed(2)}
                    </span>
                  </div>

                  <div className="mt-3">
                    <Sparkline
                      values={s.points.map((p) => p.value)}
                      color="#D8D8D2"
                      height={64}
                    />
                  </div>
                  <div className="mt-1.5 flex justify-between font-mono text-[9.5px] text-white/40">
                    <span>{s.points[0]?.date}</span>
                    <span>SON: {s.latest.date}</span>
                  </div>
                </div>
              );
            })}
          </section>

          {/* Live Feed Health Strip */}
          <section className="border border-white/12 bg-[#0E1014] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 font-mono text-[10.5px] tracking-[0.12em] text-white/70 uppercase">
                <Radio className="h-3.5 w-3.5 text-[#7CC494]" />
                <span>CANLI KAYNAK AKIŞ SAĞLIĞI ({data.feeds.length} BESLEME)</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {data.feeds.map((f) => (
                  <a
                    key={f.id}
                    href={f.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 border border-white/12 bg-[#090A0C] px-2.5 py-1 font-mono text-[10.5px] text-white/80 hover:border-white/30"
                  >
                    <span
                      className={`h-1.5 w-1.5 ${
                        f.status === 'ok' ? 'bg-[#5CA374]' : 'bg-[#D4943A]'
                      }`}
                    />
                    <span>{f.name}</span>
                    <span className="tabular-nums text-white/45">{f.count}</span>
                  </a>
                ))}
              </div>
            </div>
          </section>

          {/* Filterable 93-Article News Wire */}
          <section className="border border-white/12 bg-[#0E1014]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 p-5">
              <div>
                <div className="font-mono text-[10.5px] tracking-[0.14em] text-white/50 uppercase">
                  DOĞRULANMIŞ HABER AKIŞI // KAYNAK BAĞLANTILI TELGRAF
                </div>
                <h2 className="mt-1 text-base font-medium text-white">
                  Son {data.windowHours} Saat Makale Arşivi ({filteredArticles.length} / {data.articles.length})
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setOnlyEvidence((v) => !v)}
                  className={`border px-2.5 py-1.5 font-mono text-[10.5px] uppercase ${
                    onlyEvidence
                      ? 'border-[#D8D8D2] bg-white/15 text-white'
                      : 'border-white/12 bg-[#090A0C] text-white/55 hover:text-white'
                  }`}
                >
                  {activeTopic.short} Kanıtları ({activeTopic.evidenceIds.length})
                </button>

                <select
                  aria-label="Kaynağa göre filtrele"
                  value={sourceFilter}
                  onChange={(e) => setSourceFilter(e.target.value)}
                  className="border border-white/12 bg-[#090A0C] px-2.5 py-1.5 font-mono text-[10.5px] text-white/80 uppercase focus:outline-none"
                >
                  <option value="ALL">TÜM KAYNAKLAR</option>
                  {data.feeds.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.count})
                    </option>
                  ))}
                </select>

                <div className="relative w-56">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-white/35" />
                  <input
                    type="text"
                    value={articleQuery}
                    onChange={(e) => setArticleQuery(e.target.value)}
                    placeholder="Başlık veya kaynak ara..."
                    className="w-full border border-white/12 bg-[#090A0C] py-1.5 pr-3 pl-8 font-mono text-[11px] text-white placeholder:text-white/30 focus:border-white/35 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="max-h-[420px] divide-y divide-white/[0.06] overflow-y-auto">
              {filteredArticles.map((art) => {
                const isTopicEvidence = evidenceIdSet.has(art.id);
                return (
                  <a
                    key={art.id}
                    href={art.url}
                    target="_blank"
                    rel="noreferrer"
                    className={`flex items-start justify-between gap-4 px-5 py-3 transition-colors hover:bg-white/[0.03] ${
                      isTopicEvidence ? 'bg-white/[0.03]' : ''
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="text-xs leading-snug text-white/90 sm:text-sm">
                        {art.title}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] text-white/45">
                        <span className="text-white/70">{art.source}</span>
                        <span>·</span>
                        <span>{art.domain}</span>
                        <span>·</span>
                        <span>{formatUtcStamp(art.publishedAt)}</span>
                        {isTopicEvidence && (
                          <span
                            className="border px-1.5 py-0.5 text-[9px] uppercase"
                            style={{
                              borderColor: `${activeTopic.color}88`,
                              color: '#F2F3F0',
                              backgroundColor: `${activeTopic.color}33`,
                            }}
                          >
                            {activeTopic.short} KANITI
                          </span>
                        )}
                      </div>
                    </div>
                    <ExternalLink className="mt-1 h-3.5 w-3.5 shrink-0 text-white/35" />
                  </a>
                );
              })}

              {filteredArticles.length === 0 && (
                <div className="p-8 text-center font-mono text-xs text-white/45 uppercase">
                  SEÇİLİ FİLTREYE UYAN MAKALE BULUNAMADI.
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
