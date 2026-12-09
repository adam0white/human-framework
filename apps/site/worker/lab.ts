/**
 * The site Worker. Static assets are served by Cloudflare directly; this script runs only for the lab paths
 * listed in wrangler.jsonc `assets.run_worker_first`:
 *
 *   POST /lab/api/linked   linked private records, gzip, explicit stable random player/session/run IDs
 *   POST /lab/api/events   regular events: anonymous, tiny, batched (sendBeacon, text/plain JSON)
 *   POST /lab/api/run      an opt-in run: the game's playtest export plus an optional note, gzip-compressed
 *   GET  /lab/data.json    public lab data: curated feedback, live game builds, event aggregates, run counts
 *
 * Storage is the private R2 bucket `hf-lab` (binding LAB). Nothing is public in R2. Privacy posture:
 * apps/site/lab/privacy/index.html. This Worker's code never stores or logs an IP address, user agent, cookie or location; the
 * client address is used only as an in-memory rate-limit key. Cloudflare request logs and traces are on (AGENTS.md,
 * "Worker observability") and keep request metadata and R2 object keys for seven days. Validation and aggregation: src/lab/core.ts.
 */

import {
  allowedOrigin,
  boundedRunJson,
  type DayAggregate,
  type DaySnapshot,
  dayAccumulator,
  dayOf,
  hourOf,
  keys,
  LIMITS,
  lastDays,
  mergeAggregates,
  parseBatch,
  parseRun,
  privacySignal,
  runId,
  type StoredBatch,
  top,
} from '../src/lab/core.ts';
import curated from '../src/lab/curated.json' with { type: 'json' };
import { declaredLabel, LAB_GAMES } from '../src/lab/games.ts';
import {
  LINKED_LIMITS,
  type LinkedEnvelope,
  type LinkedMeta,
  linkedIndexKey,
  linkedKey,
  parseLinked,
} from '../src/lab/linked.ts';
import {
  type Admission,
  type LedgerCall,
  ledgerCutover,
  PENDING_HOUR_MS,
  publishLinkedDay,
} from './ledger.ts';
import { translate } from './translate.ts';
import { dailyAdmission } from './wai-budget.ts';

export { LinkedLedger } from './ledger.ts';

// Minimal platform types (the subset this Worker uses), so the site needs no extra type package.
type R2Object = {
  key: string;
  size: number;
  etag: string;
  uploaded: Date;
  customMetadata?: Record<string, string>;
};
type R2Body = R2Object & { body?: ReadableStream; text(): Promise<string>; json<T>(): Promise<T> };
type R2List = { objects: R2Object[]; truncated: boolean; cursor?: string; delimitedPrefixes?: string[] };
type R2Bucket = {
  /** Optional only for test buckets; the R2 binding has it. */
  head?(key: string): Promise<R2Object | null>;
  get(key: string): Promise<R2Body | null>;
  put(
    key: string,
    value: string | ArrayBuffer | Uint8Array | ReadableStream,
    options?: {
      httpMetadata?: { contentType?: string };
      customMetadata?: Record<string, string>;
      onlyIf?: { etagMatches?: string; etagDoesNotMatch?: string };
    },
  ): Promise<R2Object | null>;
  delete(keys: string | string[]): Promise<void>;
  list(options?: {
    prefix?: string;
    delimiter?: string;
    cursor?: string;
    limit?: number;
    include?: 'customMetadata'[];
  }): Promise<R2List>;
};
type RateLimit = { limit(options: { key: string }): Promise<{ success: boolean }> };
type Fetcher = { fetch(input: Request | string): Promise<Response> };
type Ctx = { waitUntil(p: Promise<unknown>): void };
type DurableObjectNamespace = {
  idFromName(name: string): unknown;
  get(id: unknown): { fetch(input: string, init?: RequestInit): Promise<Response> };
};
export type Env = {
  /** LinkedLedger (ledger.ts): per-day admission, index and event counter from ledgerCutover.day on. */
  LEDGER?: DurableObjectNamespace;
  /** Local benchmark only (scripts/lab-linked-bench.mjs): an earlier first ledger day. Unset in production. */
  LEDGER_FROM?: string;
  WAI_BUDGET_KEY?: string;
  AI?: { run(model: string, input: unknown): Promise<unknown> };
  LAB: R2Bucket;
  EVENTS_LIMIT: RateLimit;
  RUNS_LIMIT: RateLimit;
  /** one shared key: a ceiling on all event batches together, whatever their source */
  EVENTS_ALL: RateLimit;
  /** Shared ingress protection per location; not a global or atomic daily ceiling. */
  RUNS_ALL: RateLimit;
  ASSETS: Fetcher;
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
};

function cors(origin: string | null): Record<string, string> {
  if (!origin || !allowedOrigin(origin)) return { Vary: 'Origin' };
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Expose-Headers': 'Retry-After',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function reply(status: number, body: unknown, origin: string | null, extra: Record<string, string> = {}) {
  return new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: {
      ...SECURITY_HEADERS,
      ...cors(origin),
      ...(body === null ? {} : { 'Content-Type': 'application/json; charset=utf-8' }),
      ...extra,
    },
  });
}

/** Daily admission resets at UTC midnight; CAS conflicts should retry promptly. */
function linkedAdmissionReply(
  code: 'daily_capacity' | 'capacity_busy' | 'capacity_unavailable',
  origin: string | null,
  now: number,
) {
  const exhausted = code === 'daily_capacity';
  const retry = exhausted
    ? Math.ceil((86400000 - (now % 86400000)) / 1000)
    : code === 'capacity_busy'
      ? 1
      : 60;
  return reply(
    exhausted ? 429 : 503,
    {
      code,
      error: exhausted
        ? 'Daily linked storage budget exhausted. Retry after UTC midnight.'
        : 'Linked storage is temporarily unavailable. Retry this record.',
    },
    origin,
    { 'Retry-After': String(retry) },
  );
}

/** Reads at most `max` bytes of a body stream; returns null when it is longer. */
async function readCapped(
  stream: ReadableStream<Uint8Array> | null,
  max: number,
): Promise<Uint8Array<ArrayBuffer> | null> {
  if (!stream) return new Uint8Array(0);
  const reader = stream.getReader();
  const parts: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await reader.cancel();
      return null;
    }
    parts.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.byteLength;
  }
  return out;
}

const randomHex = (bytes: number) =>
  [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');

/** Address only lives in the rate limiter. IPv6 addresses in one /64 share a key. */
function addressKey(ip: string): string {
  if (!ip.includes(':')) return ip;
  try {
    // WHATWG URL normalizes IPv6 spellings and IPv4-mapped addresses.
    const canonical = new URL(`http://[${ip}]/`).hostname.slice(1, -1);
    const [left = '', right = ''] = canonical.split('::');
    const head = left ? left.split(':') : [];
    const tail = right ? right.split(':') : [];
    const groups = canonical.includes('::')
      ? [...head, ...Array<string>(8 - head.length - tail.length).fill('0'), ...tail]
      : head;
    return `${groups
      .slice(0, 4)
      .map((x) => x.padStart(4, '0'))
      .join(':')}::/64`;
  } catch {
    return 'unknown';
  }
}
/** Translation budget group: an IPv4 address, or an IPv6 /48, since one site or VPS commonly holds a whole /48. */
function translationAddress(req: Request): string {
  const key = addressKey(req.headers.get('CF-Connecting-IP') ?? 'unknown');
  return key.endsWith('::/64') ? `${key.split(':').slice(0, 3).join(':')}::/48` : key;
}
const limitKey = (req: Request, route: string) =>
  `${route}:${addressKey(req.headers.get('CF-Connecting-IP') ?? 'unknown')}`;

async function postEvents(req: Request, env: Env, origin: string | null): Promise<Response> {
  const deadline = Date.now() + CAS_BUDGET_MS;
  if (!(await env.EVENTS_LIMIT.limit({ key: limitKey(req, 'ev') })).success) return reply(429, null, origin);
  if (!(await env.EVENTS_ALL.limit({ key: 'all' })).success) return reply(429, null, origin);
  const bytes = await readCapped(req.body, LIMITS.batchBytes);
  if (!bytes) return reply(413, { error: 'too large' }, origin);
  const parsed = parseBatch(new TextDecoder().decode(bytes));
  if (!parsed.ok) return reply(400, { error: parsed.error }, origin);
  if (privacySignal(req.headers) && !parsed.batch.privacyOverride) return reply(204, null, origin);
  const hour = hourOf(Date.now());
  const day = hour.slice(0, 10);
  const admitted = ledgerDay(env, day)
    ? (await ledgerOr(
        () => ledger<'ok' | 'full'>(env, { op: 'events', day, max: ANONYMOUS_EVENT_BATCHES_PER_DAY }),
        'busy' as const,
        'events',
      )) === 'ok'
    : (await reserveCapacity(
        env,
        `private/event-capacity/${day}.json`,
        keys.dayPrefix(day),
        ANONYMOUS_EVENT_BATCHES_PER_DAY,
        deadline,
      )) === 'ok';
  if (!admitted) {
    return reply(503, { error: 'Event capacity is full or busy for today.' }, origin);
  }
  const stored: StoredBatch = { ...parsed.batch, h: hour };
  await env.LAB.put(keys.batch(hour, randomHex(8)), JSON.stringify(stored), {
    httpMetadata: { contentType: 'application/json' },
  });
  return reply(204, null, origin);
}

/**
 * R2 compare-and-swap retries (games issue 518). A burst of linked records from one page races the same small
 * counters; with no wait between attempts every loser retries in lockstep, one contender wins per round, and the
 * last of a burst larger than the attempt cap is refused. Between failed conditional puts a contender waits a random
 * 50 ms up to a ceiling that doubles from 100 ms to 400 ms, so contenders spread out. A loop stops after
 * CAS_ATTEMPTS, or before a wait that would pass its deadline: one deadline per request, set when the handler starts
 * and shared by every loop in it. Past the deadline each later loop makes one attempt and no wait, so a linked POST
 * ends after the budget plus a few single R2 calls (record put, index, directory, event projection), inside the kit
 * client's 30 s send timer (games experiments/kit/lab.js `deliver`). Backoff spreads contenders; it cannot raise one
 * key's commit rate above one per get+put round trip, so a burst larger than budget / round trip still gets 503.
 */
const CAS_ATTEMPTS = 16;
const CAS_BUDGET_MS = 15_000;
export const casWait = {
  /** Replaced in tests that refuse every put, so they do not sleep through the backoff. */
  sleep: (ms: number) => new Promise<void>((done) => setTimeout(done, ms)),
};
/** False when no attempt is left in the loop or the request's deadline is too close; otherwise waits, then true. */
async function casRetry(attempt: number, deadline: number): Promise<boolean> {
  if (attempt + 1 >= CAS_ATTEMPTS) return false;
  const ceiling = Math.min(400, 100 * 2 ** attempt);
  const ms = 50 + Math.floor(Math.random() * (ceiling - 50));
  if (Date.now() + ms > deadline) return false;
  await casWait.sleep(ms);
  return true;
}

/** Receipt days from ledgerCutover.day on use the LinkedLedger Durable Object; earlier days keep the R2 objects. */
const ledgerDay = (env: Env, day: string) => !!env.LEDGER && day >= (env.LEDGER_FROM ?? ledgerCutover.day);

/** One call to the day's ledger. A refused or failed call throws; callers answer it as a short busy 503. */
async function ledger<T>(env: Env, call: LedgerCall): Promise<T> {
  const ns = env.LEDGER;
  if (!ns) throw new Error('ledger binding missing');
  const res = await ns.get(ns.idFromName(call.day)).fetch('https://ledger/', {
    method: 'POST',
    body: JSON.stringify(call),
  });
  if (!res.ok) throw new Error(`ledger ${call.op} answered ${res.status}`);
  return (await res.json()) as T;
}

/** Ledger failures (an overloaded or restarting object) count as busy, like a lost CAS race. */
async function ledgerOr<T>(call: () => Promise<T>, busy: T, route: string): Promise<T> {
  try {
    return await call();
  } catch (err) {
    postFailed(`ledger:${route}`, err);
    return busy;
  }
}

/** At most 200 successful reservations per UTC day. Failed stores consume their reservation.
 * R2 conditional writes serialize this small counter without a database or Durable Object.
 * Existing pre-counter runs seed the first counter; admissions under an older deployment are outside it.
 */
const RUNS_PER_DAY = 200;
async function reserveCapacity(
  env: Env,
  key: string,
  prefix: string,
  max: number,
  deadline: number,
): Promise<'ok' | 'full' | 'busy'> {
  for (let attempt = 0; ; attempt++) {
    const current = await env.LAB.get(key);
    let used = current ? (await current.json<{ used: number }>()).used : 0;
    if (!current) {
      // Legacy admission seeding is bounded too; ambiguity fails closed, not above the cap.
      let cursor: string | undefined;
      for (let pageNo = 0; pageNo < 2; pageNo++) {
        const page = await env.LAB.list({ prefix, cursor, limit: 1000 });
        used += page.objects.length;
        cursor = page.truncated ? page.cursor : undefined;
        if (!cursor || used >= max) break;
      }
      if (cursor) return 'full';
    }
    if (!Number.isInteger(used) || used < 0 || used >= max) return 'full';
    const saved = await env.LAB.put(key, JSON.stringify({ used: used + 1 }), {
      onlyIf: current ? { etagMatches: current.etag } : { etagDoesNotMatch: '*' },
      httpMetadata: { contentType: 'application/json' },
    });
    if (saved) return 'ok';
    if (!(await casRetry(attempt, deadline))) return 'busy';
  }
}

async function postRun(req: Request, env: Env, origin: string | null, ctx: Ctx): Promise<Response> {
  const deadline = Date.now() + CAS_BUDGET_MS;
  if (!(await env.RUNS_LIMIT.limit({ key: limitKey(req, 'run') })).success) {
    return reply(429, { error: 'Too many runs at once. Try again in a minute.' }, origin);
  }
  if (!(await env.RUNS_ALL.limit({ key: 'all' })).success)
    return reply(429, { error: 'Too many runs at once. Try again in a minute.' }, origin);
  const capacity = await env.LAB.get(`private/capacity/${dayOf(Date.now())}.json`);
  if (capacity && (await capacity.json<{ used: number }>()).used >= RUNS_PER_DAY) {
    return reply(503, { error: 'The notebook is full for today. Try again tomorrow.' }, origin);
  }
  const declared = Number(req.headers.get('Content-Length') ?? '0');
  if (declared > LIMITS.runBytes) return reply(413, { error: 'This run is too large to send.' }, origin);
  const gz = await readCapped(req.body, LIMITS.runBytes);
  if (!gz) return reply(413, { error: 'This run is too large to send.' }, origin);
  let text: string;
  try {
    const inflated = await readCapped(
      new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip')),
      LIMITS.runInflatedBytes,
    );
    if (!inflated) return reply(413, { error: 'This run is too large to send.' }, origin);
    text = new TextDecoder('utf-8', { fatal: true }).decode(inflated);
  } catch {
    return reply(400, { error: 'The run did not arrive as gzip-compressed text.' }, origin);
  }
  const parsed = parseRun(text);
  if (!parsed.ok) return reply(400, { error: parsed.error }, origin);
  const now = Date.now();
  if (
    (await reserveCapacity(
      env,
      `private/capacity/${dayOf(now)}.json`,
      `runs/${dayOf(now)}/`,
      RUNS_PER_DAY,
      deadline,
    )) !== 'ok'
  )
    return reply(503, { error: 'The notebook is full or busy. Try again later.' }, origin);
  const id = runId(crypto.getRandomValues(new Uint8Array(10)));
  const meta: Record<string, string> = {
    id,
    game: parsed.run.game,
    hour: hourOf(now),
    note: parsed.run.note ? String(parsed.run.note.length) : '0',
    bytes: String(gz.byteLength),
  };
  if (parsed.run.who) meta.who = parsed.run.who;
  if (parsed.run.build?.c) meta.commit = parsed.run.build.c;
  // The stored body is the validated envelope, re-compressed: unknown top-level fields are dropped.
  const stored = await new Response(
    new Blob([JSON.stringify(parsed.run)]).stream().pipeThrough(new CompressionStream('gzip')),
  ).arrayBuffer();
  // Legacy run uploads have a separate 8 MiB/day ceiling. Together with linked records,
  // retained compressed payloads admit at most 264 MiB/day before the 180-day lifecycle.
  if (
    (await reserveLinked(
      env,
      dayOf(now),
      keys.run(dayOf(now), id),
      stored.byteLength,
      'private/run-byte-capacity',
      8 * 1024 * 1024,
      deadline,
    )) !== 'ok'
  )
    return reply(503, { error: 'The notebook byte budget is full or busy today.' }, origin);
  await env.LAB.put(keys.run(dayOf(now), id), stored, {
    httpMetadata: { contentType: 'application/gzip' },
    customMetadata: meta,
  });
  // The run is stored: answer now, and add it to the private index after the response. Two uploads at
  // the same moment can drop one entry from the index (not the run); the daily cron rebuilds it in full.
  ctx.waitUntil(
    addToRunIndex(env, { key: keys.run(dayOf(now), id), size: stored.byteLength, ...meta }).catch(() => {}),
  );
  return reply(200, { ok: true, id }, origin);
}

/** Receipt-day budget: CAS serializes admissions, retries of one key spend no additional budget.
 * Failed writes consume reservations. Counters never contain payloads or request headers.
 */
async function reserveLinked(
  env: Env,
  day: string,
  key: string,
  size: number,
  prefix = 'private/linked-capacity',
  maxBytes: number = LINKED_LIMITS.dailyBytes,
  deadline = Date.now() + CAS_BUDGET_MS,
): Promise<'ok' | 'daily_capacity' | 'capacity_busy' | 'capacity_unavailable'> {
  const path = `${prefix}/${day}.json`;
  for (let attempt = 0; ; attempt++) {
    const body = await env.LAB.get(path);
    const state = body
      ? await body.json<{ bytes: number; records: Record<string, number> }>()
      : { bytes: 0, records: {} };
    if (
      !Number.isSafeInteger(state.bytes) ||
      state.bytes < 0 ||
      !state.records ||
      typeof state.records !== 'object'
    )
      return 'capacity_unavailable';
    if (Object.hasOwn(state.records, key)) return state.records[key] === size ? 'ok' : 'capacity_unavailable';
    if (
      Object.keys(state.records).length >= LINKED_LIMITS.legacyDailyObjects ||
      state.bytes + size > maxBytes
    )
      return 'daily_capacity';
    const saved = await env.LAB.put(
      path,
      JSON.stringify({ bytes: state.bytes + size, records: { ...state.records, [key]: size } }),
      {
        onlyIf: body ? { etagMatches: body.etag } : { etagDoesNotMatch: '*' },
        httpMetadata: { contentType: 'application/json' },
      },
    );
    if (saved) return 'ok';
    if (!(await casRetry(attempt, deadline))) return 'capacity_busy';
  }
}

async function indexLinked(
  env: Env,
  day: string,
  entry: LinkedMeta,
  deadline = Date.now() + CAS_BUDGET_MS,
): Promise<boolean> {
  const key = linkedIndexKey(day);
  for (let attempt = 0; ; attempt++) {
    const body = await env.LAB.get(key);
    const old = body ? (await body.json<{ records: LinkedMeta[] }>()).records : [];
    if (old.some((r) => r.key === entry.key)) return true;
    if (old.length >= LINKED_LIMITS.legacyDailyObjects) return false;
    const saved = await env.LAB.put(key, JSON.stringify({ v: 2, records: [...old, entry] }), {
      onlyIf: body ? { etagMatches: body.etag } : { etagDoesNotMatch: '*' },
      httpMetadata: { contentType: 'application/json' },
    });
    if (saved) return true;
    if (!(await casRetry(attempt, deadline))) return false;
  }
}

/** CAS unions actual receipt days so the inbox never tries empty calendar manifests. When the stored list already
 * equals the result (the day is listed and nothing has expired), there is nothing to write: most POSTs only read it. */
async function linkedDirectory(
  env: Env,
  now: number,
  day?: string,
  deadline = Date.now() + CAS_BUDGET_MS,
): Promise<boolean> {
  const key = 'private/linked-index.json';
  for (let attempt = 0; ; attempt++) {
    const body = await env.LAB.get(key);
    const old = body ? (await body.json<{ days: string[] }>()).days : [];
    const oldest = dayOf(now - 180 * 86400000);
    const days = [...new Set([...old, ...(day ? [day] : [])])]
      .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= oldest)
      .sort();
    if (body && Array.isArray(old) && old.length === days.length && old.every((d, i) => d === days[i]))
      return true;
    if (
      await env.LAB.put(key, JSON.stringify({ v: 2, days }), {
        onlyIf: body ? { etagMatches: body.etag } : { etagDoesNotMatch: '*' },
        httpMetadata: { contentType: 'application/json' },
      })
    )
      return true;
    if (!(await casRetry(attempt, deadline))) return false;
  }
}

async function projectLinkedEvents(
  env: Env,
  record: LinkedEnvelope,
  receiptDay: string,
  deadline: number,
): Promise<boolean> {
  if (record.kind !== 'events' || receiptDay < dayOf(Date.now() - 86400000)) return true;
  const key = keys.batch(`${receiptDay}T00`, `linked-${record.player}-${record.id}`);
  if (await env.LAB.get(key)) return true;
  const capacity = ledgerDay(env, receiptDay)
    ? await ledgerOr(
        () => ledger<'ok' | 'full'>(env, { op: 'events', day: receiptDay, max: EVENT_BATCHES_PER_DAY }),
        'busy' as const,
        'events',
      )
    : await reserveCapacity(
        env,
        `private/event-capacity/${receiptDay}.json`,
        keys.dayPrefix(receiptDay),
        EVENT_BATCHES_PER_DAY,
        deadline,
      );
  // The record itself is already stored. A full day leaves it out of the public tally (forged records can fill
  // the day's 1,000 batches in well under an hour); answering 503 would make clients retry it until midnight.
  if (capacity === 'full') return true;
  if (capacity === 'busy') return false;
  const d = record.data as { vp: 'phone' | 'tablet' | 'desktop'; e: StoredBatch['e'] };
  const batch: StoredBatch = {
    v: 1,
    g: record.game,
    s: record.session,
    b: record.build,
    vp: d.vp,
    e: d.e,
    h: `${receiptDay}T00`,
  };
  await env.LAB.put(key, JSON.stringify(batch), {
    onlyIf: { etagDoesNotMatch: '*' },
    httpMetadata: { contentType: 'application/json' },
  });
  return true;
}

/** One expired receipt-day per cron, at most 1000 data deletions. The reservation counter
 * is the durable deletion manifest, including stores interrupted before their index update.
 */
export async function cleanupLinked(env: Env, now: number): Promise<void> {
  const oldest = await env.LAB.list({ prefix: 'private/linked-capacity/', limit: 1 });
  const first = oldest.objects[0];
  if (!first) return;
  const day = first.key.slice('private/linked-capacity/'.length, -5);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day >= dayOf(now - LINKED_LIMITS.retentionDays * 86400000)) return;
  const body = await env.LAB.get(first.key);
  if (!body) return;
  const state = await body.json<{ bytes: number; records: Record<string, number> }>();
  const entries = Object.entries(state.records);
  const removed = entries.slice(0, 1000);
  if (removed.length) await env.LAB.delete(removed.map(([key]) => key));
  if (entries.length > removed.length) {
    await env.LAB.put(
      first.key,
      JSON.stringify({ bytes: state.bytes, records: Object.fromEntries(entries.slice(1000)) }),
      { onlyIf: { etagMatches: body.etag } },
    );
  } else {
    await env.LAB.delete(linkedIndexKey(day));
    await env.LAB.delete(first.key);
  }
}

/**
 * Makes a refused linked record visible. Every refusal logs its reason code, plus the game id when the id is
 * slug-shaped and not id-shaped (no player, session or run id, no payload). A record for a game the lab does not list also raises one
 * Error with a fixed message, so Cloudflare Issues groups every such refusal into one issue, which starts the
 * project's issue routine (games workers/OBSERVABILITY.md). A page sending under an unregistered slug loses play.
 */
export function refusedLinked(error: string, text: string): void {
  let game: string | undefined;
  try {
    // Text the size and depth guard refused is not parsed here either. A value with a long hex run is an id sent
    // in the wrong field, not a game name, and is left out.
    const raw = (text && boundedRunJson(text) ? JSON.parse(text) : null) as { game?: unknown } | null;
    if (typeof raw?.game === 'string' && /^[a-z0-9-]{1,40}$/.test(raw.game) && !/[a-f0-9]{16}/.test(raw.game))
      game = raw.game;
  } catch {}
  console.warn(JSON.stringify({ lab: 'linked-refused', error, ...(game ? { game } : {}) }));
  if (error === 'bad game' && game)
    console.error(new Error('Lab refused a record for a game it does not list (see LAB_PROTOTYPES)'));
}

/**
 * Makes a failed lab POST visible in Workers Logs: the route, the error's name and its message, with any
 * 32-hex id (player, session, run, record) replaced, so a binding error that quotes an object key logs no id.
 */
export function postFailed(route: string, err: unknown): void {
  const name = err instanceof Error ? err.name : typeof err;
  const message = (err instanceof Error ? err.message : String(err))
    .replace(/[0-9a-f]{32}/gi, '<id>')
    .slice(0, 300);
  console.error(JSON.stringify({ lab: 'post-failed', route, name, message }));
}

async function postLinked(req: Request, env: Env, origin: string | null): Promise<Response> {
  const deadline = Date.now() + CAS_BUDGET_MS;
  if (!(await env.EVENTS_LIMIT.limit({ key: limitKey(req, 'linked') })).success)
    return reply(429, null, origin);
  const globalLimit = await env.EVENTS_ALL.limit({ key: 'linked' });
  if (Number(req.headers.get('Content-Length') ?? 0) > LINKED_LIMITS.compressed)
    return reply(413, null, origin);
  const bytes = await readCapped(req.body, LINKED_LIMITS.compressed);
  if (!bytes) return reply(413, null, origin);
  let text: string;
  try {
    const inflated = await readCapped(
      new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')),
      LINKED_LIMITS.inflated,
    );
    if (!inflated) return reply(413, null, origin);
    text = new TextDecoder('utf-8', { fatal: true }).decode(inflated);
  } catch {
    refusedLinked('Expected gzip-compressed JSON.', '');
    return reply(400, { error: 'Expected gzip-compressed JSON.' }, origin);
  }
  const now = Date.now();
  const parsed = parseLinked(text, now);
  if (!parsed.ok) {
    refusedLinked(parsed.error, text);
    return reply(400, { error: parsed.error }, origin);
  }
  const record = parsed.record;
  // A note is an explicit submission, including pending notes from older clients.
  // Privacy signals still suppress every kind of automatic recording.
  if (record.kind !== 'note' && privacySignal(req.headers) && !record.privacyOverride)
    return reply(204, null, origin);
  const day = dayOf(now);
  const useLedger = day >= (env.LEDGER_FROM ?? ledgerCutover.day);
  // A separate fallback counter for a current day would let the two paths overspend the same byte ceiling.
  if (useLedger && !env.LEDGER) return linkedAdmissionReply('capacity_busy', origin, now);
  if (!useLedger && !globalLimit.success) return reply(429, null, origin);
  const key = linkedKey(record);
  const { data: _data, v: _v, privacyOverride: _override, ...fields } = record;
  const canonical = JSON.stringify(record);
  // Content IDs survive a reload; timestamp changes alone must not duplicate a snapshot.
  const { at: _at, ...identity } = record;
  const digest = [
    ...new Uint8Array(
      await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(identity))),
    ),
  ]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const head = () => (env.LAB.head ?? env.LAB.get).call(env.LAB, key);
  let object = await head();
  let queue = !globalLimit.success;
  if (!object) {
    const stored = await new Response(
      new Blob([canonical]).stream().pipeThrough(new CompressionStream('gzip')),
    ).arrayBuffer();
    const size = stored.byteLength;
    const entry = JSON.stringify({ ...fields, key, size });
    // Include the index entry. Leave room for its delimiter and numeric fields if a racing retry wins.
    const footprint = size + new TextEncoder().encode(entry).byteLength + 32;
    const admit = () =>
      ledger<Admission>(env, {
        op: 'prepare',
        day,
        key,
        size: footprint,
        maxObjects: LINKED_LIMITS.dailyObjects,
        maxBytes: LINKED_LIMITS.dailyBytes,
        hardObjects: LINKED_LIMITS.hardDailyObjects,
        entry,
        digest,
        at: now,
        queued: queue,
      });
    let admission = useLedger
      ? await ledgerOr(admit, 'capacity_busy' as const, 'prepare')
      : await reserveLinked(env, day, key, size, undefined, undefined, deadline);
    if (useLedger && admission === 'capacity_busy') {
      // A restarted object needs a fresh stub. Repeating the reservation is idempotent.
      queue = true;
      admission = await ledgerOr(admit, 'capacity_busy' as const, 'prepare');
    }
    if (admission === 'conflict')
      return reply(409, { error: 'Record ID already has different content.' }, origin);
    if (admission !== 'ok' && admission !== 'queued') return linkedAdmissionReply(admission, origin, now);
    queue = admission === 'queued';
    const result = await env.LAB.put(key, stored, {
      onlyIf: { etagDoesNotMatch: '*' },
      httpMetadata: { contentType: 'application/gzip' },
      customMetadata: {
        digest,
        ...(useLedger ? { preparedAt: String(now) } : {}),
        ...(record.runSource ? { runSource: record.runSource } : {}),
        indexDay: day,
        id: record.id,
        player: record.player,
        session: record.session,
        runId: record.runId,
        game: record.game,
        kind: record.kind,
        at: String(record.at),
      },
    });
    object = result ?? (await head());
  }
  if (!object || object.customMetadata?.digest !== digest)
    return reply(409, { error: 'Record ID already has different content.' }, origin);
  const indexDay = object.customMetadata.indexDay;
  if (!indexDay || !/^\d{4}-\d{2}-\d{2}$/.test(indexDay)) return reply(503, null, origin);
  const storedSize = object.size;
  const entry: LinkedMeta = { ...fields, at: Number(object.customMetadata.at), key, size: storedSize };
  const inLedger = ledgerDay(env, indexDay);
  const preparedAt = Number(object.customMetadata.preparedAt);
  const canQueue = () => inLedger && Date.now() - preparedAt < PENDING_HOUR_MS;
  const queued = () => reply(200, { ok: true, id: record.id, queued: true }, origin);
  const busy = () => (canQueue() ? queued() : linkedAdmissionReply('capacity_busy', origin, now));
  if (canQueue() && (queue || Date.now() >= deadline)) return queued();

  // Keep the recovery ticket until the receipt day is discoverable and the ledger has the entry.
  const directory = () => publishLinkedDay(env.LAB, indexDay, (attempt) => casRetry(attempt, deadline));
  if (inLedger && !(await ledgerOr(directory, false, 'directory'))) return busy();
  if (canQueue() && Date.now() >= deadline) return queued();
  const indexed = inLedger
    ? await ledgerOr(
        () =>
          ledger<boolean>(env, {
            op: 'index',
            day: indexDay,
            key,
            size: storedSize,
            entry: JSON.stringify(entry),
          }),
        false,
        'index',
      )
    : await indexLinked(env, indexDay, entry, deadline);
  if (!indexed || (!inLedger && !(await directory()))) return busy();
  if (!(await projectLinkedEvents(env, record, indexDay, deadline)))
    return reply(503, { error: 'Event storage is full or busy today.' }, origin);
  return reply(200, { ok: true, id: record.id }, origin);
}

type RunMeta = { key: string; size: number } & Record<string, string | number>;

const INDEX_SIZE = 5000;

async function writeRunIndex(env: Env, index: RunMeta[]): Promise<void> {
  await env.LAB.put(keys.runIndex, JSON.stringify({ v: 1, runs: index.slice(0, INDEX_SIZE) }), {
    httpMetadata: { contentType: 'application/json' },
  });
}

/** After an upload: put the new run first in the private index, without listing the bucket. */
async function addToRunIndex(env: Env, entry: RunMeta): Promise<void> {
  const body = await env.LAB.get(keys.runIndex);
  const old = body ? ((await body.json<{ runs?: RunMeta[] }>()).runs ?? []) : [];
  await writeRunIndex(env, [entry, ...old.filter((r) => r.key !== entry.key)]);
}

/**
 * The private run index the owner's local script reads (wrangler cannot list a bucket): the newest 5000.
 * Each page is merged by its R2 upload timestamp before retaining the newest INDEX_SIZE.
 */
async function rebuildRunIndex(env: Env): Promise<void> {
  const key = 'private/index-progress.json';
  const body = await env.LAB.get(key);
  const state = body
    ? await body.json<{ cursor?: string; newest: (RunMeta & { uploaded: number })[]; complete?: boolean }>()
    : { newest: [] };
  if (state.complete) {
    state.newest = [];
    state.cursor = undefined;
  }
  const page = await env.LAB.list({
    prefix: 'runs/',
    cursor: state.cursor,
    limit: 1000,
    include: ['customMetadata'],
  });
  const newest = [
    ...state.newest,
    ...page.objects.map((o) => ({
      key: o.key,
      size: o.size,
      ...(o.customMetadata ?? {}),
      uploaded: o.uploaded.getTime(),
    })),
  ]
    .sort((a, b) => b.uploaded - a.uploaded || a.key.localeCompare(b.key))
    .slice(0, INDEX_SIZE);
  const saved = await env.LAB.put(
    key,
    JSON.stringify({ newest, ...(page.truncated ? { cursor: page.cursor } : {}), complete: !page.truncated }),
    {
      onlyIf: body ? { etagMatches: body.etag } : { etagDoesNotMatch: '*' },
    },
  );
  if (!saved) return;
  if (!page.truncated) {
    await writeRunIndex(
      env,
      newest.map(({ uploaded: _uploaded, ...entry }) => entry),
    );
    // Keep a complete checkpoint until the next invocation so concurrent writers cannot recreate from an old page.
  }
}

/** Grace period before reads can be finalized: all old-deployment requests have finished by then. */
const RAW_DAYS = 2;
/** Accepted batches and retained session checkpoints stay bounded; capacity exceeds normal small-lab traffic. */
const EVENT_BATCHES_PER_DAY = 1000;
/** Anonymous batches stop once the shared day counter reaches this, so the rest stays for linked event records.
 * No current client sends anonymous batches; without this share, forged ones could fill the day (security review 2026-11-30). */
const ANONYMOUS_EVENT_BATCHES_PER_DAY = 200;
const RAW_READS_PER_CRON = 24;

type PreviewBudget = { left: number };
type Aggregate = DayAggregate & { sampled?: boolean; finalized?: boolean };

/** Request-only preview: at most ten raw GETs across the whole window; never writes a final aggregate. */
async function dayAggregate(
  env: Env,
  day: string,
  previous: Aggregate | null,
  budget: PreviewBudget,
  deadline: number,
): Promise<Aggregate> {
  if (Date.now() >= deadline) throw new Error('lab rebuild timed out');
  const page = await env.LAB.list({ prefix: keys.dayPrefix(day), limit: Math.max(1, budget.left) });
  if (!page.objects.length && previous) return previous;
  const acc = dayAccumulator(day);
  const objects = page.objects.slice(0, budget.left);
  budget.left -= objects.length;
  const bodies = await Promise.all(
    objects.map(async (o) => {
      const b = await env.LAB.get(o.key);
      return b ? b.json<StoredBatch>() : null;
    }),
  );
  for (const b of bodies) if (b) acc.add(b);
  return {
    ...acc.finish(),
    ...(page.truncated || objects.length < page.objects.length ? { sampled: true } : {}),
  };
}

type Progress = { done?: boolean; cursor?: string; complete?: boolean; snapshot: DaySnapshot };
const scanKey = 'private/cleanup-scan.json';
/**
 * Each invocation advances one day by at most 24 batches. Checkpoints retain session IDs privately until
 * the complete aggregate and all raw deletions finish. CAS prevents duplicate consumption by cron races.
 * Legacy days above the admission bound remain raw, are marked deferred, and do not block later days.
 */
export async function cleanup(env: Env, now: number): Promise<number> {
  const scan = await env.LAB.get(scanKey);
  const position = scan ? await scan.json<{ cursor?: string; after?: string }>() : {};
  const days = await env.LAB.list({ prefix: 'ev/', delimiter: '/', cursor: position.cursor, limit: 1000 });
  const prefix = days.delimitedPrefixes?.find((p) => !position.after || p > position.after);
  const advance = async () => {
    await env.LAB.put(scanKey, JSON.stringify({ cursor: position.cursor, after: prefix }));
  };
  if (!prefix) {
    await env.LAB.put(scanKey, JSON.stringify(days.truncated ? { cursor: days.cursor } : {}));
    return 0;
  }
  const day = prefix.split('/')[1];
  if (!day || (Date.parse(dayOf(now)) - Date.parse(day)) / 86_400_000 < RAW_DAYS) {
    await env.LAB.put(scanKey, '{}');
    return 0;
  }
  if (await env.LAB.get(`private/deferred/${day}.json`)) {
    await advance();
    return 0;
  }
  const aggregateBody = await env.LAB.get(keys.dayAggregate(day));
  const aggregate = aggregateBody ? await aggregateBody.json<Aggregate>() : null;
  const progressKey = `private/aggregation/${day}.json`;
  if (!aggregate?.finalized) {
    const body = await env.LAB.get(progressKey);
    const progress: Progress = body
      ? await body.json<Progress>()
      : { snapshot: { batches: 0, sessions: [] } };
    if (progress.done) return 0;
    if (!progress.complete) {
      const page = await env.LAB.list({ prefix, cursor: progress.cursor, limit: RAW_READS_PER_CRON });
      if (progress.snapshot.batches + page.objects.length > EVENT_BATCHES_PER_DAY) {
        await env.LAB.put(
          `private/deferred/${day}.json`,
          JSON.stringify({
            day,
            reason: 'legacy day exceeds 1000-batch processing bound; raw data retained for offline recovery',
          }),
        );
        await env.LAB.put(progressKey, JSON.stringify({ done: true }));
        await advance();
        return 0;
      }
      const acc = dayAccumulator(day, progress.snapshot);
      for (let at = 0; at < page.objects.length; at += 6) {
        const batches = await Promise.all(
          page.objects.slice(at, at + 6).map(async (o) => {
            const b = await env.LAB.get(o.key);
            return b ? b.json<StoredBatch>() : null;
          }),
        );
        for (const b of batches) if (b) acc.add(b);
      }
      progress.snapshot = acc.snapshot();
      progress.complete = !page.truncated;
      progress.cursor = page.truncated ? page.cursor : undefined;
      const saved = await env.LAB.put(progressKey, JSON.stringify(progress), {
        onlyIf: body ? { etagMatches: body.etag } : { etagDoesNotMatch: '*' },
      });
      if (!saved || !progress.complete) return 0;
    }
    const final = { ...dayAccumulator(day, progress.snapshot).finish(), finalized: true };
    const stored = await env.LAB.put(keys.dayAggregate(day), JSON.stringify(final), {
      onlyIf: aggregateBody ? { etagMatches: aggregateBody.etag } : { etagDoesNotMatch: '*' },
      httpMetadata: { contentType: 'application/json' },
    });
    if (!stored) return 0;
  }
  // Clear session IDs before deleting any raw data. Keep the key occupied so delayed initial CAS
  // writers cannot recreate a checkpoint after the raw prefix disappears.
  await env.LAB.put(progressKey, JSON.stringify({ done: true }));
  // One bounded delete page per invocation, after the exact final aggregate is durable.
  const raw = await env.LAB.list({ prefix, limit: 1000 });
  if (raw.objects.length) await env.LAB.delete(raw.objects.map((o) => o.key));
  if (!raw.truncated) {
    await advance();
  }
  return raw.objects.length;
}

type Live = { commit?: string; framework?: string; app?: string; dirty?: boolean } | null;

async function liveRelease(env: Env, href: string): Promise<Live> {
  try {
    const res = href.startsWith('http')
      ? await fetch(
          new URL(
            ['play.adamwhite.work', 'pocketpicnic.party'].includes(new URL(href).hostname)
              ? `/${new URL(href).pathname.split('/').filter(Boolean)[0]}/release.json`
              : '/release.json',
            href,
          ).toString(),
          { cf: { cacheTtl: 300 } } as RequestInit,
        )
      : await env.ASSETS.fetch('https://human.adamwhite.work/release.json');
    if (!res.ok) return null;
    const r = (await res.json()) as Record<string, unknown>;
    return {
      commit: typeof r.commit === 'string' ? r.commit.slice(0, 12) : undefined,
      framework: typeof r.framework === 'string' ? r.framework : undefined,
      app: typeof r.app === 'string' ? r.app : undefined,
      dirty: typeof r.dirty === 'boolean' ? r.dirty : undefined,
    };
  } catch {
    return null;
  }
}

const WINDOW_DAYS = 7;
// A public request can read the private index only up to a bounded size, and never reads replay payloads.
const MAX_LINKED_INDEX_BYTES = 8 * 1024 * 1024;
let cached: { at: number; body: string } | undefined;
let building: Promise<string> | undefined;

async function countLinkedRuns(
  env: Env,
  day: string,
  seen: Set<string>,
  runsByGame: Record<string, number>,
): Promise<boolean> {
  const index = await env.LAB.get(linkedIndexKey(day));
  if (!index) return true;
  if (index.size > MAX_LINKED_INDEX_BYTES) {
    await index.body?.cancel();
    return false;
  }
  const manifest = await index.json<{ records?: LinkedMeta[] }>().catch(() => null);
  if (!Array.isArray(manifest?.records)) return false;
  let complete = true;
  for (const record of manifest.records) {
    if (!record || typeof record !== 'object') {
      complete = false;
      continue;
    }
    const { kind, game, player, session, runId, runSource } = record;
    // Runs labelled as automated (declared or reported by the browser) are tests, not play.
    if (kind !== 'run' || runSource === 'agent') continue;
    if (
      typeof game !== 'string' ||
      typeof player !== 'string' ||
      typeof session !== 'string' ||
      typeof runId !== 'string'
    ) {
      complete = false;
      continue;
    }
    // A playthrough can have multiple snapshots, each with several records, across receipt days.
    const key = `${player}/${game}/${session}/${runId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    runsByGame[game] = (runsByGame[game] ?? 0) + 1;
  }
  return complete;
}

async function buildData(env: Env, deadline: number): Promise<string> {
  const now = Date.now();
  const today = dayOf(now);
  const days = lastDays(now, WINDOW_DAYS);
  const newestFirst = [...days].reverse();
  const storedAggregates = await Promise.all(
    newestFirst.map(async (day) => (await env.LAB.get(keys.dayAggregate(day)))?.json<Aggregate>()),
  );
  // Every game served here shares one release file.
  const releaseKey = (href: string) => (href.startsWith('http') ? href : '/');
  const releasePaths = [...new Set(LAB_GAMES.map((g) => releaseKey(g.href)))];
  const aggs = [];
  // Per day: aggregate GET, legacy run LIST and linked index GET. An unfinished day also lists event batches.
  // The deferred list and each distinct release fetch must fit alongside the preview's raw event GETs.
  const fixedRequests = 3 * days.length + storedAggregates.filter((a) => !a?.finalized).length + 1;
  const previewBudget = {
    left: Math.min(10, Math.max(0, 49 - fixedRequests - releasePaths.length)),
  };
  for (const [i, day] of newestFirst.entries()) {
    const previous = storedAggregates[i] ?? null;
    aggs.push(
      previous?.finalized ? previous : await dayAggregate(env, day, previous, previewBudget, deadline),
    );
  }
  const events = mergeAggregates(aggs);
  const since = days[0] ?? today;
  const runsByGame: Record<string, number> = Object.create(null);
  const linkedSeen = new Set<string>();
  let sampledRuns = false;
  for (const d of days) {
    const page = await env.LAB.list({ prefix: `runs/${d}/`, limit: 1000, include: ['customMetadata'] });
    sampledRuns ||= page.truncated;
    for (const r of page.objects) {
      const game = r.customMetadata?.game;
      if (game) runsByGame[game] = (runsByGame[game] ?? 0) + 1;
    }
    if (!(await countLinkedRuns(env, d, linkedSeen, runsByGame))) sampledRuns = true;
  }
  const deferred = await env.LAB.list({ prefix: 'private/deferred/', limit: 1000 });
  const deferredDays = deferred.objects.map((o) => o.key.split('/').at(-1)?.replace('.json', ''));
  const lives = new Map(
    await Promise.all(releasePaths.map(async (href) => [href, await liveRelease(env, href)] as const)),
  );
  const games = LAB_GAMES.map((g) => {
    const e = events[g.id];
    return {
      ...g,
      live: lives.get(releaseKey(g.href)) ?? null,
      telemetry: e
        ? {
            sessions: e.sessions,
            ended: e.ended,
            minutes: e.minutes,
            milestones: top(
              Object.fromEntries(
                Object.entries(e.milestones).filter(([name]) => declaredLabel(g.id, 'ms', name)),
              ),
              12,
            ),
            quits: top(
              Object.fromEntries(
                Object.entries(e.quits).filter(
                  ([name]) => name === '(no screen named)' || declaredLabel(g.id, 'scr', name),
                ),
              ),
              6,
            ),
            errors: top(e.errors, 6),
            viewports: e.viewports,
            builds: top(e.builds, 4),
          }
        : null,
      runs: runsByGame[g.id] ?? 0,
    };
  });
  return JSON.stringify({
    v: 1,
    about:
      'Human Framework game lab. Public aggregates and triaged quotes only; raw runs and notes are private. Privacy: https://human.adamwhite.work/lab/privacy/',
    generated: new Date(now).toISOString().slice(0, 16),
    window: {
      days: WINDOW_DAYS,
      from: since,
      to: today,
      sampled: sampledRuns || deferredDays.length > 0 || aggs.some((a) => 'sampled' in a),
      deferredDays,
    },
    curatedAt: curated.generated,
    games,
    lessons: curated.lessons,
    asks: curated.asks,
    ledger: curated.ledger,
    hfRequests: curated.hfRequests,
    totals: {
      sessions: Object.values(events).reduce((n, g) => n + g.sessions, 0),
      runs: Object.values(runsByGame).reduce((n, r) => n + r, 0),
      feedback: curated.ledger.length,
    },
  });
}

/**
 * data.json is rebuilt at most every five minutes per Worker instance, by one request at a time; others get
 * the previous copy meanwhile, or wait for the one rebuild in flight.
 */
async function getData(env: Env, ctx: Ctx): Promise<Response> {
  if (!cached || Date.now() - cached.at > 5 * 60_000) {
    if (!building) {
      let timer: ReturnType<typeof setTimeout>;
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('lab rebuild timed out')), 20_000);
      });
      building = Promise.race([buildData(env, Date.now() + 20_000), timeout]).finally(() => {
        clearTimeout(timer);
        building = undefined;
      });
    }
    if (cached) {
      // Serve the previous copy now; keep the instance alive until the rebuild has finished.
      ctx.waitUntil(
        building.then(
          (body) => {
            cached = { at: Date.now(), body };
          },
          () => {},
        ),
      );
    } else {
      cached = { at: Date.now(), body: await building };
    }
  }
  return new Response(cached.body, {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
      'Access-Control-Allow-Origin': '*',
      'Cross-Origin-Resource-Policy': 'cross-origin',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export default {
  async fetch(req: Request, env: Env, ctx: Ctx): Promise<Response> {
    const url = new URL(req.url);
    const origin = req.headers.get('Origin');
    if (url.pathname === '/lab/api/wai-budget') return dailyAdmission(req, env);
    if (url.pathname === '/lab/api/translate') {
      if (origin !== 'https://human.adamwhite.work') return reply(403, null, null);
      if (req.method === 'OPTIONS') return reply(204, null, origin);
      if (req.method !== 'POST') return reply(405, null, origin, { Allow: 'POST, OPTIONS' });
      try {
        const bytes = await readCapped(req.body, 12_000);
        if (!bytes) return reply(413, null, origin);
        const result = await translate(
          JSON.parse(new TextDecoder().decode(bytes)),
          env,
          translationAddress(req),
        );
        return reply(result.status, result.body, origin);
      } catch {
        return reply(503, { error: 'Translation unavailable. Choose from the menu.' }, origin);
      }
    }
    if (url.pathname === '/lab/data.json') {
      if (req.method !== 'GET' && req.method !== 'HEAD') return reply(405, null, null, { Allow: 'GET' });
      try {
        return await getData(env, ctx);
      } catch {
        return reply(503, { error: 'lab data unavailable' }, null);
      }
    }
    if (
      url.pathname === '/lab/api/events' ||
      url.pathname === '/lab/api/run' ||
      url.pathname === '/lab/api/linked'
    ) {
      if (!allowedOrigin(origin)) return reply(403, { error: 'origin not allowed' }, null);
      if (req.method === 'OPTIONS') return reply(204, null, origin);
      if (req.method !== 'POST') return reply(405, null, origin, { Allow: 'POST, OPTIONS' });
      try {
        if (url.pathname === '/lab/api/linked') {
          // The storage chain (R2 put, day index, directory) must finish even if the phone drops the connection
          // mid-request: work tied only to the request is cancelled on disconnect. The reply still waits for the
          // result, so refusals stay visible to the client, and a retry of the same record is idempotent (games lab-efi).
          const stored = postLinked(req, env, origin);
          ctx.waitUntil(stored.catch(() => {}));
          return await stored;
        }
        return url.pathname === '/lab/api/events'
          ? await postEvents(req, env, origin)
          : await postRun(req, env, origin, ctx);
      } catch (err) {
        postFailed(url.pathname, err);
        return reply(500, { error: 'The notebook could not store this.' }, origin);
      }
    }
    return env.ASSETS.fetch(req);
  },

  /** Every ten minutes: one bounded retention step and one private-index page. */
  async scheduled(_event: unknown, env: Env, ctx: Ctx): Promise<void> {
    const now = Date.now();
    // Each step runs on its own: a step that keeps failing must not stop the others, above all the 180-day
    // deletion of linked records that the privacy page promises.
    const steps: [string, () => Promise<unknown>][] = [
      ['cleanup', () => cleanup(env, now)],
      ['run-index', () => rebuildRunIndex(env)],
      ['linked-directory', () => linkedDirectory(env, now)],
      ['linked-retention', () => cleanupLinked(env, now)],
    ];
    ctx.waitUntil(
      (async () => {
        for (const [name, step] of steps)
          await step().catch((err: unknown) => postFailed(`cron:${name}`, err));
      })(),
    );
  },
};
