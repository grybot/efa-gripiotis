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
  // Railway's proxy forwards the public host in X-Forwarded-Host; Astro only trusts it for these
  // hosts — needed so the editor's GitHub sign-in returns to the live site, not localhost.
  security: {
    allowedDomains: [
      { hostname: 'efa-gripiotis-production.up.railway.app', protocol: 'https' },
      { hostname: 'efa-gripiotis-production-0ca5d20f.up.railway.app', protocol: 'https' },
      { hostname: 'evaggelosgrypiotis.com', protocol: 'https' },
      { hostname: 'www.evaggelosgrypiotis.com', protocol: 'https' },
    ],
  },
  adapter: node({ mode: 'standalone' }),
  integrations: [react(), keystatic()],
});
