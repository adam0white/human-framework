/** Exact controls from 5.0.0 at 7a770290. A comparison against the original
 * scalar reader covers every coefficient, continuation and hazard boundary.
 * The public test checks that a changed physical state affects a real choice. */
import { expect, test } from 'vitest';
import {
  authoredPerson,
  exampleOffers,
  exampleSpec,
  MINUTE,
  need,
  openingInputs,
  START,
} from '../examples/minimal.ts';
import { bodyOwner } from '../src/body/body.ts';
import { DAY, required, sampledColumns, sampledPath, scalarAt } from '../src/body/span.ts';
import { createPerson, createRun, exportRun, replay, restoreRun, step } from '../src/index.ts';
import { hashCanonical } from '../src/run-canonical.ts';
import type { Fidelity, InitialBody, Input } from '../src/run-schema.ts';
import { frame, initial } from './w1-fixture.ts';

const daily: Fidelity = { mode: 'daily', dayMs: DAY, anchor: 0 };
const fine: Fidelity = { mode: 'fine' };

const kinds = ['plain', 'sleep', 'injured', 'ill', 'exposed', 'fasting'] as const;
type Case = (typeof kinds)[number];

function probe(kind: Case, fidelity: Fidelity, altered = false) {
  const sleep = kind === 'sleep';
  const start: InitialBody = {
    ...initial(),
    satiety: 0.81,
    hydration: 0.79,
    sleepPressure: sleep ? 0.24 : 0.73,
    sleepDebtHours: 2.3,
    asleep: sleep,
    exertion: 0.11,
    depletion: 0.06,
    bladder: { fill: 0.67, pending: 0.39 },
  };
  if (kind === 'injured')
    start.injuries = [
      {
        id: 'leg',
        part: 'leg',
        severity: altered ? 0.21 : 0.41,
        healRatePerDay: 0.12,
        bleeding: 0.09,
        since: 0,
        affects: { moving: 0.8 },
      },
    ];
  if (kind === 'ill')
    start.illnesses = [
      {
        id: 'ill',
        kind: 'chill',
        severity: altered ? 0.17 : 0.34,
        trendPerDay: -0.2,
        contagious: false,
        since: 0,
      },
    ];
  if (kind === 'exposed')
    start.exposures = [{ agent: 'dust', recent: altered ? 0.15 : 0.1, cumulative: 0.6, lastAt: 0 }];
  const ctx = { ...frame(), phase: 1 as const, fidelity };
  const { state, continuation, dozeContinuation } = bodyOwner.initialize(start, ctx);
  const x = bodyOwner.advance(state, {
    ...ctx,
    from: 0,
    to: 240 * MINUTE,
    priorWorldRevision: 0,
    continuation,
    dozeContinuation,
    life: { birthAt: -41 * 365.25 * DAY },
    load: { mode: sleep ? 'sleep' : 'awake', effort: sleep ? 0 : 0.17, focus: 0.1 },
    environment: { cold: 0.2, dark: 0.3 },
    perception: { fasting: kind === 'fasting', fastingDays: kind === 'fasting' ? 3 : 0 },
  });
  return { out: x, hash: hashCanonical('body-projection-v5', x) };
}

// Generated with hashCanonical('body-projection-v5', output) against the
// released owner above before changing any numerical code. The fixture
// supplies an explicit, build-independent parameter hash.
const baseline: Record<'daily' | 'fine', Record<Case, string>> = {
  daily: {
    plain: '14aca65ec6d3d62c8aee961327a6dc3f5c01c344410d527b2a119154685eb0e0',
    sleep: '98355801da379fe9f9ec8f08763ad22e3c76ec9a84414032c080c6edcea5a7e7',
    injured: 'f83de5b02c0fbaae50b951e0e60ee05ba4d9fee5a49fa9f646bde08e4ac69a49',
    ill: 'c62abcf591c6e657653e761fd6e7682318604e0c81e4ba1895a61ce83db5d747',
    exposed: '864a39ee8eb5427b6fc2e30fe1cb163b11d6d2c7873a627d332387272a5ea8e3',
    fasting: '60cd4609ae9ae3a86af25fc5fe270df8c8517d11975cc22e72c6b781a5572f74',
  },
  fine: {
    plain: 'ba332fe89d906ad895d7ceaf769f9dde354f03d3a75451763c1d83c7da0c082b',
    sleep: '11f2935ab31386a6b2a3e7cb70a44bfaad9f77d4e1b4491532fbf5e09065139d',
    injured: '1ec0eaf5a20c852be48d16fd46cbaa3e4f3e2f9784dd5c128f24b3c713ada0dd',
    ill: '451ace3b20281fdc644b31624546af472ccf63f6f2ec44d9a2806143929f7d08',
    exposed: '8a5ecc4bbb9e06703d15bbe2036039d1c1b8f8274544c69115dc394aadef4324',
    fasting: '52038791fc7fbf81c2cc568c9c29ed0eb5ab637761d245d28e087e246a734921',
  },
};

test('analytic stores, sleep transitions and active field fallbacks retain the 5.0.0 projections', () => {
  for (const fidelity of [daily, fine])
    for (const kind of kinds) {
      const { out, hash } = probe(kind, fidelity);
      expect(out.advancedThrough).toBe(240 * MINUTE);
      expect(out.randomBoundary).toBeNull();
      expect(hash).toBe(baseline[fidelity.mode][kind]);
      if (kind === 'sleep') {
        expect(out.state.sleepPressure).toBeLessThan(0.2);
        expect(out.state.sleepDebtHours).toBeLessThan(2.3);
      } else {
        expect(out.state.sleepPressure).toBeGreaterThan(0.75);
        expect(out.state.sleepDebtHours).toBeGreaterThan(2.3);
      }
      if (kind === 'injured' || kind === 'ill' || kind === 'exposed') {
        const changed = probe(kind, fidelity, true);
        expect(changed.hash).not.toBe(hash);
        const observed = (x: typeof out) => {
          const path =
            kind === 'exposed'
              ? x.trajectory.fields.find((r) => r.field.component === 'exposure-recent')?.path
              : x.trajectory.readout.find((r) => r.field === (kind === 'injured' ? 'moving' : 'pain'))?.path;
          return scalarAt(required(path), x.advancedThrough);
        };
        if (kind === 'ill') expect(observed(changed.out)).toBeLessThan(observed(out));
        else expect(observed(changed.out)).toBeGreaterThan(observed(out));
        expect(probe(kind, fidelity).hash).toBe(hash);
      }
    }
});

test('shared samples preserve each scalar mesh and refusal at the original work limit', () => {
  for (const [from, span] of [
    [0, 0],
    [-20, 1],
    [5, 137],
    [0, 21_600_001],
    [2 ** 52, 111],
  ] as const) {
    for (const tolerance of [1e-7, 1e-12]) {
      const values = (t: number) => {
        const x = (t - from) / (span || 1);
        return [1, x, x * x, Math.exp(-4 * x), Math.max(0, x - 0.31), Math.abs(x - 0.25)];
      };
      const columns = values(from).map((_, i) => (row: number[]) => required(row[i]));
      const control = columns.map((column) =>
        sampledPath(from, from + span, (t) => column(values(t)), 0, undefined, undefined, tolerance),
      );
      const paired = sampledColumns(from, from + span, columns, values, tolerance);
      expect(paired).toStrictEqual(control);
    }
  }
  const alternating = (t: number) => Math.floor(t) % 2;
  expect(() => sampledPath(0, 10007, alternating)).toThrow('readout interpolation');
  expect(() =>
    sampledColumns(0, 10007, [() => 1, (t: number) => alternating(t)], (t: number) => t, 1e-12),
  ).toThrow('readout interpolation');
});

test('an unchanged store survives cancellation in the quartic weights', () => {
  const level = 46.57776;
  const from = 30 * DAY + 8 * 60 * MINUTE;
  const to = from + 30 * MINUTE;
  const steady = () => level;
  const paths = sampledColumns(from, to, [steady, (x: number) => x], (t) => (t - from) / (to - from), 1e-12);
  const path = required(paths[0]);
  expect(path).toStrictEqual(sampledPath(from, to, steady));
  expect(path).toHaveLength(1);
  for (const at of [from, from + 1, from + 37569, to - 1, to]) {
    expect(scalarAt({ from, to, segments: path }, at)).toBe(level);
    expect(scalarAt({ from, to, segments: required(paths[1]) }, at)).toBeCloseTo(
      (at - from) / (to - from),
      12,
    );
  }
  // Change each node and each residual check separately. A split must
  // preserve the pulse, even when the other eight samples are identical.
  for (let at = 0; at <= 8; at++) {
    const pulse = (t: number) => level + (t === at ? 0.25 : 0);
    const changed = sampledPath(0, 8, pulse);
    expect(changed.length).toBeGreaterThan(1);
    expect(scalarAt({ from: 0, to: 8, segments: changed }, at)).toBeCloseTo(level + 0.25, 11);
    expect(() => sampledPath(0, 8, pulse, 0, 0)).toThrow('readout interpolation');
  }
});

test('ordinary stepping, restore and replay accept a long sleep debt', () => {
  // A six-seat Exile run reached 47.83623586825102 on day 31.
  // One ordinary adult with that debt is enough to reproduce the failure.
  for (const sleepDebtHours of [46, 46.57776, 47.83623586825102, 48]) {
    const run = need(createRun(exampleSpec()));
    const p = authoredPerson('ada', 'Ada');
    p.state.body.sleepDebtHours = sleepDebtHours;
    need(createPerson(run, p));
    const until = START + 57600;
    expect(need(step(run, { until, inputs: [] })).at).toBe(until);
    const save = exportRun(run);
    expect(exportRun(need(restoreRun(structuredClone(save))))).toStrictEqual(save);
    expect(need(replay(save)).fullHash).toBe(save.hashes.full);
  }
});

test('an observed injury changes the next work choice and survives native recovery', () => {
  function choose(injured: boolean) {
    const run = need(createRun(exampleSpec()));
    const p = authoredPerson('ada', 'Ada');
    p.state.needs.competence = 0.08;
    p.state.body.sleepPressure = 0.31;
    need(createPerson(run, p));
    const fidelity: Fidelity = { mode: 'daily', dayMs: DAY, anchor: START };
    const at = START + 11 * MINUTE;
    const input: Input = {
      id: 'injury',
      at,
      source: { type: 'host', id: 'world' },
      kind: 'body.received',
      payload: {
        person: 'ada',
        evidenceId: 'observed:hit',
        receipt: {
          type: 'injured',
          injury: { part: 'leg', severity: 0.7, healRatePerDay: 0.1, affects: { moving: 0.9 } },
        },
      },
    };
    need(step(run, { until: at, fidelity, inputs: injured ? [input] : [] }));
    const offers = exampleOffers('ada', ['work', 'rest']);
    const work = required(offers[0]);
    work.demands.requires = { moving: 0.85 };
    work.expected.needs = { competence: 0.9 };
    required(offers[1]).expected.needs = { rest: 0.1 };
    const after = at + 10 * MINUTE;
    const result = need(
      step(run, {
        until: after,
        fidelity,
        inputs: openingInputs([{ id: 'ada', offers }]).map((x) => ({ ...x, at: after })),
      }),
    );
    const save = exportRun(run);
    expect(exportRun(need(restoreRun(structuredClone(save))))).toStrictEqual(save);
    expect(need(replay(save)).fullHash).toBe(save.hashes.full);
    return required(result.events.flatMap((x) => (x.data.kind === 'decision' ? [x.data.decision] : []))[0]);
  }
  const unaffected = choose(false);
  expect(unaffected.chosenAction).toBe('work');
  const changed = choose(true);
  expect(changed.chosenAction).toBe('rest');
  expect(changed.considered.find((c) => c.action === 'work')?.vetoed).toEqual({
    kind: 'cannot',
    reason: 'capacity:moving',
  });
  expect(choose(false)).toStrictEqual(unaffected);
});
