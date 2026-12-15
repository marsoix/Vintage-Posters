#!/usr/bin/env node
/**
 * Export Europeana vintage posters as CSV files ready for Pinterest bulk upload.
 *
 * Usage:
 *   npm run export:pinterest
 *   node scripts/export-pinterest-csv.js --limit=700 --board="Vintage Posters"
 *   node scripts/export-pinterest-csv.js --publish-start=2026-01-05T09:00:00Z --interval-hours=6
 *   node scripts/export-pinterest-csv.js --help
 *
 * Uses the same Europeana Search API request as scripts/fetch-europeana.mjs
 * (query, TYPE:IMAGE, reusability=open, media=true, cursor pagination) and reads
 * EUROPEANA_API_KEY from .env. No extra npm dependencies are required (Node 20+).
 *
 * Output: <project>/pinterest-exports/
 *   pinterest-batch-1.csv, pinterest-batch-2.csv, …   up to 200 rows each
 *   pinterest-test-5.csv                              the first 5 rows
 *
 * Previous pinterest-batch-*.csv / pinterest-test-5.csv files in that folder
 * are replaced on every successful run so stale batches cannot be re-imported.
 */
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, readdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const API_URL = 'https://api.europeana.eu/record/v2/search.json';
const ITEMS_FILE = path.join(ROOT, 'src', 'data', 'items.json');
const TAXONOMY_FILE = path.join(ROOT, 'src', 'data', 'taxonomy.json');
const DEFAULT_SITE_URL = 'https://vintageposters.online';
const DEFAULT_OUT_DIR = 'pinterest-exports';

// Same search as scripts/fetch-europeana.mjs so the export matches the archive.
const DEFAULT_QUERY =
  '(poster OR affiche OR plakat OR cartel OR manifesto OR advertisement) AND proxy_dc_type:(poster OR affiche OR plakat OR cartel OR manifesto)';

const CSV_HEADERS = ['Title', 'Media URL', 'Pinterest board', 'Description', 'Link', 'Publish date'];
const MAX_BATCH_SIZE = 200;
const DEFAULT_BATCH_SIZE = 200;
const TEST_ROWS = 5;
const DEFAULT_LIMIT = MAX_BATCH_SIZE;
const DEFAULT_ROWS = 100;
const DEFAULT_BOARD = 'Vintage Posters';
const PAGE_DELAY_MS = 450;
const API_TIMEOUT_MS = 30_000;
const PROBE_TIMEOUT_MS = 15_000;
const PROBE_CONCURRENCY = 6;
const MAX_TITLE = 100;
const MAX_TITLE_BYTES = 100;
const MAX_DESCRIPTION = 500;
const MAX_DESCRIPTION_BYTES = 500;
const USER_AGENT = 'VintagePostersArchive/1.0 (Pinterest CSV export; +https://vintageposters.online)';

const HELP = `
Export Europeana vintage posters to Pinterest bulk-upload CSV files.

Usage:
  npm run export:pinterest [-- options]
  node scripts/export-pinterest-csv.js [options]

Options:
  --limit=N|all           Maximum rows to export. Default ${DEFAULT_LIMIT} (one full batch).
                          Use "all" (or 0) to export every valid result, or e.g. 700 for more batches.
  --batch-size=N          Rows per pinterest-batch-N.csv file (1-${MAX_BATCH_SIZE}). Default ${DEFAULT_BATCH_SIZE}.
                          Use a smaller value (e.g. 50) if Pinterest rejects a 200-row upload.
  --board="NAME"          Pinterest board name written to every row. Default "${DEFAULT_BOARD}".
  --out=DIR               Output folder (relative to the project root or absolute).
                          Default "${DEFAULT_OUT_DIR}".
  --query="TEXT"          Europeana query override. Defaults to the archive query.
  --rows=N                Europeana page size (1-100). Default ${DEFAULT_ROWS}.
  --max-pages=N           Safety cap on API pages fetched.
  --publish-start=ISO     First Publish date, e.g. 2026-01-05T09:00:00Z, or "now".
                          Omit to leave Publish date empty (Pinterest publishes immediately).
  --interval-hours=N      Stagger Publish date by N hours per row, starting at --publish-start.
                          If only the interval is given, the schedule starts at the next full UTC hour.
  --link-mode=MODE        auto (default): archive poster page, else edmIsShownAt, else homepage.
                          archive: archive poster page, else homepage.
                          edm:     edmIsShownAt, else homepage.
                          home:    project homepage for every row.
  --site-url=URL          Public site base URL. Default ${DEFAULT_SITE_URL} (or SITE_URL).
  --local-media=DIR       Mirror each row's image into DIR inside public/ (e.g. public/pins)
                          and use <site-url>/<DIR without public>/<id>.<ext> as Media URL.
                          Produces direct .jpg/.png/.webp links served from your own site.
  --ascii                 Transliterate Title/Description to plain ASCII (maximum compatibility).
  --verbose               Print why individual records were discarded.
  -h, --help              Show this help.

Text fields are always made CSV-friendly: straight/curly double quotes become single
quotes, "…" becomes "...", dashes become "-", and line breaks are removed. Titles are
limited to 100 characters and 100 UTF-8 bytes; descriptions to 500 of each.
Duplicate titles are disambiguated with a short (year) / (variant N) suffix, and each
description includes the final title so every row is unique for Pinterest.

Environment (read from .env, real environment variables win):
  EUROPEANA_API_KEY       Required Europeana Search API key.
  EUROPEANA_QUERY         Default query override.
  EUROPEANA_ROWS          Default page size.
  PINTEREST_BOARD         Default board name.
  PINTEREST_BATCH_SIZE    Default rows per batch file.
  PINTEREST_PUBLISH_START Default publish start.
  PINTEREST_INTERVAL_HOURS Default stagger interval in hours.
  PINTEREST_LINK_MODE     Default link mode.
  SITE_URL                Public site base URL.

CSV columns: ${CSV_HEADERS.join(',')}
Output: pinterest-batch-1.csv … (max ${DEFAULT_BATCH_SIZE} rows each by default) + pinterest-test-5.csv (first ${TEST_ROWS} rows).
`;

// ---------------------------------------------------------------------------
// Generic helpers
// ---------------------------------------------------------------------------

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

/** Europeana fields can be strings, arrays, or { def: "…" } language maps. */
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

function fold(value) {
  return String(value)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function safeDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function safeFromCodePoint(code) {
  if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return '';
  try {
    return String.fromCodePoint(code);
  } catch {
    return '';
  }
}

const NAMED_ENTITIES = {
  nbsp: ' ', quot: '"', apos: "'", lt: '<', gt: '>',
  ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', hellip: '…',
  laquo: '«', raquo: '»', middot: '·', bull: '•', copy: '©', reg: '®', deg: '°',
  eacute: 'é', egrave: 'è', ecirc: 'ê', euml: 'ë', agrave: 'à', acirc: 'â', auml: 'ä',
  ccedil: 'ç', ocirc: 'ô', ouml: 'ö', ugrave: 'ù', ucirc: 'û', uuml: 'ü', icirc: 'î',
  iuml: 'ï', ntilde: 'ñ', szlig: 'ß', oelig: 'œ', aelig: 'æ', oslash: 'ø', aring: 'å',
  aacute: 'á', iacute: 'í', oacute: 'ó', uacute: 'ú',
  Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', Eacute: 'É', Agrave: 'À', Egrave: 'È', Ccedil: 'Ç',
  OElig: 'Œ', AElig: 'Æ', Oslash: 'Ø', Aring: 'Å',
};

/** Decode numeric and common named HTML entities. "&amp;" is decoded last. */
function decodeEntities(value) {
  return String(value)
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => safeFromCodePoint(parseInt(code, 16)))
    .replace(/&#(\d+);/g, (_, code) => safeFromCodePoint(Number(code)))
    .replace(/&([a-zA-Z][a-zA-Z0-9]+);/g, (match, name) => (name === 'amp' ? match : NAMED_ENTITIES[name] ?? match))
    .replace(/&amp;/gi, '&');
}

/** Remove HTML, line breaks and redundant whitespace; returns one clean line. */
function cleanText(value) {
  const stripped = decodeEntities(decodeEntities(String(value)).replace(/<[^>]*>/g, ' '));
  return stripped
    .replace(/<[^>]*>/g, ' ')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, '')
    .replace(/[\s\u00A0]+/g, ' ')
    .replace(/^\[\s*/, '')
    .replace(/\s*\]$/, '')
    .trim();
}

function cleanStrings(value) {
  return flatten(value).map(cleanText).filter((entry) => entry.length > 0);
}

function uniqueByFold(values) {
  const seen = new Set();
  const result = [];
  for (const value of values) {
    const key = fold(value);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(value);
  }
  return result;
}

// ---------------------------------------------------------------------------
// Pinterest-friendly text hygiene
// ---------------------------------------------------------------------------

/**
 * Characters that some CSV importers mishandle or that force awkward quoting:
 * curly quotes, dashes, ellipsis and exotic spaces. They are folded to plain ASCII.
 */
const PINTEREST_REPLACEMENTS = new Map([
  ['\u2026', '...'], ['\u2013', '-'], ['\u2014', '-'], ['\u2212', '-'], ['\u2010', '-'], ['\u2011', '-'], ['\u2012', '-'],
  ['\u2018', "'"], ['\u2019', "'"], ['\u201A', "'"], ['\u201B', "'"], ['\u2032', "'"],
  ['\u201C', "'"], ['\u201D', "'"], ['\u201E', "'"], ['\u201F', "'"], ['\u2033', "'"],
  ['\u00AB', "'"], ['\u00BB', "'"],
  ['\u00A0', ' '], ['\u2007', ' '], ['\u2009', ' '], ['\u202F', ' '],
]);

const ASCII_FALLBACKS = new Map([
  ['\u00DF', 'ss'], ['\u00F8', 'o'], ['\u00D8', 'O'], ['\u00E6', 'ae'], ['\u00C6', 'AE'],
  ['\u0153', 'oe'], ['\u0152', 'OE'], ['\u0142', 'l'], ['\u0141', 'L'], ['\u0111', 'd'], ['\u0110', 'D'],
  ['\u00F0', 'd'], ['\u00D0', 'D'], ['\u00FE', 'th'], ['\u00DE', 'Th'], ['\u0131', 'i'], ['\u014B', 'n'],
]);

/**
 * Keep Title/Description boring for Pinterest's CSV importer:
 *  - no embedded double quotes (so no "" escaping is ever emitted),
 *  - curly quotes / dashes / ellipsis become ASCII,
 *  - no line breaks or control characters.
 * Accented letters (é, ü, õ, š…) are preserved unless `ascii` is requested.
 */
function sanitizePinterestText(value, ascii = false) {
  let output = '';
  for (const ch of String(value)) {
    const code = ch.codePointAt(0);
    if (code < 0x20 || code === 0x7f || (code >= 0x80 && code <= 0x9f) || ch === '\u2028' || ch === '\u2029') {
      output += ' ';
      continue;
    }
    if (ch === '"') {
      output += "'";
      continue;
    }
    let mapped = PINTEREST_REPLACEMENTS.get(ch) ?? ch;
    if (ascii) {
      mapped = [...mapped].map((c) => {
        if (c.codePointAt(0) < 0x80) return c;
        if (ASCII_FALLBACKS.has(c)) return ASCII_FALLBACKS.get(c);
        const folded = c.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
        return [...folded].every((f) => f.codePointAt(0) < 0x80) ? folded : "'";
      }).join('');
    }
    output += mapped;
  }
  return output.replace(/\s+/g, ' ').trim();
}

/**
 * Truncate to at most `maxChars` characters AND `maxBytes` UTF-8 bytes.
 * Some Pinterest validation paths seem to count bytes rather than characters.
 */
function truncateForCsv(text, maxChars, maxBytes) {
  const fits = (value) => value.length <= maxChars && Buffer.byteLength(value, 'utf8') <= maxBytes;
  if (fits(text)) return text;

  const suffix = '...';
  let cut = text.slice(0, Math.max(0, maxChars - suffix.length));
  while (cut.length > 0 && !fits(`${cut}${suffix}`)) cut = cut.slice(0, -1);
  if (!cut) return suffix;

  const lastSpace = cut.lastIndexOf(' ');
  const base = lastSpace >= Math.floor(cut.length * 0.6) ? cut.slice(0, lastSpace) : cut;
  const trimmed = base.replace(/[\s.,;:!?\-]+$/u, '');
  const result = `${trimmed || base}${suffix}`;
  return fits(result) ? result : suffix;
}

function uniqueUrls(value) {
  const urls = [];
  for (const entry of flatten(value)) {
    const url = entry.trim();
    if (!/^https?:\/\//i.test(url)) continue;
    try {
      new URL(url);
    } catch {
      continue;
    }
    if (!urls.includes(url)) urls.push(url);
  }
  return urls;
}

// ---------------------------------------------------------------------------
// Europeana record -> Pinterest row fields
// ---------------------------------------------------------------------------

function pickTitle(record, options) {
  // Prefer the English title when Europeana provides one; otherwise the first listed title.
  const tidy = (value) => sanitizePinterestText(value, options.ascii);
  const english = cleanStrings(record.dcTitleLangAware?.en).map(tidy).filter(Boolean).sort((a, b) => b.length - a.length);
  const listed = cleanStrings(record.title).map(tidy).filter(Boolean);
  const fallback = [...listed].sort((a, b) => b.length - a.length);
  const title = english[0] || listed[0] || fallback[0] || '';
  return truncateForCsv(title, MAX_TITLE, MAX_TITLE_BYTES);
}

/** Same year extraction as scripts/fetch-europeana.mjs. */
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

const UNKNOWN_CREATORS = new Set([
  'inconnu', 'inconnue', 'unknown', 'unbekannt', 'unbekannter', 'onbekend', 'onbekende', 'anoniem',
  'anonyme', 'anonymous', 'desconocido', 'sconosciuto', 'desconegut', 'neznamy', 'nespecifie',
  'unspecified', 'none', 'n a', 's n', 'nn',
]);

function isUnknownCreator(value) {
  const base = fold(value)
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z\s.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return !base || UNKNOWN_CREATORS.has(base);
}

function pickCreators(record, options) {
  const creators = uniqueByFold(
    cleanStrings(record.dcCreator)
      .filter((name) => !/^https?:\/\//i.test(name))
      .filter((name) => !isUnknownCreator(name)),
  ).slice(0, 2);
  return creators.map((name) => truncateForCsv(sanitizePinterestText(name, options.ascii), 80, 160));
}

function pickCollection(record, options) {
  const dataProviders = cleanStrings(record.dataProvider);
  const providers = cleanStrings(record.provider);
  const institution = dataProviders[0] || providers[0] || '';
  const aggregator =
    dataProviders[0] && providers[0] && fold(providers[0]) !== fold(dataProviders[0]) ? providers[0] : '';
  return {
    institution: truncateForCsv(sanitizePinterestText(institution, options.ascii), 80, 160),
    aggregator: truncateForCsv(sanitizePinterestText(aggregator, options.ascii), 60, 120),
  };
}

const TAG_HASHTAGS = {
  Travel: 'travelposter',
  'Theater & Cinema': 'vintagecinema',
  Advertising: 'vintageadvertising',
  Exhibition: 'exhibitionposter',
  'Art Nouveau': 'artnouveau',
  'War & Propaganda': 'propagandaposter',
  'Food & Drink': 'vintagefoodad',
  Fashion: 'vintagefashion',
  Aviation: 'aviationposter',
  Automobile: 'vintagecar',
  Maritime: 'maritimeposter',
  Music: 'vintageconcertposter',
  Sports: 'vintagesportsposter',
  'Architecture & Interiors': 'architectureposter',
  'Print & Graphic Design': 'graphicdesignposter',
};

const BASE_HASHTAGS = ['#vintageposter', '#retroart', '#posterdesign'];

function loadTagRules() {
  try {
    const taxonomy = JSON.parse(readFileSync(TAXONOMY_FILE, 'utf8'));
    return (taxonomy.tags ?? []).map((tag) => ({
      name: tag.name,
      keywords: (tag.keywords ?? []).map(fold),
    }));
  } catch {
    return [];
  }
}

/** Same category inference as scripts/fetch-europeana.mjs. */
function inferTags(title, sourceDescription, tagRules) {
  const haystack = fold(`${title} ${sourceDescription}`);
  const scored = tagRules
    .map((tag, index) => ({
      name: tag.name,
      index,
      score: tag.keywords.reduce((total, keyword) => total + (haystack.includes(keyword) ? 1 : 0), 0),
    }))
    .filter((tag) => tag.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, 4)
    .map((tag) => tag.name);

  if (scored.length > 0) return scored;
  return ['Print & Graphic Design'];
}

function collectDescriptionMeta(record, year, tags, options) {
  const creators = pickCreators(record, options);
  const { institution, aggregator } = pickCollection(record, options);

  const hashtags = [...BASE_HASHTAGS];
  for (const tag of tags) {
    const slug = TAG_HASHTAGS[tag] ?? fold(tag).replace(/[^a-z0-9]+/g, '');
    if (slug) hashtags.push(`#${slug}`);
  }

  return {
    creators,
    institution,
    aggregator,
    year,
    hashtags: [...new Set(hashtags)],
  };
}

function buildDescription(title, meta, options) {
  const { creators, institution, aggregator, year, hashtags } = meta;

  let text = `Vintage poster '${title}'`;
  if (creators.length > 0) text += ` by ${creators.join(', ')}`;
  if (year) text += `, ${year}`;
  text += '.';

  const collectionParts = [];
  if (institution) collectionParts.push(institution);
  if (aggregator) collectionParts.push(`aggregated by ${aggregator}`);
  text += ` Collection: ${collectionParts.length > 0 ? collectionParts.join('; ') : 'Europeana'} (Europeana).`;
  text += ` ${hashtags.join(' ')}`;

  return truncateForCsv(
    sanitizePinterestText(text, options.ascii),
    MAX_DESCRIPTION,
    MAX_DESCRIPTION_BYTES,
  );
}

/** Append a suffix without exceeding Pinterest's char/byte limits. */
function appendTitleSuffix(base, suffix, maxChars, maxBytes) {
  const fits = (value) => value.length <= maxChars && Buffer.byteLength(value, 'utf8') <= maxBytes;
  let cut = base.slice(0, Math.max(0, maxChars - suffix.length));
  while (cut.length > 0 && !fits(`${cut}${suffix}`)) cut = cut.slice(0, -1);
  if (!cut) return truncateForCsv(suffix.trim(), maxChars, maxBytes);
  const trimmed = cut.replace(/[\s.,;:!?\-]+$/u, '');
  const result = `${trimmed || cut}${suffix}`;
  return fits(result) ? result : truncateForCsv(result, maxChars, maxBytes);
}

/** Make every Title unique (case/diacritic-insensitive) so Pinterest never sees repeats. */
function ensureUniqueTitles(entries) {
  const used = new Set();
  const key = (value) => fold(value).replace(/\s+/g, ' ').trim();

  for (const entry of entries) {
    const base = entry.row.Title;
    const baseKey = key(base);
    if (!used.has(baseKey)) {
      used.add(baseKey);
      continue;
    }

    const candidates = [];
    if (entry.year && !new RegExp(`\\b${entry.year}\\b`).test(base)) {
      candidates.push(` (${entry.year})`);
    }
    for (let n = 2; n <= 50; n += 1) {
      candidates.push(entry.year ? ` (${entry.year}, variant ${n})` : ` (variant ${n})`);
    }

    let unique = base;
    for (const suffix of candidates) {
      const candidate = appendTitleSuffix(base, suffix, MAX_TITLE, MAX_TITLE_BYTES);
      if (!used.has(key(candidate))) {
        unique = candidate;
        break;
      }
    }
    entry.row.Title = unique;
    used.add(key(unique));
  }
}

// ---------------------------------------------------------------------------
// Image URL validation (edmIsShownBy first, edmPreview as fallback)
// ---------------------------------------------------------------------------

const DIRECT_IMAGE_EXTENSION = /\.(jpe?g|png|webp)$/i;

/** True when the URL path itself ends in .jpg, .jpeg, .png or .webp. */
function isDirectImageUrl(url) {
  try {
    const pathname = new URL(url).pathname;
    return DIRECT_IMAGE_EXTENSION.test(safeDecode(pathname));
  } catch {
    return false;
  }
}

/**
 * GET the URL (following redirects) and inspect the final status + Content-Type.
 * The body is cancelled right after the headers arrive so full images are never
 * downloaded. Only HTTP 200 with an image/* Content-Type counts as valid.
 */
async function checkImage(url) {
  let last = { ok: false, status: 0, contentType: '', reason: 'request failed' };

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const response = await fetch(url, {
        method: 'GET',
        redirect: 'follow',
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
        },
        signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
      });
      const contentType = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      try {
        await response.body?.cancel();
      } catch {
        /* body already closed */
      }

      const ok = response.status === 200 && contentType.startsWith('image/');
      const result = {
        ok,
        status: response.status,
        contentType: contentType || '(no content-type)',
        reason: `HTTP ${response.status} ${contentType || '(no content-type)'}`,
      };
      if (ok) return result;

      // Permanent client errors (403/404, HTML, PDF…) are not worth retrying.
      if (response.status !== 429 && response.status < 500) return result;
      last = result;
    } catch (error) {
      const reason =
        error?.name === 'TimeoutError' || error?.name === 'AbortError'
          ? 'timeout'
          : error?.cause?.code || error?.message || 'network error';
      last = { ok: false, status: 0, contentType: '', reason };
    }
    if (attempt < 2) await sleep(500 * attempt);
  }

  return last;
}

/**
 * edmIsShownBy is used only when it is a direct .jpg/.jpeg/.png/.webp URL that
 * answers HTTP 200 with image/*. Otherwise fall back to edmPreview (validated
 * the same way, but it is allowed to be an extension-less thumbnail endpoint).
 */
async function resolveMedia(record) {
  const failures = [];

  for (const url of uniqueUrls(record.edmIsShownBy)) {
    if (!isDirectImageUrl(url)) {
      failures.push(`edmIsShownBy is not a direct .jpg/.jpeg/.png/.webp URL: ${url}`);
      continue;
    }
    const probe = await checkImage(url);
    if (probe.ok) return { url, source: 'edmIsShownBy', failures };
    failures.push(`edmIsShownBy ${probe.reason}: ${url}`);
  }

  for (const url of uniqueUrls(record.edmPreview)) {
    const probe = await checkImage(url);
    if (probe.ok) return { url, source: 'edmPreview', failures };
    failures.push(`edmPreview ${probe.reason}: ${url}`);
  }

  return { url: '', source: '', failures };
}

async function mapPool(items, concurrency, worker) {
  const results = new Array(items.length);
  let nextIndex = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (true) {
      const index = nextIndex;
      nextIndex += 1;
      if (index >= items.length) return;
      results[index] = await worker(items[index], index);
    }
  });
  await Promise.all(workers);
  return results;
}

// ---------------------------------------------------------------------------
// Archive index: map Europeana records to the site's /poster/<id>/ pages
// ---------------------------------------------------------------------------

function europeanaKeyFromId(value) {
  return safeDecode(String(value ?? '').trim()).replace(/^\/+|\/+$/g, '');
}

function europeanaKeyFromUrl(value) {
  if (!value) return '';
  try {
    const url = new URL(String(value));
    const match = url.pathname.match(/\/item\/(.+)$/);
    if (!match) return '';
    return safeDecode(match[1]).replace(/^\/+|\/+$/g, '');
  } catch {
    return '';
  }
}

function loadArchiveIndex() {
  const index = { byKey: new Map(), byMedia: new Map(), count: 0 };
  let items;
  try {
    items = JSON.parse(readFileSync(ITEMS_FILE, 'utf8'));
  } catch {
    return index;
  }
  if (!Array.isArray(items)) return index;

  for (const item of items) {
    if (!item || typeof item.id !== 'string' || !item.id) continue;
    index.count += 1;
    const key = europeanaKeyFromUrl(item.sourceUrl);
    if (key && !index.byKey.has(key)) index.byKey.set(key, item);
    for (const media of [item.fullImage, item.thumbnail]) {
      const url = typeof media === 'string' ? media.trim() : '';
      if (url && !index.byMedia.has(url)) index.byMedia.set(url, item);
    }
  }
  return index;
}

function findArchivedItem(index, record) {
  for (const key of [europeanaKeyFromId(record.id), europeanaKeyFromUrl(record.guid)]) {
    if (!key) continue;
    const item = index.byKey.get(key);
    if (item) return item;
  }
  for (const url of [...uniqueUrls(record.edmIsShownBy), ...uniqueUrls(record.edmPreview)]) {
    const item = index.byMedia.get(url);
    if (item) return item;
  }
  return null;
}

function resolveLink(record, archived, linkMode, siteUrl) {
  const homepage = `${siteUrl}/`;
  const posterPage = archived ? `${siteUrl}/poster/${encodeURIComponent(archived.id)}/` : '';
  const edmIsShownAt = uniqueUrls(record.edmIsShownAt)[0] || '';

  if (linkMode === 'home') return { url: homepage, kind: 'homepage' };
  if (linkMode === 'archive') {
    return posterPage ? { url: posterPage, kind: 'poster-page' } : { url: homepage, kind: 'homepage' };
  }
  if (linkMode === 'edm') {
    return edmIsShownAt ? { url: edmIsShownAt, kind: 'edmIsShownAt' } : { url: homepage, kind: 'homepage' };
  }
  // auto: archived poster page → edmIsShownAt → project homepage
  if (posterPage) return { url: posterPage, kind: 'poster-page' };
  if (edmIsShownAt) return { url: edmIsShownAt, kind: 'edmIsShownAt' };
  return { url: homepage, kind: 'homepage' };
}

// ---------------------------------------------------------------------------
// Europeana Search API (same request as scripts/fetch-europeana.mjs)
// ---------------------------------------------------------------------------

async function fetchPage(apiKey, query, cursor, rows) {
  const params = new URLSearchParams({
    wskey: apiKey,
    query,
    qf: 'TYPE:IMAGE',
    reusability: 'open',
    media: 'true',
    rows: String(rows),
    cursor,
  });
  const url = `${API_URL}?${params.toString()}`;
  const sanitize = (message) => String(message).replaceAll(apiKey, '***');

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
        signal: AbortSignal.timeout(API_TIMEOUT_MS),
      });
      if (response.status === 429 || response.status >= 500) {
        const error = new Error(`Europeana API returned ${response.status}`);
        error.retryable = true;
        throw error;
      }
      if (!response.ok) {
        const detail = sanitize(await response.text());
        const error = new Error(`Europeana API returned ${response.status}: ${detail.slice(0, 200)}`);
        error.retryable = false;
        throw error;
      }
      const data = await response.json();
      if (data.success === false) {
        const error = new Error(sanitize(data.error ?? 'Europeana API reported an error'));
        error.retryable = false;
        throw error;
      }
      return data;
    } catch (error) {
      const message = sanitize(error.message);
      if (attempt === 3 || error.retryable === false) throw new Error(message);
      const wait = attempt * 2000;
      console.warn(`  ${message}. Retrying in ${wait / 1000}s…`);
      await sleep(wait);
    }
  }
  throw new Error('Unreachable');
}

// ---------------------------------------------------------------------------
// CSV output
// ---------------------------------------------------------------------------

function csvEscape(value) {
  const text = value == null ? '' : String(value);
  return /[",\r\n]/.test(text) || /^\s|\s$/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function csvRow(row) {
  return CSV_HEADERS.map((header) => csvEscape(row[header])).join(',');
}

/** UTF-8 CSV without BOM, CRLF line endings, exact header row. */
function toCsv(rows) {
  return [CSV_HEADERS.join(','), ...rows.map(csvRow)].join('\r\n') + '\r\n';
}

const IMAGE_EXTENSIONS = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
};

function existingMirrorFile(dir, baseName) {
  for (const ext of ['jpg', 'png', 'webp', 'gif', 'svg']) {
    if (existsSync(path.join(dir, `${baseName}.${ext}`))) return ext;
  }
  return '';
}

async function mirrorEntryMedia(entry, dir) {
  const posterMatch = entry.row.Link.match(/\/poster\/([^/]+)\/?$/);
  let baseName = posterMatch ? safeDecode(posterMatch[1]) : '';
  baseName = baseName.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  if (!baseName) baseName = entry.europeanaId.replace(/[^a-zA-Z0-9._-]+/g, '_');

  const existing = existingMirrorFile(dir, baseName);
  if (existing) return { baseName, ext: existing };

  let lastError;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(entry.row['Media URL'], {
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
        },
        signal: AbortSignal.timeout(API_TIMEOUT_MS),
      });
      const contentType = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      if (response.status !== 200 || !contentType.startsWith('image/')) {
        throw new Error(`HTTP ${response.status} ${contentType || '(no content-type)'}`);
      }
      const buffer = Buffer.from(await response.arrayBuffer());
      if (buffer.length === 0) throw new Error('empty image response');
      const ext = IMAGE_EXTENSIONS[contentType] || 'jpg';
      await writeFile(path.join(dir, `${baseName}.${ext}`), buffer);
      return { baseName, ext };
    } catch (error) {
      lastError = error;
      if (attempt < 3) await sleep(500 * attempt);
    }
  }
  throw new Error(`Could not mirror media for "${entry.row.Title}": ${lastError?.message || lastError}`);
}

async function removeOldExports(dir) {
  if (!existsSync(dir)) return 0;
  let removed = 0;
  for (const name of await readdir(dir)) {
    if (/^pinterest-batch-\d+\.csv$/.test(name) || name === `pinterest-test-${TEST_ROWS}.csv`) {
      await unlink(path.join(dir, name));
      removed += 1;
    }
  }
  return removed;
}

function formatUtcTimestamp(ms) {
  // "YYYY-MM-DDTHH:MM:SS" in UTC (no milliseconds, no trailing Z).
  return new Date(ms).toISOString().slice(0, 19);
}

function resolvePublishSchedule(startRaw, intervalRaw, now = new Date()) {
  const intervalHours = intervalRaw === '' || intervalRaw == null ? 0 : Number(intervalRaw);
  if (!Number.isFinite(intervalHours) || intervalHours < 0) {
    throw new Error('--interval-hours must be a non-negative number.');
  }

  let start = null;
  if (startRaw) {
    start = String(startRaw).toLowerCase() === 'now' ? new Date(now.getTime()) : new Date(startRaw);
    if (Number.isNaN(start.getTime())) {
      throw new Error(`Invalid --publish-start date: ${startRaw} (expected ISO 8601, e.g. 2026-01-05T09:00:00Z).`);
    }
  } else if (intervalHours > 0) {
    // No explicit start: begin at the next full UTC hour.
    start = new Date(now.getTime());
    start.setUTCMinutes(0, 0, 0);
    start = new Date(start.getTime() + 3_600_000);
  }

  if (!start) return null;
  return { startMs: start.getTime(), intervalMs: intervalHours * 3_600_000, intervalHours, inPast: start.getTime() < now.getTime() };
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

function normalizeSiteUrl(value) {
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`Invalid site URL: ${value}`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Site URL must start with http:// or https://: ${value}`);
  }
  return value.replace(/\/+$/, '');
}

function parsePositiveInt(raw, flag, { min = 1, max = Number.MAX_SAFE_INTEGER } = {}) {
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${flag} must be an integer between ${min} and ${max}.`);
  }
  return value;
}

function parseArgs(argv, env) {
  const envRows = Number(env.EUROPEANA_ROWS);
  const envMaxPages = Number(env.EUROPEANA_MAX_PAGES);
  const envInterval = env.PINTEREST_INTERVAL_HOURS;
  const envBatchSize = Number(env.PINTEREST_BATCH_SIZE);

  const options = {
    help: false,
    verbose: false,
    ascii: false,
    limit: DEFAULT_LIMIT,
    batchSize:
      Number.isInteger(envBatchSize) && envBatchSize >= 1 && envBatchSize <= MAX_BATCH_SIZE
        ? envBatchSize
        : DEFAULT_BATCH_SIZE,
    board: (env.PINTEREST_BOARD || '').trim() || DEFAULT_BOARD,
    out: DEFAULT_OUT_DIR,
    query: (env.EUROPEANA_QUERY || '').trim() || DEFAULT_QUERY,
    rows: Number.isInteger(envRows) && envRows >= 1 ? Math.min(envRows, 100) : DEFAULT_ROWS,
    maxPages: Number.isInteger(envMaxPages) && envMaxPages >= 1 ? envMaxPages : 0,
    publishStart: (env.PINTEREST_PUBLISH_START || '').trim(),
    intervalHours: envInterval == null || String(envInterval).trim() === '' ? 0 : Number(envInterval),
    linkMode: (env.PINTEREST_LINK_MODE || '').trim().toLowerCase() || 'auto',
    siteUrl: normalizeSiteUrl((env.SITE_URL || '').trim() || DEFAULT_SITE_URL),
    localMedia: '',
  };

  const valueFlags = new Set([
    'limit', 'batch-size', 'board', 'out', 'query', 'rows', 'max-pages',
    'publish-start', 'interval-hours', 'link-mode', 'site-url', 'local-media',
  ]);
  const seen = new Set();

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') {
      options.help = true;
      continue;
    }
    if (arg === '--verbose' || arg === '-v') {
      options.verbose = true;
      continue;
    }
    if (arg === '--ascii') {
      options.ascii = true;
      continue;
    }
    if (!arg.startsWith('--')) throw new Error(`Unexpected argument: ${arg}`);

    const equals = arg.indexOf('=');
    const name = (equals === -1 ? arg.slice(2) : arg.slice(2, equals)).toLowerCase();
    if (!valueFlags.has(name)) throw new Error(`Unknown option: --${name}`);

    let value;
    if (equals !== -1) {
      value = arg.slice(equals + 1);
    } else {
      i += 1;
      if (i >= argv.length) throw new Error(`Missing value for --${name}`);
      value = argv[i];
    }
    seen.add(name);

    switch (name) {
      case 'limit': {
        const normalized = String(value).trim().toLowerCase();
        options.limit = normalized === 'all' || normalized === '0' ? 0 : parsePositiveInt(value, '--limit', { min: 1 });
        break;
      }
      case 'batch-size':
        options.batchSize = parsePositiveInt(value, '--batch-size', { min: 1, max: MAX_BATCH_SIZE });
        break;
      case 'board': {
        const board = String(value).trim();
        if (!board) throw new Error('--board cannot be empty.');
        options.board = board;
        break;
      }
      case 'out': {
        const out = String(value).trim();
        if (!out) throw new Error('--out cannot be empty.');
        options.out = out;
        break;
      }
      case 'query': {
        const query = String(value).trim();
        if (!query) throw new Error('--query cannot be empty.');
        options.query = query;
        break;
      }
      case 'rows':
        options.rows = parsePositiveInt(value, '--rows', { min: 1, max: 100 });
        break;
      case 'max-pages':
        options.maxPages = parsePositiveInt(value, '--max-pages', { min: 1 });
        break;
      case 'publish-start':
        options.publishStart = String(value).trim();
        break;
      case 'interval-hours':
        options.intervalHours = Number(value);
        break;
      case 'link-mode':
        options.linkMode = String(value).trim().toLowerCase();
        break;
      case 'site-url':
        options.siteUrl = normalizeSiteUrl(String(value).trim());
        break;
      case 'local-media': {
        const dir = String(value).trim();
        if (!dir) throw new Error('--local-media cannot be empty.');
        options.localMedia = dir;
        break;
      }
      default:
        break;
    }
  }

  if (!['auto', 'archive', 'edm', 'home'].includes(options.linkMode)) {
    throw new Error('--link-mode must be one of: auto, archive, edm, home.');
  }
  if (seen.has('interval-hours') && (!Number.isFinite(options.intervalHours) || options.intervalHours < 0)) {
    throw new Error('--interval-hours must be a non-negative number.');
  }

  return options;
}

function printHelp() {
  console.log(HELP.trim());
}

function displayPath(target) {
  const relative = path.relative(ROOT, target);
  return (relative && !relative.startsWith('..') ? relative : target).replace(/\\/g, '/');
}

function printRow(entry, index) {
  console.log(`\n  Row ${index + 1}  [media source: ${entry.mediaSource}]`);
  for (const header of CSV_HEADERS) {
    console.log(`    ${`${header}:`.padEnd(17)} ${entry.row[header] === '' ? '(empty)' : entry.row[header]}`);
  }
  console.log(`    CSV line:         ${csvRow(entry.row)}`);
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  loadDotEnv(path.join(ROOT, '.env'));

  let options;
  let publish;
  try {
    options = parseArgs(process.argv.slice(2), process.env);
    if (options.help) {
      printHelp();
      return;
    }
    publish = resolvePublishSchedule(options.publishStart, options.intervalHours);
  } catch (error) {
    console.error(`\n${error.message}\nRun with --help for usage.\n`);
    process.exitCode = 1;
    return;
  }

  const apiKey = process.env.EUROPEANA_API_KEY?.trim();
  if (!apiKey || apiKey === 'your-europeana-api-key') {
    console.error('\nMissing EUROPEANA_API_KEY.');
    console.error('Copy .env.example to .env and add your key from https://apis.europeana.eu/\n');
    process.exitCode = 1;
    return;
  }

  const tagRules = loadTagRules();
  const archive = loadArchiveIndex();
  const outDir = path.resolve(ROOT, options.out);
  const limit = options.limit;
  const maxPages = options.maxPages || (limit > 0 ? Math.max(20, Math.ceil(limit / options.rows) * 4) : 60);

  const rows = []; // { row, mediaSource, europeanaId, linkKind, archived }
  const exportedIds = new Set();
  const exportedMedia = new Set();
  const stats = {
    scanned: 0,
    pages: 0,
    discarded: 0,
    duplicateId: 0,
    duplicateMedia: 0,
    missingTitle: 0,
  };
  const linkCounts = { 'poster-page': 0, edmIsShownAt: 0, homepage: 0 };

  console.log('\nExporting Pinterest CSV from Europeana');
  console.log(`  query      : ${options.query}`);
  console.log(`  board      : ${options.board}`);
  console.log(`  row limit  : ${limit > 0 ? `${limit} valid rows` : 'all available results'}  ·  batch file size: ${options.batchSize}`);
  console.log(`  text mode  : ${options.ascii ? 'plain ASCII (transliterated)' : 'accents kept, quotes/punctuation normalised'}`);
  console.log(`  archive    : ${archive.count} local posters indexed (${displayPath(ITEMS_FILE)})`);
  console.log(`  site URL   : ${options.siteUrl}  (link mode: ${options.linkMode})`);
  if (publish) {
    console.log(
      `  schedule   : first pin ${formatUtcTimestamp(publish.startMs)} UTC, then every ${publish.intervalHours} h`,
    );
    if (publish.inPast) console.warn('  warning    : the first Publish date is in the past.');
  } else {
    console.log('  schedule   : Publish date left empty (pins publish immediately in Pinterest)');
  }
  console.log('');

  let cursor = '*';
  let page = 0;

  while (cursor && (limit === 0 || rows.length < limit) && page < maxPages) {
    page += 1;
    stats.pages = page;
    const data = await fetchPage(apiKey, options.query, cursor, options.rows);
    const items = Array.isArray(data.items) ? data.items : [];
    stats.scanned += items.length;

    // Pass 1 — metadata, titles and duplicates by Europeana ID.
    const candidates = [];
    const pageIds = new Set();
    for (const record of items) {
      if (record?.type && String(record.type).toUpperCase() !== 'IMAGE') continue;
      const europeanaId = europeanaKeyFromId(record?.id) || europeanaKeyFromUrl(record?.guid);
      if (!europeanaId) {
        stats.missingTitle += 1;
        continue;
      }
      if (exportedIds.has(europeanaId) || pageIds.has(europeanaId)) {
        stats.duplicateId += 1;
        continue;
      }
      const title = pickTitle(record, options);
      if (!title) {
        stats.missingTitle += 1;
        continue;
      }
      pageIds.add(europeanaId);
      candidates.push({ record, europeanaId, title });
    }

    // Pass 2 — validate media URLs concurrently while keeping API order.
    const resolved = await mapPool(candidates, PROBE_CONCURRENCY, async (candidate) => ({
      candidate,
      media: await resolveMedia(candidate.record),
    }));

    // Pass 3 — assemble rows in order, dedupe by Media URL, honour the row limit.
    const before = rows.length;
    for (const { candidate, media } of resolved) {
      if (limit > 0 && rows.length >= limit) break;
      const { record, europeanaId, title } = candidate;

      if (!media.url) {
        stats.discarded += 1;
        if (options.verbose) {
          console.log(`  discarded ${europeanaId}: ${media.failures[0] ?? 'no edmIsShownBy or edmPreview URL'}`);
        }
        continue;
      }
      if (exportedIds.has(europeanaId)) {
        stats.duplicateId += 1;
        continue;
      }
      if (exportedMedia.has(media.url)) {
        stats.duplicateMedia += 1;
        continue;
      }

      const year = extractYear(record);
      const sourceDescription = cleanStrings(record.dcDescription ?? record.description).join(' ');
      const tags = inferTags(title, sourceDescription, tagRules);
      const descriptionMeta = collectDescriptionMeta(record, year, tags, options);
      const archived = findArchivedItem(archive, record);
      const link = resolveLink(record, archived, options.linkMode, options.siteUrl);

      const row = {
        Title: title,
        'Media URL': media.url,
        'Pinterest board': options.board,
        Description: buildDescription(title, descriptionMeta, options),
        Link: link.url,
        'Publish date': '',
      };

      exportedIds.add(europeanaId);
      exportedMedia.add(media.url);
      linkCounts[link.kind] += 1;
      rows.push({
        row,
        mediaSource: media.source,
        europeanaId,
        linkKind: link.kind,
        archived: Boolean(archived),
        year,
        descriptionMeta,
      });
    }

    // Pass 4 — optional Publish date schedule, applied in final export order.
    const byShownBy = rows.reduce((count, entry) => count + (entry.mediaSource === 'edmIsShownBy' ? 1 : 0), 0);
    console.log(
      `  page ${String(page).padStart(2)} · scanned ${items.length} · +${rows.length - before} valid · ` +
        `total ${rows.length}${limit > 0 ? `/${limit}` : ''} · edmIsShownBy ${byShownBy} · ` +
        `edmPreview ${rows.length - byShownBy} · discarded ${stats.discarded}${cursor ? '' : ' · last page'}`,
    );

    const nextCursor = data.nextCursor;
    if (!nextCursor || nextCursor === cursor) break;
    cursor = nextCursor;
    if ((limit === 0 || rows.length < limit) && page < maxPages) await sleep(PAGE_DELAY_MS);
  }

  if (rows.length === 0) {
    throw new Error('No valid records were collected. Check EUROPEANA_API_KEY and the query (try --verbose).');
  }

  for (let i = 0; i < rows.length; i += 1) {
    rows[i].row['Publish date'] = publish ? formatUtcTimestamp(publish.startMs + i * publish.intervalMs) : '';
  }

  // Make titles unique, then rebuild descriptions from the final title so every row differs.
  ensureUniqueTitles(rows);
  for (const entry of rows) {
    entry.row.Description = buildDescription(entry.row.Title, entry.descriptionMeta, options);
  }

  // Optionally mirror images into public/ so Media URL is a direct image on our own site.
  if (options.localMedia) {
    const publicRoot = path.join(ROOT, 'public');
    const mirrorDir = path.resolve(ROOT, options.localMedia);
    const relToPublic = path.relative(publicRoot, mirrorDir);
    if (!relToPublic || relToPublic.startsWith('..') || path.isAbsolute(relToPublic)) {
      throw new Error('--local-media must be a folder inside public/ (for example public/pins).');
    }
    await mkdir(mirrorDir, { recursive: true });
    console.log(`\nMirroring ${rows.length} images to ${displayPath(mirrorDir)}/ …`);
    let mirrored = 0;
    const urlFolder = relToPublic.split(path.sep).map(encodeURIComponent).join('/');
    await mapPool(rows, PROBE_CONCURRENCY, async (entry) => {
      const { baseName, ext } = await mirrorEntryMedia(entry, mirrorDir);
      entry.row['Media URL'] = `${options.siteUrl}/${urlFolder}/${baseName}.${ext}`;
      mirrored += 1;
      if (mirrored % 25 === 0 || mirrored === rows.length) {
        console.log(`  mirrored ${mirrored}/${rows.length}`);
      }
    });
  }

  // Write batches (max options.batchSize rows each) plus the 5-row test file.
  await mkdir(outDir, { recursive: true });
  const removed = await removeOldExports(outDir);
  const written = [];

  for (let start = 0, batch = 1; start < rows.length; start += options.batchSize, batch += 1) {
    const name = `pinterest-batch-${batch}.csv`;
    const slice = rows.slice(start, start + options.batchSize);
    await writeFile(path.join(outDir, name), toCsv(slice.map((entry) => entry.row)), 'utf8');
    written.push({ name, count: slice.length });
  }

  const testSlice = rows.slice(0, TEST_ROWS);
  const testName = `pinterest-test-${TEST_ROWS}.csv`;
  await writeFile(path.join(outDir, testName), toCsv(testSlice.map((entry) => entry.row)), 'utf8');

  // Console summary.
  const shownByCount = rows.filter((entry) => entry.mediaSource === 'edmIsShownBy').length;
  const previewCount = rows.length - shownByCount;

  console.log('\n──────────────────────────── Summary ────────────────────────────');
  console.log(`  Valid rows exported        : ${rows.length}`);
  console.log(`    media from edmIsShownBy  : ${shownByCount}`);
  console.log(`    media from edmPreview    : ${previewCount}`);
  console.log(`  Records scanned            : ${stats.scanned} (${stats.pages} API page${stats.pages === 1 ? '' : 's'})`);
  console.log(`  Skipped / discarded        :`);
  console.log(`    no valid image URL       : ${stats.discarded}`);
  console.log(`    duplicate Europeana ID   : ${stats.duplicateId}`);
  console.log(`    duplicate Media URL      : ${stats.duplicateMedia}`);
  console.log(`    missing record ID/title  : ${stats.missingTitle}`);
  console.log(`  Link targets               :`);
  console.log(`    archive poster page      : ${linkCounts['poster-page']}`);
  console.log(`    edmIsShownAt             : ${linkCounts.edmIsShownAt}`);
  console.log(`    project homepage         : ${linkCounts.homepage}`);

  console.log(`\nFiles written to ${displayPath(outDir)}/  (UTF-8, no BOM, CRLF, headers: ${CSV_HEADERS.join(',')})`);
  if (removed > 0) console.log(`  (${removed} CSV file${removed === 1 ? '' : 's'} from a previous run replaced)`);
  for (const file of written) {
    console.log(`  ${file.name.padEnd(26)} ${String(file.count).padStart(3)} rows`);
    if (file.count < options.batchSize) console.log(`  ${''.padEnd(26)} (last batch: ${file.count} of max ${options.batchSize} rows per file)`);
  }
  console.log(`  ${testName.padEnd(26)} ${String(testSlice.length).padStart(3)} rows  (test file: first ${testSlice.length} of the exported rows)`);

  console.log('\nFirst 3 rows:');
  rows.slice(0, 3).forEach((entry, index) => printRow(entry, index));
  console.log('');
}

main().catch((error) => {
  const secret = process.env.EUROPEANA_API_KEY?.trim();
  let message = String(error?.message ?? error);
  if (secret) message = message.replaceAll(secret, '***');
  console.error(`\nPinterest export failed: ${message}\n`);
  process.exitCode = 1;
});
