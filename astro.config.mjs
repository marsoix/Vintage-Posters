import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

// Keep this URL in sync with `url` in src/config/site.ts.
const siteUrl = process.env.SITE_URL || 'https://vintage-posters.pages.dev';

export default defineConfig({
  site: siteUrl,
  trailingSlash: 'always',
  integrations: [react(), sitemap({ filter: (page) => !page.includes('/404') })],
  vite: {
    plugins: [tailwindcss()],
  },
});
