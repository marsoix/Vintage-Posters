#!/usr/bin/env node
/**
 * Fetch openly reusable poster / advertisement images from the Europeana Search API.
 *
 * Usage:
 *   1. Copy .env.example to .env and add your EUROPEANA_API_KEY.
 *   2. npm run fetch:data
 *
 * Output: src/data/items.json (normalised, lightweight records).
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUTPUT_FILE = path.join(ROOT, 'src', 'data', 'items.json');
const TAXONOMY_FILE = path.join(ROOT, 'src', 'data', 'taxonomy.json');
const API_URL = 'https://api.europeana.eu/record/v2/search.json';

const QUERY =
  process.env.EUROPEANA_QUERY ||
  '(poster OR affiche OR plakat OR cartel OR manifesto OR advertisement) AND proxy_dc_type:(poster OR affiche OR plakat OR cartel OR manifesto)';
const DEFAULT_TARGET = 700;
const DEFAULT_ROWS = 100;
const PAGE_DELAY_MS = 450;

function loadDotEnv(file) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const equals = trimmed.indexOf('=');
    if (equals === -1) continue;
    const key = trimmed.slice(0, equals).trim();
    let value = trimmed.slice(equals + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function flatten(value) {
  if (value == null) return [];
  if (typeof value === 'string' || typeof value === 'number') return [String(value)];
  if (Array.isArray(value)) return value.flatMap(flatten);
  if (typeof value === 'object') {
    if ('def' in value) return flatten(value.def);
    return Object.values(value).flatMap(flatten);
  }
  return [];
}

function decodeEntities(value) {
  return value
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)));
}

function cleanStrings(value) {
  return flatten(value)
    .map((entry) =>
      decodeEntities(entry)
        .replace(/<[^>]*>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .map((entry) => entry.replace(/^\[\s*/, '').replace(/\s*\]$/, ''))
    .filter((entry) => entry.length > 0);
}

function firstText(value, maxLength = 160) {
  const entries = cleanStrings(value).sort((a, b) => b.length - a.length);
  const text = entries[0] ?? '';
  if (text.length <= maxLength) return text;
  const cut = text.slice(0, maxLength);
  const lastSpace = cut.lastIndexOf(' ');
  return `${cut.slice(0, lastSpace > maxLength * 0.6 ? lastSpace : maxLength).trimEnd()}…`;
}

function firstUrl(value) {
  return flatten(value).find((entry) => /^https?:\/\//i.test(entry)) ?? '';
}

function slugify(value) {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function extractYear(record) {
  const candidates = [
    ...flatten(record.year),
    ...flatten(record.edmTimespanLabel),
    ...flatten(record.dcDate),
    ...flatten(record.dctermsIssued),
  ];
  for (const candidate of candidates) {
    const matches = candidate.match(/\b(1[5-9]\d{2}|20[0-2]\d)\b/g);
    if (matches?.length) return Number(matches[0]);
  }
  return null;
}

function decadeFor(year) {
  if (!year) return 'Undated';
  if (year >= 1900) return `${Math.floor(year / 10) * 10}s`;
  if (year >= 1800) return '19th Century';
  if (year >= 1700) return '18th Century';
  return 'Early Prints';
}

const COUNTRY_ALIASES = {
  england: 'United Kingdom',
  scotland: 'United Kingdom',
  wales: 'United Kingdom',
  'northern ireland': 'United Kingdom',
  uk: 'United Kingdom',
  'united kingdom of great britain and northern ireland': 'United Kingdom',
  deutschland: 'Germany',
  italia: 'Italy',
  españa: 'Spain',
  espana: 'Spain',
  france: 'France',
  belgique: 'Belgium',
  belgië: 'Belgium',
  nederland: 'Netherlands',
  'the netherlands': 'Netherlands',
  österreich: 'Austria',
  osterreich: 'Austria',
  suisse: 'Switzerland',
  schweiz: 'Switzerland',
  polska: 'Poland',
  magyarország: 'Hungary',
  czechia: 'Czech Republic',
  'russian federation': 'Russia',
  'soviet union': 'Russia',
};

function normalizeCountry(record) {
  let country = cleanStrings(record.country)[0] ?? cleanStrings(record.edmCountry)[0] ?? 'Unknown';
  if (/^[A-Z]{2}$/.test(country)) {
    try {
      country = new Intl.DisplayNames(['en'], { type: 'region' }).of(country) ?? country;
    } catch {
      /* keep the code */
    }
  }
  const alias = COUNTRY_ALIASES[country.toLowerCase()];
  return (alias ?? country).replace(/\s+/g, ' ').trim();
}

function rightsLabel(url) {
  if (!url) return 'See source';
  const value = url.toLowerCase();
  if (value.includes('publicdomain/zero')) return 'CC0';
  if (value.includes('publicdomain/mark')) return 'Public Domain';
  const cc = value.match(/licenses\/(by(?:-sa|-nc|-nd)?)\/(\d\.\d)/);
  if (cc) return `CC ${cc[1].toUpperCase()} ${cc[2]}`;
  if (value.includes('rightsstatements.org')) return 'Rights Statement';
  return 'Open License';
}

function normalizeRights(record, sourceUrl) {
  const url = firstUrl(record.rights) || sourceUrl;
  return { url, label: rightsLabel(firstUrl(record.rights)) };
}

function loadTagRules() {
  try {
    const taxonomy = JSON.parse(readFileSync(TAXONOMY_FILE, 'utf8'));
    return taxonomy.tags.map((tag) => ({
      name: tag.name,
      keywords: (tag.keywords ?? []).map((keyword) => keyword.toLowerCase()),
    }));
  } catch {
    return [];
  }
}

const TAG_RULES = loadTagRules();

function fold(value) {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function inferTags(title, description) {
  const haystack = fold(`${title} ${description}`);
  const scored = TAG_RULES.map((tag, index) => ({
    name: tag.name,
    index,
    score: tag.keywords.reduce((total, keyword) => total + (haystack.includes(fold(keyword)) ? 1 : 0), 0),
  }))
    .filter((tag) => tag.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, 4)
    .map((tag) => tag.name);

  if (scored.length > 0) return scored;
  const fallback = TAG_RULES.find((tag) => tag.name === 'Print & Graphic Design');
  return [fallback?.name ?? 'Advertising'];
}

function normalizeRecord(record) {
  const fullImage = firstUrl(record.edmIsShownBy) || firstUrl(record.edmPreview);
  if (!fullImage) return null;

  const title = firstText(record.title, 140);
  if (!title) return null;

  const description = firstText(record.dcDescription ?? record.description, 280);
  const year = extractYear(record);
  const sourceUrl =
    firstUrl(record.guid) || `https://www.europeana.eu/en/item${record.id ?? ''}`;
  const europeanaId = String(record.id ?? sourceUrl);
  const slug = slugify(title).slice(0, 56) || 'poster';
  const hash = createHash('sha1').update(europeanaId).digest('hex').slice(0, 6);

  return {
    id: `${slug}-${hash}`,
    title,
    description,
    year,
    decade: decadeFor(year),
    country: normalizeCountry(record),
    provider: firstText(record.dataProvider, 100) || firstText(record.provider, 100) || 'Unknown institution',
    thumbnail: firstUrl(record.edmPreview) || fullImage,
    fullImage,
    sourceUrl,
    rights: normalizeRights(record, sourceUrl),
    tags: inferTags(title, description),
  };
}

async function fetchPage(apiKey, cursor, rows) {
  const params = new URLSearchParams({
    wskey: apiKey,
    query: QUERY,
    qf: 'TYPE:IMAGE',
    reusability: 'open',
    media: 'true',
    rows: String(rows),
    cursor,
  });
  const url = `${API_URL}?${params.toString()}`;

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: { 'User-Agent': 'VintagePostersArchive/1.0 (static archive data build)' },
      });
      if (response.status === 429 || response.status >= 500) {
        const error = new Error(`Europeana API returned ${response.status}`);
        error.retryable = true;
        throw error;
      }
      if (!response.ok) {
        const detail = (await response.text()).replaceAll(apiKey, '***');
        const error = new Error(`Europeana API returned ${response.status}: ${detail.slice(0, 200)}`);
        error.retryable = false;
        throw error;
      }
      const data = await response.json();
      if (data.success === false) {
        const error = new Error(String(data.error ?? 'Europeana API reported an error').replaceAll(apiKey, '***'));
        error.retryable = false;
        throw error;
      }
      return data;
    } catch (error) {
      if (attempt === 3 || error.retryable === false) throw error;
      const wait = attempt * 2000;
      console.warn(`  ${error.message}. Retrying in ${wait / 1000}s…`);
      await sleep(wait);
    }
  }
  throw new Error('Unreachable');
}

async function main() {
  loadDotEnv(path.join(ROOT, '.env'));

  const apiKey = process.env.EUROPEANA_API_KEY?.trim();
  if (!apiKey || apiKey === 'your-europeana-api-key') {
    console.error('\nMissing EUROPEANA_API_KEY.');
    console.error('Copy .env.example to .env and add your key from https://apis.europeana.eu/\n');
    process.exit(1);
  }

  const target = Number(process.env.EUROPEANA_TARGET_ITEMS) || DEFAULT_TARGET;
  const rows = Math.min(Number(process.env.EUROPEANA_ROWS) || DEFAULT_ROWS, 100);
  // Cursor pagination has no 1,000-record ceiling, so allow enough pages for
  // large archives (3,000–5,000+) while keeping a safety cap.
  const maxPages = Number(process.env.EUROPEANA_MAX_PAGES) || Math.max(20, Math.ceil(target / rows) * 6);

  console.log(`\nQuerying Europeana for ${target} reusable poster images…\n`);

  let cursor = '*';
  let page = 0;
  const collected = [];
  const seen = new Set();
  const seenImages = new Set();

  while (cursor && collected.length < target && page < maxPages) {
    page += 1;
    const data = await fetchPage(apiKey, cursor, rows);

    for (const record of data.items ?? []) {
      const item = normalizeRecord(record);
      const imageKey = item?.fullImage.trim();
      if (!item || seen.has(item.id) || seenImages.has(imageKey)) continue;
      seen.add(item.id);
      seenImages.add(imageKey);
      collected.push(item);
    }

    cursor = data.nextCursor;
    console.log(
      `  page ${page} · ${collected.length} valid${cursor ? '' : ' · no more results'}`,
    );
    if (cursor) await sleep(PAGE_DELAY_MS);
  }

  if (collected.length === 0) {
    throw new Error('No valid records were collected. Check your API key and query.');
  }

  const items = collected.slice(0, target).sort(
    (a, b) => (a.year ?? 9999) - (b.year ?? 9999) || a.title.localeCompare(b.title),
  );

  await mkdir(path.dirname(OUTPUT_FILE), { recursive: true });
  const serialized = JSON.stringify(items);
  await writeFile(OUTPUT_FILE, serialized, 'utf8');

  const byLicense = items.reduce((counts, item) => {
    counts[item.rights.label] = (counts[item.rights.label] ?? 0) + 1;
    return counts;
  }, {});
  const countries = new Set(items.map((item) => item.country)).size;
  const eras = new Set(items.map((item) => item.decade)).size;

  console.log(`\nSaved ${items.length} records to ${path.relative(ROOT, OUTPUT_FILE)}`);
  console.log(`  ${countries} countries · ${eras} eras · ${(serialized.length / 1024).toFixed(0)} KB`);
  console.log(`  licenses: ${Object.entries(byLicense).map(([label, count]) => `${label} (${count})`).join(', ')}`);
  if (items.length < target) {
    console.log('  Note: the API returned fewer valid records than the target. Run again later for more.');
  }
  console.log('');
}

main().catch((error) => {
  console.error(`\nFetch failed: ${error.message}\n`);
  process.exitCode = 1;
});
