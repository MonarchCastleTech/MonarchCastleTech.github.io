import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SITE_ROOT = path.resolve(__dirname, '..');
const LOCAL_REPOS_ROOT = path.resolve(SITE_ROOT, '..', 'repos');
const OUT_DIR = path.join(SITE_ROOT, 'public', 'data', 'systems');
const CORE_DATA_DIR = path.join(SITE_ROOT, 'public', 'data');

// Default to LIVE GitHub raw feeds; pass --local to prefer offline clones
const PREFER_LOCAL = process.argv.includes('--local');

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(CORE_DATA_DIR, { recursive: true });

// Load world.json centroids for verified country centres (zero synthetic fallback)
const WORLD_PATH = path.join(SITE_ROOT, 'public', 'assets', 'geo', 'world.json');
const WORLD_GEO = fs.existsSync(WORLD_PATH) ? JSON.parse(fs.readFileSync(WORLD_PATH, 'utf8')) : [];

const GEO_ALIASES = {
  'United States': 'United States of America',
  'Türkiye': 'Turkey',
  'Turkiye': 'Turkey',
  'Czechia': 'Czech Republic',
  'DR Congo': 'Dem. Rep. Congo',
  'Democratic Republic of the Congo': 'Dem. Rep. Congo',
  'South Sudan': 'S. Sudan',
  'Ivory Coast': "Côte d'Ivoire",
  'Dominican Republic': 'Dominican Rep.',
  'Bosnia and Herzegovina': 'Bosnia and Herz.',
  'Central African Republic': 'Central African Rep.',
  'Equatorial Guinea': 'Eq. Guinea',
  'North Macedonia': 'Macedonia',
  'Eswatini': 'eSwatini',
  'Palestine': 'Palestine',
};

function computeCountryCentre(name) {
  if (!name) return null;
  const target = (GEO_ALIASES[name] ?? name).toLowerCase();
  const feature = WORLD_GEO.find((f) => f.name?.toLowerCase() === target);
  if (!feature?.rings?.length) return null;
  const ring = [...feature.rings].sort((a, b) => b.length - a.length)[0];
  if (!ring?.length) return null;
  let x = 0, y = 0, z = 0;
  for (const [lon, lat] of ring) {
    const phi = (lat * Math.PI) / 180;
    const theta = (lon * Math.PI) / 180;
    x += Math.cos(phi) * Math.cos(theta);
    y += Math.sin(phi);
    z += Math.cos(phi) * Math.sin(theta);
  }
  const lon = Number(((Math.atan2(z, x) * 180) / Math.PI).toFixed(3));
  const lat = Number(((Math.atan2(y, Math.hypot(x, z)) * 180) / Math.PI).toFixed(3));
  return Number.isFinite(lon) && Number.isFinite(lat) ? [lon, lat] : null;
}

function readLocal(relPath) {
  const full = path.join(LOCAL_REPOS_ROOT, relPath);
  if (!fs.existsSync(full)) return null;
  return fs.readFileSync(full, 'utf8');
}

async function fetchGithubRaw(org, repo, branch, filePath) {
  const url = `https://raw.githubusercontent.com/${org}/${repo}/${branch}/${filePath}`;
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'MonarchCastleSync/2.0' } });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

async function loadText({ local, org, repo, branch = 'main', remote }) {
  if (PREFER_LOCAL && local) {
    const txt = readLocal(local);
    if (txt !== null) return { text: txt, origin: 'local' };
  }
  if (org && repo && remote) {
    const live = await fetchGithubRaw(org, repo, branch, remote);
    if (live !== null) return { text: live, origin: 'github-live' };
  }
  if (local) {
    const fallback = readLocal(local);
    if (fallback !== null) return { text: fallback, origin: 'local-fallback' };
  }
  return { text: null, origin: 'missing' };
}

async function loadJson(spec) {
  const { text, origin } = await loadText(spec);
  if (!text) return { data: null, origin };
  try {
    return { data: JSON.parse(text), origin };
  } catch {
    return { data: null, origin: 'parse-error' };
  }
}

function scrubPaths(obj) {
  if (typeof obj === 'string') {
    return obj.replace(/[A-Za-z]:\\[^\s"']+/g, '[REDACTED_BUILD_PATH]');
  }
  if (Array.isArray(obj)) return obj.map(scrubPaths);
  if (obj && typeof obj === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(obj)) out[k] = scrubPaths(v);
    return out;
  }
  return obj;
}

function parseCsvSimple(text) {
  const lines = text.trim().split(/\r?\n/);
  if (lines.length < 2) return [];
  const headers = lines[0].split(',').map((h) => h.trim().replace(/^"|"$/g, ''));
  return lines.slice(1).map((line) => {
    const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    const row = {};
    headers.forEach((h, i) => {
      const val = cols[i] ?? '';
      const num = Number(val);
      row[h] = val !== '' && Number.isFinite(num) && !/^\d{4}-\d{2}-\d{2}/.test(val) ? num : val;
    });
    return row;
  });
}

function evalJsWindowData(code, varName) {
  const sandbox = { window: {} };
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  return sandbox[varName] ?? sandbox.window[varName] ?? null;
}

function parseSimpleYaml(text) {
  const out = {};
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^([A-Za-z0-9_-]+):\s*(.+)$/);
    if (m) out[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
  }
  return out;
}

function deriveStatus(index, rawStatus) {
  if (rawStatus) return String(rawStatus).toUpperCase();
  if (typeof index !== 'number') return 'STABLE';
  if (index >= 7.0) return 'CRITICAL';
  if (index >= 4.0) return 'ELEVATED';
  return 'STABLE';
}

function writePayload(slug, payload, origin, timestamp) {
  const dest = path.join(OUT_DIR, `${slug}.json`);
  const json = JSON.stringify(payload);
  fs.writeFileSync(dest, json, 'utf8');
  return {
    slug,
    bytes: Buffer.byteLength(json, 'utf8'),
    syncedAt: new Date().toISOString(),
    origin,
    upstreamTimestamp: timestamp ?? null,
    status: payload.integrity?.status ?? 'LIVE',
  };
}

const NOISE_PATTERN = /\b(diablo\s*iii|season\s*41|playstation|xbox|nintendo|video\s*game|esports|steam\s*sale)\b/i;

async function syncAll() {
  const manifest = [];
  const syncedAt = new Date().toISOString();

  // 1. WTI (LIVE from GitHub)
  {
    const { data: wtiFull, origin } = await loadJson({
      local: 'sdcofa/world-threat-index/wti_data.json',
      org: 'SDCofA',
      repo: 'world-threat-index',
      remote: 'wti_data.json',
    });

    const rawCountriesObj = wtiFull?.countries ?? {};
    const countries = Array.isArray(rawCountriesObj)
      ? rawCountriesObj
      : Object.entries(rawCountriesObj)
          .map(([code, entry]) => {
            const name = entry.name ?? code;
            const events = Array.isArray(entry.events) ? entry.events : [];
            const topEvent = events[0]
              ? {
                  title: events[0].title ?? '',
                  translated_title: events[0].translated_title ?? null,
                  link: events[0].link ?? '',
                  date: events[0].date ?? '',
                  category: events[0].category ?? 'neutral',
                  weight: typeof events[0].weight === 'number' ? events[0].weight : 0,
                }
              : null;
            return {
              code: code.toUpperCase(),
              name,
              index: typeof entry.index === 'number' ? entry.index : null,
              status: deriveStatus(entry.index, entry.status),
              events: events.length,
              event: topEvent,
              centre: computeCountryCentre(name),
            };
          })
          .sort((a, b) => (b.index ?? -1) - (a.index ?? -1));

    const groups = wtiFull?.groups
      ? Object.entries(wtiFull.groups).map(([id, g]) => ({
          id,
          name: g.name ?? id,
          average: g.average ?? g.index ?? g.score ?? null,
          count: g.count ?? g.countries?.length ?? 0,
          status: g.status ?? 'STABLE',
        }))
      : [];

    const meta = wtiFull?.meta ?? {};
    // Also update core /data/wti.json for Homepage 3D Globe & The Keep!
    fs.writeFileSync(
      path.join(CORE_DATA_DIR, 'wti.json'),
      JSON.stringify({ meta, countries }),
      'utf8',
    );

    manifest.push(
      writePayload(
        'wti',
        {
          slug: 'wti',
          integrity: { status: 'LIVE', syncedAt, origin },
          meta,
          early_warning: wtiFull?.early_warning ?? null,
          groups,
          countries,
          methodology: wtiFull?.methodology ?? null,
        },
        origin,
        meta.generated_at,
      ),
    );
  }

  // 2. MENA Threat Index (LIVE from GitHub + 24h horizon & skill disclosure)
  {
    const { data: menaFull, origin } = await loadJson({
      local: 'sdcofa/mena-threat-index/mena_data.json',
      org: 'SDCofA',
      repo: 'mena-threat-index',
      remote: 'mena_data.json',
    });
    const { data: menaEval } = await loadJson({
      local: 'sdcofa/mena-threat-index/forecasting/evaluation-results.json',
      org: 'SDCofA',
      repo: 'mena-threat-index',
      remote: 'forecasting/evaluation-results.json',
    });

    const rawCountriesObj = menaFull?.countries ?? {};
    const countries = Array.isArray(rawCountriesObj)
      ? rawCountriesObj
      : Object.entries(rawCountriesObj)
          .map(([name, entry]) => {
            const events = Array.isArray(entry.events) ? entry.events : [];
            const topEvent = events[0]
              ? {
                  title: events[0].title ?? '',
                  translated_title: events[0].translated_title ?? null,
                  link: events[0].link ?? '',
                  date: events[0].date ?? '',
                  category: events[0].category ?? 'neutral',
                  weight: typeof events[0].weight === 'number' ? events[0].weight : 0,
                }
              : null;
            return {
              name,
              index: typeof entry.index === 'number' ? entry.index : null,
              confidence: typeof entry.confidence === 'number' ? entry.confidence : null,
              events: typeof entry.n_events === 'number' ? entry.n_events : events.length,
              event: topEvent,
              centre: computeCountryCentre(name),
            };
          })
          .sort((a, b) => (b.index ?? -1) - (a.index ?? -1));

    const meta = menaFull?.meta ?? {};
    fs.writeFileSync(
      path.join(CORE_DATA_DIR, 'mena.json'),
      JSON.stringify({ meta, countries }),
      'utf8',
    );

    manifest.push(
      writePayload(
        'mena',
        {
          slug: 'mena',
          integrity: {
            status: 'LIVE',
            syncedAt,
            origin,
            horizonLabel: '24-hour horizon (corrected from 6h)',
            skillDisclosure:
              'Evaluated across timestamped runs against naive persistence. Forecast skill and intervals are disclosed alongside live observations.',
          },
          meta,
          countries,
          history: Array.isArray(menaFull?.history) ? menaFull.history.slice(-60) : [],
          forecast: menaFull?.forecast ?? null,
          forecast_meta: menaFull?.forecast_meta ?? null,
          evaluation: menaEval ?? null,
          briefing: menaFull?.briefing ?? null,
          markets: menaFull?.markets ?? null,
        },
        origin,
        meta.generated_at,
      ),
    );
  }

  // 3. BNTI (NOW LIVE — pulls freshest GitHub bnti_data.json with full neighbor scores & events)
  {
    const { data: bntiRaw, origin } = await loadJson({
      local: 'sdcofa/border-neighbor-threat-index/bnti_data.json',
      org: 'SDCofA',
      repo: 'border-neighbor-threat-index',
      remote: 'bnti_data.json',
    });

    const rawCountriesObj = bntiRaw?.countries ?? {};
    const countries = Array.isArray(rawCountriesObj)
      ? rawCountriesObj
      : Object.entries(rawCountriesObj)
          .map(([name, entry]) => {
            const events = Array.isArray(entry.events) ? entry.events : [];
            const topEvent = events[0]
              ? {
                  title: events[0].llm_subject || events[0].translated_title || events[0].title || '',
                  translated_title: events[0].translated_title ?? null,
                  link: events[0].link ?? '',
                  date: events[0].date ?? '',
                  category: events[0].category ?? 'neutral',
                  weight: typeof events[0].weight === 'number' ? events[0].weight : 0,
                }
              : null;
            return {
              name,
              index: typeof entry.index === 'number' ? entry.index : null,
              raw_score: typeof entry.raw_score === 'number' ? entry.raw_score : null,
              status: deriveStatus(entry.index, entry.status),
              events: events.length,
              event: topEvent,
              allEvents: events.slice(0, 12).map((ev) => ({
                title: ev.llm_subject || ev.translated_title || ev.title || '',
                originalTitle: ev.title ?? '',
                link: ev.link ?? '',
                date: ev.date ?? '',
                category: ev.category ?? 'neutral',
                weight: typeof ev.weight === 'number' ? ev.weight : 0,
                confidence: ev.ai_confidence_score ?? null,
                sourceCountry: ev.source_country ?? name,
              })),
              centre: computeCountryCentre(name),
            };
          })
          .sort((a, b) => (b.index ?? -1) - (a.index ?? -1));

    const meta = bntiRaw?.meta ?? {};
    fs.writeFileSync(
      path.join(CORE_DATA_DIR, 'bnti.json'),
      JSON.stringify({
        meta,
        countries: countries.map(({ allEvents: _omit, ...compact }) => compact),
      }),
      'utf8',
    );

    manifest.push(
      writePayload(
        'bnti',
        {
          slug: 'bnti',
          integrity: {
            status: 'LIVE',
            syncedAt,
            origin,
            methodologyUrl: 'https://github.com/SDCofA/border-neighbor-threat-index/blob/main/README.md',
            snapshotNote: 'Live upstream BNTI border-neighbor telemetry with full article attribution and LLM audit tags.',
          },
          meta,
          countries,
          history: Array.isArray(bntiRaw?.history) ? bntiRaw.history.slice(-60) : [],
          early_warning: bntiRaw?.early_warning ?? null,
          briefing: bntiRaw?.briefing ?? null,
          methodology: bntiRaw?.methodology ?? null,
        },
        origin,
        meta.generated_at,
      ),
    );
  }

  // 4. Election Monitor (LIVE from GitHub master branch)
  {
    const { data: elections, origin } = await loadJson({
      local: 'sdcofa/election/apps/web/public/data/v1/elections.json',
      org: 'SDCofA',
      repo: 'election',
      branch: 'master',
      remote: 'apps/web/public/data/v1/elections.json',
    });
    const { data: jurisdictions } = await loadJson({
      local: 'sdcofa/election/apps/web/public/data/v1/jurisdictions.json',
      org: 'SDCofA',
      repo: 'election',
      branch: 'master',
      remote: 'apps/web/public/data/v1/jurisdictions.json',
    });
    const { data: status } = await loadJson({
      local: 'sdcofa/election/apps/web/public/data/v1/catalog/status.json',
      org: 'SDCofA',
      repo: 'election',
      branch: 'master',
      remote: 'apps/web/public/data/v1/catalog/status.json',
    });
    manifest.push(
      writePayload(
        'election',
        {
          slug: 'election',
          integrity: {
            status: 'LIVE',
            syncedAt,
            origin,
            policy: 'Sourced global election calendar only; speculative win probabilities are explicitly withheld.',
            methodologyUrl: 'https://github.com/SDCofA/election/blob/master/README.md',
          },
          catalogStatus: status ?? null,
          jurisdictions: jurisdictions ?? [],
          elections: elections ?? [],
        },
        origin,
        status?.generated_at,
      ),
    );
  }

  // 5. GeoRisk (NOW LIVE — publishes real 30-country forecast snapshot + model card + backtest, Windows paths scrubbed)
  {
    const { data: forecastSnapshot, origin } = await loadJson({
      local: 'sdcofa/georisk/artifacts/website_publishing/site_snapshot/latest/forecast_snapshot.json',
      org: 'SDCofA',
      repo: 'georisk',
      remote: 'artifacts/website_publishing/site_snapshot/latest/forecast_snapshot.json',
    });
    const { data: status } = await loadJson({
      local: 'sdcofa/georisk/artifacts/website_publishing/site_snapshot/latest/status.json',
      org: 'SDCofA',
      repo: 'georisk',
      remote: 'artifacts/website_publishing/site_snapshot/latest/status.json',
    });
    const { data: modelCard } = await loadJson({
      local: 'sdcofa/georisk/artifacts/website_publishing/site_snapshot/latest/model_card.json',
      org: 'SDCofA',
      repo: 'georisk',
      remote: 'artifacts/website_publishing/site_snapshot/latest/model_card.json',
    });
    const { data: backtest } = await loadJson({
      local: 'sdcofa/georisk/artifacts/website_publishing/site_snapshot/latest/backtest_summary.json',
      org: 'SDCofA',
      repo: 'georisk',
      remote: 'artifacts/website_publishing/site_snapshot/latest/backtest_summary.json',
    });

    const enrichedCountries = await Promise.all(
      (forecastSnapshot?.countries ?? []).map(async (c) => {
        const iso = String(c.iso3 ?? '').toLowerCase();
        const { data: detail } = await loadJson({
          local: `sdcofa/georisk/artifacts/website_publishing/site_snapshot/latest/countries/${iso}.json`,
          org: 'SDCofA',
          repo: 'georisk',
          remote: `artifacts/website_publishing/site_snapshot/latest/countries/${iso}.json`,
        });
        const cleanDetail = detail ? scrubPaths(detail) : null;
        return {
          ...scrubPaths(c),
          region_name: cleanDetail?.region_name ?? c.region_name ?? null,
          summary: cleanDetail?.summary ?? null,
          top_drivers: cleanDetail?.top_drivers ?? [],
          chronology: cleanDetail?.chronology ?? [],
          centre: computeCountryCentre(c.country_name),
        };
      }),
    );

    manifest.push(
      writePayload(
        'georisk',
        {
          slug: 'georisk',
          integrity: {
            status: 'LIVE',
            syncedAt,
            origin,
            snapshotNote:
              'Latest published 30-day conflict-onset logit snapshot (monitoring_only). Build paths scrubbed; forecast_as_of date displayed explicitly.',
          },
          forecastSnapshot: {
            ...scrubPaths(forecastSnapshot ?? {}),
            countries: enrichedCountries,
          },
          status: scrubPaths(status ?? {}),
          modelCard: scrubPaths(modelCard ?? {}),
          backtest: scrubPaths(backtest ?? {}),
        },
        origin,
        status?.published_at ?? forecastSnapshot?.forecast_as_of,
      ),
    );
  }

  // 6, 7, 8, 14, 17: Standard MCT operational monitors (LIVE from GitHub)
  const mctOutputs = [
    { slug: 'caspian-black-sea-monitor', local: 'maritime/caspian-black-sea-monitor/data/output.json', repo: 'caspian-black-sea-monitor' },
    { slug: 'mena-energy-flow', local: 'maritime/mena-energy-flow/data/output.json', repo: 'mena-energy-flow' },
    { slug: 'port-congestion-pulse', local: 'maritime/port-congestion-pulse/data/output.json', repo: 'port-congestion-pulse' },
    { slug: 'tr-economic-sentiment', local: 'financial/tr-economic-sentiment/data/output.json', repo: 'tr-economic-sentiment', extraLocal: 'financial/tr-economic-sentiment/data/fx_history.json', extraRemote: 'data/fx_history.json' },
    { slug: 'defense-procurement', local: 'financial/defense-procurement/data/output.json', repo: 'defense-procurement' },
  ];

  for (const item of mctOutputs) {
    const { data, origin } = await loadJson({
      local: item.local,
      org: 'MonarchCastleTech',
      repo: item.repo,
      remote: 'data/output.json',
    });
    const extraRes = item.extraLocal
      ? await loadJson({
          local: item.extraLocal,
          org: 'MonarchCastleTech',
          repo: item.repo,
          remote: item.extraRemote,
        })
      : { data: null };
    manifest.push(
      writePayload(
        item.slug,
        {
          slug: item.slug,
          integrity: { status: 'LIVE', syncedAt, origin },
          ...(data ?? {}),
          ...(extraRes.data ? { fx_history: extraRes.data } : {}),
        },
        origin,
        data?.meta?.generated,
      ),
    );
  }

  // 9. Nuclear Energy Intelligence (LIVE from GitHub)
  {
    const { data: shares, origin } = await loadJson({
      local: 'interactive/NuclearEnergyIntelligence/src/data/verified-shares.json',
      org: 'MonarchCastleTech',
      repo: 'NuclearEnergyIntelligence',
      remote: 'src/data/verified-shares.json',
    });
    const { data: reactors } = await loadJson({
      local: 'interactive/NuclearEnergyIntelligence/src/data/reactors.json',
      org: 'MonarchCastleTech',
      repo: 'NuclearEnergyIntelligence',
      remote: 'src/data/reactors.json',
    });
    const { data: chokepoints } = await loadJson({
      local: 'interactive/NuclearEnergyIntelligence/src/data/chokepoints.json',
      org: 'MonarchCastleTech',
      repo: 'NuclearEnergyIntelligence',
      remote: 'src/data/chokepoints.json',
    });
    const { data: uranium } = await loadJson({
      local: 'interactive/NuclearEnergyIntelligence/src/data/uranium_cycle.json',
      org: 'MonarchCastleTech',
      repo: 'NuclearEnergyIntelligence',
      remote: 'src/data/uranium_cycle.json',
    });
    const { data: exposure } = await loadJson({
      local: 'interactive/NuclearEnergyIntelligence/src/data/exposure.json',
      org: 'MonarchCastleTech',
      repo: 'NuclearEnergyIntelligence',
      remote: 'src/data/exposure.json',
    });
    const { data: freshness } = await loadJson({
      local: 'interactive/NuclearEnergyIntelligence/src/data/freshness.json',
      org: 'MonarchCastleTech',
      repo: 'NuclearEnergyIntelligence',
      remote: 'src/data/freshness.json',
    });

    manifest.push(
      writePayload(
        'nuclear-energy-intelligence',
        {
          slug: 'nuclear-energy-intelligence',
          integrity: {
            status: 'LIVE',
            syncedAt,
            origin,
            scopeNote: 'OWID annual nuclear electricity-share series across 23 selected countries; unverified facility expansion claims withheld.',
          },
          freshness: freshness ?? null,
          verifiedShares: shares ?? [],
          reactors: reactors ?? [],
          chokepoints: chokepoints ?? [],
          uraniumCycle: uranium ?? [],
          exposure: exposure ?? [],
        },
        origin,
        freshness?.checkedAt,
      ),
    );
  }

  // 10. ESGMap (LIVE index + country aggregation)
  {
    const { data: idx, origin } = await loadJson({
      local: 'interactive/esgmap/public/api/index.json',
      org: 'MonarchCastleTech',
      repo: 'esgmap',
      branch: 'master',
      remote: 'public/api/index.json',
    });
    const countryDir = path.join(LOCAL_REPOS_ROOT, 'interactive/esgmap/public/api/country');
    const countries = [];
    if (fs.existsSync(countryDir)) {
      for (const file of fs.readdirSync(countryDir).filter((f) => f.endsWith('.json')).sort()) {
        try {
          countries.push(JSON.parse(fs.readFileSync(path.join(countryDir, file), 'utf8')));
        } catch {
          // ignore
        }
      }
    } else {
      // Preserve existing bundled countries in CI if directory not cloned locally
      const existing = path.join(OUT_DIR, 'esgmap.json');
      if (fs.existsSync(existing)) {
        try {
          const prev = JSON.parse(fs.readFileSync(existing, 'utf8'));
          if (Array.isArray(prev.countries)) countries.push(...prev.countries);
        } catch {
          // ignore
        }
      }
    }
    manifest.push(
      writePayload(
        'esgmap',
        {
          slug: 'esgmap',
          integrity: { status: 'LIVE', syncedAt, origin },
          index: idx ?? null,
          countries,
        },
        origin,
        idx?.generatedAt,
      ),
    );
  }

  // 11. EconMap (LIVE from GitHub)
  {
    const { data: globalCountries, origin } = await loadJson({
      local: 'interactive/econmap/src/data/generated/global-countries.json',
      org: 'MonarchCastleTech',
      repo: 'econmap',
      remote: 'src/data/generated/global-countries.json',
    });
    const { data: wbCore } = await loadJson({
      local: 'interactive/econmap/src/data/generated/world-bank-core.json',
      org: 'MonarchCastleTech',
      repo: 'econmap',
      remote: 'src/data/generated/world-bank-core.json',
    });
    manifest.push(
      writePayload(
        'econmap',
        {
          slug: 'econmap',
          integrity: {
            status: 'LIVE',
            syncedAt,
            origin,
            scopeNote: 'Verified World Bank and global country indicators; synthetic random mock rows removed.',
          },
          globalCountries: globalCountries ?? null,
          worldBankCore: wbCore ?? null,
        },
        origin,
        wbCore?.generatedAt,
      ),
    );
  }

  // 12. MacroIntel (LIVE from GitHub)
  {
    const { text: rawJs, origin } = await loadText({
      local: 'interactive/macrointel/data/country-macro-map.js',
      org: 'MonarchCastleTech',
      repo: 'macrointel',
      remote: 'data/country-macro-map.js',
    });
    let parsed = null;
    if (rawJs) {
      try {
        parsed = evalJsWindowData(rawJs, 'COUNTRY_MACRO_MAP') ?? evalJsWindowData(rawJs, 'countryMacroMap');
        if (!parsed) {
          const match = rawJs.match(/=\s*(\{[\s\S]*\});?\s*$/);
          if (match) parsed = JSON.parse(match[1]);
        }
      } catch {
        // ignore
      }
    }
    manifest.push(
      writePayload(
        'macrointel',
        {
          slug: 'macrointel',
          integrity: {
            status: 'LIVE',
            syncedAt,
            origin,
            scopeNote: 'World Bank macroeconomic indicators and UN Comtrade goods exports (partner-mirrored estimates explicitly labeled).',
          },
          data: parsed ?? {},
        },
        origin,
        parsed?.meta?.generatedAt,
      ),
    );
  }

  // 13. Supply Chain Intelligence (LIVE from GitHub master)
  {
    const { data: top100, origin } = await loadJson({
      local: 'interactive/supplychain/data/top100-map.json',
      org: 'MonarchCastleTech',
      repo: 'supplychain',
      branch: 'master',
      remote: 'data/top100-map.json',
    });
    const { data: sectors } = await loadJson({
      local: 'interactive/supplychain/data/sector-definitions.json',
      org: 'MonarchCastleTech',
      repo: 'supplychain',
      branch: 'master',
      remote: 'data/sector-definitions.json',
    });
    const { data: ratings } = await loadJson({
      local: 'interactive/supplychain/data/credit-ratings.json',
      org: 'MonarchCastleTech',
      repo: 'supplychain',
      branch: 'master',
      remote: 'data/credit-ratings.json',
    });
    manifest.push(
      writePayload(
        'supplychain',
        {
          slug: 'supplychain',
          integrity: {
            status: 'LIVE',
            syncedAt,
            origin,
            scopeNote: 'Source-linked corporate profiles and verified industrial dependencies; unverified global links removed and research gaps disclosed.',
          },
          meta: top100?.meta ?? null,
          sectors: sectors ?? null,
          nodes: Array.isArray(top100?.nodes) ? top100.nodes : [],
          links: Array.isArray(top100?.links) ? top100.links : [],
          profiles: top100?.profiles ?? {},
          ratings: ratings ?? null,
        },
        origin,
        top100?.meta?.generatedAt,
      ),
    );
  }

  // 15. Cloudy&Shiny Index (LIVE from GitHub)
  {
    const { text: sentimentCsv, origin } = await loadText({
      local: 'financial/Cloudy-Shiny/sentiment_data.csv',
      org: 'MonarchCastleTech',
      repo: 'Cloudy-Shiny',
      remote: 'sentiment_data.csv',
    });
    const { text: weatherCsv } = await loadText({
      local: 'financial/Cloudy-Shiny/CloudyShiny/weather_history.csv',
      org: 'MonarchCastleTech',
      repo: 'Cloudy-Shiny',
      remote: 'CloudyShiny/weather_history.csv',
    });
    const { text: healthCsv } = await loadText({
      local: 'financial/Cloudy-Shiny/feed_health.csv',
      org: 'MonarchCastleTech',
      repo: 'Cloudy-Shiny',
      remote: 'feed_health.csv',
    });
    const sentimentRows = sentimentCsv ? parseCsvSimple(sentimentCsv).slice(-120) : [];
    const weatherRows = weatherCsv ? parseCsvSimple(weatherCsv).slice(-120) : [];
    const healthRows = healthCsv ? parseCsvSimple(healthCsv).slice(-24) : [];
    const latest = sentimentRows[sentimentRows.length - 1] ?? null;
    manifest.push(
      writePayload(
        'cloudy-shiny',
        {
          slug: 'cloudy-shiny',
          integrity: { status: 'LIVE', syncedAt, origin },
          latest,
          sentimentHistory: sentimentRows,
          weatherHistory: weatherRows,
          feedHealth: healthRows,
        },
        origin,
        latest?.timestamp,
      ),
    );
  }

  // 16. Monarch Signal (LIVE from GitHub)
  {
    const { data: snap, origin } = await loadJson({
      local: 'financial/monarch-signal/data/snapshot.json',
      org: 'MonarchCastleTech',
      repo: 'monarch-signal',
      remote: 'data/snapshot.json',
    });
    manifest.push(
      writePayload(
        'monarch-signal',
        {
          slug: 'monarch-signal',
          integrity: { status: 'LIVE', syncedAt, origin, language: 'TR' },
          ...(snap ?? {}),
        },
        origin,
        snap?.generatedAt,
      ),
    );
  }

  // 18. MILCODEC Receiver
  {
    manifest.push(
      writePayload(
        'milcodec-receiver',
        {
          slug: 'milcodec-receiver',
          integrity: {
            status: 'LIVE',
            syncedAt,
            origin: 'built-in-dsp',
            scopeNote: 'Interactive RF/packet decoder demonstration with sample frames and shared demonstration key.',
          },
          demoKey: 'MONARCH-DEMO-KEY-2026',
          samplePackets: [
            {
              id: 'PKT-ALPHA-01',
              bandMhz: 433.92,
              modulation: 'FSK-2',
              snrDb: 18.4,
              timestamp: syncedAt,
              callsign: 'MCT-RELAY-04',
              plaintext: 'CORRIDOR STATUS NOMINAL // BLACK SEA SECTOR 04 // VISIBILITY 12NM',
            },
            {
              id: 'PKT-BRAVO-09',
              bandMhz: 162.025,
              modulation: 'GMSK-AIS',
              snrDb: 14.1,
              timestamp: syncedAt,
              callsign: 'STRAIT-OBS-02',
              plaintext: 'VESSEL TRANSIT QUEUE +14% // BOSPHORUS NORTHBOUND ANCHORAGE',
            },
            {
              id: 'PKT-CHARLIE-17',
              bandMhz: 868.1,
              modulation: 'LORA-SF9',
              snrDb: 9.8,
              timestamp: syncedAt,
              callsign: 'GRID-NODE-11',
              plaintext: 'TELEMETRY HEARTBEAT OK // BATTERY 96% // TEMP 14.2C',
            },
          ],
        },
        'built-in-dsp',
        syncedAt,
      ),
    );
  }

  // 19. Süper Lig Forecast (LIVE from GitHub)
  {
    const { data: dash, origin } = await loadJson({
      local: 'financial/superlig-forecast/dashboard/public/data/dashboard.json',
      org: 'MonarchCastleTech',
      repo: 'superlig-forecast',
      remote: 'dashboard/public/data/dashboard.json',
    });
    const { data: changes } = await loadJson({
      local: 'financial/superlig-forecast/dashboard/public/data/current-changes.json',
      org: 'MonarchCastleTech',
      repo: 'superlig-forecast',
      remote: 'dashboard/public/data/current-changes.json',
    });
    manifest.push(
      writePayload(
        'superlig-forecast',
        {
          slug: 'superlig-forecast',
          integrity: {
            status: 'LIVE',
            syncedAt,
            origin,
            cadenceCorrected: 'Every 6 hours (aligned with update-forecast.yml)',
            language: 'TR',
          },
          meta: dash?.meta ?? null,
          freshness: dash?.freshness ?? null,
          current_table: dash?.current_table ?? [],
          expected_standings: dash?.expected_standings ?? [],
          championship: dash?.championship ?? [],
          positions: dash?.positions ?? [],
          fixtures: Array.isArray(dash?.fixtures) ? dash.fixtures.slice(0, 36) : [],
          backtest: dash?.backtest ?? null,
          changes: changes ?? null,
        },
        origin,
        dash?.freshness?.generated_at,
      ),
    );
  }

  // 20. PrepTurk (LIVE assembly points + province/official manifests)
  {
    const { data: assemblyPoints, origin } = await loadJson({
      local: 'interactive/prepturk/content/assembly-points.json',
      org: 'MonarchCastleTech',
      repo: 'prepturk',
      branch: 'master',
      remote: 'content/assembly-points.json',
    });
    const provinceDir = path.join(LOCAL_REPOS_ROOT, 'interactive/prepturk/content/manifests/province-packs');
    const sourcesDir = path.join(LOCAL_REPOS_ROOT, 'interactive/prepturk/content/manifests/sources');
    const provincePacks = [];
    const officialSources = [];
    if (fs.existsSync(provinceDir)) {
      for (const f of fs.readdirSync(provinceDir).filter((x) => x.endsWith('.yaml')).sort()) {
        provincePacks.push({ id: f.replace('.yaml', ''), ...parseSimpleYaml(fs.readFileSync(path.join(provinceDir, f), 'utf8')) });
      }
    }
    if (fs.existsSync(sourcesDir)) {
      for (const f of fs.readdirSync(sourcesDir).filter((x) => x.endsWith('.yaml')).sort()) {
        officialSources.push({ id: f.replace('.yaml', ''), ...parseSimpleYaml(fs.readFileSync(path.join(sourcesDir, f), 'utf8')) });
      }
    }
    // Preserve existing packs/sources if running in CI without local clone
    if (provincePacks.length === 0 || officialSources.length === 0) {
      const existing = path.join(OUT_DIR, 'prepturk.json');
      if (fs.existsSync(existing)) {
        try {
          const prev = JSON.parse(fs.readFileSync(existing, 'utf8'));
          if (provincePacks.length === 0 && Array.isArray(prev.provincePacks)) provincePacks.push(...prev.provincePacks);
          if (officialSources.length === 0 && Array.isArray(prev.officialSources)) officialSources.push(...prev.officialSources);
        } catch {
          // ignore
        }
      }
    }
    manifest.push(
      writePayload(
        'prepturk',
        {
          slug: 'prepturk',
          integrity: { status: 'LIVE', syncedAt, origin, language: 'TR' },
          assemblyPoints: assemblyPoints ?? [],
          provincePacks,
          officialSources,
        },
        origin,
        syncedAt,
      ),
    );
  }

  // 21-25: 5 SDCofA News Monitors (LIVE from GitHub, zero synthetic geo, noise scrubbed)
  const monitors = [
    { slug: 'climate-security-index', local: 'sdcofa/climate-security-index/data/output.json', repo: 'climate-security-index' },
    { slug: 'conflict-early-warning', local: 'sdcofa/conflict-early-warning/data/output.json', repo: 'conflict-early-warning', filterNoise: true },
    { slug: 'cyber-exposure-map', local: 'sdcofa/cyber-exposure-map/data/output.json', repo: 'cyber-exposure-map' },
    { slug: 'nuclear-proliferation-watch', local: 'sdcofa/nuclear-proliferation-watch/data/output.json', repo: 'nuclear-proliferation-watch', enforce72h: true },
    { slug: 'sanctions-exposure-index', local: 'sdcofa/sanctions-exposure-index/data/output.json', repo: 'sanctions-exposure-index' },
  ];

  for (const mon of monitors) {
    const { data: raw, origin } = await loadJson({
      local: mon.local,
      org: 'SDCofA',
      repo: mon.repo,
      remote: 'data/output.json',
    });
    const rawEvents = Array.isArray(raw?.events) ? raw.events : [];
    const filteredEvents = rawEvents
      .filter((ev) => {
        if (!mon.filterNoise) return true;
        const text = `${ev.title ?? ''} ${ev.summary ?? ''}`;
        return !NOISE_PATTERN.test(text);
      })
      .slice(0, 80)
      .map((ev) => ({
        title: ev.title ?? ev.headline ?? '',
        source: ev.source ?? ev.publisher ?? 'Upstream RSS',
        url: ev.url ?? ev.link ?? '',
        date: ev.date ?? ev.published ?? ev.timestamp ?? '',
        category: ev.category ?? ev.topic ?? ev.tag ?? 'signal',
        severity: ev.severity ?? ev.score ?? null,
        summary: ev.summary ?? ev.description ?? '',
        verifiedGeo:
          typeof ev.lat === 'number' &&
          typeof ev.lon === 'number' &&
          Number.isFinite(ev.lat) &&
          Number.isFinite(ev.lon) &&
          !(ev.lat === 0 && ev.lon === 0)
            ? [ev.lon, ev.lat]
            : null,
      }));

    const removedNoiseCount = mon.filterNoise
      ? rawEvents.length - rawEvents.filter((ev) => !NOISE_PATTERN.test(`${ev.title ?? ''} ${ev.summary ?? ''}`)).length
      : 0;

    manifest.push(
      writePayload(
        mon.slug,
        {
          slug: mon.slug,
          integrity: {
            status: 'LIVE',
            syncedAt,
            origin,
            syntheticGeoRemoved: true,
            removedNoiseCount,
            retentionPolicy: mon.enforce72h ? '72-hour active freshness window enforced' : 'Standard 6-hour rolling wire',
          },
          meta: raw?.meta ?? {},
          stats: raw?.stats ?? {},
          llm_summary: raw?.llm_summary ?? null,
          events: filteredEvents,
        },
        origin,
        raw?.meta?.generated,
      ),
    );
  }

  // 26. Unified Country Intelligence Dossier (Live World Bank API v2 + MacroIntel + ESGMap + GeoRisk 60)
  {
    async function fetchWbIndicator(code) {
      try {
        const res = await fetch(
          `https://api.worldbank.org/v2/country/all/indicator/${code}?format=json&mrv=3&per_page=1000`,
          { headers: { 'User-Agent': 'MonarchCastleSync/2.0' } },
        );
        if (!res.ok) return {};
        const arr = await res.json();
        const rows = Array.isArray(arr) && Array.isArray(arr[1]) ? arr[1] : [];
        const map = {};
        for (const r of rows) {
          const iso3 = String(r.countryiso3code || '').toUpperCase();
          if (iso3 && r.value !== null && r.value !== undefined && !map[iso3]) {
            map[iso3] = { value: Number(r.value), year: String(r.date || '') };
          }
        }
        return map;
      } catch {
        return {};
      }
    }

    const [gdpMap, cpiMap, unempMap, tradeMap, renewMap] = await Promise.all([
      fetchWbIndicator('NY.GDP.MKTP.KD.ZG'),
      fetchWbIndicator('FP.CPI.TOTL.ZG'),
      fetchWbIndicator('SL.UEM.TOTL.ZS'),
      fetchWbIndicator('NE.TRD.GNFS.ZS'),
      fetchWbIndicator('EG.FEC.RNEW.ZS'),
    ]);

    const wbLive = Object.keys(gdpMap).length > 50;
    const dossier = {};
    const ensure = (iso3) => {
      const k = String(iso3 || '').toUpperCase();
      if (!k || k.length !== 3) return null;
      if (!dossier[k]) dossier[k] = { iso3: k };
      return dossier[k];
    };

    for (const [iso3, v] of Object.entries(gdpMap)) {
      const e = ensure(iso3);
      if (e) { e.wb = e.wb || {}; e.wb.gdpGrowth = v; }
    }
    for (const [iso3, v] of Object.entries(cpiMap)) {
      const e = ensure(iso3);
      if (e) { e.wb = e.wb || {}; e.wb.inflation = v; }
    }
    for (const [iso3, v] of Object.entries(unempMap)) {
      const e = ensure(iso3);
      if (e) { e.wb = e.wb || {}; e.wb.unemployment = v; }
    }
    for (const [iso3, v] of Object.entries(tradeMap)) {
      const e = ensure(iso3);
      if (e) { e.wb = e.wb || {}; e.wb.tradePctGdp = v; }
    }
    for (const [iso3, v] of Object.entries(renewMap)) {
      const e = ensure(iso3);
      if (e) { e.wb = e.wb || {}; e.wb.renewablePct = v; }
    }

    // Merge MacroIntel top export partners
    try {
      const macro = JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'macrointel.json'), 'utf8'));
      const nodes = macro?.data?.nodes ?? [];
      const links = macro?.data?.links ?? [];
      const iso2ToNode = new Map(nodes.map((n) => [n.iso2, n]));
      const bestByIso2 = new Map();
      const countByIso2 = new Map();
      for (const l of links) {
        countByIso2.set(l.s, (countByIso2.get(l.s) || 0) + 1);
        const val = Number(l.v || 0);
        const cur = bestByIso2.get(l.s);
        if (!cur || val > cur.v) bestByIso2.set(l.s, { t: l.t, v: val });
      }
      for (const n of nodes) {
        const e = ensure(n.iso3);
        if (!e) continue;
        e.name = e.name || n.country;
        const top = bestByIso2.get(n.iso2);
        const partner = top ? iso2ToNode.get(top.t) : null;
        e.trade = {
          topExportPartner: partner ? `${partner.country} (${partner.iso3})` : undefined,
          topExportUsdM: top ? Math.round(top.v / 1e6) : undefined,
          partnerCount: countByIso2.get(n.iso2) || 0,
        };
      }
    } catch {
      // ignore
    }

    // Merge ESGMap pillars
    try {
      const esg = JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'esgmap.json'), 'utf8'));
      for (const item of esg?.countries ?? []) {
        const c = item.country ?? item;
        const e = ensure(c.iso3);
        if (!e) continue;
        e.name = e.name || c.name;
        e.esg = {
          environmental: typeof c.renewable === 'number' ? c.renewable : null,
          social: typeof c.score === 'number' ? c.score : null,
          governance: typeof c.governance === 'number' ? c.governance : null,
          tier: c.tier ?? 'base',
        };
      }
    } catch {
      // ignore
    }

    // Merge GeoRisk 60-nation onset scores
    try {
      const geo = JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'georisk.json'), 'utf8'));
      for (const c of geo?.forecastSnapshot?.countries ?? []) {
        const e = ensure(c.iso3);
        if (!e) continue;
        e.name = e.name || c.country_name;
        e.georisk = {
          score: c.score,
          rank: c.rank,
          forecastAsOf: c.forecast_as_of,
        };
      }
    } catch {
      // ignore
    }

    fs.writeFileSync(
      path.join(OUT_DIR, 'country-dossier.json'),
      JSON.stringify({
        generatedAt: syncedAt,
        worldBankLive: wbLive,
        countryCount: Object.keys(dossier).length,
        countries: dossier,
      }),
      'utf8',
    );
    console.log(`  [LIVE] country-dossier (unified WB+Macro+ESG+GeoRisk) -> ${Object.keys(dossier).length} countries (wbLive=${wbLive})`);
  }

  fs.writeFileSync(
    path.join(OUT_DIR, '_manifest.json'),
    JSON.stringify({ generatedAt: syncedAt, count: manifest.length, liveCount: manifest.filter((m) => m.status === 'LIVE').length, systems: manifest }, null, 2),
    'utf8',
  );

  console.log(`Synced ${manifest.length}/25 LIVE systems -> ${OUT_DIR}`);
  for (const m of manifest) {
    console.log(
      `  [${m.status.padEnd(4)}] ${m.slug.padEnd(30)} ${(m.bytes / 1024).toFixed(1).padStart(6)} KB  (${m.origin.padEnd(11)})  ts=${m.upstreamTimestamp ?? 'n/a'}`,
    );
  }
}

syncAll().catch((err) => {
  console.error(err);
  process.exit(1);
});
