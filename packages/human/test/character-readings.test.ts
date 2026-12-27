/** SCOPE: a trajectory's kept readings are bounded, and the bound never changes a reading.
 * Control: an unfrozen copy of the trajectory is never kept, so it works every reading out afresh.
 */
import { expect, test } from 'vitest';
import { characterOwner, readCharacterTrait, readCharacterTrajectory } from '../src/character/character.ts';
import { characterPath, frame } from './w1-fixture.ts';

const STEP = 7 * 24 * 3_600_000;

test('shallow freezing a trajectory cannot keep stale character readings', () => {
  const path = structuredClone(characterPath());
  Object.freeze(path);
  Object.freeze(path.continuation.state);
  const at = path.continuation.state.character.agedTo;
  const before = readCharacterTrajectory(path, at);
  path.continuation.state.traits.extraversion += 0.02;
  expect(readCharacterTrajectory(path, at).traits.extraversion).not.toBe(before.traits.extraversion);
});

test('scalar forcing agrees with the full source before, during and after maturation', () => {
  const year = 365.25 * 86400000;
  const path = characterPath(undefined, 0);
  const mutable = structuredClone(path);
  const state = mutable.continuation.state;
  state.traits.extraversion = 0.645;
  state.character.experience.extraversion = 0.01;
  state.character.experience.emotionality = -0.012;
  for (const age of [0, 1, 18, 39, 40, 65, 110, 120, 60, 20, 3])
    for (const offset of [0, -1, 0.25, 1]) {
      const at = age * year + offset;
      if (at < 0) continue;
      expect(readCharacterTrajectory(path, at)).toEqual(readCharacterTrajectory(structuredClone(path), at));
      for (const input of [mutable, path])
        for (const key of ['conscientiousness', 'extraversion', 'emotionality'] as const)
          expect(readCharacterTrait(input, at, key)).toBe(readCharacterTrajectory(input, at).traits[key]);
    }
  for (const at of [-1, Number.NaN, Number.POSITIVE_INFINITY]) {
    expect(() => readCharacterTrait(path, at, 'extraversion')).toThrow(RangeError);
    expect(() => readCharacterTrajectory(path, at)).toThrow(RangeError);
  }
});

test('a retained anchor resists aliases and a newly supplied anchor is always checked', () => {
  const path = characterPath();
  const original = structuredClone(path.continuation);
  const advance = (continuation: typeof original, to: number) =>
    characterOwner.advance(path.continuation.state, {
      ...frame(),
      from: 0,
      to,
      phase: 1,
      priorWorldRevision: 0,
      days: [],
      continuation,
      life: { bornAt: path.bornAt, sex: 'female' },
    });
  const first = advance(original, STEP);
  expect(Reflect.set(first.continuation.state.traits, 'honesty', 1)).toBe(false);
  original.state.traits.honesty = 0.1;
  first.state.traits.honesty = 0.2;
  expect(advance(first.continuation, 2 * STEP)).toStrictEqual(
    advance(structuredClone(path.continuation), 2 * STEP),
  );
  Object.freeze(original.state);
  original.state.character.acc.days = Number.NaN;
  expect(() => advance(original, 2 * STEP)).toThrow(RangeError);
});

test('readings stay identical when the kept ones are dropped', () => {
  const path = characterPath();
  const start = path.continuation.state.character.agedTo;
  const fresh = structuredClone(path);
  const first = readCharacterTrajectory(path, start);
  for (let i = 1; i < 512; i += 1) readCharacterTrajectory(path, start + i * STEP);
  expect(readCharacterTrajectory(path, start)).toBe(first);

  // One more time than the limit: the earlier readings are dropped and worked out again.
  readCharacterTrajectory(path, start + 512 * STEP);
  const again = readCharacterTrajectory(path, start);
  expect(again).not.toBe(first);
  expect(again).toStrictEqual(first);

  // Forward and back over more times than are kept.
  const seen = new Set<string>();
  for (let i = 1_300; i > -1_300; i -= 1) {
    const at = start + Math.abs(i) * STEP;
    const reading = readCharacterTrajectory(path, at);
    expect(reading).toStrictEqual(readCharacterTrajectory(fresh, at));
    seen.add(JSON.stringify(reading));
  }
  expect(seen.size).toBeGreaterThan(1);
});
