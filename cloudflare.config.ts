import { bindings, defineConfig } from 'cf/config';

// The framework's home page: static files only, on the framework's address (owner, 2026-12-15: "The home page and
// the subdomain belongs to the framework"). The game lab left this repository on 2026-12-15; its Worker is
// deployed from adam0white/games (folder lab/) and answers human.adamwhite.work/lab*, /games*, /watch*, /voice*,
// /colony* and /well* by route, which runs ahead of this Worker's custom domain.
export default defineConfig({
  accountId: 'a20259cba74e506296745f9c67c1f3bc',
  worker: {
    name: 'hf-home',
    compatibilityDate: '2026-11-05',
    workersDev: false,
    previewUrls: false,
    // Static assets come from apps/site/dist through Vite's publicDir (vite.config.ts).
    assets: { notFoundHandling: '404-page' },
    domains: ['human.adamwhite.work'],
    env: { ASSETS: bindings.assets() },
  },
});
