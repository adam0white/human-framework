import { DatabaseSync } from 'node:sqlite';
import { gunzipSync, gzipSync } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import worker, { casWait, cleanupLinked, type Env, refusedLinked } from '../../worker/lab.ts';
import { type LedgerState, LinkedLedger, ledgerCutover } from '../../worker/ledger.ts';
import { dayOf } from './core.ts';
import { LINKED_LIMITS, linkedKey, parseLinked } from './linked.ts';

const required = <T>(value: T | null | undefined): T => {
  if (value == null) throw new Error('Missing fixture');
  return value;
};

const envelope = (extra: Record<string, unknown> = {}) => ({
  v: 2,
  id: 'a'.repeat(32),
  player: 'b'.repeat(32),
  session: 'c'.repeat(32),
  runId: 'd'.repeat(32),
  game: 'pass',
  kind: 'run',
  at: Date.now(),
  build: {},
  data: { state: 1 },
  ...extra,
});
describe('prototype records', () => {
  it('accepts the registered prototypes and still refuses unknown games', () => {
    const now = Date.now();
    for (const game of [
      'lantern',
      'ant-promotion',
      'grapevine',
      'fixit',
      'ducklings',
      'borrowed',
      'crumbwar',
      'breath',
      'matchmaker',
      'sling',
      'duel',
      'harvest',
      'boat',
      'alibi',
      'nightshift',
      'thankful',
      'pitch',
      'ring',
      'night-bells',
      'night-channels',
      'night-podwire',
      'night-rubbing',
      'night-saltplate',
      'night-sand',
      'night-splitlight',
      'wild-pour',
      'wild2-face-shift',
      'small',
      'exile',
      'cinderhill',
      'cinderhill-tournament',
      'cinderhill-battle',
      'flame-a',
      'flame-b',
    ]) {
      const run = parseLinked(
        JSON.stringify(envelope({ game, data: { format: 'kit-lab/1', outcome: 'dawn' } })),
        now,
      );
      expect(run.ok).toBe(true);
      const events = parseLinked(
        JSON.stringify(
          envelope({
            game,
            kind: 'events',
            runSource: 'agent',
            data: {
              vp: 'phone',
              started: now - 1000,
              e: [
                ['start', 0],
                ['ms', 0, 'run started'],
                ['ms', 900, 'ending reached'],
                ['end', 900],
              ],
            },
          }),
        ),
        now,
      );
      expect(events.ok && events.record.data).toEqual({
        vp: 'phone',
        started: now - 1000,
        e: [
          ['start', 0],
          ['ms', 0, 'run started'],
          ['ms', 900, 'ending reached'],
          ['end', 900],
        ],
      });
      expect(events.ok && events.record.runSource).toBe('agent');
    }
    expect(parseLinked(JSON.stringify(envelope({ game: 'not-a-game' })), now)).toEqual({
      ok: false,
      error: 'bad game',
    });
  });
});

/** `delay` models R2 latency: each get and put waits before it reads or compares the stored etag. */
function setup(delay = { get: 0, put: 0 }) {
  const wait = (ms: number) => (ms ? new Promise((done) => setTimeout(done, ms)) : Promise.resolve());
  const store = new Map<
    string,
    { bytes: Uint8Array; etag: string; uploaded: Date; customMetadata?: Record<string, string> }
  >();
  let revision = 0;
  const object = (key: string) => {
    const value = store.get(key);
    return value
      ? {
          key,
          size: value.bytes.length,
          etag: value.etag,
          uploaded: value.uploaded,
          customMetadata: value.customMetadata,
          text: async () => new TextDecoder().decode(value.bytes),
          json: async <T>() => JSON.parse(new TextDecoder().decode(value.bytes)) as T,
        }
      : null;
  };
  const env: Env = {
    LEDGER_FROM: '2999-01-01',
    LAB: {
      head: async (key) => {
        await wait(delay.get);
        return object(key);
      },
      get: async (key) => {
        await wait(delay.get);
        return object(key);
      },
      put: async (key, value, options) => {
        await wait(delay.put);
        const old = store.get(key);
        if (options?.onlyIf?.etagDoesNotMatch === '*' && old) return null;
        if (options?.onlyIf?.etagMatches && options.onlyIf.etagMatches !== old?.etag) return null;
        store.set(key, {
          bytes:
            typeof value === 'string'
              ? new TextEncoder().encode(value)
              : new Uint8Array(value as ArrayBuffer),
          etag: String(++revision),
          uploaded: new Date(Date.now()),
          customMetadata: options?.customMetadata,
        });
        return object(key);
      },
      delete: async (keys) => {
        for (const key of typeof keys === 'string' ? [keys] : keys) store.delete(key);
      },
      list: async (options) => ({
        objects: [...store.keys()]
          .filter((key) => key.startsWith(options?.prefix ?? ''))
          .sort()
          .slice(0, options?.limit ?? 1000)
          .map((key) => required(object(key))),
        truncated: false,
      }),
    },
    EVENTS_LIMIT: { limit: async () => ({ success: true }) },
    EVENTS_ALL: { limit: async () => ({ success: true }) },
    RUNS_LIMIT: { limit: async () => ({ success: true }) },
    RUNS_ALL: { limit: async () => ({ success: true }) },
    ASSETS: { fetch: async () => new Response('asset') },
  };
  const post = (body: unknown, headers: Record<string, string> = {}) =>
    worker.fetch(
      new Request('https://human.adamwhite.work/lab/api/linked', {
        method: 'POST',
        headers: { Origin: 'https://repair.adamwhite.work', ...headers },
        body: gzipSync(JSON.stringify(body)),
      }),
      env,
      { waitUntil: () => {} },
    );
  return { store, env, post };
}

describe('linked lab records', () => {
  it('stores a prototype run and its events from play.adamwhite.work', async () => {
    const { post } = setup();
    const at = Date.now();
    for (const [id, kind, data] of [
      ['e'.repeat(32), 'run', { format: 'kit-lab/1', outcome: 'dark', summary: { embers: 7 } }],
      [
        'f'.repeat(32),
        'events',
        {
          vp: 'phone',
          started: at - 500,
          e: [
            ['start', 0],
            ['ms', 0, 'run started'],
            ['end', 500],
          ],
        },
      ],
    ] as const) {
      const response = await post(envelope({ id, game: 'lantern', kind, at, data }), {
        Origin: 'https://play.adamwhite.work',
      });
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ ok: true, id });
      expect(response.headers.get('Access-Control-Allow-Origin')).toBe('https://play.adamwhite.work');
    }
  });

  it('accepts a record from the second host pocketpicnic.party and refuses a lookalike origin', async () => {
    const { post } = setup();
    const at = Date.now();
    const id = 'c'.repeat(32);
    const ok = await post(
      envelope({ id, game: 'lantern', kind: 'run', at, data: { format: 'kit-lab/1', outcome: 'dark' } }),
      { Origin: 'https://pocketpicnic.party' },
    );
    expect(ok.status).toBe(200);
    expect(ok.headers.get('Access-Control-Allow-Origin')).toBe('https://pocketpicnic.party');
    const evil = await post(
      envelope({ id: 'b'.repeat(32), game: 'lantern', kind: 'run', at, data: { format: 'kit-lab/1' } }),
      { Origin: 'https://pocketpicnic.party.evil.com' },
    );
    expect(evil.status).toBe(403);
    expect(evil.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it('keeps the storage work alive past a client disconnect (waitUntil), and still replies with its result', async () => {
    // games lab-efi: canceled POSTs from phones could drop a record mid-write.
    const { env } = setup();
    const kept: Promise<unknown>[] = [];
    const id = 'd'.repeat(32);
    const response = await worker.fetch(
      new Request('https://human.adamwhite.work/lab/api/linked', {
        method: 'POST',
        headers: { Origin: 'https://play.adamwhite.work' },
        body: gzipSync(
          JSON.stringify(
            envelope({
              id,
              game: 'lantern',
              kind: 'run',
              at: Date.now(),
              data: { format: 'kit-lab/1', outcome: 'dark' },
            }),
          ),
        ),
      }),
      env,
      { waitUntil: (p: Promise<unknown>) => kept.push(p) },
    );
    expect(response.status).toBe(200);
    expect(kept).toHaveLength(1);
    expect(((await kept[0]) as Response).status).toBe(200);
  });

  it('stores every part of a long kit run with its input trace, whole', async () => {
    // kit/lab.js (games repository) sends a long run as numbered run records under one runId; each part holds
    // up to about 64 KB of game events and trace. A part at four times that is still stored unchanged.
    const { store, post } = setup();
    const at = Date.now();
    const trace = Array.from({ length: 12000 }, (_, i) =>
      i % 50 === 0 ? [i * 50, 'b', 'Play again', 'again'] : [i * 50, 'm', (i * 7) % 1000, (i * 13) % 1000],
    );
    for (const part of [0, 1]) {
      const id = (part + 1).toString(16).padStart(32, '0');
      const data = {
        format: 'kit-lab/1',
        part,
        started: at - 600000,
        ended: at,
        outcome: part ? 'dawn' : null,
        summary: part ? { embers: 7 } : null,
        start: { night: 1 },
        events: [{ t: 900, type: 'buy', data: { pack: 'boat' } }],
        trace,
        env: { device: 'phone', vp: 'phone', w: 390, h: 844, dpr: 3, touch: true, coarse: true },
        ...(part ? { final: true, parts: 2 } : {}),
      };
      expect(JSON.stringify(data).length).toBeGreaterThan(200 * 1024);
      const response = await post(envelope({ id, game: 'lantern', kind: 'run', at, data }), {
        Origin: 'https://play.adamwhite.work',
      });
      expect(response.status).toBe(200);
      const stored = JSON.parse(
        gunzipSync(required(store.get(`linked/${'b'.repeat(32)}/${id}.json.gz`)).bytes).toString(),
      );
      expect(stored.data).toEqual(data);
    }
  });

  it('stores Cinderhill records sent the way a phone with Global Privacy Control sends them', async () => {
    // Firefox on Android sends Sec-GPC: 1; kit/lab.js then records only after the player ticks the switch,
    // and marks the record privacyOverride. These were refused with 400 "bad game" before the slugs were added.
    const { store, post } = setup();
    const at = Date.now();
    const headers = { Origin: 'https://play.adamwhite.work', 'Sec-GPC': '1' };
    let n = 0;
    for (const game of ['cinderhill', 'cinderhill-tournament', 'cinderhill-battle']) {
      const run = {
        format: 'kit-lab/1',
        started: at - 5000,
        ended: at,
        outcome: 'left',
        summary: { ticks: 120 },
        start: { ants: 40 },
        events: [{ t: 900, type: 'order', data: { type: 'dig' } }],
      };
      const events = {
        vp: 'phone',
        started: at - 5000,
        e: [
          ['start', 0],
          ['ms', 0, 'run started'],
          ['end', 5000],
        ],
      };
      for (const [kind, data] of [
        ['run', run],
        ['events', events],
      ] as const) {
        const id = (++n).toString(16).padStart(32, '0');
        expect((await post(envelope({ id, game, kind, at, data }), headers)).status).toBe(204);
        const response = await post(envelope({ id, game, kind, at, data, privacyOverride: true }), headers);
        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ ok: true, id });
        expect(store.has(`linked/${'b'.repeat(32)}/${id}.json.gz`)).toBe(true);
      }
    }
  });

  it('logs why a record was refused and raises one fixed error for an unlisted game', async () => {
    const { post } = setup();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const headers = { Origin: 'https://play.adamwhite.work' };
      expect((await post(envelope({ game: 'not-listed-yet' }), headers)).status).toBe(400);
      expect((await post(envelope({ game: 'pass', at: 1 }), headers)).status).toBe(400);
      // An id sent in the game field is id-shaped, not a game name, and stays out of the log.
      expect((await post(envelope({ game: 'c'.repeat(32) }), headers)).status).toBe(400);
      expect(warn.mock.calls.map(([line]) => JSON.parse(String(line)))).toEqual([
        { lab: 'linked-refused', error: 'bad game', game: 'not-listed-yet' },
        { lab: 'linked-refused', error: 'bad time', game: 'pass' },
        { lab: 'linked-refused', error: 'bad game' },
      ]);
      expect(JSON.stringify(warn.mock.calls)).not.toContain('c'.repeat(32));
      expect(error).toHaveBeenCalledTimes(1);
      expect(String(error.mock.calls[0]?.[0])).not.toContain('not-listed-yet');
      expect(JSON.stringify(warn.mock.calls)).not.toContain('b'.repeat(32));
    } finally {
      warn.mockRestore();
      error.mockRestore();
    }
  });

  it('does not parse a refused text that failed the size and depth guard', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const parse = vi.spyOn(JSON, 'parse');
    try {
      const deep = `{"game":"pass","data":${'['.repeat(65)}0${']'.repeat(65)}}`;
      refusedLinked('Record is too large or complex.', deep);
      expect(parse.mock.calls.some(([text]) => text === deep)).toBe(false);
      expect(JSON.parse(String(warn.mock.calls[0]?.[0]))).toEqual({
        lab: 'linked-refused',
        error: 'Record is too large or complex.',
      });
    } finally {
      parse.mockRestore();
      warn.mockRestore();
    }
  });

  it('logs a failed store with its route and error, and no ids', async () => {
    const { env, post } = setup();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const get = env.LAB.get;
    env.LAB.get = async (key) => {
      if (key.startsWith('private/linked-capacity/'))
        throw new Error(`get ${key} ${'b'.repeat(32)}: We encountered an internal error. (10001)`);
      return get(key);
    };
    try {
      const response = await post(envelope(), { Origin: 'https://play.adamwhite.work' });
      expect(response.status).toBe(500);
      expect(error).toHaveBeenCalledTimes(1);
      const line = String(error.mock.calls[0]?.[0]);
      expect(JSON.parse(line)).toMatchObject({ lab: 'post-failed', route: '/lab/api/linked', name: 'Error' });
      expect(line).toContain('internal error');
      expect(line).not.toContain('b'.repeat(32));
    } finally {
      error.mockRestore();
    }
  });

  it('validates identities, dates, chunks and structural bounds before accepting payloads', () => {
    const now = Date.now();
    expect(parseLinked(JSON.stringify(envelope()), now).ok).toBe(true);
    for (const extra of [
      { player: '../secret' },
      { at: now + 300001 },
      { at: now - 181 * 86400000 },
      { data: { encoding: 'json', upload: 'a'.repeat(32), index: 128, total: 128, text: '' } },
      { data: { encoding: 'json', upload: 'a'.repeat(32), index: 0, total: 129, text: '' } },
    ])
      expect(parseLinked(JSON.stringify(envelope(extra)), now).ok).toBe(false);
    const chunk = envelope({
      data: { encoding: 'json', upload: 'a'.repeat(32), index: 127, total: 128, text: '界'.repeat(65536) },
    });
    expect(parseLinked(JSON.stringify(chunk), now).ok).toBe(true);
    expect(
      parseLinked(JSON.stringify(envelope({ data: { text: 'x'.repeat(LINKED_LIMITS.inflated) } })), now).ok,
    ).toBe(false);
    expect(
      parseLinked(JSON.stringify(envelope({ data: JSON.parse(`${'['.repeat(65)}0${']'.repeat(65)}`) })), now)
        .ok,
    ).toBe(false);
  });

  it('suppresses automatic recording under DNT and GPC while storing explicit notes', async () => {
    const { store, post } = setup();
    for (const kind of ['run', 'save', 'note', 'logs', 'events']) {
      const data = kind === 'events' ? { vp: 'phone', e: [['start', 0]] } : {};
      for (const signal of [{ DNT: '1' }, { 'Sec-GPC': '1' }] as Record<string, string>[])
        expect((await post(envelope({ kind, data }), signal)).status).toBe(kind === 'note' ? 200 : 204);
    }
    expect([...store.keys()].filter((key) => key.startsWith('linked/')).length).toBe(1);
    expect((await post(envelope({ id: 'e'.repeat(32), privacyOverride: true }), { DNT: '1' })).status).toBe(
      200,
    );
    expect([...store.keys()].filter((key) => key.startsWith('linked/'))).toHaveLength(2);
  });

  it('keeps retries idempotent across UTC dates, repairs a missing manifest and rejects changed content', async () => {
    const { store, post } = setup();
    const record = envelope({ at: Date.now() - 86400000, ip: 'must-drop' });
    expect((await post(record)).status).toBe(200);
    expect(
      JSON.parse(new TextDecoder().decode(required(store.get('private/linked-index.json')).bytes)).days,
    ).toEqual([dayOf(Date.now())]);
    const index = `private/linked-index/${dayOf(Date.now())}.json`;
    store.delete(index);
    expect((await post({ ...record, at: Date.now() })).status).toBe(200);
    expect([...store.keys()].filter((key) => key.startsWith('linked/'))).toHaveLength(1);
    expect(JSON.parse(new TextDecoder().decode(required(store.get(index)).bytes)).records).toHaveLength(1);
    const budget = JSON.parse(
      new TextDecoder().decode(
        required(store.get(`private/linked-capacity/${dayOf(Date.now())}.json`)).bytes,
      ),
    );
    expect(Object.keys(budget.records)).toHaveLength(1);
    const key = required([...store.keys()].find((value) => value.startsWith('linked/')));
    expect(JSON.parse(gunzipSync(required(store.get(key)).bytes).toString()).ip).toBeUndefined();
    expect((await post({ ...record, data: { changed: true } })).status).toBe(409);
  });

  it('preserves concurrent manifest entries and projects sanitized events once', async () => {
    const { store, post } = setup();
    const first = envelope({
      kind: 'events',
      data: {
        vp: 'phone',
        e: [
          ['start', 0],
          ['err', 1, 'private message'],
        ],
      },
    });
    const second = envelope({ id: 'e'.repeat(32) });
    expect((await Promise.all([post(first), post(second)])).map((response) => response.status)).toEqual([
      200, 200,
    ]);
    expect((await post(first)).status).toBe(200);
    const index = JSON.parse(
      new TextDecoder().decode(required(store.get(`private/linked-index/${dayOf(Date.now())}.json`)).bytes),
    );
    expect(index.records).toHaveLength(2);
    const events = [...store.entries()].filter(([key]) => key.startsWith('ev/'));
    expect(events).toHaveLength(1);
    expect(JSON.parse(new TextDecoder().decode(required(events[0])[1].bytes)).e).toEqual([
      ['start', 0],
      ['err', 1, 'Error'],
    ]);
  });

  it('stores a burst of 12 linked records from one page against slow R2 without a busy refusal', async () => {
    const { store, post } = setup({ get: 20, put: 30 });
    const ids = Array.from({ length: 12 }, (_, i) => (i + 1).toString(16).padStart(32, '0'));
    const answers = await Promise.all(ids.map((id) => post(envelope({ id }))));
    const outcomes = await Promise.all(
      answers.map(async (response) =>
        response.status === 200 ? 200 : `${response.status} ${(await response.json()).code}`,
      ),
    );
    expect(outcomes).toEqual(ids.map(() => 200));
    const day = dayOf(Date.now());
    const read = (key: string) => JSON.parse(new TextDecoder().decode(required(store.get(key)).bytes));
    expect(Object.keys(read(`private/linked-capacity/${day}.json`).records)).toHaveLength(12);
    expect(read(`private/linked-index/${day}.json`).records).toHaveLength(12);
    expect(read('private/linked-index.json').days).toEqual([day]);
  });

  it('stops retrying a busy counter at the request deadline when R2 is slow', async () => {
    let t = Date.parse('2026-11-29T13:14:00Z');
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => t);
    const sleep = vi.spyOn(casWait, 'sleep').mockImplementation(async (ms) => {
      t += ms;
    });
    try {
      const { env, post } = setup();
      const budgetKey = 'private/linked-capacity/2026-11-29.json';
      let attempts = 0;
      const put = env.LAB.put;
      env.LAB.put = async (key, value, options) => {
        if (key !== budgetKey) return put(key, value, options);
        attempts++;
        t += 4000; // one slow refused put
        return null;
      };
      const busy = await post(envelope());
      expect(busy.status).toBe(503);
      expect(await busy.json()).toMatchObject({ code: 'capacity_busy' });
      // 15 s budget at about 4.1 s per round: the fifth attempt would start after the deadline.
      expect(attempts).toBe(4);
    } finally {
      sleep.mockRestore();
      clock.mockRestore();
    }
  });

  it('writes the directory of receipt days only when it changes', async () => {
    const { env, store, post } = setup();
    const directory = 'private/linked-index.json';
    let writes = 0;
    const put = env.LAB.put;
    env.LAB.put = async (key, value, options) => {
      if (key === directory) writes++;
      return put(key, value, options);
    };
    const day = dayOf(Date.now());
    expect((await post(envelope())).status).toBe(200);
    expect(writes).toBe(1);
    expect((await post(envelope({ id: 'e'.repeat(32) }))).status).toBe(200);
    expect(writes).toBe(1);
    await put(directory, JSON.stringify({ v: 2, days: ['2020-01-01', day] }));
    expect((await post(envelope({ id: 'f'.repeat(32) }))).status).toBe(200);
    expect(writes).toBe(1);
    expect(JSON.parse(new TextDecoder().decode(required(store.get(directory)).bytes)).days).toEqual([
      '2020-01-01',
      day,
    ]);
  });

  it('enforces receipt-day bytes even for backdated data and retains accepted retries', async () => {
    const { store, env, post } = setup();
    const record = envelope();
    expect((await post(record)).status).toBe(200);
    const budgetKey = `private/linked-capacity/${dayOf(Date.now())}.json`;
    const old = JSON.parse(new TextDecoder().decode(required(store.get(budgetKey)).bytes));
    await env.LAB.put(budgetKey, JSON.stringify({ ...old, bytes: LINKED_LIMITS.dailyBytes }));
    const exhausted = await post(envelope({ id: 'f'.repeat(32), at: Date.now() - 120 * 86400000 }));
    expect(exhausted.status).toBe(429);
    expect(await exhausted.json()).toMatchObject({ code: 'daily_capacity' });
    expect(Number(exhausted.headers.get('Retry-After'))).toBeGreaterThan(0);
    expect((await post(record)).status).toBe(200);
  });

  it('admits beyond the old object cap, then distinguishes daily exhaustion from CAS contention', async () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-10-26T23:20:00Z'));
    try {
      const { env, store, post } = setup();
      const budgetKey = 'private/linked-capacity/2026-10-26.json';
      const records = Object.fromEntries(Array.from({ length: 2000 }, (_, i) => [`reserved-${i}`, 1]));
      await env.LAB.put(budgetKey, JSON.stringify({ bytes: 2000, records }));
      expect((await post(envelope())).status).toBe(200);
      await env.LAB.put(
        budgetKey,
        JSON.stringify({
          bytes: 20000,
          records: Object.fromEntries(Array.from({ length: 20000 }, (_, i) => [`reserved-${i}`, 1])),
        }),
      );
      const full = await post(envelope({ id: 'e'.repeat(32) }));
      expect(full.status).toBe(429);
      expect(await full.json()).toMatchObject({ code: 'daily_capacity' });
      expect(full.headers.get('Retry-After')).toBe('2400');
      expect(full.headers.get('Access-Control-Expose-Headers')).toContain('Retry-After');
      expect([...store.keys()].filter((key) => key.startsWith('linked/'))).toHaveLength(1);
      // A receipt already stored is acknowledged even when today's admission budget is full.
      expect((await post(envelope())).status).toBe(200);
      store.delete(budgetKey);
      vi.spyOn(casWait, 'sleep').mockResolvedValue();
      const put = env.LAB.put;
      env.LAB.put = async (key, value, options) => (key === budgetKey ? null : put(key, value, options));
      const busy = await post(envelope({ id: 'f'.repeat(32) }));
      expect(busy.status).toBe(503);
      expect(await busy.json()).toMatchObject({ code: 'capacity_busy' });
      expect(busy.headers.get('Retry-After')).toBe('1');
      expect([...store.keys()].filter((key) => key.startsWith('linked/'))).toHaveLength(1);
    } finally {
      clock.mockRestore();
      vi.restoreAllMocks();
    }
  });

  it('returns a short retry delay when linked index or directory CAS is busy', async () => {
    const sleep = vi.spyOn(casWait, 'sleep').mockResolvedValue();
    try {
      for (const prefix of ['private/linked-index/', 'private/linked-index.json']) {
        const { env, post } = setup();
        const put = env.LAB.put;
        env.LAB.put = async (key, value, options) =>
          key.startsWith(prefix) ? null : put(key, value, options);
        const busy = await post(envelope());
        expect(busy.status).toBe(503);
        expect(await busy.json()).toMatchObject({ code: 'capacity_busy' });
        expect(busy.headers.get('Retry-After')).toBe('1');
      }
    } finally {
      sleep.mockRestore();
    }
  });

  it('bounds legacy run bytes separately from the linked budget', async () => {
    const { env, store } = setup();
    await env.LAB.put(
      `private/run-byte-capacity/${dayOf(Date.now())}.json`,
      JSON.stringify({ bytes: 8 * 1024 * 1024, records: {} }),
    );
    const response = await worker.fetch(
      new Request('https://human.adamwhite.work/lab/api/run', {
        method: 'POST',
        headers: { Origin: 'https://repair.adamwhite.work' },
        body: gzipSync(JSON.stringify({ v: 1, game: 'pass', run: {} })),
      }),
      env,
      { waitUntil: () => {} },
    );
    expect(response.status).toBe(503);
    expect([...store.keys()].filter((key) => key.startsWith('runs/'))).toHaveLength(0);
  });

  it('removes expired records through the durable receipt manifest', async () => {
    const { env, store } = setup();
    const now = Date.now();
    const day = dayOf(now - 181 * 86400000);
    const parsed = parseLinked(JSON.stringify(envelope()), now);
    if (!parsed.ok) throw new Error('fixture');
    const key = linkedKey(parsed.record);
    await env.LAB.put(key, 'stored');
    await env.LAB.put(
      `private/linked-capacity/${day}.json`,
      JSON.stringify({ bytes: 6, records: { [key]: 6 } }),
    );
    await env.LAB.put(`private/linked-index/${day}.json`, '{}');
    await cleanupLinked(env, now);
    expect(store.size).toBe(0);
  });
});

it('preserves a bounded optional name only on feedback records', () => {
  const parsed = parseLinked(
    JSON.stringify(envelope({ kind: 'note', name: '  Sam  ', data: { note: 'hello' } })),
    Date.now(),
  );
  expect(parsed).toMatchObject({ ok: true, record: { name: 'Sam' } });
  expect(parseLinked(JSON.stringify(envelope({ kind: 'note', name: 'x'.repeat(61) })), Date.now()).ok).toBe(
    false,
  );
  expect(parseLinked(JSON.stringify(envelope({ name: 'Sam' })), Date.now())).toMatchObject({
    ok: true,
    record: expect.not.objectContaining({ name: 'Sam' }),
  });
});

it('retains self-declared agent source in canonical records and private metadata', async () => {
  const { store, post } = setup();
  const marked = envelope({ runSource: 'agent' });
  expect((await post(marked)).status).toBe(200);
  const stored = required(store.get(linkedKey(marked as Parameters<typeof linkedKey>[0])));
  expect(JSON.parse(gunzipSync(stored.bytes).toString()).runSource).toBe('agent');
  expect(stored.customMetadata?.runSource).toBe('agent');
  const index = [...store.entries()].find(([key]) => /^private\/linked-index\/.*\.json$/.test(key));
  expect(new TextDecoder().decode(required(index)[1].bytes)).toContain('"runSource":"agent"');
  expect((await post(marked)).status).toBe(200);
  const legacy = parseLinked(JSON.stringify(envelope()), Date.now());
  expect(legacy.ok).toBe(true);
  if (legacy.ok) expect(legacy.record).not.toHaveProperty('runSource');
  expect(parseLinked(JSON.stringify(envelope({ runSource: 'human' })), Date.now()).ok).toBe(false);
  expect(parseLinked(JSON.stringify(envelope({ runSource: null })), Date.now()).ok).toBe(false);
});

describe('event capacity shared with the anonymous endpoint (security review 2026-11-30)', () => {
  it('anonymous batches alone cannot use up the daily event capacity that linked event records need', async () => {
    // No current client sends to /lab/api/events, but anyone can. Before the fix ~1000 forged anonymous batches made
    // every linked events record answer 503 for the rest of the UTC day.
    const { env, post } = setup();
    const anonymous = () =>
      worker.fetch(
        new Request('https://human.adamwhite.work/lab/api/events', {
          method: 'POST',
          headers: { Origin: 'https://play.adamwhite.work', 'Content-Type': 'text/plain' },
          body: JSON.stringify({
            v: 1,
            g: 'pass',
            s: 'abcdefgh12345678',
            b: {},
            vp: 'phone',
            e: [['start', 0]],
          }),
        }),
        env,
        { waitUntil: () => {} },
      );
    let accepted = 0;
    for (let i = 0; i < 1001; i++) {
      const res = await anonymous();
      if (res.status !== 204) break;
      accepted++;
    }
    expect(accepted).toBeLessThan(1000);
    const at = Date.now();
    const res = await post(
      envelope({
        id: '9'.repeat(32),
        game: 'lantern',
        kind: 'events',
        at,
        data: {
          vp: 'phone',
          started: at - 500,
          e: [
            ['start', 0],
            ['end', 500],
          ],
        },
      }),
      { Origin: 'https://play.adamwhite.work' },
    );
    expect(res.status).toBe(200);
  });
});

describe('linked event records once the day event capacity is full (security review 2026-12-01)', () => {
  const eventsRecord = (id: string) => {
    const at = Date.now();
    return envelope({
      id,
      game: 'lantern',
      kind: 'events',
      at,
      data: {
        vp: 'phone',
        started: at - 500,
        e: [
          ['start', 0],
          ['end', 500],
        ],
      },
    });
  };
  it('stores the record and answers 200, so a full public tally cannot refuse honest records all day', async () => {
    // One address at 30 linked records a minute fills the 1,000 shared batches in about 34 minutes. Before this
    // change every later events record was stored and still answered 503, so clients retried it until UTC midnight.
    const { env, store, post } = setup();
    await env.LAB.put(`private/event-capacity/${dayOf(Date.now())}.json`, JSON.stringify({ used: 1000 }));
    const record = eventsRecord('8'.repeat(32));
    const res = await post(record, { Origin: 'https://play.adamwhite.work' });
    expect(res.status).toBe(200);
    expect(store.has(linkedKey(record as Parameters<typeof linkedKey>[0]))).toBe(true);
    expect([...store.keys()].some((key) => key.startsWith('ev/'))).toBe(false);
  });
  it('still answers 503 when the capacity counter is only busy', async () => {
    const sleep = vi.spyOn(casWait, 'sleep').mockResolvedValue();
    try {
      const { env, post } = setup();
      const put = env.LAB.put;
      env.LAB.put = async (key, value, options) =>
        key.startsWith('private/event-capacity/') ? null : put(key, value, options);
      const res = await post(eventsRecord('7'.repeat(32)), { Origin: 'https://play.adamwhite.work' });
      expect(res.status).toBe(503);
    } finally {
      sleep.mockRestore();
    }
  });
});

it('linked retention still runs when an earlier cron step keeps failing', async () => {
  const { env, store } = setup();
  const now = Date.now();
  const day = dayOf(now - 181 * 86400000);
  const parsed = parseLinked(JSON.stringify(envelope()), now);
  if (!parsed.ok) throw new Error('fixture');
  const key = linkedKey(parsed.record);
  await env.LAB.put(key, 'stored');
  await env.LAB.put(
    `private/linked-capacity/${day}.json`,
    JSON.stringify({ bytes: 6, records: { [key]: 6 } }),
  );
  const list = env.LAB.list;
  env.LAB.list = async (options) => {
    if (options?.prefix === 'ev/') throw new Error('event scan failed');
    return list(options);
  };
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    const pending: Promise<unknown>[] = [];
    await worker.scheduled({}, env, { waitUntil: (p) => pending.push(p) });
    await Promise.all(pending);
  } finally {
    error.mockRestore();
  }
  expect(store.has(key)).toBe(false);
});

/** LinkedLedger objects over node:sqlite, one per day name, with a recorded alarm instead of a timer. */
function ledgerNamespace(env: Env) {
  const objects = new Map<
    string,
    { ledger: LinkedLedger; alarm: number | null; reset(): void; restart(): void }
  >();
  const open = (name: string) => {
    let found = objects.get(name);
    if (!found) {
      let db = new DatabaseSync(':memory:');
      const slot = {
        alarm: null as number | null,
        reset: () => {
          db = new DatabaseSync(':memory:');
        },
        restart: () => {
          slot.ledger = new LinkedLedger(state, env);
        },
        ledger: undefined as unknown as LinkedLedger,
      };
      const state: LedgerState = {
        storage: {
          sql: {
            exec: (query, ...bindings) => {
              const rows = db.prepare(query).all(...bindings) as Record<string, string | number | null>[];
              return { toArray: () => rows };
            },
          },
          getAlarm: async () => slot.alarm,
          setAlarm: async (at) => {
            slot.alarm = at;
          },
          deleteAlarm: async () => {
            slot.alarm = null;
          },
          deleteAll: async () => slot.reset(),
        },
      };
      slot.ledger = new LinkedLedger(state, env);
      found = slot;
      objects.set(name, found);
    }
    return found;
  };
  const LEDGER: NonNullable<Env['LEDGER']> = {
    idFromName: (name) => name,
    get: (id) => ({ fetch: (input, init) => open(String(id)).ledger.fetch(new Request(input, init)) }),
  };
  return { LEDGER, objects, open };
}

describe('linked records kept by the day ledger (Durable Object) from the cutover day', () => {
  const withLedger = (delay = { get: 0, put: 0 }) => {
    const ctx = setup(delay);
    const ns = ledgerNamespace(ctx.env);
    delete ctx.env.LEDGER_FROM;
    ctx.env.LEDGER = ns.LEDGER;
    return { ...ctx, ...ns };
  };
  const cut = (day: string) => {
    const before = ledgerCutover.day;
    ledgerCutover.day = day;
    return () => {
      ledgerCutover.day = before;
    };
  };
  const read = (store: ReturnType<typeof setup>['store'], key: string) =>
    JSON.parse(new TextDecoder().decode(required(store.get(key)).bytes));

  it('takes 50 concurrent records against slow R2 with no busy refusal and no shared R2 object rewritten per record', async () => {
    const restore = cut('2000-01-01');
    try {
      const { env, store, post, open } = withLedger({ get: 20, put: 30 });
      const writes = new Map<string, number>();
      const put = env.LAB.put;
      env.LAB.put = async (key, value, options) => {
        writes.set(key, (writes.get(key) ?? 0) + 1);
        return put(key, value, options);
      };
      const ids = Array.from({ length: 50 }, (_, i) => (i + 1).toString(16).padStart(32, '0'));
      const answers = await Promise.all(ids.map((id) => post(envelope({ id }))));
      expect(answers.map((r) => r.status)).toEqual(ids.map(() => 200));
      const day = dayOf(Date.now());
      // Only the record objects and one directory write: no day counter or day index in R2 per record.
      expect([...writes.keys()].filter((k) => k.startsWith('private/'))).toEqual([
        'private/linked-index.json',
      ]);
      expect(store.has(`private/linked-capacity/${day}.json`)).toBe(false);
      // The day index appears in the same R2 key and shape once the object's alarm flushes it.
      const slot = open(day);
      expect(slot.alarm).not.toBeNull();
      await slot.ledger.alarm();
      const index = read(store, `private/linked-index/${day}.json`);
      expect(index.v).toBe(2);
      expect(index.records.map((r: { id: string }) => r.id).sort()).toEqual(ids);
      expect(index.records[0]).toMatchObject({
        key: `linked/${'b'.repeat(32)}/${ids[0]}.json.gz`,
        game: 'pass',
      });
      // A retry stores nothing new and does not duplicate the entry.
      expect((await post(envelope({ id: ids[0] }))).status).toBe(200);
      await slot.ledger.alarm();
      expect(read(store, `private/linked-index/${day}.json`).records).toHaveLength(50);
    } finally {
      restore();
    }
  });

  it('keeps days before the cutover on the R2 counter and index', async () => {
    const restore = cut('2999-01-01');
    try {
      const { store, post, objects } = withLedger();
      expect((await post(envelope())).status).toBe(200);
      const day = dayOf(Date.now());
      expect(Object.keys(read(store, `private/linked-capacity/${day}.json`).records)).toHaveLength(1);
      expect(read(store, `private/linked-index/${day}.json`).records).toHaveLength(1);
      expect(objects.size).toBe(0);
    } finally {
      restore();
    }
  });

  it('shares the hard byte limit between normal and overflow records', async () => {
    const restore = cut('2000-01-01');
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const { post, open, store } = withLedger();
      const normal = envelope();
      const initial = await post(normal);
      expect(initial.status).toBe(200);
      expect(await initial.json()).toEqual({ ok: true, id: normal.id });
      const day = dayOf(Date.now());
      const slot = open(day);
      slot.ledger['setMeta']('count', LINKED_LIMITS.dailyObjects);
      const overflow = envelope({ id: 'e'.repeat(32) });
      const queued = await post(overflow);
      expect(queued.status).toBe(200);
      expect(await queued.json()).toEqual({ ok: true, id: overflow.id, queued: true });
      const payloads = () => [...store].filter(([key]) => key.startsWith('linked/'));
      expect(payloads()).toHaveLength(2);
      const used = payloads().reduce((bytes, [, value]) => bytes + value.bytes.length, 0);
      const reserved = slot.ledger['num']('bytes');
      expect(reserved).toBeGreaterThan(used);
      slot.ledger['setMeta']('bytes', LINKED_LIMITS.dailyBytes);
      const full = await post(envelope({ id: 'f'.repeat(32) }));
      expect(full.status).toBe(429);
      expect(await full.json()).toMatchObject({ code: 'daily_capacity' });
      expect(payloads()).toHaveLength(2);
      expect((await post(normal)).status).toBe(200);
      expect((await post(overflow)).status).toBe(200);
      await slot.ledger.alarm();
      const index = `private/linked-index/${day}.json`;
      expect(read(store, index).records).toHaveLength(2);
      expect(used + required(store.get(index)).bytes.length).toBeLessThanOrEqual(reserved);
    } finally {
      error.mockRestore();
      restore();
    }
  });

  it('never acknowledges a record whose R2 write fails, also on the queued path', async () => {
    const restore = cut('2000-01-01');
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const { env, post } = withLedger();
      env.EVENTS_ALL.limit = async () => ({ success: false });
      const put = env.LAB.put;
      env.LAB.put = async (key, value, options) => {
        if (key.startsWith('linked/')) throw new Error('r2 unavailable');
        return put(key, value, options);
      };
      expect((await post(envelope())).status).toBe(500);
      env.LAB.put = async (key, value, options) =>
        key.startsWith('linked/') ? null : put(key, value, options);
      expect((await post(envelope({ id: 'e'.repeat(32) }))).status).toBe(409);
    } finally {
      error.mockRestore();
      restore();
    }
  });

  it('refuses at the byte ceiling even when the global limit would queue', async () => {
    const restore = cut('2000-01-01');
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const { env, post, open, store } = withLedger();
      env.EVENTS_ALL.limit = async () => ({ success: false });
      open(dayOf(Date.now())).ledger['setMeta']('bytes', LINKED_LIMITS.dailyBytes);
      const full = await post(envelope());
      expect(full.status).toBe(429);
      expect(await full.json()).toMatchObject({ code: 'daily_capacity' });
      expect([...store.keys()].filter((key) => key.startsWith('linked/'))).toHaveLength(0);
    } finally {
      error.mockRestore();
      restore();
    }
  });

  it('refuses new records past the hard daily count and still acknowledges a stored one', async () => {
    const restore = cut('2000-01-01');
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const { post, open } = withLedger();
      expect((await post(envelope())).status).toBe(200);
      open(dayOf(Date.now())).ledger['setMeta']('count', LINKED_LIMITS.hardDailyObjects);
      const full = await post(envelope({ id: 'e'.repeat(32) }));
      expect(full.status).toBe(429);
      expect(await full.json()).toMatchObject({ code: 'daily_capacity' });
      expect((await post(envelope())).status).toBe(200);
    } finally {
      error.mockRestore();
      restore();
    }
  });

  it('drains global overflow in order and deduplicates across UTC dates after restart', async () => {
    const restore = cut('2000-01-01');
    const start = Date.parse('2026-12-05T23:59:50Z');
    const clock = vi.spyOn(Date, 'now').mockReturnValue(start);
    try {
      const { env, post, open, store } = withLedger();
      env.EVENTS_ALL.limit = async () => ({ success: false });
      const records = ['f', 'a', 'b'].map((id) => envelope({ id: id.repeat(32) }));
      for (const record of records) {
        const reply = await post(record);
        expect(reply.status).toBe(200);
        expect(await reply.json()).toEqual({ ok: true, id: record.id, queued: true });
      }
      const day = dayOf(start);
      const indexKey = `private/linked-index/${day}.json`;
      const slot = open(day);
      expect(store.has(indexKey)).toBe(false);
      expect(slot.alarm).not.toBeNull();
      const first = required(records[0]);
      const firstKey = `linked/${first.player}/${first.id}.json.gz`;
      const initialEtag = required(store.get(firstKey)).etag;
      slot.restart();

      clock.mockReturnValue(start + 20_000);
      const retry = await post({ ...first, at: Date.now() });
      expect(retry.status).toBe(200);
      expect((await post({ ...first, data: { state: 2 } })).status).toBe(409);
      expect(required(store.get(firstKey)).etag).toBe(initialEtag);
      // Complete the first lookup last to distinguish drain order from R2 completion order.
      const head = required(env.LAB.head);
      env.LAB.head = async (key) => {
        if (key === firstKey) await new Promise((done) => setTimeout(done, 5));
        return head(key);
      };
      await slot.ledger.alarm();
      await slot.ledger.alarm();
      expect(store.has(`private/linked-index/${dayOf(Date.now())}.json`)).toBe(false);
      expect([...store.keys()].filter((key) => key.startsWith('linked/'))).toHaveLength(3);
      const stored = read(store, indexKey).records;
      expect(stored.map((entry: { id: string }) => entry.id)).toEqual(records.map((record) => record.id));
      expect(stored[0].at).toBe(start);
    } finally {
      clock.mockRestore();
      restore();
    }
  });

  it('still refuses a hot address before attempting global overflow or writing to R2', async () => {
    const { env, post, store, objects } = withLedger();
    env.EVENTS_LIMIT.limit = async () => ({ success: false });
    const globalLimit = vi.spyOn(env.EVENTS_ALL, 'limit');
    const response = await post(envelope());
    expect(response.status).toBe(429);
    expect(await response.text()).toBe('');
    expect(globalLimit).not.toHaveBeenCalled();
    expect(store.size).toBe(0);
    expect(objects.size).toBe(0);
  });

  it('acknowledges a stored record when synchronous indexing fails and recovers it by alarm', async () => {
    const restore = cut('2000-01-01');
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const { env, post, open, store, LEDGER } = withLedger();
      env.LEDGER = {
        ...LEDGER,
        get(id) {
          const stub = LEDGER.get(id);
          return {
            async fetch(input, options) {
              const call = JSON.parse(String(options?.body)) as { op: string };
              if (call.op === 'index') throw new Error('test interrupted synchronous indexing');
              return stub.fetch(input, options);
            },
          };
        },
      };
      const record = envelope();
      const accepted = await post(record);
      expect(accepted.status).toBe(200);
      expect(await accepted.json()).toEqual({ ok: true, id: record.id, queued: true });
      const day = dayOf(Date.now());
      await open(day).ledger.alarm();
      expect(read(store, `private/linked-index/${day}.json`).records).toMatchObject([{ id: record.id }]);
    } finally {
      error.mockRestore();
      restore();
    }
  });

  it('answers a failing ledger with a short busy 503, which the client retries', async () => {
    const restore = cut('2000-01-01');
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const { env, post } = withLedger();
      env.LEDGER = {
        idFromName: (name) => name,
        get: () => ({ fetch: async () => Promise.reject(new Error('Durable Object is overloaded')) }),
      };
      const busy = await post(envelope());
      expect(busy.status).toBe(503);
      expect(await busy.json()).toMatchObject({ code: 'capacity_busy' });
      expect(busy.headers.get('Retry-After')).toBe('1');
    } finally {
      error.mockRestore();
      restore();
    }
  });

  it('alerts once per daily threshold and once for an hour-old queue, even across restarts', async () => {
    const restore = cut('2000-01-01');
    const start = Date.parse('2026-12-05T01:00:00Z');
    const clock = vi.spyOn(Date, 'now').mockReturnValue(start);
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const { env, post, open } = withLedger();
      env.EVENTS_ALL.limit = async () => ({ success: false });
      const day = dayOf(start);
      const slot = open(day);
      const message = 'Lab linked capacity';
      const alerts = () => error.mock.calls.filter(([first]) => first === message);
      let next = 0;
      const enqueue = async () => {
        const id = (++next).toString(16).padStart(32, '0');
        expect(await (await post(envelope({ id }))).json()).toEqual({ ok: true, id, queued: true });
      };
      for (const threshold of [50, 80]) {
        const count = (LINKED_LIMITS.dailyObjects * threshold) / 100;
        const bytes = Math.ceil((LINKED_LIMITS.dailyBytes * threshold) / 100);
        slot.ledger['setMeta']('count', count - 2);
        slot.ledger['setMeta']('bytes', bytes - 1_000);
        await enqueue();
        expect(alerts().filter((call) => call[2] === threshold)).toHaveLength(0);
        slot.ledger['setMeta']('bytes', bytes - 1);
        await enqueue();
        slot.restart();
        await enqueue();
        const crossed = alerts().filter((call) => call[2] === threshold);
        expect(crossed).toHaveLength(2);
        expect(crossed).toEqual(
          expect.arrayContaining([
            [message, 1, threshold, count, LINKED_LIMITS.dailyObjects],
            [message, 2, threshold, expect.any(Number), LINKED_LIMITS.dailyBytes],
          ]),
        );
      }

      clock.mockReturnValue(start + 3_599_000);
      await slot.ledger.alarm();
      expect(alerts()).toHaveLength(4);
      await enqueue();
      clock.mockReturnValue(Date.now() + 3_601_000);
      await slot.ledger.alarm();
      slot.restart();
      await enqueue();
      clock.mockReturnValue(Date.now() + 3_601_000);
      await slot.ledger.alarm();
      expect(alerts().filter((call) => call[1] === 3)).toEqual([[message, 3, 3600, 3601, 3600]]);
    } finally {
      error.mockRestore();
      clock.mockRestore();
      restore();
    }
  });

  it('shares the day event counter: anonymous batches stop at 200, linked projections at 1,000', async () => {
    const restore = cut('2000-01-01');
    try {
      const { env, store, post, open } = withLedger();
      const anonymous = () =>
        worker.fetch(
          new Request('https://human.adamwhite.work/lab/api/events', {
            method: 'POST',
            headers: { Origin: 'https://play.adamwhite.work', 'Content-Type': 'text/plain' },
            body: JSON.stringify({
              v: 1,
              g: 'pass',
              s: 'abcdefgh12345678',
              b: {},
              vp: 'phone',
              e: [['start', 0]],
            }),
          }),
          env,
          { waitUntil: () => {} },
        );
      let accepted = 0;
      for (let i = 0; i < 205; i++) if ((await anonymous()).status === 204) accepted++;
      expect(accepted).toBe(200);
      const at = Date.now();
      const events = (id: string) =>
        envelope({ id, kind: 'events', at, data: { vp: 'phone', e: [['start', 0]] } });
      expect((await post(events('9'.repeat(32)))).status).toBe(200);
      expect([...store.keys()].filter((k) => k.startsWith('ev/'))).toHaveLength(201);
      open(dayOf(at)).ledger['setMeta']('events', 1000);
      expect((await post(events('8'.repeat(32)))).status).toBe(200);
      expect([...store.keys()].filter((k) => k.startsWith('ev/'))).toHaveLength(201);
      expect([...store.keys()].some((k) => k.startsWith('private/event-capacity/'))).toBe(false);
    } finally {
      restore();
    }
  });

  it('deletes the day records, its R2 index and its own storage once the day is past retention', async () => {
    const restore = cut('2000-01-01');
    const clock = vi.spyOn(Date, 'now');
    try {
      const { store, post, open } = withLedger();
      const start = Date.parse('2026-12-05T10:00:00Z');
      clock.mockReturnValue(start);
      expect((await post(envelope({ at: start }))).status).toBe(200);
      const slot = open('2026-12-05');
      await slot.ledger.alarm();
      expect(store.has('private/linked-index/2026-12-05.json')).toBe(true);
      // After the flush the next alarm is the retention deadline: 181 days after the receipt day starts.
      expect(slot.alarm).toBe(Date.parse('2026-12-05T00:00:00Z') + 181 * 86400000);
      clock.mockReturnValue(required(slot.alarm));
      await slot.ledger.alarm();
      expect([...store.keys()].filter((k) => k.startsWith('linked/'))).toHaveLength(0);
      await slot.ledger.alarm();
      expect(store.has('private/linked-index/2026-12-05.json')).toBe(false);
      expect(slot.alarm).toBeNull();
    } finally {
      clock.mockRestore();
      restore();
    }
  });

  it('keeps index entries the R2 path wrote for the same day when the ledger flushes it', async () => {
    // Cutover split: a build without the ledger (or deployed without its binding) indexed part of the day
    // through the R2 path; the ledger's flush rewrites the R2 index whole and used to drop those entries.
    const restore = cut('2999-01-01');
    try {
      const { store, post, open } = withLedger();
      const day = dayOf(Date.now());
      const [a, b] = ['a1'.repeat(16), 'b2'.repeat(16)];
      expect((await post(envelope({ id: a }))).status).toBe(200);
      expect(store.has(`private/linked-capacity/${day}.json`)).toBe(true);
      ledgerCutover.day = '2000-01-01';
      expect((await post(envelope({ id: b }))).status).toBe(200);
      await open(day).ledger.alarm();
      const ids = read(store, `private/linked-index/${day}.json`).records.map((r: { id: string }) => r.id);
      expect(ids.sort()).toEqual([a, b]);
    } finally {
      restore();
    }
  });

  it('adopts entries appended by a ledger-less build after a flush, and reads its own index only once', async () => {
    const restore = cut('2000-01-01');
    try {
      const { env, store, post, open, LEDGER } = withLedger();
      const day = dayOf(Date.now());
      const key = `private/linked-index/${day}.json`;
      const [a, b, c, d] = ['a3', 'b4', 'c5', 'd6'].map((x) => x.repeat(16));
      expect((await post(envelope({ id: a }))).status).toBe(200);
      const slot = open(day);
      await slot.ledger.alarm();
      env.LEDGER = undefined;
      env.LEDGER_FROM = '2999-01-01';
      expect((await post(envelope({ id: b }))).status).toBe(200);
      env.LEDGER = LEDGER;
      delete env.LEDGER_FROM;
      expect((await post(envelope({ id: c }))).status).toBe(200);
      await slot.ledger.alarm();
      const ids = () =>
        read(store, key)
          .records.map((r: { id: string }) => r.id)
          .sort();
      expect(ids()).toEqual([a, b, c]);
      // The index it just wrote is its own: the next flush checks the etag and does not read the index.
      const get = env.LAB.get;
      let reads = 0;
      env.LAB.get = async (k) => {
        if (k === key) reads++;
        return get(k);
      };
      expect((await post(envelope({ id: d }))).status).toBe(200);
      await slot.ledger.alarm();
      expect(reads).toBe(0);
      expect(ids()).toEqual([a, b, c, d]);
    } finally {
      restore();
    }
  });

  it('logs and replaces an unreadable day index instead of stalling the flush', async () => {
    const restore = cut('2000-01-01');
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const { store, post, open, env } = withLedger();
      const day = dayOf(Date.now());
      await env.LAB.put(`private/linked-index/${day}.json`, 'not json');
      expect((await post(envelope())).status).toBe(200);
      await open(day).ledger.alarm();
      expect(read(store, `private/linked-index/${day}.json`).records).toHaveLength(1);
      expect(error).toHaveBeenCalledWith(JSON.stringify({ lab: 'ledger-foreign-index-unreadable' }));
    } finally {
      error.mockRestore();
      restore();
    }
  });

  it('schedules the alarm again on a retry after a failed alarm write', async () => {
    const { env } = setup();
    const { open } = ledgerNamespace(env);
    const day = '2026-12-05';
    const slot = open(day);
    const storage = slot.ledger['state'].storage;
    const setAlarm = storage.setAlarm;
    let calls = 0;
    storage.setAlarm = async (at) => {
      calls++;
      if (calls === 1) throw new Error('alarm write failed');
      return setAlarm(at);
    };
    const call = () =>
      slot.ledger.fetch(
        new Request('https://ledger/', {
          method: 'POST',
          body: JSON.stringify({ op: 'index', day, key: 'linked/x/y.json.gz', size: 9, entry: '{}' }),
        }),
      );
    await expect(call()).rejects.toThrow('alarm write failed');
    expect(slot.alarm).toBeNull();
    expect((await call()).status).toBe(200);
    expect(calls).toBe(2);
    expect(slot.alarm).not.toBeNull();
  });

  it('writes a 100,000-entry day index that parses, with the declared length', async () => {
    const { env, store } = setup();
    const { open } = ledgerNamespace(env);
    const slot = open('2026-12-05');
    const day = '2026-12-05';
    const call = (body: unknown) =>
      slot.ledger.fetch(new Request('https://ledger/', { method: 'POST', body: JSON.stringify(body) }));
    for (let i = 0; i < 100000; i++) {
      const id = i.toString(16).padStart(32, '0');
      const key = `linked/${'b'.repeat(32)}/${id}.json.gz`;
      // Direct index calls (a lost admission) also count the record.
      await call({ op: 'index', day, key, size: 900, entry: JSON.stringify({ id, key, note: 'ü' }) });
    }
    await slot.ledger.alarm();
    const index = read(store, `private/linked-index/${day}.json`);
    expect(index.records).toHaveLength(100000);
    expect(index.records[99999].note).toBe('ü');
  }, 120_000);
});
