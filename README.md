# Vintage Posters & Ads Archive

A static, SEO-friendly archive of vintage posters, advertisements and printed ephemera. Built with **Astro + React + TypeScript + Tailwind CSS**, designed to be cloned for other cultural-data micron niches by changing the dataset and one site-config file.

The site is fully static: no backend, database, accounts or tracking. It deploys for free on Cloudflare Pages.

## Features

- Editorial gallery UI with warm paper light theme and a dark archive theme.
- Instant client-side search by title, institution, keyword, country or year.
- Combinable filters for category, era, country and license.
- Responsive CSS-columns masonry grid with lazy-loaded images and "Load more" pagination.
- Quick-view modal plus one static, indexable page per poster at `/poster/[id]/`.
- Auto-generated category and era collections at `/collections/[slug]/` with unique intros, skipped when they would be thin.
- Related-poster internal linking on every record.
- JSON-LD (`VisualArtwork`, `CollectionPage`, `BreadcrumbList`, `WebSite`), dynamic Open Graph/Twitter tags, `sitemap.xml` (plus `sitemap-index.xml`) and `robots.txt`.
- Pinterest-ready metadata and save buttons on cards, modal and detail pages.
- Cloudflare Pages `_headers` file for sensible caching and security defaults.

## Tech stack

| Layer | Choice |
| --- | --- |
| Framework | Astro (static output) |
| Interactive UI | React islands |
| Language | TypeScript |
| Styling | Tailwind CSS (v4 via `@tailwindcss/vite`) |
| SEO | `@astrojs/sitemap`, JSON-LD, Open Graph |
| Hosting | Cloudflare Pages |

## Requirements

- Node.js **20.12+** (Node 22/24 recommended)
- npm 9+

## Quick start

```bash
npm install
npm run dev
```

Open the local URL printed by Astro (usually `http://localhost:4321`).

Production build:

```bash
npm run build
npm run preview
```

The static output is written to `dist/`.

## Fetching real data from Europeana

The archive reads `src/data/items.json`. A small demo dataset is committed so the site works immediately. To replace it with real Europeana records:

1. Create a free account at [apis.europeana.eu](https://apis.europeana.eu/) and request an API key.
2. Copy the environment template:

   ```bash
   cp .env.example .env
   # Windows PowerShell:
   # Copy-Item .env.example .env
   ```

3. Put your key in `.env`:

   ```dotenv
   EUROPEANA_API_KEY=your-real-key
   ```

4. Run the extractor:

   ```bash
   npm run fetch:data
   ```

The script (`scripts/fetch-europeana.mjs`) queries the Europeana Search API with:

```text
query      = (poster OR affiche OR plakat OR cartel OR manifesto OR advertisement)
             AND proxy_dc_type:(poster OR affiche OR plakat OR cartel OR manifesto)
qf         = TYPE:IMAGE
reusability= open
media      = true
rows       = 100
cursor     = *  (then follows nextCursor)
```

The `proxy_dc_type` filter keeps actual posters in the result set instead of maps, stamps or medical plates that merely mention one of the words. You can override the query for another niche with `EUROPEANA_QUERY` in `.env`.

Cursor pagination (`cursor=*` followed by `nextCursor`) has no 1,000-record ceiling like the old `start` parameter, so the same script can collect 3,000–5,000 records by raising `EUROPEANA_TARGET_ITEMS`. `EUROPEANA_MAX_PAGES` is an optional safety cap; by default it scales with the target.

It keeps records that have `edmIsShownBy` or `edmPreview`, follows the cursor until it reaches ~700 valid records (configurable via `EUROPEANA_TARGET_ITEMS`), deduplicates by record and image URL, normalises the metadata and writes compact JSON to `src/data/items.json`.

Each record contains:

```ts
{
  id, title, description, year, decade, country, provider,
  thumbnail, fullImage, sourceUrl,
  rights: { url, label },
  tags: string[]
}
```

Optional `.env` tuning:

```dotenv
EUROPEANA_TARGET_ITEMS=700
EUROPEANA_ROWS=100
```

The demo dataset uses public-domain and openly licensed images from Wikimedia Commons. Every demo record keeps its source page and license; replace it with Europeana data for production.

## Customising for another niche

The template is intentionally data-driven:

1. **`src/config/site.ts`** — site name, description, navigation, UI copy, items per page, collection threshold and era blurbs.
2. **`src/data/taxonomy.json`** — category names, slugs, descriptions and keyword rules used by the extractor to infer tags.
3. **`src/data/items.json`** — the archive records.
4. **`src/styles/global.css`** — colour tokens and typography for light/dark themes.

Swap those pieces and the same app can hold botanical plates, railway ephemera, museum photography or any other visual collection.

## Project structure

```text
.
├── public/
│   ├── _headers
│   ├── favicon.svg
│   └── samples/                 # demo poster images
├── scripts/
│   └── fetch-europeana.mjs       # Europeana extractor
├── src/
│   ├── components/
│   │   ├── gallery/
│   │   │   ├── FilterSelect.tsx
│   │   │   ├── Gallery.tsx
│   │   │   ├── PosterCard.tsx
│   │   │   ├── PosterImage.tsx
│   │   │   ├── QuickView.tsx
│   │   │   └── icons.tsx
│   │   ├── Breadcrumbs.astro
│   │   ├── CollectionCard.astro
│   │   ├── Footer.astro
│   │   ├── Header.astro
│   │   ├── PinLink.astro
│   │   └── PosterTile.astro
│   ├── config/site.ts
│   ├── data/
│   │   ├── items.json
│   │   └── taxonomy.json
│   ├── layouts/BaseLayout.astro
│   ├── lib/
│   │   ├── collections.ts
│   │   ├── era.ts
│   │   ├── filter-posters.ts
│   │   ├── format.ts
│   │   ├── posters.ts
│   │   ├── seo.ts
│   │   ├── share.ts
│   │   └── slug.ts
│   ├── pages/
│   │   ├── collections/[slug].astro
│   │   ├── collections/index.astro
│   │   ├── poster/[id].astro
│   │   ├── 404.astro
│   │   ├── about.astro
│   │   ├── index.astro
│   │   └── robots.txt.ts
│   ├── styles/global.css
│   └── types/poster.ts
├── astro.config.mjs
├── package.json
└── tsconfig.json
```

## Deploying to Cloudflare Pages (free)

1. Push this folder to a Git repository (GitHub/GitLab).
2. In the Cloudflare dashboard go to **Workers & Pages → Create → Pages → Connect to Git**.
3. Select the repository and use:
   - **Framework preset:** Astro
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
   - **Node version:** set `NODE_VERSION=20.12` or higher (or rely on the current default).
4. Add an environment variable if your domain is not the fallback:
   - `SITE_URL=https://vintageposters.online`
5. Deploy. Every push builds a new static version.

No adapter or server runtime is required. The `public/_headers` file is copied to `dist/_headers` and picked up by Cloudflare Pages automatically.

For a custom domain, add it under the Pages project's **Custom domains** settings and set `SITE_URL` to the final URL so canonical links, Open Graph tags and the sitemap stay correct.

## Pinterest notes

- Each poster page and card includes `og:title`, `og:description`, `og:image`, `og:url`, `data-pin-media`, `data-pin-description` and a direct Pinterest save URL.
- Validate rich pins at [developers.pinterest.com/tools/url-debugger](https://developers.pinterest.com/tools/url-debugger/) after deploying.
- Add your Pinterest domain verification code in `src/config/site.ts` (`pinterestVerification`) if you claim the site.

## Exporting Pinterest bulk-upload CSV

`scripts/export-pinterest-csv.js` is a local, dependency-free (Node 20+) utility that builds CSV files ready for Pinterest's bulk pin upload. It never deploys or changes the website.

```bash
npm run export:pinterest                          # first batch: 200 valid rows + 5-row test file
npm run export:pinterest -- --limit=700           # more batches (200 rows per file)
npm run export:pinterest -- --limit=all           # every valid result the API returns
npm run export:pinterest -- --batch-size=50       # smaller files (50 rows each) if Pinterest rejects a 200-row upload
npm run export:pinterest -- --limit=200 --batch-size=50 --ascii --local-media=public/pins
npm run export:pinterest -- --board="Vintage Posters" \
  --publish-start=2026-01-05T09:00:00Z --interval-hours=6
```

`--local-media=public/pins` downloads each row's image into `public/pins/<poster-id>.jpg` and writes a direct `https://vintageposters.online/pins/<poster-id>.jpg` Media URL (redeploy so Pinterest can fetch them). `--ascii` transliterates accents. Titles are de-duplicated automatically (`(year)` / `(variant N)` suffix) and descriptions include the final title, so no two rows share the same title, description, link or media URL.

It sends the same request as `fetch:data` (`query`, `qf=TYPE:IMAGE`, `reusability=open`, `media=true`, cursor pagination) using `EUROPEANA_API_KEY` from `.env`, and reuses `src/data/taxonomy.json` for category keywords. Output goes to `pinterest-exports/`:

- `pinterest-batch-1.csv`, `pinterest-batch-2.csv`, … — UTF-8 (no BOM), CRLF, exact header `Title,Media URL,Pinterest board,Description,Link,Publish date`, at most 200 data rows per file (configurable with `--batch-size=N`, 1–200).
- `pinterest-test-5.csv` — the first 5 exported rows, for a small test upload.
- Older `pinterest-batch-*.csv` / `pinterest-test-5.csv` files in that folder are replaced on every successful run so stale batches cannot be uploaded twice.

| Column | Content |
| --- | --- |
| `Title` | Clean title (English title when Europeana provides one), HTML/entities/newlines removed, max 100 chars and 100 UTF-8 bytes, unique across the export (repeated titles get a short `(year)` or `(variant N)` suffix). |
| `Media URL` | With `--local-media=public/pins`: direct `https://vintageposters.online/pins/<poster-id>.jpg` URL mirrored into the site. Otherwise `edmIsShownBy` only when it is a direct `.jpg`/`.jpeg`/`.png`/`.webp` URL that answers HTTP 200 with `image/*`; otherwise `edmPreview` if it answers HTTP 200 with `image/*`. Records without a valid image are discarded. Duplicates by Europeana ID or Media URL are skipped. |
| `Pinterest board` | `--board` / `PINTEREST_BOARD`, default `Vintage Posters`. |
| `Description` | Max 500 chars: final title, creator, year, contributing institution/provider, plus vintage-poster hashtags inferred from the archive categories. Unique per row because the title is included. |
| `Link` | Public `/poster/<id>/` page on the site when the record exists in `src/data/items.json`; otherwise `edmIsShownAt`, otherwise the homepage (configurable with `--link-mode`). |
| `Publish date` | Empty by default (pins publish immediately). With `--publish-start` and/or `--interval-hours`, sequential UTC timestamps `YYYY-MM-DDTHH:MM:SS`; all rows share the start time when no interval is given. |

Text hygiene for Pinterest's importer: `Title` and `Description` never contain straight double quotes (they become `'`), curly quotes/dashes/ellipsis are folded to ASCII (`'`, `-`, `...`), line breaks are removed, and accented letters are kept. Add `--ascii` to transliterate all text to plain ASCII if a particular upload still complains about characters.

Run `npm run export:pinterest -- --help` for every option. The summary printed at the end reports valid rows, how many used `edmIsShownBy` vs `edmPreview`, skipped records and the first three rows.

## License and images

The template code is free to reuse. The posters and advertisements keep the rights stated on each record: public domain, CC0, CC BY, CC BY-SA or the license shown on the source page. Always check the license link before reusing an image. Demo images come from Wikimedia Commons; production data is expected from Europeana and its contributing institutions.
