/**
 * Pseudonymous, bounded background transport. JSON snapshots are split before gzip; each piece has a
 * stable content id, so retries replace no data and create no second object. IndexedDB keeps pending
 * pieces across reloads. Covers delivery, not game exports or consent to character analysis.
 */
import type { RunSource } from './run-source.ts';
import { type Build, gzip } from './util.ts';

export const LINKED_LIMITS = {
  compressed: 256 * 1024,
  inflated: 512 * 1024,
  total: 16 * 1024 * 1024,
  chunkChars: 64 * 1024,
  chunks: 128,
  queued: 256,
  queueBytes: 16 * 1024 * 1024,
  /** Automatic deliveries in flight at once. An explicit note is not counted. */
  inFlight: 2,
  /** Longest whole-queue wait after a failed delivery, including Retry-After. */
  pauseMs: 15 * 60 * 1000,
} as const;
/** Retry-After as milliseconds from now: delta seconds or an HTTP date. */
export function retryAfterMs(value: string | null, now = Date.now()): number {
  if (!value) return 0;
  const seconds = Number(value.trim());
  const ms = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(value) - now;
  return Number.isFinite(ms) ? Math.max(0, Math.min(LINKED_LIMITS.pauseMs, ms)) : 0;
}
export type LinkedKind = 'events' | 'run' | 'save' | 'logs' | 'note';
export type Link = { player: string; session: string; runId: string };
type Pending = {
  game?: string;
  kind?: LinkedKind;
  id: string;
  body: Blob;
  next: number;
  attempts: number;
  player: string;
  at: number;
};
export const randomId = () =>
  [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
const hash = async (text: string) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 32);

function database(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null);
    try {
      const request = indexedDB.open('hf-lab-pending', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('pieces', { keyPath: 'id' });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function linkedTransport(options: {
  game: string;
  runSource?: RunSource;
  preserve?: boolean;
  endpoint: string;
  link: () => Link | null;
  build: () => Build;
  override: () => boolean;
  enabled: () => boolean;
  ready?: Promise<void>;
}) {
  const pending = new Map<string, Pending>();
  const acknowledged = new Set<string>();
  const durable = new Set<string>();
  let bytes = 0;
  let blocked = false;
  let disposed = false;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let busy = false;
  let generation = 0;
  const active = new Map<AbortController, ReturnType<typeof setTimeout>>();
  const deliveries = new Map<string, { task: Promise<boolean>; explicit: boolean }>();
  // Whole-queue backoff. Any automatic failure (429, 5xx, refusal, network error)
  // pauses every automatic delivery: drain, journal replay and navigation batches.
  // A stored receipt resets the growth; the current pause still runs out.
  let pausedUntil = 0;
  let queueFailures = 0;
  let inFlight = 0;
  const waiting: (() => void)[] = [];
  const paused = () => Date.now() < pausedUntil;
  const acquire = async () => {
    // A woken waiter re-checks; a newer caller may take the slot first. Nothing leaks.
    while (inFlight >= LINKED_LIMITS.inFlight) await new Promise<void>((resolve) => waiting.push(resolve));
    inFlight++;
  };
  const release = () => {
    inFlight--;
    waiting.shift()?.();
  };
  const pause = (retryAfter = 0) => {
    queueFailures++;
    const backoff = Math.min(LINKED_LIMITS.pauseMs, 2000 * 2 ** Math.min(10, queueFailures - 1));
    const wait = Math.max(retryAfter, backoff);
    pausedUntil = Math.max(
      pausedUntil,
      Date.now() + Math.min(LINKED_LIMITS.pauseMs, wait + Math.random() * wait * 0.25),
    );
  };
  const db = database();
  const persist = async (record: Pending | string) => {
    const connection = await db;
    if (!connection) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = connection.transaction('pieces', 'readwrite');
        const store = tx.objectStore('pieces');
        if (typeof record === 'string') store.delete(record);
        else store.put(record);
        tx.oncomplete = () => {
          if (typeof record === 'string') durable.delete(record);
          else durable.add(record.id);
          resolve();
        };
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      } catch {
        resolve();
      }
    });
  };
  const remove = (record: Pending) => {
    if (pending.delete(record.id)) bytes -= record.body.size;
    void persist(record.id);
  };
  const ready = (options.ready ?? Promise.resolve())
    .then(() => db)
    .then(
      (connection) =>
        new Promise<void>((resolve) => {
          if (!connection) {
            blocked = options.preserve === true;
            return resolve();
          }
          try {
            const request = connection.transaction('pieces').objectStore('pieces').getAll();
            request.onsuccess = async () => {
              for (const record of request.result as Pending[]) {
                // Older queues omitted game and/or kind. Recover them without
                // changing the original compressed envelope or content id.
                if (record && (!record.game || !record.kind) && record.body instanceof Blob) {
                  try {
                    const envelope = (await new Response(
                      record.body.stream().pipeThrough(new DecompressionStream('gzip')),
                    ).json()) as { kind?: LinkedKind; game?: string };
                    record.kind ??= envelope.kind;
                    record.game ??= envelope.game;
                  } catch {
                    /* Keep unreadable pieces without guessing their contents or deleting them. */
                  }
                }
                if (
                  !record ||
                  typeof record.game !== 'string' ||
                  !record.game ||
                  typeof record.id !== 'string' ||
                  !(record.body instanceof Blob) ||
                  typeof record.player !== 'string' ||
                  !Number.isFinite(record.at) ||
                  !Number.isFinite(record.next) ||
                  !Number.isSafeInteger(record.attempts) ||
                  record.attempts < 0 ||
                  record.next < 0 ||
                  !['events', 'run', 'save', 'logs', 'note'].includes(record.kind ?? '')
                ) {
                  blocked = true;
                  continue;
                }
                // Count the shared journal toward admission limits, but eligible()
                // permits delivery only under the original game's preference.
                pending.set(record.id, record);
                durable.add(record.id);
                bytes += record.body.size;
              }
              resolve();
            };
            request.onerror = () => {
              blocked = true;
              resolve();
            };
          } catch {
            blocked = true;
            resolve();
          }
        }),
    );
  /** `explicit` is a player's own Send: it skips the queue pause and the in-flight cap. */
  function deliver(record: Pending, explicit = false): Promise<boolean> {
    if (disposed || !options.enabled() || !eligible(record)) return Promise.resolve(false);
    if (!explicit && paused()) return Promise.resolve(false);
    const existing = deliveries.get(record.id);
    // An explicit Send never waits behind an automatic attempt; the server dedupes by content id.
    if (existing && (existing.explicit || !explicit)) return existing.task;
    const task = (async () => {
      const epoch = generation;
      if (!explicit) {
        await acquire();
        // Another delivery may have paused the queue while this one waited.
        if (paused() || epoch !== generation || disposed || !options.enabled()) {
          release();
          return false;
        }
      }
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      active.set(controller, timeout);
      let stored = false;
      let throttle: number | undefined;
      try {
        const response = await fetch(`${options.endpoint}/linked`, {
          method: 'POST',
          body: record.body,
          headers: { 'Content-Type': 'application/gzip' },
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          mode: 'cors',
          signal: controller.signal,
        });
        if (response.status === 200) {
          const receipt = (await response.json().catch(() => null)) as { ok?: unknown; id?: unknown } | null;
          stored = receipt?.ok === true && receipt.id === record.id;
        } else throttle = retryAfterMs(response.headers.get('Retry-After'));
      } catch {
        // A network error or the 15 s timeout. A reset's abort is dropped by the epoch check below.
      } finally {
        clearTimeout(timeout);
        active.delete(controller);
        if (!explicit) release();
      }
      if (epoch !== generation) return false;
      if (stored) queueFailures = 0;
      else pause(throttle);
      // Only the Worker's stored receipt acknowledges a linked object. A privacy
      // 204 is a refusal, not a receipt. Explicit notes must survive every refusal.
      if (stored) {
        acknowledged.add(record.id);
        if (acknowledged.size > 2048) acknowledged.delete(acknowledged.values().next().value ?? '');
        remove(record);
        return true;
      }
      // An overlapping explicit Send may already have stored and removed it.
      if (!pending.has(record.id)) return false;
      record.attempts++;
      record.next =
        Date.now() + Math.min(3600000, 60000 * 2 ** Math.min(6, record.attempts - 1)) + Math.random() * 5000;
      await persist(record);
      return false;
    })();
    const entry = { task, explicit };
    deliveries.set(record.id, entry);
    void task.finally(() => {
      if (deliveries.get(record.id) === entry) deliveries.delete(record.id);
    });
    return task;
  }
  async function drain() {
    await ready;
    if (disposed || busy || blocked || !options.enabled()) return;
    if (paused()) return schedule();
    busy = true;
    const drainingGeneration = generation;
    try {
      for (const record of [...pending.values()].sort(
        (a, b) => Number(b.kind === 'note') - Number(a.kind === 'note'),
      )) {
        if (!options.enabled()) break;
        if (!eligible(record)) continue;
        if (record.next > Date.now()) continue;
        // One pass stops at its first failure; the queue pause decides when the next pass runs.
        if (!(await deliver(record))) break;
      }
    } finally {
      busy = false;
      if (drainingGeneration !== generation) void drain();
      schedule();
    }
  }
  const eligible = (record: Pending) =>
    record.game === options.game &&
    record.player === options.link()?.player &&
    (record.kind === 'note' || Date.now() - record.at <= 7 * 86400000);
  function schedule() {
    clearTimeout(retryTimer);
    retryTimer = undefined;
    if (disposed || blocked || !options.enabled()) return;
    const due = [...pending.values()].filter(eligible).map((record) => Math.max(record.next, pausedUntil));
    if (!due.length) return;
    retryTimer = setTimeout(
      () => {
        retryTimer = undefined;
        void drain();
      },
      Math.max(1, Math.min(3600000, Math.min(...due) - Date.now())),
    );
    // Timers must not keep server-side consumers alive.
    (retryTimer as unknown as { unref?: () => void }).unref?.();
  }
  const clear = () => {
    // A preference/identity reset stops delivery. Only a stored ACK retires data.
    generation++;
    clearTimeout(retryTimer);
    retryTimer = undefined;
    for (const [controller, timeout] of active) {
      clearTimeout(timeout);
      controller.abort();
    }
    active.clear();
  };
  const dispose = () => {
    disposed = true;
    clear();
    void db.then((connection) => connection?.close());
  };
  void ready.then(() => drain());
  async function send(
    kind: LinkedKind,
    data: unknown,
    captured?: Link,
    feedbackName?: string,
    confirm: boolean | 'due' = false,
    requireDurable = false,
    capturedMeta?: { build: Build; privacyOverride: boolean; at: number; runSource?: RunSource },
  ): Promise<string> {
    // An old journal with absent source stays unattributed on a marked page.
    const runSource = capturedMeta ? capturedMeta.runSource : options.runSource;
    const source = runSource === 'agent' ? { runSource } : {};
    await ready;
    const epoch = generation;
    const link = captured ?? options.link();
    if (!options.enabled() || !link) throw new Error('Lab recording is off.');
    const name = kind === 'note' ? feedbackName?.trim().slice(0, 60) : undefined;
    const text = JSON.stringify(data);
    if (text === undefined || new TextEncoder().encode(text).byteLength > LINKED_LIMITS.total)
      throw new Error('This snapshot exceeds the 16 MiB recording limit.');
    const upload = await hash(
      JSON.stringify({ ...link, ...source, game: options.game, kind, text, ...(name ? { name } : {}) }),
    );
    const pieces: unknown[] =
      kind === 'run' || kind === 'save'
        ? Array.from({ length: Math.ceil(text.length / LINKED_LIMITS.chunkChars) }, (_, index) => ({
            encoding: 'json',
            upload,
            index,
            total: Math.ceil(text.length / LINKED_LIMITS.chunkChars),
            text: text.slice(index * LINKED_LIMITS.chunkChars, (index + 1) * LINKED_LIMITS.chunkChars),
          }))
        : [data];
    if (pieces.length > LINKED_LIMITS.chunks)
      throw new Error('This snapshot exceeds the recording chunk limit.');
    const additions: Pending[] = [];
    const ids: string[] = [];
    for (const piece of pieces) {
      const id = await hash(JSON.stringify({ upload, piece }));
      ids.push(id);
      if (acknowledged.has(id) || pending.has(id)) continue;
      const at = capturedMeta?.at ?? Date.now();
      const envelope = JSON.stringify({
        v: 2,
        id,
        ...link,
        ...source,
        game: options.game,
        kind,
        at,
        build: capturedMeta?.build ?? options.build(),
        data: piece,
        ...(name ? { name } : {}),
        ...(kind === 'note' || (capturedMeta?.privacyOverride ?? options.override())
          ? { privacyOverride: true }
          : {}),
      });
      if (new TextEncoder().encode(envelope).byteLength > LINKED_LIMITS.inflated)
        throw new Error('Recording piece exceeds the server limit.');
      const body = await gzip(envelope);
      if (body.size > LINKED_LIMITS.compressed)
        throw new Error('Compressed recording piece exceeds the server limit.');
      additions.push({ game: options.game, kind, id, body, next: 0, attempts: 0, player: link.player, at });
    }
    if (epoch !== generation || !options.enabled() || options.link()?.player !== link.player)
      throw new Error('Lab recording is off.');
    const addedBytes = additions.reduce((sum, r) => sum + r.body.size, 0);
    if (
      blocked ||
      disposed ||
      bytes + addedBytes > LINKED_LIMITS.queueBytes ||
      pending.size + additions.length > LINKED_LIMITS.queued
    )
      throw new Error('The background recording queue is full.');
    for (const record of additions) {
      if (epoch !== generation || !options.enabled()) break;
      pending.set(record.id, record);
      bytes += record.body.size;
    }
    await Promise.all(additions.map(persist));
    if (epoch !== generation || !options.enabled() || options.link()?.player !== link.player)
      throw new Error('Lab recording is off.');
    if (requireDurable && !ids.every((id) => durable.has(id) || acknowledged.has(id))) {
      const records = [...pending.values()].filter(
        (record) => ids.includes(record.id) && record.next <= Date.now(),
      );
      await Promise.all(records.map((record) => deliver(record)));
      if (!ids.every((id) => durable.has(id) || acknowledged.has(id)))
        throw new Error('The navigation batch could not be saved on this device.');
    }
    if (confirm) {
      // A note bypasses a busy or backed-off snapshot queue. Its content id still
      // deduplicates concurrent delivery and retries on the server.
      const records = [...pending.values()].filter(
        (record) => ids.includes(record.id) && (confirm !== 'due' || record.next <= Date.now()),
      );
      await Promise.all(records.map((record) => deliver(record, confirm === true)));
      if (epoch !== generation || !options.enabled() || options.link()?.player !== link.player)
        throw new Error('Lab recording is off.');
      if (!ids.every((id) => acknowledged.has(id))) {
        throw new Error(
          records.every((record) => durable.has(record.id))
            ? 'A copy is saved on this device. It will retry while recording is on; you can also try Send again.'
            : 'A copy is kept in this open page. Keep it open and try Send again.',
        );
      }
    } else void drain();
    // A note is one piece: its record id is what the receiver acknowledges and the inbox shows, so the dialog's
    // reference finds it. Chunked snapshots keep their shared upload reference.
    return kind === 'note' && ids.length === 1 ? (ids[0] as string) : upload;
  }
  return { send, drain, clear, dispose };
}
