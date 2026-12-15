/** SCOPE: a trajectory's kept readings are bounded, and the bound never changes a reading.
 * Control: an unfrozen copy of the trajectory is never kept, so it works every reading out afresh.
 */
import { expect, test } from 'vitest';
import { readCharacterTrajectory } from '../src/character/character.ts';
import { characterPath } from './w1-fixture.ts';

const STEP = 7 * 24 * 3_600_000;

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
