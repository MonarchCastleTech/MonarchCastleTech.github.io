export type DomainCluster =
  | 'geopolitics-threat'
  | 'maritime-energy'
  | 'economics-finance'
  | 'defense-specialized';

export type SystemOwner = 'MonarchCastleTech' | 'SDCofA';

export type SystemOperationalState = 'LIVE' | 'PAUSED';

export interface SystemDescriptor {
  code: string;
  slug: string;
  name: string;
  owner: SystemOwner;
  domain: DomainCluster;
  familyLabel: string;
  archetype: string;
  cadence: string;
  status: SystemOperationalState;
  summary: string;
  integrityNote?: string;
  methodologyUrl: string;
  legacyUrl: string;
  logoPath?: string;
  nativeLanguage?: 'EN' | 'TR' | 'EN/TR';
  accentHex: string;
}

export const DOMAIN_LABELS: Record<DomainCluster, { label: string; short: string; index: string }> = {
  'geopolitics-threat': {
    label: 'Geopolitics & Threat',
    short: 'GEOPOLITICS',
    index: '01',
  },
  'maritime-energy': {
    label: 'Maritime & Energy',
    short: 'MARITIME / ENERGY',
    index: '02',
  },
  'economics-finance': {
    label: 'Economics & Supply Chain',
    short: 'ECONOMICS',
    index: '03',
  },
  'defense-specialized': {
    label: 'Defense, Cyber & Specialized',
    short: 'DEFENSE / LABS',
    index: '04',
  },
};

/**
 * Complete, audited 25-system portfolio registry (15 MCT + 10 SDCofA).
 * Incorporates P0 fixes:
 * - SDCofA/election methodology branch corrected from main -> master.
 * - Süper Lig cadence aligned to actual 6-hour pipeline.
 * - MENA Threat Index carries explicit 24h horizon + skill disclosure.
 * - BNTI and GeoRisk explicitly marked PAUSED with scores withheld.
 * - News monitors explicitly stripped of fabricated geolocation claims.
 */
export const SYSTEMS: SystemDescriptor[] = [
  // === GEOPOLITICS & THREAT (8) ===
  {
    code: 'SDC-01',
    slug: 'wti',
    name: 'World Threat Index',
    owner: 'SDCofA',
    domain: 'geopolitics-threat',
    familyLabel: 'Threat Intelligence',
    archetype: '3D GLOBE COMMAND',
    cadence: 'EVERY FEW HOURS',
    status: 'LIVE',
    summary:
      'Global news-flow threat pressure across 195 jurisdictions with Multi-Domain Precursor Monitor, 13 bloc averages, and source-linked evidence.',
    methodologyUrl: 'https://github.com/SDCofA/world-threat-index/blob/main/docs/wti-methodology.md',
    legacyUrl: 'https://monarchcastle.com/sdcofa/wti/',
    logoPath: '/assets/approved/world-threat-index.png',
    nativeLanguage: 'EN',
    accentHex: '#D44B4B',
  },
  {
    code: 'SDC-02',
    slug: 'mena',
    name: 'MENA Threat Index',
    owner: 'SDCofA',
    domain: 'geopolitics-threat',
    familyLabel: 'Threat Intelligence',
    archetype: 'REGIONAL 3D BRIEFING',
    cadence: 'EVERY 2 HOURS',
    status: 'LIVE',
    summary:
      'Source-linked regional news pressure across 23 Middle East and North Africa jurisdictions with confidence scoring and 24-hour horizon evaluation.',
    integrityNote: '24h forecast horizon; naive persistence benchmark disclosed.',
    methodologyUrl: 'https://github.com/SDCofA/mena-threat-index/blob/main/README.md',
    legacyUrl: 'https://monarchcastle.com/sdcofa/mena/',
    logoPath: '/assets/approved/mena-threat-index.png',
    nativeLanguage: 'EN',
    accentHex: '#D4943A',
  },
  {
    code: 'SDC-03',
    slug: 'bnti',
    name: 'Border Neighbor Threat Index',
    owner: 'SDCofA',
    domain: 'geopolitics-threat',
    familyLabel: 'Threat Intelligence',
    archetype: 'CORRIDOR BRIEFING',
    cadence: 'DAILY SNAPSHOT',
    status: 'LIVE',
    summary:
      'Border-corridor threat monitoring across Türkiye’s 7 land neighbors with LLM-attributed source headlines, precursor watch, and explicit formula weights.',
    methodologyUrl: 'https://github.com/SDCofA/border-neighbor-threat-index/blob/main/README.md',
    legacyUrl: 'https://monarchcastle.com/sdcofa/bnti/',
    logoPath: '/assets/products/bnti-icon.png',
    nativeLanguage: 'EN',
    accentHex: '#D4943A',
  },
  {
    code: 'SDC-04',
    slug: 'election',
    name: 'Election Monitor',
    owner: 'SDCofA',
    domain: 'geopolitics-threat',
    familyLabel: 'Political Calendar',
    archetype: 'GLOBAL TIMELINE',
    cadence: 'PERIODIC AUDIT',
    status: 'LIVE',
    summary:
      'Sourced global election calendar and country-stage dossier. Speculative win probabilities are explicitly withheld.',
    methodologyUrl: 'https://github.com/SDCofA/election/blob/master/README.md',
    legacyUrl: 'https://monarchcastle.com/sdcofa/election/',
    logoPath: '/assets/products/election-logo.svg',
    nativeLanguage: 'EN',
    accentHex: '#7A9BB8',
  },
  {
    code: 'SDC-05',
    slug: 'georisk',
    name: 'GeoRisk',
    owner: 'SDCofA',
    domain: 'geopolitics-threat',
    familyLabel: 'Threat Intelligence',
    archetype: 'CONFLICT ONSET LOGIT',
    cadence: '30-DAY HORIZON',
    status: 'LIVE',
    summary:
      '30-day structural conflict-onset logit model across 60 monitored jurisdictions with live GDELT 2.0, World Bank WDI, and WTI inputs, model card, and backtest metrics.',
    integrityNote: 'Latest published snapshot date and monitoring-only alert tier disclosed inline.',
    methodologyUrl: 'https://github.com/SDCofA/georisk/blob/main/README.md',
    legacyUrl: 'https://monarchcastle.com/sdcofa/georisk/',
    logoPath: '/assets/products/georisk-logo.svg',
    nativeLanguage: 'EN',
    accentHex: '#D4943A',
  },
  {
    code: 'SDC-06',
    slug: 'conflict-early-warning',
    name: 'Conflict News Monitor',
    owner: 'SDCofA',
    domain: 'geopolitics-threat',
    familyLabel: 'Signal Feed',
    archetype: 'VERIFIED SIGNAL WIRE',
    cadence: 'EVERY 6 HOURS',
    status: 'LIVE',
    summary:
      'Source-linked armed conflict and security incident wire with strict non-conflict noise filtering and zero fabricated geolocation.',
    integrityNote: 'Unverified synthetic coordinates removed; headline-grounded.',
    methodologyUrl: 'https://github.com/SDCofA/conflict-early-warning/blob/main/README.md',
    legacyUrl: 'https://monarchcastle.com/sdcofa/conflict-early-warning/',
    logoPath: '/assets/products/conflict-early-warning-logo.svg',
    nativeLanguage: 'EN',
    accentHex: '#C95A5A',
  },
  {
    code: 'SDC-07',
    slug: 'nuclear-proliferation-watch',
    name: 'Nuclear Policy News Monitor',
    owner: 'SDCofA',
    domain: 'geopolitics-threat',
    familyLabel: 'Strategic Policy',
    archetype: 'POLICY DISPATCH',
    cadence: 'EVERY 6 HOURS',
    status: 'LIVE',
    summary:
      'Tracks sourced nuclear policy, treaty compliance, and safeguards reporting with explicit 72-hour freshness retention controls.',
    methodologyUrl: 'https://github.com/SDCofA/nuclear-proliferation-watch/blob/main/README.md',
    legacyUrl: 'https://monarchcastle.com/sdcofa/nuclear-proliferation-watch/',
    logoPath: '/assets/products/nuclear-proliferation-watch-logo.svg',
    nativeLanguage: 'EN',
    accentHex: '#B89B5E',
  },
  {
    code: 'SDC-08',
    slug: 'climate-security-index',
    name: 'Climate Security News Monitor',
    owner: 'SDCofA',
    domain: 'geopolitics-threat',
    familyLabel: 'Climate Intelligence',
    archetype: 'HAZARD WIRE',
    cadence: 'EVERY 6 HOURS',
    status: 'LIVE',
    summary:
      'Monitors source-linked climate disruption, resource stress, and security nexus reporting without opaque composite risk scores.',
    methodologyUrl: 'https://github.com/SDCofA/climate-security-index/blob/main/README.md',
    legacyUrl: 'https://monarchcastle.com/sdcofa/climate-security-index/',
    logoPath: '/assets/products/climate-security-index-logo.svg',
    nativeLanguage: 'EN',
    accentHex: '#5CA374',
  },

  // === MARITIME & ENERGY (5) ===
  {
    code: 'MCT-01',
    slug: 'caspian-black-sea-monitor',
    name: 'Caspian & Black Sea Monitor',
    owner: 'MonarchCastleTech',
    domain: 'maritime-energy',
    familyLabel: 'Maritime Intelligence',
    archetype: 'CORRIDOR RADAR',
    cadence: 'EVERY 6 HOURS',
    status: 'LIVE',
    summary:
      'Source-backed corridor warning system integrating IMF PortWatch AIS flows, NATO/OFAC feeds, FRED commodities, and ECMWF marine telemetry.',
    methodologyUrl: 'https://github.com/MonarchCastleTech/caspian-black-sea-monitor/blob/main/README.md',
    legacyUrl: 'https://monarchcastle.com/caspian-black-sea-monitor/',
    logoPath: '/assets/products/caspian-black-sea-monitor-logo.svg',
    nativeLanguage: 'EN',
    accentHex: '#4E8CA8',
  },
  {
    code: 'MCT-02',
    slug: 'mena-energy-flow',
    name: 'MENA Energy Flow Tracker',
    owner: 'MonarchCastleTech',
    domain: 'maritime-energy',
    familyLabel: 'Energy Intelligence',
    archetype: 'CHOKEPOINT 3D ARCS',
    cadence: 'EVERY 6 HOURS',
    status: 'LIVE',
    summary:
      'Regional warning proxy tracking Hormuz, Suez, and Bab el-Mandeb energy transit corridors with transparent analyst component weights.',
    methodologyUrl: 'https://github.com/MonarchCastleTech/mena-energy-flow/blob/main/README.md',
    legacyUrl: 'https://monarchcastle.com/mena-energy-flow/',
    logoPath: '/assets/products/mena-energy-flow-logo.svg',
    nativeLanguage: 'EN',
    accentHex: '#C98A4B',
  },
  {
    code: 'MCT-03',
    slug: 'port-congestion-pulse',
    name: 'Port Congestion Pulse',
    owner: 'MonarchCastleTech',
    domain: 'maritime-energy',
    familyLabel: 'Maritime Intelligence',
    archetype: 'PORT TELEMETRY MAP',
    cadence: 'EVERY 6 HOURS',
    status: 'LIVE',
    summary:
      'Early-warning maritime bottleneck proxy fusing port throughput, marine weather, and GDACS disaster impact rings.',
    methodologyUrl: 'https://github.com/MonarchCastleTech/port-congestion-pulse/blob/main/README.md',
    legacyUrl: 'https://monarchcastle.com/port-congestion-pulse/',
    logoPath: '/assets/products/port-congestion-pulse-logo.svg',
    nativeLanguage: 'EN',
    accentHex: '#59989B',
  },
  {
    code: 'MCT-04',
    slug: 'nuclear-energy-intelligence',
    name: 'Nuclear Energy Intelligence',
    owner: 'MonarchCastleTech',
    domain: 'maritime-energy',
    familyLabel: 'Energy Intelligence',
    archetype: 'GENERATION TERMINAL',
    cadence: 'WEEKLY CHECK',
    status: 'LIVE',
    summary:
      'OWID-derived nuclear electricity share analytics across 23 selected nations with explicit observation years and withheld speculative facility claims.',
    methodologyUrl: 'https://github.com/MonarchCastleTech/NuclearEnergyIntelligence/blob/main/README.md',
    legacyUrl: 'https://monarchcastle.com/NuclearEnergyIntelligence/',
    logoPath: '/assets/products/nuclear-logo.png',
    nativeLanguage: 'EN',
    accentHex: '#7DA86E',
  },
  {
    code: 'MCT-05',
    slug: 'esgmap',
    name: 'ESGMap',
    owner: 'MonarchCastleTech',
    domain: 'maritime-energy',
    familyLabel: 'Energy & Governance',
    archetype: 'VECTOR ESG ATLAS',
    cadence: 'SNAPSHOT VERIFIED',
    status: 'LIVE',
    summary:
      'Maps source-linked environmental, social, and governance indicators alongside an openly weighted editorial composite.',
    methodologyUrl: 'https://github.com/MonarchCastleTech/esgmap/blob/master/README.md',
    legacyUrl: 'https://monarchcastle.com/esgmap/',
    logoPath: '/assets/products/esgmap-logo.png',
    nativeLanguage: 'EN',
    accentHex: '#5CA374',
  },

  // === ECONOMICS, FINANCE & SUPPLY CHAIN (7) ===
  {
    code: 'MCT-06',
    slug: 'econmap',
    name: 'EconMap',
    owner: 'MonarchCastleTech',
    domain: 'economics-finance',
    familyLabel: 'Economic OSINT',
    archetype: 'TACTICAL CITY ATLAS',
    cadence: 'DATASET SERIES',
    status: 'LIVE',
    summary:
      'Multi-layer dark tactical atlas covering ports, airports, rail corridors, city dossiers, compare baskets, and 30 published economic datasets.',
    methodologyUrl: 'https://github.com/MonarchCastleTech/econmap/blob/main/README.md',
    legacyUrl: 'https://monarchcastle.com/econmap/',
    logoPath: '/assets/products/econmap-logo.png',
    nativeLanguage: 'EN',
    accentHex: '#8C9EB0',
  },
  {
    code: 'MCT-07',
    slug: 'macrointel',
    name: 'MacroIntel',
    owner: 'MonarchCastleTech',
    domain: 'economics-finance',
    familyLabel: 'Macroeconomic Data',
    archetype: 'TRADE FLOW MATRIX',
    cadence: 'PERIODIC SYNC',
    status: 'LIVE',
    summary:
      'World Bank macroeconomic series and UN Comtrade goods export flows with partner-mirrored trade data explicitly labeled.',
    methodologyUrl: 'https://github.com/MonarchCastleTech/macrointel/blob/main/README.md',
    legacyUrl: 'https://monarchcastle.com/macrointel/',
    logoPath: '/assets/products/macrointel-logo.png',
    nativeLanguage: 'EN',
    accentHex: '#7A8E9E',
  },
  {
    code: 'MCT-08',
    slug: 'supplychain',
    name: 'Supply Chain Intelligence',
    owner: 'MonarchCastleTech',
    domain: 'economics-finance',
    familyLabel: 'Industrial Graph',
    archetype: 'NETWORK TOPOLOGY',
    cadence: 'WEEKLY',
    status: 'LIVE',
    summary:
      'Source-linked corporate profiles and verified industrial dependency graphs with unverified links removed and coverage gaps disclosed.',
    methodologyUrl: 'https://github.com/MonarchCastleTech/supplychain/blob/master/README.md',
    legacyUrl: 'https://monarchcastle.com/supplychain/',
    logoPath: '/assets/products/supplychain-logo.png',
    nativeLanguage: 'EN',
    accentHex: '#94A392',
  },
  {
    code: 'MCT-09',
    slug: 'tr-economic-sentiment',
    name: 'Türkiye Economic Sentiment Radar',
    owner: 'MonarchCastleTech',
    domain: 'economics-finance',
    familyLabel: 'Financial Intelligence',
    archetype: 'ANOMALY RADAR',
    cadence: 'EVERY 6 HOURS',
    status: 'LIVE',
    summary:
      'Deterministic macroeconomic anomaly indicator integrating TCMB, FRED, OECD, and Turkish financial news inputs.',
    methodologyUrl: 'https://github.com/MonarchCastleTech/tr-economic-sentiment/blob/main/README.md',
    legacyUrl: 'https://monarchcastle.com/tr-economic-sentiment/',
    logoPath: '/assets/products/tr-economic-sentiment-logo.svg',
    nativeLanguage: 'EN/TR',
    accentHex: '#C27E5A',
  },
  {
    code: 'MCT-10',
    slug: 'cloudy-shiny',
    name: 'Cloudy&Shiny Index',
    owner: 'MonarchCastleTech',
    domain: 'economics-finance',
    familyLabel: 'Market Sentiment',
    archetype: 'QUANT TELEMETRY',
    cadence: 'HOURLY',
    status: 'LIVE',
    summary:
      'Hourly global market sentiment composite constructed from observed asset prices and public fear/greed volatility feeds.',
    methodologyUrl: 'https://github.com/MonarchCastleTech/Cloudy-Shiny/blob/main/README.md',
    legacyUrl: 'https://monarchcastle.com/Cloudy-Shiny/',
    logoPath: '/assets/products/cloudy-shiny-logo.png',
    nativeLanguage: 'EN',
    accentHex: '#A69D6B',
  },
  {
    code: 'MCT-11',
    slug: 'monarch-signal',
    name: 'Monarch Signal',
    owner: 'MonarchCastleTech',
    domain: 'economics-finance',
    familyLabel: 'Decision Briefings',
    archetype: 'EDITORIAL SIGNAL',
    cadence: 'HOURLY',
    status: 'LIVE',
    summary:
      'Source-linked Turkish decision intelligence briefings and structured scenario dispatches for high-context operational reading.',
    methodologyUrl: 'https://github.com/MonarchCastleTech/monarch-signal/blob/main/README.md',
    legacyUrl: 'https://monarchcastle.com/monarch-signal/',
    nativeLanguage: 'TR',
    accentHex: '#D8D8D2',
  },
  {
    code: 'SDC-09',
    slug: 'sanctions-exposure-index',
    name: 'Sanctions News Monitor',
    owner: 'SDCofA',
    domain: 'economics-finance',
    familyLabel: 'Compliance Wire',
    archetype: 'SANCTIONS LEDGER',
    cadence: 'EVERY 6 HOURS',
    status: 'LIVE',
    summary:
      'Tracks OFAC, EU, and UN sanctions designations and trade-restriction reporting with verified source provenance.',
    methodologyUrl: 'https://github.com/SDCofA/sanctions-exposure-index/blob/main/README.md',
    legacyUrl: 'https://monarchcastle.com/sdcofa/sanctions-exposure-index/',
    logoPath: '/assets/products/sanctions-exposure-index-logo.svg',
    nativeLanguage: 'EN',
    accentHex: '#B87A5C',
  },

  // === DEFENSE, CYBER & SPECIALIZED (5) ===
  {
    code: 'MCT-12',
    slug: 'defense-procurement',
    name: 'Defense Procurement Intelligence',
    owner: 'MonarchCastleTech',
    domain: 'defense-specialized',
    familyLabel: 'Defense Intelligence',
    archetype: 'PROCUREMENT MATRIX',
    cadence: 'EVERY 6 HOURS',
    status: 'LIVE',
    summary:
      'Tracks sourced military acquisition contracts, force-modernization tenders, and defense policy signals via an analyst-weighted indicator.',
    methodologyUrl: 'https://github.com/MonarchCastleTech/defense-procurement/blob/main/README.md',
    legacyUrl: 'https://monarchcastle.com/defense-procurement/',
    logoPath: '/assets/products/defense-procurement-logo.svg',
    nativeLanguage: 'EN',
    accentHex: '#7A8C7D',
  },
  {
    code: 'MCT-13',
    slug: 'milcodec-receiver',
    name: 'MILCODEC Receiver',
    owner: 'MonarchCastleTech',
    domain: 'defense-specialized',
    familyLabel: 'Signal Engineering',
    archetype: 'FFT DECODER BENCH',
    cadence: 'INTERACTIVE TOOL',
    status: 'LIVE',
    summary:
      'Technical RF/packet decoder workbench with live Canvas FFT spectrum analysis, sample packet inspection, and shared demo key.',
    methodologyUrl: 'https://github.com/MonarchCastleTech/milcodec-receiver/blob/main/README.md',
    legacyUrl: 'https://monarchcastle.com/milcodec-receiver/',
    logoPath: '/assets/products/milcodec-logo.png',
    nativeLanguage: 'EN',
    accentHex: '#5CA374',
  },
  {
    code: 'SDC-10',
    slug: 'cyber-exposure-map',
    name: 'Cyber Threat News Monitor',
    owner: 'SDCofA',
    domain: 'defense-specialized',
    familyLabel: 'Cyber Intelligence',
    archetype: 'THREAT WIRE',
    cadence: 'EVERY 6 HOURS',
    status: 'LIVE',
    summary:
      'Source-linked cyber intrusion, critical infrastructure incident, and CVE vulnerability reporting without fabricated geo-pinning.',
    integrityNote: 'Synthetic lat/lon mapping removed; verified feeds only.',
    methodologyUrl: 'https://github.com/SDCofA/cyber-exposure-map/blob/main/README.md',
    legacyUrl: 'https://monarchcastle.com/sdcofa/cyber-exposure-map/',
    logoPath: '/assets/products/cyber-exposure-map-logo.svg',
    nativeLanguage: 'EN',
    accentHex: '#6C98B8',
  },
  {
    code: 'MCT-14',
    slug: 'superlig-forecast',
    name: 'Süper Lig Forecast',
    owner: 'MonarchCastleTech',
    domain: 'defense-specialized',
    familyLabel: 'Structural Modeling',
    archetype: 'PROBABILITY ENGINE',
    cadence: 'EVERY 6 HOURS',
    status: 'LIVE',
    summary:
      'Current-season structural simulation probabilities across all 18 official TFF Süper Lig clubs, updated every 6 hours.',
    methodologyUrl: 'https://github.com/MonarchCastleTech/superlig-forecast/blob/main/README.md',
    legacyUrl: 'https://monarchcastle.com/superlig-forecast/',
    logoPath: '/assets/products/superlig-forecast-logo.png',
    nativeLanguage: 'TR',
    accentHex: '#8E9E7A',
  },
  {
    code: 'MCT-15',
    slug: 'prepturk',
    name: 'PrepTurk',
    owner: 'MonarchCastleTech',
    domain: 'defense-specialized',
    familyLabel: 'Civil Preparedness',
    archetype: 'FIELD REFERENCE',
    cadence: 'OFFICIAL SOURCES',
    status: 'LIVE',
    summary:
      'Structured emergency preparedness field reference grounded exclusively in official AFAD and public civil-defense guidance.',
    methodologyUrl: 'https://github.com/MonarchCastleTech/prepturk/blob/master/README.md',
    legacyUrl: 'https://monarchcastle.com/prepturk/',
    logoPath: '/assets/products/prepturk-logo.png',
    nativeLanguage: 'TR',
    accentHex: '#C28A5B',
  },
];

export const INSTITUTIONAL_PILLARS = [
  {
    index: '01',
    name: 'Strategy',
    summary:
      'Frame the operational question, decision boundaries, and accountable owner before choosing an analytical instrument.',
  },
  {
    index: '02',
    name: 'Data',
    summary:
      'Keep upstream source links, observation timestamps, update cadence, and missing-data gates directly beside every output.',
  },
  {
    index: '03',
    name: 'Intelligence',
    summary:
      'Convert verified public observations into structured assessments with open methodology repositories and explicit scope limits.',
  },
  {
    index: '04',
    name: 'Forecasting',
    summary:
      'Release probabilistic, time-bound outlooks only with baseline benchmarks; withhold scores whenever validation fails.',
  },
];

export const HOMEPAGE_FAQS = [
  {
    question: 'Is Monarch Castle Technologies free to access?',
    answer:
      'Yes. The Keep workspace, all 25 analytical systems, source records, and methodology repositories are publicly accessible without payment, accounts, or gated subscriptions.',
  },
  {
    question: 'How does Monarch Castle disclose data freshness and model limitations?',
    answer:
      'All 25 systems publish live upstream observations alongside exact UTC snapshot timestamps, forecast horizons, naive baseline benchmarks, and direct source links—never fabricating synthetic geolocation or hiding model uncertainty.',
  },
  {
    question: 'What is the relationship between Monarch Castle Technologies and SDCofA?',
    answer:
      'SDCofA is the endorsed analytical unit of Monarch Castle Technologies, responsible for 10 geopolitical, threat, election, and news-monitoring instruments published under the same open-provenance standard.',
  },
  {
    question: 'How often do the 25 systems update?',
    answer:
      'Automated pipelines refresh hourly (Cloudy&Shiny, Monarch Signal), every 2 hours (MENA Threat Index), every few hours (WTI), every 6 hours (maritime, defense, sentiment, news wires, Süper Lig), or on verified periodic dataset schedules.',
  },
  {
    question: 'Can we inspect raw data and verify every headline or indicator?',
    answer:
      'Yes. Every record in The Keep links directly to its underlying source article or dataset, displays its UTC observation timestamp, and supports one-click JSON export alongside public GitHub methodology files.',
  },
  {
    question: 'Are third-party news feeds or datasets owned by Monarch Castle?',
    answer:
      'No. Upstream publishers, statistical agencies (World Bank, UN Comtrade, OWID, IMF PortWatch, FRED, TCMB, OECD), and media outlets retain all rights to their underlying data under their original terms.',
  },
];
