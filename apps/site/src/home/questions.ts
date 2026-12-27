// This small interactive example follows the library version in the footer.
// The Lab client and game catalogue retain their independently published pin.
import {
  type Attempt,
  comparePlans,
  inferProcedure,
} from '../../../../packages/human/src/experience/index.js';

const minute = 60_000;
const day = 1440 * minute;

export function crossing(highWater: boolean, ferry: boolean, busy: boolean) {
  return comparePlans({
    now: 0,
    deadline: 90 * minute,
    facts: ferry ? ['ticket'] : [],
    goal: 'delivered',
    reward: 6,
    costPerHour: busy ? 6 : 1,
    steps: [
      {
        id: 'ford',
        requires: [],
        grants: ['delivered'],
        durationMs: 20 * minute,
        chance: highWater ? 0.3 : 0.95,
        cost: 0.5,
        loss: 3,
      },
      {
        id: 'boat',
        requires: ['ticket'],
        grants: ['delivered'],
        opensAt: 45 * minute,
        durationMs: 15 * minute,
        chance: 1,
        cost: 1,
      },
      { id: 'bridge', requires: [], grants: ['delivered'], durationMs: 90 * minute, chance: 1, cost: 1.5 },
    ],
  });
}

export function pottery(glaze: 'blue' | 'white', counterexample: boolean) {
  const tests: Attempt[] = [];
  function firing(coat: string, success: boolean) {
    const start = tests.length * day;
    tests.push({
      context: 'kiln',
      observedAt: start,
      cues: [{ cue: 'glaze', value: coat }],
      action: 'fire',
      start,
      end: start + day / 4,
      success,
      evidence: `day-${tests.length + 1}`,
    });
  }
  firing('blue', true);
  firing('white', false);
  firing('white', false);
  firing('blue', true);
  if (counterexample) firing('blue', false);
  const now = 5 * day;
  const reading = inferProcedure(tests, {
    context: 'kiln',
    action: 'fire',
    observedAt: now,
    at: now,
    cues: [{ cue: 'glaze', value: glaze }],
  });
  return { tests, reading };
}
