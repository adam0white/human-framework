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
type LedgerBucket = {
  head?(key: string): Promise<{ etag: string } | null>;
  get(key: string): Promise<{ etag: string; json<T>(): Promise<T> } | null>;
  put(
    key: string,
    value: ReadableStream | Uint8Array | string,
    options?: { httpMetadata?: { contentType?: string } },
  ): Promise<{ etag: string } | null>;
  delete(keys: string | string[]): Promise<void>;
};
export type LedgerEnv = { LAB: LedgerBucket };

export type Admission = 'ok' | 'daily_capacity' | 'capacity_unavailable';
export type LedgerCall =
  | { op: 'admit'; day: string; key: string; size: number; maxObjects: number; maxBytes: number }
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
const HEAD = '{"v":2,"records":[';
const TAIL = ']}';

const indexKey = (day: string) => `private/linked-index/${day}.json`;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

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
    if (call.op === 'admit') result = this.admit(call);
    else if (call.op === 'index') result = this.index(call);
    else if (call.op === 'events') result = this.events(call.max);
    else return new Response('bad op', { status: 400 });
    // Every day with a record gets an alarm (flush or retention) before the call is answered.
    await this.schedule();
    return Response.json(result);
  }

  /** Receipt-day budget. Same key and size again is free; same key with another size is refused. */
  private admit(call: Extract<LedgerCall, { op: 'admit' }>): Admission {
    const row = this.sql.exec('SELECT size FROM rec WHERE key = ?', call.key).toArray()[0];
    if (row) return row.size === call.size ? 'ok' : 'capacity_unavailable';
    const count = this.num('count');
    const bytes = this.num('bytes');
    if (count >= call.maxObjects || bytes + call.size > call.maxBytes) return 'daily_capacity';
    this.sql.exec('INSERT INTO rec (key, size) VALUES (?, ?)', call.key, call.size);
    this.setMeta('count', count + 1);
    this.setMeta('bytes', bytes + call.size);
    return 'ok';
  }

  /** Adds a stored record's entry once. A key admitted under no row (lost reservation) is added and counted. */
  private index(call: Extract<LedgerCall, { op: 'index' }>): true {
    const row = this.sql.exec('SELECT iseq FROM rec WHERE key = ?', call.key).toArray()[0];
    if (row && row.iseq !== null) return true;
    if (!row) {
      this.sql.exec('INSERT INTO rec (key, size) VALUES (?, ?)', call.key, call.size);
      this.setMeta('count', this.num('count') + 1);
      this.setMeta('bytes', this.num('bytes') + call.size);
    }
    const iseq = this.num('iseq') + 1;
    this.sql.exec(
      'UPDATE rec SET entry = ?, iseq = ?, ilen = ? WHERE key = ?',
      call.entry,
      iseq,
      new TextEncoder().encode(call.entry).byteLength,
      call.key,
    );
    this.setMeta('iseq', iseq);
    return true;
  }

  /** The day's event-batch counter, shared by anonymous batches (max 200) and linked projections (max 1,000). */
  private events(max: number): 'ok' | 'full' {
    const used = this.num('events');
    if (used >= max) return 'full';
    this.setMeta('events', used + 1);
    return 'ok';
  }

  private expireAt(): number {
    return Date.parse(`${this.meta('day')}T00:00:00Z`) + (RETENTION_DAYS + 1) * 86_400_000;
  }

  /** Next alarm: a flush soon after unflushed entries, otherwise the day's retention deadline. */
  private async schedule(): Promise<void> {
    const pending = this.num('iseq') - this.num('flushed');
    const next =
      pending > 0 ? Date.now() + Math.min(FLUSH_MAX_MS, FLUSH_MIN_MS + this.num('iseq')) : this.expireAt();
    if (this.alarmAt === undefined) this.alarmAt = await this.state.storage.getAlarm();
    // Keep an earlier alarm; it reschedules itself when it runs.
    if (this.alarmAt !== null && this.alarmAt <= next) return;
    await this.setAlarm(next);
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
      if (Date.now() >= this.expireAt()) {
        if (!(await this.purgeStep())) await this.setAlarm(Date.now() + 1_000);
        return;
      }
      await this.flush();
    } catch (err) {
      console.error(
        JSON.stringify({
          lab: 'ledger-alarm-failed',
          message: String(err).replace(/[0-9a-f]{32}/gi, '<id>'),
        }),
      );
      await this.setAlarm(Date.now() + 60_000);
      return;
    }
    await this.schedule();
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
      const put = this.env.LAB.put(indexKey(day), readable, options);
      const writer = writable.getWriter();
      for (const chunk of pages) await writer.write(chunk);
      await writer.close();
      written = await put;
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
    this.setMeta('flushed', upTo);
    this.setMeta('etag', written?.etag ?? null);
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
