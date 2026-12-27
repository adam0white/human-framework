/** Control affine shortcuts at their actual source boundaries. Character years
 * have 365 days. The body owner's independent age scale is 365.25 days. */
import { expect, test } from 'vitest';
import { DAY, freezeData, scalarAt } from '../src/body/span.ts';
import {
  characterTraitSegments,
  readCharacterTrajectory,
  scoreNeedInputs,
  traitLine,
} from '../src/character/character.ts';
import { DEFAULT_NEEDS, materializeNeeds, projectNeedTrajectory } from '../src/needs/needs.ts';
import type { BodyTrajectory, CharacterTrajectory } from '../src/run-schema.ts';
import { characterPath, environmentPath, frame } from './w1-fixture.ts';

const year = 365 * DAY;
test('need inputs and local slopes equal the original owner on both sides of each breakpoint', () => {
  const path = structuredClone(characterPath(undefined, 0));
  const state = path.continuation.state;
  state.traits.emotionality = 0.41;
  state.traits.extraversion = 0.58;
  state.values.achievement = 0.56;
  for (const offset of [-0.08, 0, 0.04]) {
    state.character.experience.extraversion = offset;
    for (const rate of [-0.01, 0, 0.001, 0.05]) {
      path.parameters.traitPerYear.extraversion = rate;
      for (const age of [18, 40, 65]) {
        const from = age * year - 1;
        for (const key of ['extraversion', 'conscientiousness'] as const) {
          const prepared = traitLine(path, key, from);
          for (const dt of [0.125, 1, 1.25, 3600000, year]) {
            const at = from + dt;
            const before = readCharacterTrajectory(path, at),
              after = scoreNeedInputs(path, at);
            for (const k of ['emotionality', 'extraversion', 'openness', 'conscientiousness'] as const)
              expect(after.traits[k]).toBe(before.traits[k]);
            for (const k of ['tradition', 'achievement', 'stimulation', 'selfDirection'] as const)
              expect(after.values[k]).toBe(before.values[k]);
            const { segments } = characterTraitSegments(path, key, from, at);
            if (at > prepared.until) {
              expect(segments.length).toBeGreaterThan(1);
            } else {
              expect(segments).toHaveLength(1);
              const s = segments[0];
              if (s?.kind !== 'linear') throw new Error('expected a nonempty affine interval');
              expect(prepared.line(at)).toBe(s.ratePerMinute);
            }
          }
        }
      }
    }
  }
  for (const bad of [-1, Number.NaN, Number.POSITIVE_INFINITY])
    expect(() => scoreNeedInputs(path, bad)).toThrow(RangeError);
});

function context(character: CharacterTrajectory, hunger = 0.1) {
  const state = character.continuation.state;
  const fields = [
    'perceived-hunger',
    'perceived-thirst',
    'perceived-sleepiness',
    'perceived-fatigue',
    'perceived-pain',
  ] as const;
  const body: BodyTrajectory = {
    id: 'one',
    conditionId: 'one',
    from: 0,
    to: DAY,
    fields: [],
    readout: fields.map((field) => ({
      field,
      path: {
        from: 0,
        to: DAY,
        segments: [
          { kind: 'constant', from: 0, to: DAY, value: field === 'perceived-hunger' ? hunger : 0.2 },
        ],
      },
    })),
  };
  return {
    character,
    person: 'a',
    activity: null,
    asleep: false,
    body,
    traits: state.traits,
    values: state.values,
    environment: environmentPath(character),
    effective: frame().effective,
    fidelity: { mode: 'daily', anchor: 0, dayMs: DAY } as const,
    continuation: { anchor: { at: 0, conditionId: 'one' }, state: { ...DEFAULT_NEEDS } },
    forcingPerMinute: { environment: {}, command: {} },
  };
}

test('belonging uses each affine interval when a maturation boundary lies inside the day', () => {
  for (const age of [18, 65]) {
    const change = DAY / 4;
    const c = context(characterPath(undefined, change - age * year));
    const d = c.effective.builtins.NEEDS_DEFAULTS;
    const value = (t: number) => readCharacterTrajectory(c.character, t).traits.extraversion;
    const integral = (a: number, b: number) => ((b - a) / 60000) * (0.5 + (value(a) + value(b)) / 2);
    const expected = (area: number) =>
      DEFAULT_NEEDS.belonging * Math.exp((-Math.LN2 * area) / d.belongingAloneHalfLife);
    const correct = expected(integral(0, change) + integral(change, DAY));
    const observed = materializeNeeds(c, DAY).belonging;
    expect(Math.abs(observed - correct)).toBeLessThan(1e-13);
    expect(Math.abs(observed - expected(integral(0, DAY)))).toBeGreaterThan(1e-9);
  }
});

test('memoized and uncached readouts agree and a changed active input cannot reuse a stale fit', () => {
  const c = context(characterPath());
  const frozen = freezeData(structuredClone(c.body));
  const prior = projectNeedTrajectory({ ...c, body: frozen });
  expect(projectNeedTrajectory(c)).toStrictEqual(prior);
  const s = c.body.readout[0]?.path.segments[0];
  if (s?.kind !== 'constant') throw new Error('missing hunger reading');
  s.value = 0.97;
  const next = projectNeedTrajectory(c);
  expect(scalarAt(next.satisfaction, 0)).toBeLessThan(scalarAt(prior.satisfaction, 0));
  expect(next).toStrictEqual(projectNeedTrajectory({ ...c, body: freezeData(structuredClone(c.body)) }));
  expect(projectNeedTrajectory({ ...c, body: frozen })).toStrictEqual(prior);
});

test.each(['daily', 'fine'] as const)(
  'shallow freezing a quartic cannot conceal changes in %s mode',
  (mode) => {
    const fidelity = mode === 'daily' ? ({ mode, dayMs: DAY, anchor: 0 } as const) : ({ mode } as const);
    const c = { ...context(characterPath()), fidelity };
    const cell = {
      originMs: 0,
      leftOffsetMinutes: 0,
      rightOffsetMinutes: DAY / 60000,
      coefficients: [0.1, 0, 0, 0, 0] as [number, number, number, number, number],
      estimatedError: 0,
    };
    const segment = Object.freeze({ kind: 'quartic' as const, from: 0, to: DAY, cell: Object.freeze(cell) });
    c.body.readout = c.body.readout.map((row) => {
      if (row.field !== 'perceived-hunger') {
        freezeData(row);
        return row;
      }
      return { ...row, path: { from: 0, to: DAY, segments: [segment] } };
    });
    const before = projectNeedTrajectory(c);
    cell.coefficients[0] = 0.97;
    const changed = projectNeedTrajectory(c);
    expect(scalarAt(changed.satisfaction, 0)).toBeLessThan(scalarAt(before.satisfaction, 0));
    expect(changed).toStrictEqual(projectNeedTrajectory({ ...context(c.character, 0.97), fidelity }));
  },
);
