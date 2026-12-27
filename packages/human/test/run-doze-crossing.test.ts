/** A quiet evening on a recliner. An onset integral far below 1e-15 used to
 * change its first positive millisecond on re-probe and throw at hour nine. */
import { expect, it } from 'vitest';
import { createPerson, createRun, exportRun, replay, step } from '../src/index.ts';
import { accepted, DAY, HOUR, numericalPerson, numericalSpec, PERSON } from './run-numerical-fixture.ts';

it('allocates once at the same doze crossing on whole and subdivided steps', () => {
  const start = 17 * HOUR;
  const person = numericalPerson(1);
  person.identity.birthAt = start - 30 * 365 * DAY;
  Object.assign(person.state.body, {
    satiety: 0.75,
    hydration: 0.85,
    sleepPressure: 0.38363037109375,
    sleepDebtHours: 0,
    circadianPeakMs: 16 * HOUR,
    since: start,
    doze: {
      context: { posture: 'reclined', stimulation: 0.2 },
      basis: { kind: 'authored', author: 'numerical-host', at: start },
    },
  });
  const follow = (increments: number[]) => {
    const run = accepted(createRun({ ...numericalSpec(7), start }));
    accepted(createPerson(run, person));
    for (const until of increments) {
      const result = accepted(step(run, { until, inputs: [] }));
      expect(result.at).toBe(until);
    }
    return exportRun(run);
  };
  const hours = Array.from({ length: 9 }, (_, i) => start + (i + 1) * HOUR);
  const whole = follow(hours);
  // Bracket the tiny sign reversal in the original quartic.
  const split = follow([start + 8 * HOUR, 93_042_527, 93_042_700, 93_042_750, start + 9 * HOUR]);
  const hazard = whole.current.continuations[0]?.doze.hazard;
  if (!hazard?.threshold) throw new Error('Expected a doze draw at hour nine');
  expect(hazard.threshold.allocatedAtMs).toBeGreaterThan(start + 8 * HOUR);
  expect(hazard.threshold.allocatedAtMs).toBeLessThanOrEqual(start + 9 * HOUR);
  expect(hazard?.threshold).toEqual(split.current.continuations[0]?.doze.hazard.threshold);
  expect(whole.current.people[PERSON]?.rng).toEqual(split.current.people[PERSON]?.rng);
  expect(accepted(replay(whole)).fullHash).toBe(whole.hashes.full);
});
