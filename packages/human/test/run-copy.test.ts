/** SCOPE: a host's own copy goes on exactly as the copied run, and a stale or damaged copy is refused.
 * Control: the archive alone, revived without its trimmed journals and offer index, does not continue.
 */
import { beforeAll, expect, test } from 'vitest';
import * as HF from '../src/index.ts';
import { expandedArchive } from '../src/run-archive.ts';
import { hashCanonical } from '../src/run-canonical.ts';
import { restoreKernel } from '../src/run-kernel.ts';
import { buildParameters } from '../src/run-parameters.ts';
import { exampleOffers, freshHost, MINUTE, need, openingInputs, START, serve, setup } from './support.ts';

const DAY = 1440 * MINUTE;
const offers = exampleOffers('ada');
const book = new Map([['ada', offers]]);
const source = setup();
const host = freshHost();
let at = 0;
const parsed = (copy: HF.RunCopy): HF.RunCopy => JSON.parse(JSON.stringify(copy));
const reseal = (good: HF.RunCopy, change: Partial<HF.RunCopy>): HF.RunCopy => {
  const { digest: _old, ...body } = { ...good, ...change };
  return {
    ...body,
    digest: hashCanonical('hf-run4/copy', body.format, body.version, body.engine, body.body),
  };
};

beforeAll(() => {
  serve(source, host, book, START + DAY, openingInputs([{ id: 'ada', offers }]));
  // Stop while an activity is open, so the copy has to carry its offer revision.
  for (at = START + DAY; ; at += 7 * MINUTE) {
    serve(source, host, book, at);
    if (HF.exportRun(source).current.people.ada?.activity) break;
  }
});

test('a restored copy stays byte-identical to the original over several days', () => {
  const copied = HF.exportRunCopy(source);
  const copy = need(HF.restoreRunCopy(parsed(copied)));
  expect(HF.exportRunCopy(copy)).toStrictEqual(copied);
  const one = HF.forkRun(source);
  const hosts = [structuredClone(host), structuredClone(host)] as const;
  for (let day = 1; day <= 4; day++) {
    serve(one, hosts[0], book, at + day * DAY);
    serve(copy, hosts[1], book, at + day * DAY);
    // The whole private record, not only the archive: journals, indexes, open offers.
    expect(HF.exportRunCopy(copy).body).toBe(HF.exportRunCopy(one).body);
    // A run copied every day and one copied now for the first time pack to the same text.
    expect(HF.exportRunCopy(HF.forkRun(one)).body).toBe(HF.exportRunCopy(one).body);
  }
  const end = HF.exportRun(copy);
  expect(JSON.stringify(end)).toBe(JSON.stringify(HF.exportRun(one)));
  expect(need(HF.replay(end)).fullHash).toBe(end.hashes.full);
  expect(hosts[1].completed).toBeGreaterThan(host.completed);
}, 60_000);

test('a copy keeps a pending host boundary and duplicate-input evidence', () => {
  const run = setup();
  const reached = need(HF.step(run, { until: START, inputs: openingInputs([{ id: 'ada', offers }]) }));
  expect(reached.boundary.type).toBe('world-required');
  expect(need(HF.verifyRunCopy(parsed(HF.exportRunCopy(run)))).fullHash).toBe(HF.exportRun(run).hashes.full);
  const copy = need(HF.restoreRunCopy(parsed(HF.exportRunCopy(run))));
  const [a, b] = [freshHost(), freshHost()];
  serve(run, a, book, START + 90 * MINUTE, [], reached);
  serve(copy, b, book, START + 90 * MINUTE, [], reached);
  expect(HF.exportRunCopy(copy).body).toBe(HF.exportRunCopy(run).body);
  const again = openingInputs([{ id: 'ada', offers }]).map((input) => ({
    ...input,
    at: START + 91 * MINUTE,
  }));
  expect(HF.step(copy, { until: START + 92 * MINUTE, inputs: again })).toStrictEqual(
    HF.step(run, { until: START + 92 * MINUTE, inputs: again }),
  );
});

test('a worker can verify a whole copy by replay and return a report bound to that copy', () => {
  const copy = parsed(HF.exportRunCopy(source));
  const archive = HF.exportRun(source);
  const report = need(HF.verifyRunCopy(copy));
  expect(structuredClone(report)).toStrictEqual({
    copyDigest: copy.digest,
    fullHash: archive.hashes.full,
    hostEdition: archive.host.edition,
    transactions: archive.current.counters.nextTransaction - 1,
    verified: true,
  });
  expect(HF.exportRunCopy(source)).toStrictEqual(copy);
  expect(HF.verifyRunCopy({ ...copy, digest: 'corrupt' })).toMatchObject({
    ok: false,
    error: { code: 'hash-mismatch' },
  });
  expect(HF.verifyRunCopy(HF.exportRunCopy(source, { recent: true }))).toMatchObject({
    ok: false,
    error: { code: 'unsupported-archive' },
  });
});

test('restore and verification use only inert own fields for a copy and its report', () => {
  const copy = HF.exportRunCopy(setup());
  let reads = 0;
  for (const key of Object.keys(copy) as (keyof HF.RunCopy)[]) {
    const accessor = Object.defineProperty({ ...copy }, key, {
      get() {
        reads++;
        return copy[key];
      },
    });
    expect(HF.restoreRunCopy(accessor).ok).toBe(false);
    expect(HF.verifyRunCopy(accessor).ok).toBe(false);
  }
  expect(reads).toBe(0);
  expect(HF.restoreRunCopy(Object.create(copy)).ok).toBe(false);
});

test('audit catches a resealed private-record mismatch invisible in a replay of the archive', () => {
  const copy = HF.exportRunCopy(source);
  const full = HF.exportRun(source).hashes.full;
  const check = (body: unknown, path: string) => {
    const changed = reseal(copy, { body: JSON.stringify(body) });
    expect(HF.exportRun(need(HF.restoreRunCopy(changed))).hashes.full).toBe(full);
    expect(HF.verifyRunCopy(changed)).toMatchObject({ ok: false, error: { code: 'hash-mismatch', path } });
  };
  const offers = JSON.parse(copy.body);
  offers.activityOffers[0][1]++;
  check(offers, '$.body.activityOffers');
  const journals = JSON.parse(copy.body);
  expect(journals.grown.events.items.length).toBeGreaterThan(64);
  journals.grown.events.items.shift();
  check(journals, '$.body.grown.events');
  const flag = JSON.parse(copy.body);
  flag.started = false;
  check(flag, '$.body.started');
}, 30_000);

test('copying and restoring change neither the source nor each other', () => {
  const before = HF.exportRunCopy(source);
  const copy = need(HF.restoreRunCopy(before));
  serve(copy, structuredClone(host), book, at + 2 * DAY);
  expect(HF.exportRunCopy(source)).toStrictEqual(before);
});

test('a stale, damaged or foreign copy is refused', () => {
  const good = HF.exportRunCopy(source);
  const resealed = (change: Partial<HF.RunCopy>): HF.RunCopy => reseal(good, change);
  const code = (input: unknown) => {
    const result = HF.restoreRunCopy(input);
    return result.ok ? 'ok' : result.error.code;
  };
  expect(code(resealed({}))).toBe('ok');
  expect(code({ ...good, body: good.body.replace(/"at":(\d)/, '"at":9') })).toBe('hash-mismatch');
  expect(code({ ...good, body: good.body.slice(0, -1) })).toBe('hash-mismatch');
  expect(code(resealed({ engine: { ...good.engine, build: 'another' } }))).toBe('unsupported-archive');
  expect(code(resealed({ version: 3 as 2 }))).toBe('unsupported-archive');
  // A whole run cannot pass for a recent copy, which would lack its admissions.
  expect(code(resealed({ version: 2 }))).toBe('invalid-admission');
  expect(code(resealed({ body: '{' }))).toBe('invalid-admission');
  expect(code(resealed({ body: '{}' }))).toBe('invalid-admission');
  const body = JSON.parse(good.body);
  expect(code(resealed({ body: JSON.stringify({ ...body, activityOffers: [] }) }))).toBe('invalid-admission');
  for (const changed of [
    { arrivals: {} },
    { started: 'false' },
    { activityOffers: [...body.activityOffers, ...body.activityOffers] },
    { activityOffers: [...body.activityOffers, ['extra', 1]] },
    { grown: { ...body.grown, settlements: undefined } },
    { grown: { ...body.grown, unexpected: { pool: [], items: [] } } },
  ]) {
    expect(code(resealed({ body: JSON.stringify({ ...body, ...changed }) }))).toBe('invalid-admission');
  }
  for (const pool of [
    ['a', [0, -1]],
    ['a', [0, 0.5]],
    ['a', [0, 1]],
    ['a', [0, 0], [1, 1]],
    ['a', [0, 0, 0], [1, 1, 0, 0]],
    [[0], [2, 0]],
    [{ x: 0 }],
  ]) {
    const grown = { ...body.grown, effects: { pool, items: [pool.length - 1] } };
    expect(code(resealed({ body: JSON.stringify({ ...body, grown }) }))).toBe('invalid-admission');
  }
  for (const junk of [null, undefined, 1, 'x', [], {}, HF.exportRun(source)])
    expect(code(junk)).not.toBe('ok');
});

test('control: the archive alone does not continue as the run does', () => {
  const archive = HF.exportRun(source);
  const parameters = need(buildParameters(archive.initial.spec.tuning));
  const naive = restoreKernel(expandedArchive(archive), parameters);
  const one = HF.forkRun(source);
  serve(one, structuredClone(host), book, at + DAY);
  let same = false;
  try {
    serve(naive, structuredClone(host), book, at + DAY);
    same = HF.exportRunCopy(naive).body === HF.exportRunCopy(one).body;
  } catch {
    // The missing offer revision stops it.
  }
  expect(same).toBe(false);
});
