// @ts-check
import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import react from '@astrojs/react';
import keystatic from '@keystatic/astro';

export default defineConfig({
  site: 'https://evaggelosgrypiotis.com',
  // Astro 7 defaults to JSX-style whitespace; keep HTML-aware compression (spaces
  // between inline elements, e.g. the word-by-word statement) as designed.
  compressHTML: true,
  i18n: {
    locales: ['el', 'en'],
    defaultLocale: 'el',
    routing: { prefixDefaultLocale: false },
  },
  // Every page is pre-rendered at build time; only the content editor (Keystatic: /keystatic and
  // /api/keystatic) runs on demand — served by the Node adapter on Railway.
  output: 'static',
  adapter: node({ mode: 'standalone' }),
  integrations: [react(), keystatic()],
});
