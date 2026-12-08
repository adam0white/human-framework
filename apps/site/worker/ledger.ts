/**
 * LinkedLedger: one SQLite-backed Durable Object per UTC receipt day (name = the day), for linked records received
 * on or after `ledgerCutover.day`. It replaces three site-wide R2 objects that every record read and rewrote whole
 * under compare-and-swap: the day's admission counter (`private/linked-capacity/<day>.json`), the day's index
 * (`private/linked-index/<day>.json`) and the day's event-batch counter (`private/event-capacity/<day>.json`).
 * At 20 concurrent writers 11-38 % of records got 503 `capacity_busy` locally, and each write slowed as the day
 * index grew (games docs/launch-readiness.md, "Spike measurements"). Here admission, indexing and the event counter
 * are single SQLite statements in one object: no CAS loop, and each costs the same whatever the day already holds.
 *
 * Readers do not change: the object writes the whole day index to the same R2 key and shape
 * (`{v:2, records:[...]}`), from an alarm a few seconds after new entries, streamed row by row so a 100,000-entry
 * day is never held in memory. The R2 day index may lag the ledger by up to FLUSH_MAX_MS.
 *
 * The byte reservation also records a recovery ticket before the Worker writes the canonical R2 object. An alarm
 * indexes queued objects in place. The same object key is used across receipt days and across both intake paths.
 *
 * Retention: the object's own alarm deletes the day's linked objects, its R2 index and all of its storage once the
 * day is older than LINKED_LIMITS.retentionDays (the same rule as `cleanupLinked` for earlier days). The alarm
 * handler never throws; on an error it tries again a minute later, so the chain of alarms does not break.
 *
 * Calls arrive as POST JSON `{op, day, ...}` through `stub.fetch` (no RPC base class, so the module stays plain
 * TypeScript and the Map-backed tests can run it). Ids live here only as R2 object keys and index entries, the same
 * data the R2 index holds.
 */

type SqlValue = string | number | null;
export type LedgerSql = {
  exec(query: string, ...bindings: SqlValue[]): { toArray(): Record<string, SqlValue>[] };
};
export type LedgerState = {
  storage: {
    sql: LedgerSql;
    getAlarm(): Promise<number | null>;
    setAlarm(at: number): Promise<void>;
    deleteAlarm(): Promise<void>;
    deleteAll(): Promise<void>;
  };
};
type RecordObject = { etag: string; size: number; uploaded: Date; customMetadata?: Record<string, string> };
type LedgerBucket = {
  head?(key: string): Promise<RecordObject | null>;
  get(key: string): Promise<(RecordObject & { json<T>(): Promise<T> }) | null>;
  put(
    key: string,
    value: ReadableStream | Uint8Array | string,
    options?: {
      httpMetadata?: { contentType?: string };
      onlyIf?: { etagMatches?: string; etagDoesNotMatch?: string };
    },
  ): Promise<{ etag: string } | null>;
  delete(keys: string | string[]): Promise<void>;
};
export type LedgerEnv = { LAB: LedgerBucket };

export type Admission = 'ok' | 'queued' | 'daily_capacity' | 'capacity_unavailable' | 'conflict';
// Size is the byte reservation, including the eventual index entry on prepare calls.
type Reservation = { day: string; key: string; size: number; maxObjects: number; maxBytes: number };
export type LedgerCall =
  | (Reservation & { op: 'admit' })
  | (Reservation & {
      op: 'prepare';
      entry: string;
      digest: string;
      at: number;
      queued: boolean;
      hardObjects?: number;
    })
  | { op: 'index'; day: string; key: string; size: number; entry: string }
  | { op: 'events'; day: string; max: number };

/** First receipt day kept by the ledger. Earlier days keep the R2 counter and index. Tests move it. */
export const ledgerCutover = { day: '2026-12-02' };
export const RETENTION_DAYS = 180;
const FLUSH_MIN_MS = 5_000;
/** At 100,000 entries a flush waits about 105 s, so the whole-day rewrite stays rare as the day grows. */
const FLUSH_MAX_MS = 120_000;
const PAGE = 2_000;
const PURGE_PAGE = 1_000;
const DRAIN_PAGE = 200;
const DRAIN_MS = 5_000;
const CHECK_AGAIN_MS = 60_000;
export const PENDING_HOUR_MS = 3_600_000;
const ABANDONED_AFTER_MS = PENDING_HOUR_MS + 60_000;
const HEAD = '{"v":2,"records":[';
const TAIL = ']}';

const indexKey = (day: string) => `private/linked-index/${day}.json`;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Add a receipt day to the inbox directory. Old days remain discoverable. */
export async function publishLinkedDay(
  bucket: LedgerBucket,
  day: string,
  retry: (attempt: number) => Promise<boolean> = async () => false,
): Promise<boolean> {
  const key = 'private/linked-index.json';
  for (let attempt = 0; ; attempt++) {
    const body = await bucket.get(key);
    const old = body ? (await body.json<{ days: string[] }>()).days : [];
    if (old.includes(day)) return true;
    const days = [...new Set([...old, day])].filter((value) => DAY.test(value)).sort();
    const saved = await bucket.put(key, JSON.stringify({ v: 2, days }), {
      onlyIf: body ? { etagMatches: body.etag } : { etagDoesNotMatch: '*' },
      httpMetadata: { contentType: 'application/json' },
    });
    if (saved) return true;
    if (!(await retry(attempt))) return false;
  }
}

export class LinkedLedger {
  private sql: LedgerSql;
  /** The alarm time this instance last saw or set; undefined until read once after a restart. */
  private alarmAt: number | null | undefined;

  constructor(
    private state: LedgerState,
    private env: LedgerEnv,
  ) {
    this.sql = state.storage.sql;
    this.sql.exec(
      'CREATE TABLE IF NOT EXISTS rec (key TEXT PRIMARY KEY, size INTEGER NOT NULL, entry TEXT, iseq INTEGER, ilen INTEGER)',
    );
    this.sql.exec('CREATE INDEX IF NOT EXISTS rec_iseq ON rec (iseq) WHERE iseq IS NOT NULL');
    this.sql.exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v)');
    this.sql.exec(`CREATE TABLE IF NOT EXISTS pending (
      seq INTEGER PRIMARY KEY, key TEXT NOT NULL UNIQUE, digest TEXT NOT NULL, entry TEXT NOT NULL,
      last_at INTEGER NOT NULL, retry_at INTEGER NOT NULL
    )`);
    this.sql.exec('CREATE INDEX IF NOT EXISTS pending_retry ON pending (retry_at, seq)');
  }

  private meta(k: string): SqlValue {
    return this.sql.exec('SELECT v FROM meta WHERE k = ?', k).toArray()[0]?.v ?? null;
  }
  private num(k: string): number {
    return Number(this.meta(k) ?? 0);
  }
  private setMeta(k: string, v: SqlValue) {
    this.sql.exec('INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v', k, v);
  }

  async fetch(req: Request): Promise<Response> {
    const call = (await req.json()) as LedgerCall;
    if (!DAY.test(call.day)) return new Response('bad day', { status: 400 });
    if (this.meta('day') === null) this.setMeta('day', call.day);
    if (this.meta('day') !== call.day) return new Response('wrong day', { status: 400 });
    let result: unknown;
    if (call.op === 'admit' || call.op === 'prepare') result = this.admit(call);
    else if (call.op === 'index') result = this.index(call);
    else if (call.op === 'events') result = this.events(call.max);
    else return new Response('bad op', { status: 400 });
    // Every day with a record gets an alarm (flush or retention) before the call is answered.
    await this.schedule();
    return Response.json(result);
  }

  /** Reserve before allowing a raw write. A retry can spend only the additional bytes it might write. */
  private admit(call: Extract<LedgerCall, { op: 'admit' | 'prepare' }>): Admission {
    if (call.op === 'prepare' && this.meta('index-budget') === null) {
      // An in-progress day can already have entries from the compressed-body-only budget.
      const index = this.sql.exec(
        'SELECT coalesce(sum(ilen + 1), 0) AS bytes FROM rec WHERE iseq IS NOT NULL',
      );
      this.setMeta(
        'bytes',
        this.num('bytes') + Number(index.toArray()[0]?.bytes ?? 0) + HEAD.length + TAIL.length,
      );
      this.setMeta('index-budget', 1);
    }
    const row = this.sql
      .exec(
        'SELECT rec.size, rec.iseq, pending.digest FROM rec LEFT JOIN pending USING (key) WHERE rec.key = ?',
        call.key,
      )
      .toArray()[0];
    // Older Workers may still call admit during a rollout. They expect the original count cap and reply.
    if (call.op === 'admit' && row) return row.size === call.size ? 'ok' : 'capacity_unavailable';
    if (call.op === 'prepare' && row?.digest && row.digest !== call.digest) return 'conflict';
    const count = this.num('count');
    const bytes = this.num('bytes');
    const added = Math.max(0, call.size - Number(row?.size ?? 0));
    if (call.op === 'admit' && count >= call.maxObjects) return 'daily_capacity';
    if (call.op === 'prepare' && !row && count >= (call.hardObjects ?? Infinity)) return 'daily_capacity';
    if (added && bytes + added > call.maxBytes) return 'daily_capacity';
    if (!row) {
      this.sql.exec('INSERT INTO rec (key, size) VALUES (?, ?)', call.key, call.size);
      this.setMeta('count', count + 1);
      this.alertThresholds(1, count + 1, call.maxObjects);
    } else if (added) {
      this.sql.exec('UPDATE rec SET size = ? WHERE key = ?', call.size, call.key);
    }
    if (added) {
      this.setMeta('bytes', bytes + added);
      this.alertThresholds(2, bytes + added, call.maxBytes);
    }
    if (call.op === 'prepare' && (!row || row.iseq === null)) {
      this.sql.exec(
        `INSERT INTO pending (key, digest, entry, last_at, retry_at) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET last_at = max(last_at, excluded.last_at),
           retry_at = min(retry_at, excluded.retry_at)`,
        call.key,
        call.digest,
        call.entry,
        call.at,
        call.at,
      );
    }
    return call.op === 'prepare' && (call.queued || count >= call.maxObjects) ? 'queued' : 'ok';
  }

  private alertThresholds(metric: number, used: number, limit: number) {
    for (const threshold of [50, 80]) {
      if (used * 100 >= limit * threshold) this.alert(metric, threshold, used, limit);
    }
  }

  private alert(metric: number, threshold: number, used: number, limit: number) {
    const marker = `alert:${metric}:${threshold}`;
    if (this.meta(marker) !== null) return;
    this.setMeta(marker, 1);
    console.error('Lab linked capacity', metric, threshold, used, limit);
  }

  /** Adds a stored record's entry once. A key admitted under no row (lost reservation) is added and counted. */
  private index(call: Extract<LedgerCall, { op: 'index' }>): true {
    const row = this.sql.exec('SELECT iseq FROM rec WHERE key = ?', call.key).toArray()[0];
    if (row && row.iseq !== null) return true;
    const length = new TextEncoder().encode(call.entry).byteLength;
    if (!row) {
      this.sql.exec('INSERT INTO rec (key, size) VALUES (?, ?)', call.key, call.size);
      this.setMeta('count', this.num('count') + 1);
      this.setMeta('bytes', this.num('bytes') + call.size + (this.num('index-budget') ? length + 1 : 0));
    }
    const iseq = this.num('iseq') + 1;
    this.sql.exec(
      'UPDATE rec SET entry = ?, iseq = ?, ilen = ? WHERE key = ?',
      call.entry,
      iseq,
      length,
      call.key,
    );
    this.setMeta('iseq', iseq);
    this.sql.exec('DELETE FROM pending WHERE key = ?', call.key);
    return true;
  }

  /** The day's event-batch counter, shared by anonymous batches (max 200) and linked projections (max 1,000). */
  private events(max: number): 'ok' | 'full' {
    const used = this.num('events');
    if (used >= max) return 'full';
    this.setMeta('events', used + 1);
    return 'ok';
  }

  private async drain(now: number): Promise<void> {
    const day = String(this.meta('day'));
    const page = this.sql
      .exec(
        'SELECT key, digest, entry, last_at FROM pending WHERE retry_at <= ? ORDER BY retry_at, seq LIMIT ?',
        now,
        DRAIN_PAGE,
      )
      .toArray();
    const ready: Extract<LedgerCall, { op: 'index' }>[] = [];
    const head = this.env.LAB.head ?? this.env.LAB.get;
    const objects = await Promise.allSettled(page.map((row) => head.call(this.env.LAB, String(row.key))));
    for (const [i, row] of page.entries()) {
      const key = String(row.key);
      const read = objects[i];
      const last = Number(row.last_at);
      if (read?.status !== 'fulfilled' || !read.value) {
        // A missing payload can be an unfinished put. Retain its byte reservation even when probes stop.
        if (read?.status === 'fulfilled' && now - last >= ABANDONED_AFTER_MS) {
          this.sql.exec('DELETE FROM pending WHERE key = ? AND last_at = ?', key, last);
        } else {
          // A lookup that keeps failing also counts as an hour-old queue.
          const age = Math.floor((now - last) / 1000);
          if (read?.status !== 'fulfilled' && age >= PENDING_HOUR_MS / 1000)
            this.alert(3, PENDING_HOUR_MS / 1000, age, PENDING_HOUR_MS / 1000);
          this.sql.exec(
            'UPDATE pending SET retry_at = ? WHERE key = ? AND last_at = ?',
            now + CHECK_AGAIN_MS,
            key,
            last,
          );
        }
        continue;
      }
      const object = read.value;
      const metadata = object.customMetadata;
      if (metadata?.indexDay !== day || metadata.digest !== row.digest) {
        // The conditional put picked another receipt day or content. Only that winner may be indexed.
        this.sql.exec('DELETE FROM pending WHERE key = ? AND last_at = ?', key, last);
        continue;
      }
      const age = Math.floor((now - object.uploaded.getTime()) / 1000);
      const limit = PENDING_HOUR_MS / 1000;
      if (age >= limit) this.alert(3, limit, age, limit);
      const entry = JSON.stringify({
        ...JSON.parse(String(row.entry)),
        at: Number(metadata.at),
        size: object.size,
      });
      ready.push({ op: 'index', day, key, size: object.size, entry });
    }
    if (!ready.length) return;
    if (!(await publishLinkedDay(this.env.LAB, day)))
      throw new Error('linked directory write did not complete');
    for (const call of ready) this.index(call);
  }

  private pendingAt(): number {
    const first = this.sql.exec('SELECT retry_at FROM pending ORDER BY retry_at LIMIT 1').toArray()[0];
    return first ? Number(first.retry_at) : Infinity;
  }

  private expireAt(): number {
    return Date.parse(`${this.meta('day')}T00:00:00Z`) + (RETENTION_DAYS + 1) * 86_400_000;
  }

  /** Next alarm: the next drain or index flush, otherwise the day's retention deadline. */
  private async schedule(): Promise<void> {
    const now = Date.now();
    const flush = this.num('iseq') > this.num('flushed') ? now + this.flushDelay() : Infinity;
    const next = Math.min(flush, Math.max(now + DRAIN_MS, this.pendingAt()), this.expireAt());
    if (this.alarmAt === undefined) this.alarmAt = await this.state.storage.getAlarm();
    // Keep an earlier alarm; it reschedules itself when it runs.
    if (this.alarmAt !== null && this.alarmAt <= next) return;
    await this.setAlarm(next);
  }

  private flushDelay(): number {
    return Math.min(FLUSH_MAX_MS, FLUSH_MIN_MS + this.num('iseq'));
  }

  /** Caches the alarm time only once the durable write has succeeded: a failed write must not make a retry skip it. */
  private async setAlarm(at: number): Promise<void> {
    this.alarmAt = undefined;
    await this.state.storage.setAlarm(at);
    this.alarmAt = at;
  }

  async alarm(): Promise<void> {
    this.alarmAt = null;
    try {
      const now = Date.now();
      if (now >= this.expireAt()) {
        if (!(await this.purgeStep())) await this.setAlarm(Date.now() + 1_000);
        return;
      }
      await this.drain(now);
      if (
        this.num('iseq') > this.num('flushed') &&
        (this.pendingAt() === Infinity || now - this.num('last-flush') >= this.flushDelay())
      ) {
        await this.flush();
        this.setMeta('last-flush', now);
      }
      await this.schedule();
    } catch (err) {
      console.error(
        JSON.stringify({
          lab: 'ledger-alarm-failed',
          message: String(err).replace(/[0-9a-f]{32}/gi, '<id>'),
        }),
      );
      await this.setAlarm(Date.now() + CHECK_AGAIN_MS);
    }
  }

  /**
   * Keeps entries another writer put in the day's R2 index. The flush below rewrites that key whole, so an index
   * this object did not write last (a build without the ledger, or one deployed without its binding, indexing the
   * same day through the R2 path; see docs/lab/linked-telemetry-2026-10-22.md) would otherwise lose those entries.
   * One HEAD per flush: the R2 index is read only when its etag is not the one this object last wrote. Such an
   * index holds at most the R2 path's 20,000-entry cap, so reading it whole is bounded. An unreadable one is
   * logged and replaced, as before.
   */
  private async adoptForeignIndex(day: string): Promise<void> {
    const head = await (this.env.LAB.head ?? this.env.LAB.get).call(this.env.LAB, indexKey(day));
    if (!head || head.etag === this.meta('etag')) return;
    const body = await this.env.LAB.get(indexKey(day));
    if (!body) return;
    let records: unknown;
    try {
      records = (await body.json<{ records?: unknown }>()).records;
    } catch {}
    if (!Array.isArray(records)) {
      console.error(JSON.stringify({ lab: 'ledger-foreign-index-unreadable' }));
      return;
    }
    let adopted = 0;
    for (const r of records as { key?: unknown; size?: unknown }[]) {
      if (typeof r?.key !== 'string' || !Number.isSafeInteger(r.size)) continue;
      const known = this.sql.exec('SELECT iseq FROM rec WHERE key = ?', r.key).toArray()[0];
      if (known && known.iseq !== null) continue;
      this.index({ op: 'index', day, key: r.key, size: Number(r.size), entry: JSON.stringify(r) });
      adopted++;
    }
    if (adopted) console.warn(JSON.stringify({ lab: 'ledger-foreign-index-adopted', entries: adopted }));
  }

  /** Writes `{v:2, records:[...]}` for every entry indexed so far, page by page, to the day's R2 index key. */
  async flush(): Promise<void> {
    const day = String(this.meta('day'));
    // Before upTo is read: entries adopted here belong in this flush.
    await this.adoptForeignIndex(day);
    const upTo = this.num('iseq');
    if (upTo === 0 || upTo === this.num('flushed')) return;
    const total = this.sql
      .exec('SELECT count(*) AS n, coalesce(sum(ilen), 0) AS b FROM rec WHERE iseq <= ?', upTo)
      .toArray()[0];
    const n = Number(total?.n ?? 0);
    const length = HEAD.length + Number(total?.b ?? 0) + Math.max(0, n - 1) + TAIL.length;
    const encoder = new TextEncoder();
    const pages = function* (this: LinkedLedger) {
      yield encoder.encode(HEAD);
      let after = 0;
      let first = true;
      for (;;) {
        const rows = this.sql
          .exec(
            'SELECT iseq, entry FROM rec WHERE iseq > ? AND iseq <= ? ORDER BY iseq LIMIT ?',
            after,
            upTo,
            PAGE,
          )
          .toArray();
        if (!rows.length) break;
        after = Number(rows[rows.length - 1]?.iseq);
        const text = rows.map((r) => String(r.entry)).join(',');
        yield encoder.encode(first ? text : `,${text}`);
        first = false;
      }
      yield encoder.encode(TAIL);
    }.call(this);
    const options = { httpMetadata: { contentType: 'application/json' } };
    let written: { etag: string } | null;
    const Fixed = (globalThis as { FixedLengthStream?: new (n: number) => TransformStream })
      .FixedLengthStream;
    if (Fixed) {
      // Streamed with a declared length: R2 needs it, and the day never sits in memory whole.
      const { readable, writable } = new Fixed(length);
      const write = async () => {
        const writer = writable.getWriter();
        for (const chunk of pages) await writer.write(chunk);
        await writer.close();
      };
      [written] = await Promise.all([this.env.LAB.put(indexKey(day), readable, options), write()]);
    } else {
      // Node tests: no FixedLengthStream; join the same bytes.
      const chunks = [...pages];
      const out = new Uint8Array(chunks.reduce((s, c) => s + c.byteLength, 0));
      let at = 0;
      for (const c of chunks) {
        out.set(c, at);
        at += c.byteLength;
      }
      if (out.byteLength !== length) throw new Error('ledger flush length mismatch');
      written = await this.env.LAB.put(indexKey(day), out, options);
    }
    if (!written) throw new Error('ledger index write did not complete');
    this.setMeta('flushed', upTo);
    this.setMeta('etag', written.etag);
  }

  /** One retention page: delete up to 1,000 linked objects; when none are left, the index and all storage. */
  private async purgeStep(): Promise<boolean> {
    const keys = this.sql
      .exec('SELECT key FROM rec ORDER BY rowid LIMIT ?', PURGE_PAGE)
      .toArray()
      .map((r) => String(r.key));
    if (keys.length) {
      await this.env.LAB.delete(keys);
      for (const key of keys) this.sql.exec('DELETE FROM rec WHERE key = ?', key);
      return false;
    }
    await this.env.LAB.delete(indexKey(String(this.meta('day'))));
    await this.state.storage.deleteAlarm();
    await this.state.storage.deleteAll();
    return true;
  }
}
