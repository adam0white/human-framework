import { expect, test, vi } from 'vitest';
import type { Env } from '../../worker/lab.ts';
import { reserveTranslation, type TranslationEnv, translate } from '../../worker/translate.ts';
import { admitDaily } from '../../worker/wai-budget.ts';

function bucket(): Env['LAB'] {
  const values = new Map<string, { raw: string; revision: number }>();
  let revision = 0;
  return {
    async get(key) {
      const captured = values.get(key)?.raw ?? null;
      const etag = String(values.get(key)?.revision ?? 0);
      return captured === null
        ? null
        : {
            key,
            etag,
            size: captured.length,
            uploaded: new Date(),
            text: async () => captured,
            json: async <T>() => JSON.parse(captured) as T,
          };
    },
    async put(key, value, options) {
      if (
        options?.onlyIf?.etagMatches !== undefined
          ? options.onlyIf.etagMatches !== String(values.get(key)?.revision ?? 0)
          : values.has(key)
      )
        return null;
      const raw = String(value);
      revision++;
      values.set(key, { raw, revision });
      return { key, etag: String(revision), size: raw.length, uploaded: new Date() };
    },
    async delete() {},
    async list() {
      return { objects: [], truncated: false };
    },
  };
}
test('concurrent reservations preserve the daily and lifetime hard caps', async () => {
  const b = bucket();
  const results = await Promise.all(
    Array.from({ length: 20 }, (_, i) => reserveTranslation(b, `browser${i}`, '2026-10-23', `address${i}`)),
  );
  expect(results.filter(Boolean).length).toBeLessThanOrEqual(10);
  let total = results.filter(Boolean).length;
  for (let day = 24; day < 29; day++)
    for (let i = 0; i < 10; i++)
      total += Number(await reserveTranslation(b, 'browser', `2026-10-${day}`, `address${i}`));
  expect(total).toBe(25);
});
test('invalid bodies and missing binding never invoke AI or reserve capacity', async () => {
  const env: TranslationEnv = { LAB: bucket() };
  expect((await translate({ text: 'x' }, env, '192.0.2.1')).status).toBe(400);
  expect(
    (
      await translate(
        {
          text: 'rest',
          browser: '00000000-0000-0000-0000-000000000000',
          acts: [{ id: 'rest', label: 'Rest' }],
        },
        env,
        '192.0.2.1',
      )
    ).status,
  ).toBe(503);
  for (let i = 0; i < 10; i++)
    expect(await reserveTranslation(env.LAB, 'browser', '2026-10-23', `address${i}`)).toBe(true);
  expect(await reserveTranslation(env.LAB, 'browser', '2026-10-23', 'address10')).toBe(false);
});

test('a provider error reserves the failed call and blocks subsequent inference', async () => {
  const env: TranslationEnv = {
    LAB: bucket(),
    AI: {
      async run() {
        throw Error('provider usage limit');
      },
    },
  };
  const input = {
    text: 'rest',
    browser: '00000000-0000-0000-0000-000000000000',
    acts: [{ id: 'rest', label: 'Rest' }],
  };
  expect((await translate(input, env, '192.0.2.1')).status).toBe(503);
  expect((await translate(input, env, '192.0.2.1')).status).toBe(429);
  expect(await reserveTranslation(env.LAB, 'other', '2026-10-24', 'address')).toBe(false);
});

test('translator dispatch shares the scripts daily ceiling', async () => {
  let calls = 0;
  const env: TranslationEnv = {
    LAB: bucket(),
    AI: {
      async run() {
        calls++;
        return {};
      },
    },
  };
  expect(await admitDaily(env.LAB, new Date().toISOString().slice(0, 10), 'local', 11999)).toBe(true);
  expect(
    (
      await translate(
        {
          text: 'rest',
          browser: '00000000-0000-0000-0000-000000000000',
          acts: [{ id: 'rest', label: 'Rest' }],
        },
        env,
        '192.0.2.1',
      )
    ).status,
  ).toBe(429);
  expect(calls).toBe(0);
});

test('Clairic must reserve against the new UTC day after a midnight Clef response', async () => {
  vi.useFakeTimers();
  try {
    vi.setSystemTime(new Date('2026-10-23T23:59:59Z'));
    let calls = 0;
    const env: TranslationEnv = {
      LAB: bucket(),
      AI: {
        async run() {
          calls++;
          vi.setSystemTime(new Date('2026-10-24T00:00:01Z'));
          return {};
        },
      },
    };
    await admitDaily(env.LAB, '2026-10-24', 'local', 12000);
    expect(
      (
        await translate(
          {
            text: 'rest',
            browser: '00000000-0000-0000-0000-000000000000',
            acts: [{ id: 'rest', label: 'Rest' }],
          },
          env,
          '192.0.2.1',
        )
      ).status,
    ).toBe(429);
    expect(calls).toBe(1);
  } finally {
    vi.useRealTimers();
  }
});

// Security review 2026-12-01: the browser id is client-chosen, so one sender used to spend the whole daily 10
// (and, over three days, the lifetime 25) by sending ten browser ids.
test('one address cannot spend the whole daily allocation with fresh browser ids', async () => {
  let calls = 0;
  const env: TranslationEnv = {
    LAB: bucket(),
    AI: {
      async run() {
        calls++;
        return {};
      },
    },
  };
  const request = (i: number) => ({
    text: 'rest',
    browser: `00000000-0000-0000-0000-${String(i).padStart(12, '0')}`,
    acts: [{ id: 'rest', label: 'Rest' }],
  });
  let admitted = 0;
  for (let i = 0; i < 10; i++)
    if ((await translate(request(i), env, '203.0.113.7')).status === 200) admitted++;
  expect(admitted).toBe(3);
  expect(calls).toBe(6);
  expect((await translate(request(11), env, '198.51.100.9')).status).toBe(200);
  // The counter holds a coarse bucket of a salted hash, never the address.
  const stored = await (await env.LAB.get('ai-budget/free-text-v1.json'))?.text();
  expect(stored).not.toContain('203.0.113');
  expect(stored).not.toContain('198.51.100');
});

test('a counter written before per-address limits keeps its lifetime count', async () => {
  const env: TranslationEnv = { LAB: bucket() };
  const day = '2026-12-01';
  await env.LAB.put(
    'ai-budget/free-text-v1.json',
    JSON.stringify({ count: 24, day, daily: 2, browsers: { a: 2 } }),
  );
  expect(await reserveTranslation(env.LAB, 'b', day, 'x')).toBe(true);
  expect(await reserveTranslation(env.LAB, 'c', day, 'y')).toBe(false);
  const state = JSON.parse((await (await env.LAB.get('ai-budget/free-text-v1.json'))?.text()) ?? '{}');
  expect(state.count).toBe(25);
});

test('text the host always refuses spends no reservation and no inference', async () => {
  let calls = 0;
  const env: TranslationEnv = {
    LAB: bucket(),
    AI: {
      async run() {
        calls++;
        return {};
      },
    },
  };
  const result = await translate(
    {
      text: 'rest tomorrow',
      browser: '00000000-0000-0000-0000-000000000000',
      acts: [{ id: 'rest', label: 'Rest' }],
    },
    env,
    '203.0.113.7',
  );
  expect(result).toEqual({ status: 200, body: { candidate: null } });
  expect(calls).toBe(0);
  expect(await env.LAB.get('ai-budget/free-text-v1.json')).toBeNull();
});

test('a capped or blocked counter drops the old day’s salt, address buckets and browser ids on a later day', async () => {
  for (const terminal of [{ count: 25 }, { count: 3, blocked: true }]) {
    const b = bucket();
    const seeded = {
      ...terminal,
      day: '2026-10-23',
      daily: 3,
      browsers: { browser: 3 },
      salt: 'ab',
      addresses: { '0a1': 3 },
    };
    await b.put('ai-budget/free-text-v1.json', JSON.stringify(seeded));
    expect(await reserveTranslation(b, 'other', '2026-10-24', 'address')).toBe(false);
    const kept = await (await b.get('ai-budget/free-text-v1.json'))?.json<Record<string, unknown>>();
    expect(kept).toEqual({ ...terminal, day: '2026-10-24', daily: 0, browsers: {} });
    expect(await reserveTranslation(b, 'other', '2026-10-24', 'address')).toBe(false);
  }
});
