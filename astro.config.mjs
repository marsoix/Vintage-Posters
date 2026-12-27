import { copyFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

// Keep this URL in sync with `url` in src/config/site.ts, or set SITE_URL.
const siteUrl = process.env.SITE_URL || 'https://vintageposters.online';

// @astrojs/sitemap writes sitemap-index.xml + sitemap-0.xml.
// Mirror the index as /sitemap.xml so the conventional URL also works.
const sitemapAlias = {
  name: 'sitemap-alias',
  hooks: {
    'astro:build:done': async ({ dir }) => {
      const outDir = fileURLToPath(dir);
      await copyFile(path.join(outDir, 'sitemap-index.xml'), path.join(outDir, 'sitemap.xml'));
    },
  },
};

export default defineConfig({
  site: siteUrl,
  trailingSlash: 'always',
  integrations: [react(), sitemap({ filter: (page) => !page.includes('/404') }), sitemapAlias],
  vite: {
    plugins: [tailwindcss()],
  },
});
