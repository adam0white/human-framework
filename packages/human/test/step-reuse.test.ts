/** SCOPE: work a step does not repeat gives what doing it again gives. Body cells reused between probes equal cells
 * integrated from a fresh copy, under every changed condition; settled memory stays checked at the edges; the text
 * kept for an input is its canonical text.
 */
import { expect, it } from 'vitest';
import { bodyOwner } from '../src/body/body.ts';
import { required } from '../src/body/span.ts';
import { GIST_DEFAULTS, MEMORY_DEFAULTS, memoryOwner } from '../src/memory/memory.ts';
import { canonicalJson, canonicalParsed, hashCanonical, hashCanonicalText } from '../src/run-canonical.ts';
import type { EffectiveParameters, MemoryOwnedState } from '../src/run-schema.ts';
import { frame, initial } from './w1-fixture.ts';

type Span = Parameters<typeof bodyOwner.advance>[1];
type Body = Pick<ReturnType<typeof bodyOwner.advance>, 'state' | 'continuation' | 'dozeContinuation'>;
const HOUR = 3600000;
const span = (x: Body, from: number, to: number, changed: Partial<Span> = {}): Span => ({
  effective: frame().effective,
  effectiveParametersHash: '0'.repeat(64),
  person: 'a',
  from,
  to,
  phase: 1,
  fidelity: { mode: 'fine' },
  priorWorldRevision: 0,
  causes: [],
  continuation: x.continuation,
  dozeContinuation: x.dozeContinuation,
  load: { mode: 'awake', effort: 0.2, focus: 0.1 },
  life: { birthAt: -30 * 365.25 * 86400000 },
  environment: {},
  perception: { fasting: false, fastingDays: 0 },
  ...changed,
});
const hurt = (): Body => {
  const x = bodyOwner.initialize(initial(), frame());
  return bodyOwner.receive(
    x.state,
    {
      kind: 'receipt',
      id: 'hit',
      receipt: {
        type: 'injured',
        injury: { part: 'leg', severity: 0.4, healRatePerDay: 0.1, bleeding: 0.2 },
      },
    },
    { ...frame(), continuation: x.continuation, dozeContinuation: x.dozeContinuation },
  );
};

it('reuses later body cells only where a fresh integration gives the same ones', () => {
  const start = hurt();
  const advance = (x: Body, from: number, to: number, changed: Partial<Span> = {}) =>
    bodyOwner.advance(x.state, span(x, from, to, changed));
  const same = (x: Body, from: number, to: number, changed: Partial<Span> = {}) => {
    const result = advance(x, from, to, changed);
    expect(result).toEqual(advance(structuredClone(x) as Body, from, to, changed));
    return result;
  };
  const { effective } = frame();
  const hungry = {
    ...effective,
    builtins: {
      ...effective.builtins,
      BODY_DEFAULTS: {
        ...effective.builtins.BODY_DEFAULTS,
        satietyPerMinute: effective.builtins.BODY_DEFAULTS.satietyPerMinute * 2,
      },
    },
  };
  const changes: Partial<Span>[] = [
    { environment: { cold: 0.8 } },
    { environment: { dark: 0.8 } },
    { load: { mode: 'awake', effort: 0.9, focus: 0.1 } },
    { life: { birthAt: -80 * 365.25 * 86400000 } },
    { perception: { fasting: true, fastingDays: 3 } },
    { fidelity: { mode: 'daily', dayMs: 86400000, anchor: 0 } },
    { effective: hungry },
  ];
  // A far probe fills the tables; then the near probe of the same state, and the far one again from there.
  const far = advance(start, 0, 12 * HOUR);
  const near = same(start, 0, HOUR);
  expect(same(near, HOUR, 12 * HOUR).state).toEqual(far.state);
  for (const changed of changes) {
    same(start, 0, 12 * HOUR, changed);
    same(near, HOUR, 12 * HOUR, changed);
  }
  // The same body opening its cells from another anchor, under the condition the span already has.
  const opening = advance(start, 0, 0);
  expect(opening.continuation.cells).toHaveLength(0);
  same(opening, 0, 12 * HOUR);
  const anchor = { ...opening.continuation.anchor, satiety: 0.3 };
  same({ ...opening, continuation: { ...opening.continuation, anchor } }, 0, 12 * HOUR);
  // Fields the cells do not carry: the same continuation under another body.
  const tended = structuredClone(near.state) as Body['state'];
  required(tended.injuries[0]).tendedAt = HOUR;
  const other = same({ ...near, state: tended }, HOUR, 12 * HOUR);
  expect(other.state.injuries).not.toEqual(far.state.injuries);
});

it('checks every memory it did not settle itself, and settled memory cannot be changed', () => {
  const state: MemoryOwnedState = {
    episodes: [
      { id: 'e0', at: 0, kind: 'outcome', valence: 0, salience: 0.8, summary: 'meal', tags: ['food'] },
    ],
    expectations: [],
    gists: [],
    nextEpisode: 1,
    nextGist: 0,
  };
  const { state: settled } = memoryOwner.advance(state, {
    effective: { builtins: { MEMORY_DEFAULTS, GIST_DEFAULTS } } as EffectiveParameters,
    effectiveParametersHash: '0'.repeat(64),
    person: 'a',
    from: 0,
    to: HOUR,
    phase: 1,
    fidelity: { mode: 'fine' },
    priorWorldRevision: 0,
    causes: [],
    continuation: { anchor: { at: 0, conditionId: 'initial' }, state },
    allocations: [],
  });
  expect(Object.isFrozen(state.episodes)).toBe(false);
  expect(memoryOwner.validate(settled, [])).toEqual([]);
  expect(() => {
    required((settled as MemoryOwnedState).episodes[0]).salience = 7;
  }).toThrow(TypeError);
  expect(() => required((settled as MemoryOwnedState).episodes[0]).tags.push('x')).toThrow(TypeError);
  const forged = structuredClone(settled) as MemoryOwnedState;
  required(forged.episodes[0]).salience = 7;
  // The frozen records of a settled state do not vouch for a container with anything else in it.
  for (const bad of [
    forged,
    { ...settled, episodes: forged.episodes },
    { ...settled, nextEpisode: 0 },
    { ...settled, gists: forged.episodes },
    { ...settled, extra: 1 },
  ])
    expect(memoryOwner.validate(bad as unknown as MemoryOwnedState, [])).not.toEqual([]);
  expect(memoryOwner.validate(settled, [{ kind: 'episode', id: 'e4' }])).not.toEqual([]);
});

it('keeps canonical text and hashes for parsed input', () => {
  const value = { b: 'é "', a: [{ 10: 1, 9: 2, z: null }], '01': 0.1, '-1': 1e21, é: true };
  const parsed: unknown = JSON.parse(canonicalJson(value));
  // Integer-like keys are the case the native writer gets wrong.
  expect(JSON.stringify(parsed)).not.toBe(canonicalJson(value));
  expect(canonicalParsed(parsed)).toBe(canonicalJson(value));
  const plain: unknown = JSON.parse(canonicalJson({ b: 'é "', a: [1.5, { z: null, y: 1e-7 }] }));
  expect(canonicalParsed(plain)).toBe(canonicalJson(plain));
  expect(hashCanonicalText('d"', canonicalParsed(parsed))).toBe(hashCanonical('d"', parsed));
});
