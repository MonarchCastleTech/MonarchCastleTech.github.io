import { useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  Grid3X3,
  Info,
  Search,
  Trophy,
} from 'lucide-react';
import { useSystemData } from '../../hooks/useSystemData';
import { SystemSubHeader } from '../../components/viz/SystemHeaderBar';
import { HorizontalBarChart, Sparkline } from '../../components/viz/TelemetryCharts';
import { formatUtcStamp } from '../../lib/dataIntegrity';

interface CurrentTableRow {
  club: string;
  goals_against: number;
  goals_for: number;
  points: number;
}

interface ExpectedStandingRow {
  club: string;
  expected_goal_difference: number;
  expected_points: number;
  expected_position: number;
  median_position: number;
  most_likely_position: number;
  position_17_probability: number;
  relegation_probability: number;
  top_four_probability: number;
}

interface ChampionshipRow {
  champion_count: number;
  champion_probability: number;
  ci95_half_width: number;
  club: string;
  squad_value_eur: number | null;
}

interface PositionCell {
  club: string;
  count: number;
  position: number;
  probability: number;
}

interface FixtureRow {
  away_expected_goals: number;
  away_team: string;
  away_win_probability: number;
  draw_probability: number;
  home_expected_goals: number;
  home_team: string;
  home_win_probability: number;
  predicted: boolean;
}

interface BacktestScores {
  hybrid_accuracy: number;
  hybrid_brier: number;
  hybrid_log_loss: number;
  market_brier: number | null;
  market_log_loss: number | null;
  market_subset_hybrid_brier: number | null;
  market_subset_hybrid_log_loss: number | null;
  naive_brier: number;
  naive_log_loss: number;
  structural_brier: number;
  structural_log_loss: number;
}

interface BacktestFold {
  market_match_count: number;
  match_count: number;
  scores: BacktestScores;
  season: number;
}

interface SuperligPayload {
  slug: string;
  integrity: {
    status: string;
    syncedAt: string;
    cadenceCorrected: string;
    language: string;
  };
  meta: {
    checkpoints: number[];
    completed_fixture_count: number;
    fixture_count: number;
    model_input_mode: string;
    model_version: string;
    season: string;
    seed: number;
    simulations: number;
    team_count: number;
    value_coefficient: number;
  };
  freshness: {
    generated_at: string;
    latest_match_date: string;
    match_snapshot_at: string;
    source_notes: string[];
    source_status: string;
    squad_snapshot_at: string | null;
    valuation_snapshot_at: string | null;
  };
  current_table: CurrentTableRow[];
  expected_standings: ExpectedStandingRow[];
  championship: ChampionshipRow[];
  positions: PositionCell[];
  fixtures: FixtureRow[];
  backtest: {
    acceptance: {
      checks: {
        exact_requested_fold_count: boolean;
        hybrid_beats_naive_brier: boolean;
        hybrid_beats_naive_log_loss: boolean;
        hybrid_within_market_log_loss_tolerance: boolean;
      };
      passed: boolean;
    };
    aggregate: BacktestScores;
    end_season: number;
    fold_count: number;
    folds: BacktestFold[];
    market_match_count: number;
    market_weight: number;
    match_count: number;
    method: string;
    start_season: number;
  };
}

type SuperligTab = 'standings' | 'matrix' | 'fixtures' | 'backtest';
type SortField = 'expected_points' | 'champion_probability' | 'top_four_probability' | 'relegation_probability' | 'current_points';

function formatPct(prob: number, decimals = 1): string {
  const pct = prob * 100;
  if (pct > 0 && pct < 0.05 && decimals <= 1) return '<%0,1';
  return `%${pct.toFixed(decimals).replace('.', ',')}`;
}

function heatCellBg(prob: number, pos: number): string {
  if (prob <= 0) return 'rgba(255, 255, 255, 0.015)';
  const intensity = Math.pow(Math.min(1, prob / 0.45), 0.72);
  if (pos === 1) {
    return `rgba(92, 163, 116, ${(0.12 + intensity * 0.76).toFixed(3)})`;
  }
  if (pos <= 4) {
    return `rgba(122, 155, 184, ${(0.1 + intensity * 0.68).toFixed(3)})`;
  }
  if (pos >= 17) {
    return `rgba(212, 75, 75, ${(0.1 + intensity * 0.74).toFixed(3)})`;
  }
  return `rgba(166, 157, 107, ${(0.08 + intensity * 0.56).toFixed(3)})`;
}

export default function SuperligApp() {
  const { data, loading, error } = useSystemData<SuperligPayload>('superlig-forecast');
  const [activeTab, setActiveTab] = useState<SuperligTab>('standings');
  const [sortBy, setSortBy] = useState<SortField>('expected_points');
  const [selectedCell, setSelectedCell] = useState<PositionCell | null>(null);
  const [fixtureClubFilter, setFixtureClubFilter] = useState<string>('ALL');
  const [fixtureQuery, setFixtureQuery] = useState<string>('');

  const mergedStandings = useMemo(() => {
    if (!data) return [];
    const currentMap = new Map(data.current_table.map((c) => [c.club, c]));
    const champMap = new Map(data.championship.map((c) => [c.club, c]));

    const rows = data.expected_standings.map((exp, idx) => {
      const cur = currentMap.get(exp.club);
      const ch = champMap.get(exp.club);
      return {
        rank: idx + 1,
        club: exp.club,
        current_points: cur?.points ?? 0,
        goals_for: cur?.goals_for ?? 0,
        goals_against: cur?.goals_against ?? 0,
        expected_points: exp.expected_points,
        expected_goal_difference: exp.expected_goal_difference,
        expected_position: exp.expected_position,
        median_position: exp.median_position,
        most_likely_position: exp.most_likely_position,
        top_four_probability: exp.top_four_probability,
        relegation_probability: exp.relegation_probability,
        champion_probability: ch?.champion_probability ?? 0,
        champion_count: ch?.champion_count ?? 0,
        ci95_half_width: ch?.ci95_half_width ?? 0,
      };
    });

    return [...rows].sort((a, b) => b[sortBy] - a[sortBy]);
  }, [data, sortBy]);

  const positionLookup = useMemo(() => {
    const map = new Map<string, PositionCell>();
    if (!data) return map;
    for (const cell of data.positions) {
      map.set(`${cell.club}__${cell.position}`, cell);
    }
    return map;
  }, [data]);

  const clubList = useMemo(() => {
    if (!data) return [];
    return data.expected_standings.map((s) => s.club);
  }, [data]);

  const filteredFixtures = useMemo(() => {
    if (!data) return [];
    const q = fixtureQuery.trim().toLowerCase();
    return data.fixtures.filter((f) => {
      if (
        fixtureClubFilter !== 'ALL' &&
        f.home_team !== fixtureClubFilter &&
        f.away_team !== fixtureClubFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        f.home_team.toLowerCase().includes(q) || f.away_team.toLowerCase().includes(q)
      );
    });
  }, [data, fixtureClubFilter, fixtureQuery]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#090A0C] pt-16 text-[#F2F3F0]">
        <SystemSubHeader slug="superlig-forecast" />
        <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-10">
          <div className="border border-white/12 bg-[#0E1014] p-8 font-mono text-xs text-white/55 uppercase">
            SÜPER LİG YAPISAL OLASILIK MOTORU YÜKLENİYOR // 5.000.000 SİMÜLASYON...
          </div>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#090A0C] pt-16 text-[#F2F3F0]">
        <SystemSubHeader slug="superlig-forecast" />
        <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-10">
          <div className="border border-[#D44B4B]/45 bg-[#D44B4B]/10 p-8 font-mono text-xs text-[#E87A7A] uppercase">
            VERİ YÜKLEME HATASI // {error ?? 'TAHMİN DOSYASI OKUNAMADI'}
          </div>
        </div>
      </div>
    );
  }

  const leader = data.championship[0];
  const relegationLeader = [...data.expected_standings].sort(
    (a, b) => b.relegation_probability - a.relegation_probability,
  )[0];
  const champChartItems = data.championship.slice(0, 6).map((c) => ({
    label: c.club,
    value: c.champion_probability * 100,
    sublabel: `${c.champion_count.toLocaleString('tr-TR')} şampiyonluk / 5.000.000 (±%${(c.ci95_half_width * 100).toFixed(3)} %95 GA)`,
    color: c.champion_probability > 0.5 ? '#5CA374' : '#7A9BB8',
  }));

  const backtestBrierSeries = data.backtest.folds.map((f) => f.scores.hybrid_brier);

  return (
    <div className="bg-tactical-grid min-h-screen bg-[#090A0C] pt-16 pb-20 text-[#F2F3F0]">
      <SystemSubHeader
        slug="superlig-forecast"
        rightSlot={
          <span className="inline-flex items-center gap-1.5 text-[#7CC494]">
            <Clock className="h-3 w-3" />
            <span>Her 6 saatte bir güncellenir</span>
          </span>
        }
      />

      <main className="mx-auto max-w-[1440px] space-y-6 px-5 pt-6 sm:px-8 lg:px-10">
        {/* HERO SUMMARY + HONEST STRUCTURAL DISCLOSURE */}
        <section className="reticle-frame border border-white/12 bg-[#0E1014] p-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-5">
            <div>
              <div className="flex flex-wrap items-center gap-2.5 font-mono text-[10.5px] uppercase">
                <span className="text-[#8E9E7A]">
                  TFF SÜPER LİG {data.meta.season} // YAPISAL OLASILIK MOTORU
                </span>
                <span className="border border-[#5CA374]/40 bg-[#5CA374]/10 px-2 py-0.5 text-[#7CC494]">
                  Her 6 saatte bir güncellenir
                </span>
              </div>
              <h1 className="mt-2 text-2xl font-semibold tracking-[-0.02em] text-[#F2F3F0] sm:text-3xl">
                Süper Lig Yapısal Tahmin ve Monte Carlo Simülasyon Paneli
              </h1>
              <p className="mt-1.5 font-mono text-[11px] text-white/50 tabular-nums">
                {data.meta.simulations.toLocaleString('tr-TR')} SİMÜLASYON ·{' '}
                {data.meta.completed_fixture_count}/{data.meta.fixture_count} TAMAMLANAN MAÇ · SON
                MAÇ TARİHİ: {data.freshness.latest_match_date} · MODEL v{data.meta.model_version} ·
                SEED {data.meta.seed}
              </p>
            </div>

            <div className="border border-white/12 bg-[#090A0C] px-3.5 py-2.5 font-mono text-[10.5px] text-white/60">
              <div>SON ÜRETİM: {formatUtcStamp(data.freshness.generated_at)}</div>
              <div className="mt-0.5 text-[#7CC494]">
                KAYNAK DURUMU: {data.freshness.source_status.toUpperCase()} · {data.meta.team_count}{' '}
                RESMİ TFF KULÜBÜ
              </div>
            </div>
          </div>

          {/* KPI STRIP */}
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="border border-white/10 bg-[#090A0C] p-4">
              <div className="font-mono text-[10px] text-white/45 uppercase">
                ŞAMPİYONLUK FAVORİSİ
              </div>
              <div className="mt-1.5 text-sm font-semibold text-[#F2F3F0]">
                {leader?.club ?? '—'}
              </div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#7CC494]">
                {leader ? formatPct(leader.champion_probability, 2) : '—'}
              </div>
              <div className="mt-0.5 font-mono text-[10px] text-white/45 tabular-nums">
                ±%{(leader ? leader.ci95_half_width * 100 : 0).toFixed(3)} (%95 güven aralığı)
              </div>
            </div>

            <div className="border border-white/10 bg-[#090A0C] p-4">
              <div className="font-mono text-[10px] text-white/45 uppercase">
                EN YÜKSEK DÜŞME RİSKİ (17–18.)
              </div>
              <div className="mt-1.5 text-sm font-semibold text-[#F2F3F0]">
                {relegationLeader?.club ?? '—'}
              </div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#E87A7A]">
                {relegationLeader ? formatPct(relegationLeader.relegation_probability, 2) : '—'}
              </div>
              <div className="mt-0.5 font-mono text-[10px] text-white/45 tabular-nums">
                Beklenen Puan: {relegationLeader?.expected_points.toFixed(1) ?? '—'}
              </div>
            </div>

            <div className="border border-white/10 bg-[#090A0C] p-4">
              <div className="font-mono text-[10px] text-white/45 uppercase">
                20 SEZONLUK BACKTEST ({data.backtest.start_season}–{data.backtest.end_season})
              </div>
              <div className="mt-1.5 text-sm font-semibold text-[#F2F3F0]">
                {data.backtest.match_count.toLocaleString('tr-TR')} Maç Doğrulaması
              </div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#F2F3F0]">
                {data.backtest.aggregate.hybrid_brier.toFixed(4)}
                <span className="ml-1.5 text-xs font-normal text-white/45">BRIER</span>
              </div>
              <div className="mt-0.5 font-mono text-[10px] text-[#7CC494] tabular-nums">
                Naif ({data.backtest.aggregate.naive_brier.toFixed(4)}) üstünde · Kabul:{' '}
                {data.backtest.acceptance.passed ? 'GEÇTİ' : 'BAŞARISIZ'}
              </div>
            </div>

            <div className="border border-white/10 bg-[#090A0C] p-4">
              <div className="font-mono text-[10px] text-white/45 uppercase">
                GÜNCELLEME SIKLIĞI &amp; GİRDİ MODU
              </div>
              <div className="mt-1.5 text-sm font-semibold text-[#F2F3F0]">
                Her 6 saatte bir güncellenir
              </div>
              <div className="mt-1 font-mono text-base font-semibold text-[#E6AE5C]">
                YALNIZCA RESMİ TFF
              </div>
              <div className="mt-1 font-mono text-[10px] text-white/45">
                Kadro değeri katsayısı: {data.meta.value_coefficient} (devre dışı)
              </div>
            </div>
          </div>

          {/* HONEST MODEL DISCLOSURE NOTE */}
          <div className="mt-4 flex items-start gap-3 border border-[#D4943A]/35 bg-[#D4943A]/[0.07] px-4 py-3 text-xs text-[#E6AE5C]">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="space-y-1">
              <span className="font-mono text-[10.5px] font-semibold uppercase">
                YÖNTEM VE VERİ ŞEFFAFLIĞI BİLDİRİMİ (OFFICIAL-RESULTS-ONLY)
              </span>
              <p className="leading-relaxed text-white/75">
                Bu tahmin motoru yalnızca resmi TFF maç sonuçları ve gol verileriyle çalışan yapısal
                bir olasılık modelidir. Güncel kadro piyasa değeri girdisi kullanılmamaktadır
                (katsayı = 0); tüm 18 kulüp doğrudan TFF resmi fikstüründen doğrulanmıştır.
                Simülasyon çıktıları bahis tavsiyesi değildir ve her 6 saatte bir otomatik olarak
                yenilenir.
              </p>
            </div>
          </div>
        </section>

        {/* TAB NAVIGATION */}
        <nav
          aria-label="Süper Lig analiz sekmeleri"
          className="flex flex-wrap gap-2 border-b border-white/12 pb-3"
        >
          {(
            [
              { id: 'standings', label: 'Beklenen Puan Durumu & Şampiyonluk', icon: Trophy },
              { id: 'matrix', label: '18×18 Sıralama Olasılık Matrisi', icon: Grid3X3 },
              { id: 'fixtures', label: `Yaklaşan Maçlar (${data.fixtures.length})`, icon: Calendar },
              { id: 'backtest', label: '20 Sezonluk Backtest', icon: BarChart3 },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 border px-4 py-2.5 font-mono text-xs transition-colors ${
                  active
                    ? 'border-[#F2F3F0] bg-[#F2F3F0] font-semibold text-[#090A0C]'
                    : 'border-white/15 bg-[#0E1014] text-white/70 hover:border-white/40 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* TAB 1: BEKLENEN PUAN DURUMU & ŞAMPİYONLUK */}
        {activeTab === 'standings' && (
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="border border-white/12 bg-[#0E1014] p-5 lg:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                <h2 className="font-mono text-xs tracking-[0.12em] text-white/80 uppercase">
                  BEKLENEN SEZON SONU PUAN DURUMU (18 KULÜP)
                </h2>
                <div className="flex items-center gap-2 font-mono text-[10.5px]">
                  <span className="text-white/45">SIRALA:</span>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortField)}
                    className="h-8 border border-white/15 bg-[#090A0C] px-2 font-mono text-[11px] text-[#F2F3F0] focus:border-white/40 focus:outline-none"
                  >
                    <option value="expected_points">Beklenen Puan</option>
                    <option value="champion_probability">Şampiyonluk %</option>
                    <option value="top_four_probability">İlk 4 %</option>
                    <option value="relegation_probability">Düşme Riski %</option>
                    <option value="current_points">Mevcut Puan</option>
                  </select>
                </div>
              </div>

              <div className="mt-3 overflow-x-auto">
                <table className="w-full border-collapse font-mono text-xs">
                  <thead>
                    <tr className="border-b border-white/12 text-left text-[10px] text-white/45 uppercase">
                      <th className="py-2.5 pr-2">#</th>
                      <th className="py-2.5 pr-3">KULÜP</th>
                      <th className="py-2.5 px-2 text-right">MEVCUT P</th>
                      <th className="py-2.5 px-2 text-right">BEK. PUAN</th>
                      <th className="py-2.5 px-2 text-right">BEK. AV</th>
                      <th className="py-2.5 px-2 text-right">ORT. SIRA</th>
                      <th className="py-2.5 px-2 text-right">ŞAMP. %</th>
                      <th className="py-2.5 px-2 text-right">İLK 4 %</th>
                      <th className="py-2.5 pl-2 text-right">DÜŞME %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] tabular-nums">
                    {mergedStandings.map((row, i) => {
                      const isTop4 = row.rank <= 4;
                      const isRel = row.rank >= 17;
                      return (
                        <tr key={row.club} className="hover:bg-white/[0.025]">
                          <td className="py-2.5 pr-2">
                            <span
                              className={`inline-block w-5 text-center text-[11px] ${
                                row.rank === 1
                                  ? 'text-[#7CC494]'
                                  : isTop4
                                    ? 'text-[#7A9BB8]'
                                    : isRel
                                      ? 'text-[#E87A7A]'
                                      : 'text-white/45'
                              }`}
                            >
                              {i + 1}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 font-sans text-xs font-medium text-[#F2F3F0]">
                            <div>{row.club}</div>
                            <div className="font-mono text-[9.5px] text-white/35">
                              {row.goals_for}A / {row.goals_against}Y · En olası: {row.most_likely_position}.
                            </div>
                          </td>
                          <td className="py-2.5 px-2 text-right text-white/70">
                            {row.current_points}
                          </td>
                          <td className="py-2.5 px-2 text-right font-semibold text-[#F2F3F0]">
                            {row.expected_points.toFixed(1)}
                          </td>
                          <td
                            className={`py-2.5 px-2 text-right ${
                              row.expected_goal_difference >= 0
                                ? 'text-[#7CC494]'
                                : 'text-[#E87A7A]'
                            }`}
                          >
                            {row.expected_goal_difference >= 0 ? '+' : ''}
                            {row.expected_goal_difference.toFixed(1)}
                          </td>
                          <td className="py-2.5 px-2 text-right text-white/70">
                            {row.expected_position.toFixed(2)}
                          </td>
                          <td className="py-2.5 px-2 text-right text-[#7CC494]">
                            {row.champion_probability > 0
                              ? formatPct(row.champion_probability, 2)
                              : '—'}
                          </td>
                          <td className="py-2.5 px-2 text-right text-[#7A9BB8]">
                            {row.top_four_probability > 0.0005
                              ? formatPct(row.top_four_probability, 1)
                              : '—'}
                          </td>
                          <td
                            className={`py-2.5 pl-2 text-right ${
                              row.relegation_probability >= 0.25
                                ? 'font-semibold text-[#E87A7A]'
                                : 'text-white/50'
                            }`}
                          >
                            {row.relegation_probability > 0.0005
                              ? formatPct(row.relegation_probability, 1)
                              : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="space-y-6 lg:col-span-4">
              <div className="border border-white/12 bg-[#0E1014] p-5">
                <div className="border-b border-white/10 pb-3 font-mono text-[11px] text-white/75 uppercase">
                  ŞAMPİYONLUK OLASILIĞI DAĞILIMI (İLK 6)
                </div>
                <div className="mt-4">
                  <HorizontalBarChart items={champChartItems} maxValue={100} unit="%" />
                </div>
              </div>

              <div className="border border-white/12 bg-[#0E1014] p-5">
                <div className="border-b border-white/10 pb-3 font-mono text-[11px] text-white/75 uppercase">
                  MONTE CARLO YAKINSAMA KONTROL NOKTALARI
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5 font-mono text-[10.5px] tabular-nums">
                  {data.meta.checkpoints.map((cp) => (
                    <span
                      key={cp}
                      className="border border-white/12 bg-[#090A0C] px-2 py-1 text-white/70"
                    >
                      {cp.toLocaleString('tr-TR')}
                    </span>
                  ))}
                </div>
                <p className="mt-3 text-xs leading-relaxed text-white/55">
                  Model sabit tohum (seed {data.meta.seed}) ile tekrarlanabilir biçimde{' '}
                  {data.meta.simulations.toLocaleString('tr-TR')} sezon çalıştırır ve %95 Wilson/normal
                  güven aralığı yarı genişliğini her kulüp için ayrı raporlar.
                </p>
              </div>
            </div>
          </section>
        )}

        {/* TAB 2: 18×18 SIRALAMA OLASILIK MATRİSİ */}
        {activeTab === 'matrix' && (
          <section className="border border-white/12 bg-[#0E1014] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <h2 className="font-mono text-xs tracking-[0.12em] text-white/85 uppercase">
                  18×18 SEZON SONU SIRALAMA OLASILIK MATRİSİ (324 HÜCRE)
                </h2>
                <p className="mt-1 text-xs text-white/55">
                  Her hücre ilgili kulübün 5.000.000 simülasyonda o sırada bitirme olasılığını
                  gösterir. Detay için herhangi bir hücreye tıklayın.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 font-mono text-[10px] uppercase">
                <span className="inline-flex items-center gap-1.5 text-[#7CC494]">
                  <span className="h-2.5 w-2.5 bg-[#5CA374]" /> 1. Şampiyon
                </span>
                <span className="inline-flex items-center gap-1.5 text-[#7A9BB8]">
                  <span className="h-2.5 w-2.5 bg-[#7A9BB8]" /> 2–4. Avrupa
                </span>
                <span className="inline-flex items-center gap-1.5 text-[#E87A7A]">
                  <span className="h-2.5 w-2.5 bg-[#D44B4B]" /> 17–18. Düşme
                </span>
              </div>
            </div>

            {selectedCell && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border border-white/20 bg-[#090A0C] px-4 py-3 font-mono text-xs">
                <div>
                  <span className="font-sans font-semibold text-[#F2F3F0]">
                    {selectedCell.club}
                  </span>{' '}
                  <span className="text-white/45">→</span>{' '}
                  <span className="text-[#E6AE5C]">{selectedCell.position}. SIRA</span>
                </div>
                <div className="flex items-center gap-4 tabular-nums">
                  <span className="text-[#7CC494]">
                    OLASILIK: {formatPct(selectedCell.probability, 3)}
                  </span>
                  <span className="text-white/60">
                    SİMÜLASYON: {selectedCell.count.toLocaleString('tr-TR')} / 5.000.000
                  </span>
                </div>
              </div>
            )}

            <div className="tactical-scroll mt-4 overflow-x-auto">
              <table className="w-full min-w-[920px] border-collapse font-mono text-[10.5px]">
                <thead>
                  <tr className="border-b border-white/12 text-white/50">
                    <th className="sticky left-0 z-10 bg-[#0E1014] py-2 pr-3 text-left text-[10px] uppercase">
                      KULÜP (BEK. SIRAYA GÖRE)
                    </th>
                    {Array.from({ length: 18 }, (_, i) => i + 1).map((pos) => (
                      <th
                        key={pos}
                        className={`px-1 py-2 text-center tabular-nums ${
                          pos === 1
                            ? 'text-[#7CC494]'
                            : pos <= 4
                              ? 'text-[#7A9BB8]'
                              : pos >= 17
                                ? 'text-[#E87A7A]'
                                : 'text-white/45'
                        } ${pos === 5 || pos === 17 ? 'border-l border-white/15' : ''}`}
                      >
                        {pos}.
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05] tabular-nums">
                  {clubList.map((club) => (
                    <tr key={club}>
                      <td className="sticky left-0 z-10 bg-[#0E1014] py-1.5 pr-3 font-sans text-xs font-medium whitespace-nowrap text-[#F2F3F0]">
                        {club}
                      </td>
                      {Array.from({ length: 18 }, (_, i) => i + 1).map((pos) => {
                        const cell = positionLookup.get(`${club}__${pos}`);
                        const prob = cell?.probability ?? 0;
                        const isPicked =
                          selectedCell?.club === club && selectedCell?.position === pos;
                        return (
                          <td
                            key={pos}
                            className={`p-0.5 ${
                              pos === 5 || pos === 17 ? 'border-l border-white/15' : ''
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => cell && setSelectedCell(cell)}
                              title={`${club} — ${pos}. sıra: ${(prob * 100).toFixed(2)}%`}
                              style={{ backgroundColor: heatCellBg(prob, pos) }}
                              className={`flex h-7 w-full items-center justify-center text-[10px] transition-opacity hover:opacity-100 ${
                                isPicked
                                  ? 'ring-1 ring-[#F2F3F0] text-[#F2F3F0]'
                                  : prob >= 0.08
                                    ? 'font-semibold text-[#F2F3F0]'
                                    : prob > 0.005
                                      ? 'text-white/70'
                                      : 'text-white/25'
                              }`}
                            >
                              {prob >= 0.005 ? `${(prob * 100).toFixed(prob >= 0.1 ? 0 : 1)}` : '·'}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* TAB 3: YAKLAŞAN MAÇLAR */}
        {activeTab === 'fixtures' && (
          <section className="border border-white/12 bg-[#0E1014] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <h2 className="font-mono text-xs tracking-[0.12em] text-white/85 uppercase">
                  KALAN FİKSTÜR TAHMİNLERİ ({filteredFixtures.length} / {data.fixtures.length} MAÇ)
                </h2>
                <p className="mt-1 text-xs text-white/55">
                  Her karşılaşma için ev sahibi / beraberlik / deplasman olasılıkları ve beklenen gol
                  (xG) dağılımı.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-white/35" />
                  <input
                    type="text"
                    value={fixtureQuery}
                    onChange={(e) => setFixtureQuery(e.target.value)}
                    placeholder="Takım ara..."
                    className="h-9 w-44 border border-white/15 bg-[#090A0C] pr-3 pl-8 font-mono text-xs text-[#F2F3F0] placeholder:text-white/35 focus:border-white/40 focus:outline-none"
                  />
                </div>
                <select
                  value={fixtureClubFilter}
                  onChange={(e) => setFixtureClubFilter(e.target.value)}
                  className="h-9 border border-white/15 bg-[#090A0C] px-2.5 font-mono text-xs text-[#F2F3F0] focus:border-white/40 focus:outline-none"
                >
                  <option value="ALL">TÜM KULÜPLER (18)</option>
                  {clubList.map((club) => (
                    <option key={club} value={club}>
                      {club}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
              {filteredFixtures.map((fix, idx) => {
                const hPct = fix.home_win_probability * 100;
                const dPct = fix.draw_probability * 100;
                const aPct = fix.away_win_probability * 100;
                return (
                  <div
                    key={`${fix.home_team}-${fix.away_team}-${idx}`}
                    className="border border-white/10 bg-[#090A0C] p-4"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#F2F3F0]">{fix.home_team}</span>
                      <span className="font-mono text-[10px] text-white/35">VS</span>
                      <span className="text-right font-semibold text-[#F2F3F0]">
                        {fix.away_team}
                      </span>
                    </div>

                    <div className="mt-2 flex items-center justify-between font-mono text-[11px] tabular-nums">
                      <span className="text-[#7CC494]">
                        xG {fix.home_expected_goals.toFixed(2)}
                      </span>
                      <span className="text-[10px] text-white/40 uppercase">BEKLENEN GOL</span>
                      <span className="text-[#7A9BB8]">
                        xG {fix.away_expected_goals.toFixed(2)}
                      </span>
                    </div>

                    {/* 3-Way Probability Bar */}
                    <div className="mt-2.5 flex h-2.5 w-full overflow-hidden bg-white/[0.06]">
                      <div style={{ width: `${hPct}%` }} className="bg-[#5CA374]" />
                      <div style={{ width: `${dPct}%` }} className="bg-[#D4943A]/75" />
                      <div style={{ width: `${aPct}%` }} className="bg-[#7A9BB8]" />
                    </div>

                    <div className="mt-2 flex items-center justify-between font-mono text-[10.5px] tabular-nums">
                      <span className="text-[#7CC494]">1: %{hPct.toFixed(1)}</span>
                      <span className="text-[#E6AE5C]">X: %{dPct.toFixed(1)}</span>
                      <span className="text-[#7A9BB8]">2: %{aPct.toFixed(1)}</span>
                    </div>
                  </div>
                );
              })}
              {filteredFixtures.length === 0 && (
                <div className="col-span-full border border-white/10 bg-[#090A0C] p-8 font-mono text-xs text-white/45">
                  SEÇİLİ FİLTREYE UYGUN MAÇ BULUNAMADI.
                </div>
              )}
            </div>
          </section>
        )}

        {/* TAB 4: 20 SEZONLUK BACKTEST */}
        {activeTab === 'backtest' && (
          <section className="space-y-6">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="border border-white/12 bg-[#0E1014] p-6 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3 font-mono text-[11px] uppercase">
                  <span className="inline-flex items-center gap-2 text-white/80">
                    <Activity className="h-3.5 w-3.5 text-[#5CA374]" />
                    <span>
                      GENİŞLEYEN PENCERE DOĞRULAMASI ({data.backtest.start_season}–
                      {data.backtest.end_season})
                    </span>
                  </span>
                  <span className="text-white/45 tabular-nums">
                    {data.backtest.fold_count} SEZON ·{' '}
                    {data.backtest.match_count.toLocaleString('tr-TR')} MAÇ
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="border border-[#5CA374]/35 bg-[#5CA374]/[0.07] p-3">
                    <div className="font-mono text-[9.5px] text-white/50 uppercase">
                      HİBRİT BRIER
                    </div>
                    <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#7CC494]">
                      {data.backtest.aggregate.hybrid_brier.toFixed(4)}
                    </div>
                    <div className="font-mono text-[10px] text-white/45">
                      Log-Loss {data.backtest.aggregate.hybrid_log_loss.toFixed(4)}
                    </div>
                  </div>

                  <div className="border border-white/10 bg-[#090A0C] p-3">
                    <div className="font-mono text-[9.5px] text-white/50 uppercase">
                      YAPISAL BRIER
                    </div>
                    <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#F2F3F0]">
                      {data.backtest.aggregate.structural_brier.toFixed(4)}
                    </div>
                    <div className="font-mono text-[10px] text-white/45">
                      Log-Loss {data.backtest.aggregate.structural_log_loss.toFixed(4)}
                    </div>
                  </div>

                  <div className="border border-white/10 bg-[#090A0C] p-3">
                    <div className="font-mono text-[9.5px] text-white/50 uppercase">
                      PİYASA KIYASI
                    </div>
                    <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#7A9BB8]">
                      {data.backtest.aggregate.market_brier?.toFixed(4) ?? '—'}
                    </div>
                    <div className="font-mono text-[10px] text-white/45">
                      {data.backtest.market_match_count.toLocaleString('tr-TR')} maç altkümesi
                    </div>
                  </div>

                  <div className="border border-white/10 bg-[#090A0C] p-3">
                    <div className="font-mono text-[9.5px] text-white/50 uppercase">
                      NAİF REFERANS
                    </div>
                    <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#E87A7A]">
                      {data.backtest.aggregate.naive_brier.toFixed(4)}
                    </div>
                    <div className="font-mono text-[10px] text-white/45">
                      Log-Loss {data.backtest.aggregate.naive_log_loss.toFixed(4)}
                    </div>
                  </div>
                </div>

                <div className="mt-4 border border-white/10 bg-[#090A0C] p-4">
                  <div className="mb-2 flex items-center justify-between font-mono text-[10px] text-white/45 uppercase">
                    <span>SEZONLARA GÖRE HİBRİT BRIER SKORU (DÜŞÜK = DAHA İYİ)</span>
                    <span className="tabular-nums">
                      ORT. DOĞRULUK: %{(data.backtest.aggregate.hybrid_accuracy * 100).toFixed(2)}
                    </span>
                  </div>
                  <Sparkline values={backtestBrierSeries} color="#5CA374" height={96} />
                </div>
              </div>

              <div className="border border-white/12 bg-[#0E1014] p-6 lg:col-span-5">
                <div className="border-b border-white/10 pb-3 font-mono text-[11px] text-white/80 uppercase">
                  OTOMATİK KABUL KAPILARI ({data.backtest.acceptance.passed ? 'TÜMÜ GEÇTİ' : 'KONTROL'})
                </div>
                <div className="mt-4 space-y-2.5 font-mono text-xs">
                  {(
                    [
                      [
                        '20 Sezonluk Katlama Sayısı Doğrulaması',
                        data.backtest.acceptance.checks.exact_requested_fold_count,
                      ],
                      [
                        'Hibrit Model Naif Brier Kıyasını Geçer',
                        data.backtest.acceptance.checks.hybrid_beats_naive_brier,
                      ],
                      [
                        'Hibrit Model Naif Log-Loss Kıyasını Geçer',
                        data.backtest.acceptance.checks.hybrid_beats_naive_log_loss,
                      ],
                      [
                        'Piyasa Log-Loss Tolerans Bandı İçinde',
                        data.backtest.acceptance.checks.hybrid_within_market_log_loss_tolerance,
                      ],
                    ] as const
                  ).map(([label, ok]) => (
                    <div
                      key={label}
                      className="flex items-center justify-between gap-3 border border-white/10 bg-[#090A0C] px-3.5 py-2.5"
                    >
                      <span className="font-sans text-xs text-white/80">{label}</span>
                      {ok ? (
                        <span className="inline-flex items-center gap-1 text-[#7CC494]">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>GEÇTİ</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[#E87A7A]">
                          <AlertCircle className="h-3.5 w-3.5" />
                          <span>KALDI</span>
                        </span>
                      )}
                    </div>
                  ))}
                </div>
                <p className="mt-4 font-mono text-[10.5px] leading-relaxed text-white/45">
                  YÖNTEM: {data.backtest.method.toUpperCase()} · PİYASA AĞIRLIĞI:{' '}
                  {data.backtest.market_weight} · Piyasa verisi olmayan sezonlarda (2006–2007 ve
                  2021–2025) hibrit model saf yapısal çıktıya döner.
                </p>
              </div>
            </div>

            {/* 20-SEASON FOLD TABLE */}
            <div className="border border-white/12 bg-[#0E1014] p-5">
              <div className="border-b border-white/10 pb-3 font-mono text-[11px] text-white/80 uppercase">
                SEZON BAZLI BACKTEST TABLOSU (20 SEZON)
              </div>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full border-collapse font-mono text-xs tabular-nums">
                  <thead>
                    <tr className="border-b border-white/12 text-left text-[10px] text-white/45 uppercase">
                      <th className="py-2 pr-3">SEZON</th>
                      <th className="py-2 px-2 text-right">MAÇ</th>
                      <th className="py-2 px-2 text-right">PİYASA MAÇ</th>
                      <th className="py-2 px-2 text-right">DOĞRULUK</th>
                      <th className="py-2 px-2 text-right">HİBRİT BRIER</th>
                      <th className="py-2 px-2 text-right">YAPISAL BRIER</th>
                      <th className="py-2 px-2 text-right">PİYASA BRIER</th>
                      <th className="py-2 px-2 text-right">NAİF BRIER</th>
                      <th className="py-2 pl-2 text-right">HİBRİT LOG-LOSS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {data.backtest.folds.map((fold) => (
                      <tr key={fold.season} className="hover:bg-white/[0.025]">
                        <td className="py-2 pr-3 font-semibold text-[#F2F3F0]">{fold.season}</td>
                        <td className="py-2 px-2 text-right text-white/70">{fold.match_count}</td>
                        <td className="py-2 px-2 text-right text-white/50">
                          {fold.market_match_count > 0 ? fold.market_match_count : '—'}
                        </td>
                        <td className="py-2 px-2 text-right text-[#7CC494]">
                          %{(fold.scores.hybrid_accuracy * 100).toFixed(1)}
                        </td>
                        <td className="py-2 px-2 text-right font-semibold text-[#F2F3F0]">
                          {fold.scores.hybrid_brier.toFixed(4)}
                        </td>
                        <td className="py-2 px-2 text-right text-white/70">
                          {fold.scores.structural_brier.toFixed(4)}
                        </td>
                        <td className="py-2 px-2 text-right text-[#7A9BB8]">
                          {fold.scores.market_brier !== null
                            ? fold.scores.market_brier.toFixed(4)
                            : '—'}
                        </td>
                        <td className="py-2 px-2 text-right text-[#E87A7A]">
                          {fold.scores.naive_brier.toFixed(4)}
                        </td>
                        <td className="py-2 pl-2 text-right text-white/80">
                          {fold.scores.hybrid_log_loss.toFixed(4)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
