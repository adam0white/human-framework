#!/usr/bin/env node
// Local write benchmark for POST /lab/api/linked. Refuses any host but 127.0.0.1 or localhost: never point it at
// production. Run against `wrangler dev` with a bench config whose rate limits are raised (see docs/lab/
// linked-telemetry-2026-10-22.md, "Day ledger and write throughput"), on a port other than 8799.
//
//   node scripts/lab-linked-bench.mjs --url=http://127.0.0.1:8811 --writers=20 --records=400 [--events=0.5] [--tag=x]
//
// Each writer sends records one after another (a new id each, gzip, kit-lab shaped), half of them `events` records
// by default. Prints one JSON line: statuses (every non-200 counted, 503s split by code), records/s and latency.
import { randomBytes } from 'node:crypto';
import { gzipSync } from 'node:zlib';

const arg = (name, fallback) =>
  process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const url = new URL('/lab/api/linked', arg('url', 'http://127.0.0.1:8811'));
if (!['127.0.0.1', 'localhost'].includes(url.hostname))
  throw new Error('local only: refusing a non-loopback host');
const writers = Number(arg('writers', '20'));
const total = Number(arg('records', '400'));
const eventsShare = Number(arg('events', '0.5'));
const tag = arg('tag', '');
const hex = () => randomBytes(16).toString('hex');

function record() {
  const at = Date.now();
  const kind = Math.random() < eventsShare ? 'events' : 'run';
  const data =
    kind === 'events'
      ? {
          vp: 'phone',
          started: at - 60000,
          e: [
            ['start', 0],
            ['ms', 1000, 'run started'],
            ['end', 60000],
          ],
        }
      : {
          format: 'kit-lab/1',
          started: at - 60000,
          ended: at,
          outcome: 'dawn',
          summary: { embers: 7 },
          events: [],
        };
  return {
    v: 2,
    id: hex(),
    player: hex(),
    session: hex(),
    runId: hex(),
    game: 'lantern',
    kind,
    at,
    build: {},
    runSource: 'agent',
    data,
  };
}

const statuses = {};
const latencies = [];
let next = 0;
const started = performance.now();
await Promise.all(
  Array.from({ length: writers }, async () => {
    while (next < total) {
      next++;
      const body = gzipSync(JSON.stringify(record()));
      const t = performance.now();
      let label;
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { Origin: 'https://play.adamwhite.work' },
          // Loopback only: a redirect could carry the body to another host, so treat it as a failure.
          redirect: 'error',
          body,
        });
        const text = await res.text();
        label =
          res.status === 503
            ? `503 ${(() => {
                try {
                  return JSON.parse(text).code ?? 'other';
                } catch {
                  return 'other';
                }
              })()}`
            : String(res.status);
      } catch {
        label = 'network';
      }
      latencies.push(performance.now() - t);
      statuses[label] = (statuses[label] ?? 0) + 1;
    }
  }),
);
const seconds = (performance.now() - started) / 1000;
latencies.sort((a, b) => a - b);
const q = (p) => Math.round(latencies[Math.min(latencies.length - 1, Math.floor(p * latencies.length))]);
const ok = statuses['200'] ?? 0;
console.log(
  JSON.stringify({
    tag,
    writers,
    records: total,
    statuses,
    failedShare: Number(((total - ok) / total).toFixed(3)),
    storedPerSecond: Number((ok / seconds).toFixed(1)),
    seconds: Number(seconds.toFixed(1)),
    p50ms: q(0.5),
    p95ms: q(0.95),
  }),
);
