import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Backpack,
  BookOpen,
  CheckSquare,
  ExternalLink,
  MapPin,
  RotateCcw,
  Search,
  Shield,
  Square,
  Users,
} from 'lucide-react';
import { useSystemData } from '../../hooks/useSystemData';
import { SystemSubHeader } from '../../components/viz/SystemHeaderBar';
import { TacticalMap, type MapMarker } from '../../components/viz/TacticalMap';
import { formatUtcStamp } from '../../lib/dataIntegrity';

interface AssemblyPoint {
  id: string;
  province: string;
  provinceCode: string;
  district: string;
  neighborhood: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  type: string;
  capacity: string;
  notes: string;
}

interface ProvincePack {
  id: string;
  province_code: string;
  province_name: string;
  version: string;
  generated_at: string;
  description_tr: string;
  region: string;
  population: string;
  emergency_level?: string;
  sea_name?: string;
}

interface OfficialSource {
  id: string;
  name: string;
  base_url: string;
  alternate_url?: string;
  fetch_strategy: string;
  robots_note: string;
  rate_limit_per_minute: string;
  default_storage_mode: string;
  default_trust_level: string;
  default_rights_status: string;
  schedule: string;
  html_allowed: string;
  pdf_allowed: string;
  province_mapping: string;
  language_default: string;
}

interface PrepTurkPayload {
  slug: string;
  integrity: {
    status: string;
    syncedAt: string;
    language: string;
  };
  assemblyPoints: AssemblyPoint[];
  provincePacks: ProvincePack[];
  officialSources: OfficialSource[];
}

interface KitItem {
  id: string;
  category: 'Su & Gıda' | 'İlk Yardım & İlaç' | 'İletişim & Işık' | 'Belgeler & Nakit' | 'Barınma & Hijyen';
  label: string;
  detail: string;
}

const AFAD_72H_KIT_ITEMS: KitItem[] = [
  {
    id: 'water',
    category: 'Su & Gıda',
    label: 'İçme Suyu (Kişi başı günlük en az 4 L × 3 gün)',
    detail: 'AFAD 72 saat temel yaşam standardı; aile bireyi ve evcil hayvan sayısına göre.',
  },
  {
    id: 'food',
    category: 'Su & Gıda',
    label: 'Bozulmayan Yüksek Kalorili Gıda (Konserve, kuru meyve, tahin-pekmez)',
    detail: 'Pişirme gerektirmeyen, son kullanma tarihi 6 ayda bir kontrol edilen gıdalar.',
  },
  {
    id: 'opener',
    category: 'Su & Gıda',
    label: 'Manuel Konserve Açacağı & Çok Amaçlı Çakı',
    detail: 'Elektriksiz ortamda gıda ve temel kesme işlemleri için.',
  },
  {
    id: 'firstaid',
    category: 'İlk Yardım & İlaç',
    label: 'İlk Yardım Çantası (Sargı bezi, antiseptik, turnike, eldiven)',
    detail: 'Steril gazlı bez, flaster, makas ve temel travma malzemeleri.',
  },
  {
    id: 'meds',
    category: 'İlk Yardım & İlaç',
    label: 'Düzenli Kullanılan Reçeteli İlaçlar (En az 72 saatlik yedek)',
    detail: 'Reçete fotokopisi ve kronik hastalık/alerji bilgi kartı ile birlikte.',
  },
  {
    id: 'masks',
    category: 'İlk Yardım & İlaç',
    label: 'N95/FFP2 Toz Maskesi ve Koruyucu Eldiven',
    detail: 'Enkaz tozu ve cam kırıklarına karşı solunum ve el koruması.',
  },
  {
    id: 'radio',
    category: 'İletişim & Işık',
    label: 'Pilli veya Dinamolu FM/AM Radyo + Yedek Pil',
    detail: 'GSM şebekesi kesildiğinde resmi AFAD duyurularını takip etmek için.',
  },
  {
    id: 'flashlight',
    category: 'İletişim & Işık',
    label: 'LED El Feneri / Kafa Lambası + Yedek Pil',
    detail: 'Gece tahliyesi ve enerji kesintisi için eller serbest aydınlatma.',
  },
  {
    id: 'whistle',
    category: 'İletişim & Işık',
    label: 'Acil Durum Düdüğü (Her birey için)',
    detail: 'Arama-kurtarma ekiplerine sesle konum bildirmek için kritik ekipman.',
  },
  {
    id: 'powerbank',
    category: 'İletişim & Işık',
    label: 'Tam Dolu Powerbank ve Şarj Kabloları',
    detail: 'Acil iletişim ve çevrimdışı harita/belge erişimi için.',
  },
  {
    id: 'docs',
    category: 'Belgeler & Nakit',
    label: 'Önemli Belge Fotokopileri (Su Geçirmez Dosyada)',
    detail: 'Kimlik, tapu, sigorta/DASK poliçesi, pasaport ve acil iletişim numaraları.',
  },
  {
    id: 'cash',
    category: 'Belgeler & Nakit',
    label: 'Küçük Banknotlar Halinde Acil Nakit Para',
    detail: 'POS ve ATM kesintilerine karşı fiziksel ödeme aracı.',
  },
  {
    id: 'blanket',
    category: 'Barınma & Hijyen',
    label: 'Termal Acil Durum Battaniyesi & Uyku Tulumu',
    detail: 'Hipotermiye karşı ısı yalıtımı; mevsime uygun yedek kıyafet ve yağmurluk.',
  },
  {
    id: 'hygiene',
    category: 'Barınma & Hijyen',
    label: 'Hijyen Paketi (Islak mendil, dezenfektan, sabun, çöp poşeti)',
    detail: 'Temiz suya erişimin kısıtlı olduğu ilk 72 saatte salgın önleme.',
  },
];

const KIT_STORAGE_KEY = 'prepturk_72h_kit_v1';

const PROVINCE_DISPLAY: Record<string, string> = {
  Ankara: 'Ankara',
  Istanbul: 'İstanbul',
  Izmir: 'İzmir',
  Hatay: 'Hatay',
  Kahramanmaras: 'Kahramanmaraş',
  Van: 'Van',
};

const POINT_TYPE_TR: Record<string, string> = {
  park: 'Park',
  square: 'Meydan',
  school: 'Okul Bahçesi',
  stadium: 'Stadyum',
};

const EMERGENCY_BADGE: Record<string, { label: string; cls: string }> = {
  very_high: {
    label: 'ÇOK YÜKSEK RİSK',
    cls: 'border-[#D44B4B]/50 bg-[#D44B4B]/12 text-[#E87A7A]',
  },
  high: {
    label: 'YÜKSEK RİSK',
    cls: 'border-[#D4943A]/45 bg-[#D4943A]/12 text-[#E6AE5C]',
  },
  standard: {
    label: 'STANDART TAKİP',
    cls: 'border-[#5CA374]/40 bg-[#5CA374]/10 text-[#7CC494]',
  },
};

function normalizeProvinceKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/ı/g, 'i')
    .replace(/İ/g, 'i')
    .replace(/ş/g, 's')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .trim();
}

function classifySourceAgency(id: string): string {
  if (id.startsWith('afad_')) return 'AFAD';
  if (id.startsWith('saglik_') || id.startsWith('titck_')) return 'SAĞLIK';
  if (id.startsWith('kgm_')) return 'KGM';
  if (id.startsWith('mgm_')) return 'MGM';
  if (id.startsWith('ndk_')) return 'NDK';
  if (id.startsWith('meb_') || id.startsWith('ogm_')) return 'MEB / OGM';
  if (id.startsWith('diyanet_')) return 'DİYANET';
  if (id.startsWith('turkiye_')) return 'E-DEVLET';
  return 'DİĞER KURUMLAR';
}

function formatSourceLabel(id: string): string {
  return id
    .split('_')
    .map((part) => {
      const upper = part.toUpperCase();
      if (['AFAD', 'KGM', 'MGM', 'NDK', 'MEB', 'OGM', 'EBA', 'MTA', 'KTB', 'KYGM', 'TTK', 'TITCK', 'UZEM', 'KBRN', 'TAMP', 'TARAP', 'URAP', 'KUB', 'KT'].includes(upper)) {
        return upper;
      }
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join(' ');
}

export default function PrepTurkApp() {
  const { data, loading, error } = useSystemData<PrepTurkPayload>('prepturk');
  const [selectedProvince, setSelectedProvince] = useState<string>('ALL');
  const [selectedPointId, setSelectedPointId] = useState<string | null>(null);
  const [selectedPackId, setSelectedPackId] = useState<string>('istanbul');
  const [sourceQuery, setSourceQuery] = useState<string>('');
  const [agencyFilter, setAgencyFilter] = useState<string>('ALL');
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>(() => {
    try {
      const raw = window.localStorage.getItem(KIT_STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === 'object') {
        return parsed as Record<string, boolean>;
      }
    } catch {
      // Ignore storage access failures
    }
    return {};
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(KIT_STORAGE_KEY, JSON.stringify(checkedItems));
    } catch {
      // Ignore storage quota / private mode failures
    }
  }, [checkedItems]);

  const filteredPoints = useMemo(() => {
    if (!data) return [];
    if (selectedProvince === 'ALL') return data.assemblyPoints;
    const target = normalizeProvinceKey(selectedProvince);
    return data.assemblyPoints.filter((p) => normalizeProvinceKey(p.province) === target);
  }, [data, selectedProvince]);

  const mapMarkers = useMemo<MapMarker[]>(() => {
    return filteredPoints.map((pt) => ({
      id: pt.id,
      label: pt.name,
      lon: pt.lng,
      lat: pt.lat,
      color:
        pt.type === 'stadium'
          ? '#D4943A'
          : pt.type === 'square'
            ? '#7A9BB8'
            : pt.type === 'school'
              ? '#C28A5B'
              : '#5CA374',
      size: pt.type === 'stadium' ? 12 : 10,
      detail: `${PROVINCE_DISPLAY[pt.province] ?? pt.province} / ${pt.district} · ${pt.capacity}`,
    }));
  }, [filteredPoints]);

  const selectedPoint = useMemo(() => {
    if (!data) return null;
    if (selectedPointId) {
      const found = filteredPoints.find((p) => p.id === selectedPointId);
      if (found) return found;
    }
    return filteredPoints[0] ?? null;
  }, [data, filteredPoints, selectedPointId]);

  const activePack = useMemo(() => {
    if (!data) return null;
    return data.provincePacks.find((p) => p.id === selectedPackId) ?? data.provincePacks[0] ?? null;
  }, [data, selectedPackId]);

  const agencies = useMemo(() => {
    if (!data) return [];
    const set = new Set(data.officialSources.map((s) => classifySourceAgency(s.id)));
    return Array.from(set).sort();
  }, [data]);

  const filteredSources = useMemo(() => {
    if (!data) return [];
    const q = sourceQuery.trim().toLowerCase();
    return data.officialSources.filter((src) => {
      if (agencyFilter !== 'ALL' && classifySourceAgency(src.id) !== agencyFilter) return false;
      if (!q) return true;
      return (
        src.id.toLowerCase().includes(q) ||
        formatSourceLabel(src.id).toLowerCase().includes(q) ||
        src.base_url.toLowerCase().includes(q) ||
        src.robots_note.toLowerCase().includes(q)
      );
    });
  }, [data, agencyFilter, sourceQuery]);

  const completedCount = useMemo(
    () => AFAD_72H_KIT_ITEMS.filter((item) => Boolean(checkedItems[item.id])).length,
    [checkedItems],
  );
  const completionPct = Math.round((completedCount / AFAD_72H_KIT_ITEMS.length) * 100);

  const toggleKitItem = (id: string) => {
    setCheckedItems((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#090A0C] pt-16 text-[#F2F3F0]">
        <SystemSubHeader slug="prepturk" />
        <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-10">
          <div className="border border-white/12 bg-[#0E1014] p-8 font-mono text-xs text-white/55 uppercase">
            PREPTURK SİVİL HAZIRLIK SAHA REFERANSI YÜKLENİYOR...
          </div>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#090A0C] pt-16 text-[#F2F3F0]">
        <SystemSubHeader slug="prepturk" />
        <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-10">
          <div className="border border-[#D44B4B]/45 bg-[#D44B4B]/10 p-8 font-mono text-xs text-[#E87A7A] uppercase">
            VERİ YÜKLEME HATASI // {error ?? 'PREPTURK VERİSİ OKUNAMADI'}
          </div>
        </div>
      </div>
    );
  }

  const afadKitUrl =
    data.officialSources.find((s) => s.id === 'afad_acil_durum_cantasi')?.base_url ??
    'https://www.afad.gov.tr/afet-ve-acil-durum-cantasi-nasil-hazirlanmali';
  const edevletAssemblyUrl =
    data.officialSources.find((s) => s.id === 'turkiye_toplanma_alani')?.base_url ??
    'https://www.turkiye.gov.tr/afet-ve-acil-durum-yonetimi-acil-toplanma-alani-sorgulama';

  const countForProvince = (provName: string) => {
    const key = normalizeProvinceKey(provName);
    return data.assemblyPoints.filter((p) => normalizeProvinceKey(p.province) === key).length;
  };

  return (
    <div className="bg-tactical-grid min-h-screen bg-[#090A0C] pt-16 pb-20 text-[#F2F3F0]">
      <SystemSubHeader
        slug="prepturk"
        rightSlot={
          <span className="text-white/50">
            TÜRKÇE SAHA REFERANSI · {data.officialSources.length} RESMİ KAYNAK ·{' '}
            {formatUtcStamp(data.integrity.syncedAt)}
          </span>
        }
      />

      <main className="mx-auto max-w-[1440px] space-y-6 px-5 pt-6 sm:px-8 lg:px-10">
        {/* HERO FIELD BRIEF */}
        <section className="reticle-frame border border-white/12 bg-[#0E1014] p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 font-mono text-[10.5px] text-[#C28A5B] uppercase">
                <Shield className="h-3.5 w-3.5" />
                <span>PREPTURK // SİVİL AFET HAZIRLIK VE RESMİ KAYNAK REFERANSI</span>
              </div>
              <h1 className="mt-1.5 text-2xl font-semibold tracking-[-0.02em] text-[#F2F3F0] sm:text-3xl">
                Türkiye Afet Hazırlık Saha Rehberi
              </h1>
              <p className="mt-1.5 max-w-3xl text-xs leading-relaxed text-white/65">
                Yalnızca AFAD, Sağlık Bakanlığı, KGM, MGM, NDK, Diyanet ve e-Devlet gibi resmî kamu
                kaynaklarına dayanan toplanma alanı haritası, 6 il hazırlık paketi, çevrimdışı
                saklanabilen 72 saatlik acil durum çantası listesi ve doğrulanmış kaynak dizini.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 font-mono text-xs tabular-nums">
              <div className="border border-white/10 bg-[#090A0C] px-3.5 py-2.5">
                <div className="text-[9.5px] text-white/40 uppercase">TOPLANMA</div>
                <div className="mt-0.5 text-lg font-semibold text-[#7CC494]">
                  {data.assemblyPoints.length}
                </div>
              </div>
              <div className="border border-white/10 bg-[#090A0C] px-3.5 py-2.5">
                <div className="text-[9.5px] text-white/40 uppercase">İL PAKETİ</div>
                <div className="mt-0.5 text-lg font-semibold text-[#E6AE5C]">
                  {data.provincePacks.length}
                </div>
              </div>
              <div className="border border-white/10 bg-[#090A0C] px-3.5 py-2.5">
                <div className="text-[9.5px] text-white/40 uppercase">RESMİ KAYNAK</div>
                <div className="mt-0.5 text-lg font-semibold text-[#F2F3F0]">
                  {data.officialSources.length}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 1: INTERACTIVE TACTICAL MAP + ASSEMBLY POINTS */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="border border-white/12 bg-[#0E1014] p-5 lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
              <div className="flex items-center gap-2 font-mono text-xs text-white/80 uppercase">
                <MapPin className="h-4 w-4 text-[#5CA374]" />
                <span>DOĞRULANMIŞ TOPLANMA ALANLARI HARİTASI ({filteredPoints.length})</span>
              </div>
              <a
                href={edevletAssemblyUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-mono text-[10.5px] text-[#E6AE5C] uppercase hover:underline"
              >
                <span>e-Devlet Kişisel Sorgulama</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>

            {/* Province Filter Chips */}
            <div className="mt-3 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setSelectedProvince('ALL');
                  setSelectedPointId(null);
                }}
                className={`border px-2.5 py-1 font-mono text-[10.5px] uppercase transition-colors ${
                  selectedProvince === 'ALL'
                    ? 'border-[#F2F3F0] bg-[#F2F3F0] font-semibold text-[#090A0C]'
                    : 'border-white/15 bg-[#090A0C] text-white/65 hover:border-white/40'
                }`}
              >
                TÜMÜ ({data.assemblyPoints.length})
              </button>
              {data.provincePacks.map((pack) => {
                const display = PROVINCE_DISPLAY[pack.province_name] ?? pack.province_name;
                const cnt = countForProvince(pack.province_name);
                const active =
                  normalizeProvinceKey(selectedProvince) ===
                  normalizeProvinceKey(pack.province_name);
                return (
                  <button
                    key={pack.id}
                    type="button"
                    onClick={() => {
                      setSelectedProvince(pack.province_name);
                      setSelectedPackId(pack.id);
                      setSelectedPointId(null);
                    }}
                    className={`border px-2.5 py-1 font-mono text-[10.5px] uppercase transition-colors ${
                      active
                        ? 'border-[#5CA374] bg-[#5CA374]/15 font-semibold text-[#7CC494]'
                        : 'border-white/15 bg-[#090A0C] text-white/65 hover:border-white/40'
                    }`}
                  >
                    {display} ({cnt})
                  </button>
                );
              })}
            </div>

            <div className="mt-3">
              <TacticalMap
                center={[35.2, 39.0]}
                zoom={5.2}
                markers={mapMarkers}
                selectedId={selectedPoint?.id ?? null}
                onSelectMarker={(m) => setSelectedPointId(m.id)}
                className="h-[380px] w-full"
              />
            </div>

            {/* Legend */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-white/50 uppercase">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 bg-[#5CA374]" /> PARK
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 bg-[#7A9BB8]" /> MEYDAN
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 bg-[#C28A5B]" /> OKUL BAHÇESİ
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 bg-[#D4943A]" /> STADYUM
                </span>
              </div>
              <span>KOORDİNAT MERKEZİ: 39.00° N · 35.20° E</span>
            </div>
          </div>

          {/* RIGHT PANEL: SELECTED ASSEMBLY POINT + SCROLLABLE LIST */}
          <div className="flex flex-col border border-white/12 bg-[#0E1014] p-5 lg:col-span-4">
            <div className="border-b border-white/10 pb-3 font-mono text-xs text-white/80 uppercase">
              TOPLANMA ALANI DETAYI &amp; LİSTE
            </div>

            {selectedPoint ? (
              <div className="mt-3 border border-[#5CA374]/35 bg-[#090A0C] p-4">
                <div className="flex items-center justify-between font-mono text-[10px] uppercase">
                  <span className="text-[#7CC494]">
                    {PROVINCE_DISPLAY[selectedPoint.province] ?? selectedPoint.province} (
                    {selectedPoint.provinceCode}) · {selectedPoint.district}
                  </span>
                  <span className="border border-white/15 px-1.5 py-0.5 text-white/65">
                    {POINT_TYPE_TR[selectedPoint.type] ?? selectedPoint.type}
                  </span>
                </div>
                <h3 className="mt-1.5 text-base font-semibold text-[#F2F3F0]">
                  {selectedPoint.name}
                </h3>
                <p className="mt-1 text-xs text-white/60">{selectedPoint.address}</p>
                <div className="mt-3 grid grid-cols-2 gap-2 border-t border-white/10 pt-2.5 font-mono text-[10.5px] tabular-nums">
                  <div>
                    <div className="text-[9px] text-white/40 uppercase">KAPASİTE</div>
                    <div className="text-[#E6AE5C]">{selectedPoint.capacity}</div>
                  </div>
                  <div>
                    <div className="text-[9px] text-white/40 uppercase">KOORDİNAT</div>
                    <div className="text-white/80">
                      {selectedPoint.lat.toFixed(4)}°K, {selectedPoint.lng.toFixed(4)}°D
                    </div>
                  </div>
                </div>
                <p className="mt-2.5 text-xs leading-relaxed text-white/70">
                  {selectedPoint.notes}
                </p>
              </div>
            ) : (
              <div className="mt-3 border border-[#D4943A]/40 bg-[#D4943A]/[0.08] p-4 text-xs text-[#E6AE5C]">
                <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>YEREL ÖRNEK NOKTA KAYDI YOK</span>
                </div>
                <p className="mt-2 leading-relaxed text-white/75">
                  Bu il paketi için yerel veri dosyasında henüz doğrulanmış toplanma alanı kaydı
                  bulunmuyor. Güncel mahalle bazlı toplanma alanınızı resmi e-Devlet kapısı üzerinden
                  doğrudan sorgulayabilirsiniz.
                </p>
                <a
                  href={edevletAssemblyUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-flex items-center gap-1.5 border border-[#D4943A]/50 px-3 py-1.5 font-mono text-[10.5px] text-[#E6AE5C] uppercase hover:bg-[#D4943A]/15"
                >
                  <span>e-Devlet Toplanma Alanı Sorgula</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            )}

            <div className="tactical-scroll mt-3 max-h-[260px] flex-1 space-y-1.5 overflow-y-auto pr-1">
              {filteredPoints.map((pt) => {
                const active = selectedPoint?.id === pt.id;
                return (
                  <button
                    key={pt.id}
                    type="button"
                    onClick={() => setSelectedPointId(pt.id)}
                    className={`w-full border px-3 py-2 text-left transition-colors ${
                      active
                        ? 'border-[#F2F3F0] bg-[#14171D]'
                        : 'border-white/10 bg-[#090A0C] hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#F2F3F0]">
                      <span className="truncate">{pt.name}</span>
                      <span className="shrink-0 font-mono text-[10px] text-white/50">
                        {pt.capacity}
                      </span>
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-white/45">
                      {PROVINCE_DISPLAY[pt.province] ?? pt.province} · {pt.district} /{' '}
                      {pt.neighborhood}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* SECTION 2: 6 PROVINCE PREPAREDNESS PACKS */}
        <section className="border border-white/12 bg-[#0E1014] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
            <h2 className="inline-flex items-center gap-2 font-mono text-xs tracking-[0.12em] text-white/80 uppercase">
              <Users className="h-4 w-4 text-[#C28A5B]" />
              <span>6 İL AFET HAZIRLIK PAKETİ (PROVINCE PACKS)</span>
            </h2>
            {activePack && (
              <span className="font-mono text-[10.5px] text-white/45 uppercase">
                SEÇİLİ PAKET: {PROVINCE_DISPLAY[activePack.province_name] ?? activePack.province_name}{' '}
                v{activePack.version}
              </span>
            )}
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.provincePacks.map((pack) => {
              const display = PROVINCE_DISPLAY[pack.province_name] ?? pack.province_name;
              const popNum = Number(pack.population);
              const badge =
                EMERGENCY_BADGE[pack.emergency_level ?? 'standard'] ?? EMERGENCY_BADGE.standard;
              const isSelected = activePack?.id === pack.id;
              const localPts = countForProvince(pack.province_name);

              return (
                <button
                  key={pack.id}
                  type="button"
                  onClick={() => {
                    setSelectedPackId(pack.id);
                    setSelectedProvince(pack.province_name);
                    setSelectedPointId(null);
                  }}
                  className={`border p-4 text-left transition-colors ${
                    isSelected
                      ? 'border-[#C28A5B] bg-[#C28A5B]/[0.08]'
                      : 'border-white/12 bg-[#090A0C] hover:border-white/30'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase">
                    <span className="text-white/50">
                      PLAKA {pack.province_code} · {pack.region}
                    </span>
                    <span className={`border px-1.5 py-0.5 text-[9px] ${badge.cls}`}>
                      {badge.label}
                    </span>
                  </div>
                  <div className="mt-2 flex items-baseline justify-between">
                    <span className="text-lg font-semibold text-[#F2F3F0]">{display}</span>
                    <span className="font-mono text-xs tabular-nums text-white/70">
                      {Number.isFinite(popNum) ? popNum.toLocaleString('tr-TR') : pack.population}{' '}
                      nüfus
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-white/60">
                    {pack.description_tr}
                  </p>
                  <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2.5 font-mono text-[10px] text-white/45">
                    <span>{pack.sea_name ? `KIYI / SU: ${pack.sea_name}` : 'İÇ BÖLGE'}</span>
                    <span className={localPts > 0 ? 'text-[#7CC494]' : 'text-white/40'}>
                      {localPts > 0 ? `${localPts} HARİTA NOKTASI` : 'E-DEVLET YÖNLENDİRME'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* SECTION 3: 72-HOUR EMERGENCY KIT CHECKLIST + 36 OFFICIAL SOURCES */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* 72 SAATLİK ACİL DURUM ÇANTASI KONTROL LİSTESİ */}
          <div className="border border-white/12 bg-[#0E1014] p-5 lg:col-span-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div className="flex items-center gap-2 font-mono text-xs text-white/85 uppercase">
                <Backpack className="h-4 w-4 text-[#5CA374]" />
                <span>72 SAATLİK ACİL DURUM ÇANTASI KONTROL LİSTESİ</span>
              </div>
              <button
                type="button"
                onClick={() => setCheckedItems({})}
                className="inline-flex items-center gap-1 font-mono text-[10px] text-white/45 uppercase hover:text-white"
              >
                <RotateCcw className="h-3 w-3" />
                <span>SIFIRLA</span>
              </button>
            </div>

            {/* Progress Bar */}
            <div className="mt-4 border border-white/10 bg-[#090A0C] p-3.5">
              <div className="flex items-baseline justify-between font-mono text-xs tabular-nums">
                <span className="text-white/70">
                  HAZIRLIK İLERLEMESİ ({completedCount} / {AFAD_72H_KIT_ITEMS.length})
                </span>
                <span className="font-semibold text-[#7CC494]">%{completionPct}</span>
              </div>
              <div className="mt-2 h-2 w-full bg-white/[0.06]">
                <div
                  className="h-full bg-[#5CA374] transition-all duration-300"
                  style={{ width: `${completionPct}%` }}
                />
              </div>
              <div className="mt-2 flex items-center justify-between font-mono text-[10px] text-white/40">
                <span>TARAYICIDA YEREL OLARAK KAYDEDİLİR</span>
                <a
                  href={afadKitUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[#7CC494] hover:underline"
                >
                  <span>AFAD REHBERİ</span>
                  <ExternalLink className="h-2.5 w-2.5" />
                </a>
              </div>
            </div>

            <div className="tactical-scroll mt-3 max-h-[540px] space-y-2 overflow-y-auto pr-1">
              {AFAD_72H_KIT_ITEMS.map((item) => {
                const checked = Boolean(checkedItems[item.id]);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => toggleKitItem(item.id)}
                    className={`flex w-full items-start gap-3 border p-3 text-left transition-colors ${
                      checked
                        ? 'border-[#5CA374]/40 bg-[#5CA374]/[0.07]'
                        : 'border-white/10 bg-[#090A0C] hover:border-white/25'
                    }`}
                  >
                    {checked ? (
                      <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-[#7CC494]" />
                    ) : (
                      <Square className="mt-0.5 h-4 w-4 shrink-0 text-white/35" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="font-mono text-[9.5px] text-white/40 uppercase">
                        {item.category}
                      </div>
                      <div
                        className={`mt-0.5 text-xs font-medium ${
                          checked ? 'text-white/55 line-through' : 'text-[#F2F3F0]'
                        }`}
                      >
                        {item.label}
                      </div>
                      <p className="mt-0.5 text-[11px] text-white/50">{item.detail}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 36 RESMİ KAYNAK DİZİNİ */}
          <div className="border border-white/12 bg-[#0E1014] p-5 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div className="flex items-center gap-2 font-mono text-xs text-white/85 uppercase">
                <BookOpen className="h-4 w-4 text-[#7A9BB8]" />
                <span>
                  RESMİ KAYNAK DİZİNİ ({filteredSources.length} / {data.officialSources.length})
                </span>
              </div>
              <span className="font-mono text-[10px] text-white/45 uppercase">
                DOĞRUDAN RESMİ KAMU BAĞLANTILARI
              </span>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <div className="relative min-w-[210px] flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-white/35" />
                <input
                  type="text"
                  value={sourceQuery}
                  onChange={(e) => setSourceQuery(e.target.value)}
                  placeholder="AFAD, TAMP, KBRN, KGM, Diyanet, ilk yardım ara..."
                  className="h-9 w-full border border-white/15 bg-[#090A0C] pr-3 pl-9 font-mono text-xs text-[#F2F3F0] placeholder:text-white/35 focus:border-white/40 focus:outline-none"
                />
              </div>
              <select
                value={agencyFilter}
                onChange={(e) => setAgencyFilter(e.target.value)}
                className="h-9 border border-white/15 bg-[#090A0C] px-2.5 font-mono text-xs text-[#F2F3F0] focus:border-white/40 focus:outline-none"
              >
                <option value="ALL">TÜM KURUMLAR ({data.officialSources.length})</option>
                {agencies.map((ag) => (
                  <option key={ag} value={ag}>
                    {ag}
                  </option>
                ))}
              </select>
            </div>

            <div className="tactical-scroll mt-4 max-h-[580px] space-y-2 overflow-y-auto pr-1">
              {filteredSources.map((src) => {
                const agency = classifySourceAgency(src.id);
                return (
                  <div
                    key={src.id}
                    className="border border-white/10 bg-[#090A0C] p-3.5 transition-colors hover:border-white/25"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 font-mono text-[9.5px] uppercase">
                          <span className="border border-[#7A9BB8]/40 bg-[#7A9BB8]/12 px-1.5 py-0.5 text-[#A7C4DC]">
                            {agency}
                          </span>
                          <span className="border border-white/12 px-1.5 py-0.5 text-white/55">
                            {src.default_storage_mode}
                          </span>
                          <span className="text-white/40">{src.default_trust_level}</span>
                          {src.pdf_allowed === 'true' && (
                            <span className="text-[#7CC494]">PDF</span>
                          )}
                        </div>
                        <div className="mt-1.5 text-sm font-medium text-[#F2F3F0]">
                          {formatSourceLabel(src.id)}
                        </div>
                        <p className="mt-1 text-[11px] text-white/55">{src.robots_note}</p>
                        <div className="mt-1 truncate font-mono text-[10px] text-white/35">
                          {src.base_url}
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-col items-end gap-1.5">
                        <a
                          href={src.base_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 border border-white/20 px-2.5 py-1 font-mono text-[10.5px] text-[#F2F3F0] uppercase hover:border-white/50 hover:bg-white/[0.05]"
                        >
                          <span>AÇ</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                        {src.alternate_url && (
                          <a
                            href={src.alternate_url}
                            target="_blank"
                            rel="noreferrer"
                            className="font-mono text-[9.5px] text-white/45 underline hover:text-white"
                          >
                            Alternatif Bağlantı
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}

              {filteredSources.length === 0 && (
                <div className="border border-white/10 bg-[#090A0C] p-6 font-mono text-xs text-white/45">
                  ARAMA KRİTERİNE UYGUN RESMİ KAYNAK BULUNAMADI.
                </div>
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
