import { bindings, defineConfig, exports, triggers } from 'cf/config';

const rateLimit = (namespace: string, limit: number) =>
  bindings.rateLimit({ namespace, simple: { limit, period: 60 } });

export default defineConfig({
  accountId: 'a20259cba74e506296745f9c67c1f3bc',
  worker: {
    name: 'human-framework',
    compatibilityDate: '2026-11-05',
    // The lab Worker (owner, 2026-10-19: server infrastructure for lab telemetry only). It runs only for the
    // paths in runWorkerFirst; everything else is static assets. Privacy: apps/site/lab/privacy/index.html.
    entrypoint: './apps/site/worker/lab.ts',
    workersDev: false,
    previewUrls: false,
    // Logs, traces and Issues on (owner decision, 2026-11-24; AGENTS.md "Worker observability"). Request logs hold
    // the client address and headers for seven days; the privacy page says so. The code logs no ids or payloads.
    observability: {
      enabled: true,
      redactQueryString: true,
      logs: { enabled: true, invocationLogs: true, headSamplingRate: 1 },
      // Every request traced while traffic is low (owner, 2026-11-29); lower it when traffic grows.
      traces: { enabled: true, headSamplingRate: 1 },
      issues: { enabled: true },
    },
    // Static assets come from apps/site/dist through Vite's publicDir (vite.config.ts).
    assets: {
      notFoundHandling: 'none',
      runWorkerFirst: ['/lab/api/*', '/lab/data.json'],
    },
    domains: ['human.adamwhite.work'],
    // Every ten minutes: advance bounded aggregation/deletion and one private run-index page.
    triggers: [triggers.scheduled({ schedule: '*/10 * * * *' })],
    // One SQLite Durable Object per UTC receipt day for linked records (apps/site/worker/ledger.ts): admission budget,
    // overflow tickets, the day index it writes to R2 and the day's event-batch counter. Deletes its data at 180 days.
    // Added 2026-12-01.
    exports: { LinkedLedger: exports.durableObject({ storage: 'sqlite' }) },
    env: {
      LEDGER: bindings.durableObject({ worker: 'human-framework', exportName: 'LinkedLedger' }),
      // Private bucket: event batches, daily aggregates, opt-in runs and the private run index. No public access.
      LAB: bindings.r2({ name: 'hf-lab' }),
      // Owner-authorized default-off free-text prototype; lifetime $1 reservation in R2.
      AI: bindings.ai({}),
      // Per client address, in memory at the edge only (never stored). Period must be 10 or 60 seconds.
      EVENTS_LIMIT: rateLimit('4101', 30),
      RUNS_LIMIT: rateLimit('4102', 3),
      // Shared keys mitigate ingress per location. A conditional R2 counter reserves daily run capacity.
      EVENTS_ALL: rateLimit('4103', 600),
      RUNS_ALL: rateLimit('4104', 12),
      ASSETS: bindings.assets(),
    },
  },
});
