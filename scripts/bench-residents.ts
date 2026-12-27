/**
 * Node 26, one thread. node scripts/bench-residents.ts [rounds] [days]
 * Host model from games/experiments/exile/frontier/economy.js, planWork and
 * response. Three households per trade use a small local supply fixture.
 * This tests the stateless experience entry point. It excludes host networking,
 * durable storage, rendering and the complete run engine.
 */
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import {
  comparePlans,
  type ExperienceState,
  experienceTerms,
  type LivingConditions,
  newExperience,
  readExperience,
  rememberExperience,
} from '../packages/human/src/experience/index.ts';
import { measure, report, type Timings } from './bench-timing.ts';

const HOUR = 3600000;
const DAY = 24 * HOUR;
const jobs = ['haul', 'fish', 'mill', 'smelt', 'fletch', 'trade', 'shear', 'gather'];
const rounds = Number(process.argv[2] ?? 7);
const days = Number(process.argv[3] ?? 90);
if (
  !Number.isSafeInteger(rounds) ||
  rounds < 1 ||
  !Number.isSafeInteger(days * DAY) ||
  !Number.isSafeInteger(days) ||
  days < 1
)
  throw new Error('use [positive rounds] [positive days]');

type Resident = {
  id: string;
  job: string;
  life: ExperienceState;
  material: number;
  stock: number;
  task: string;
};
function climate(day: number, i: number): LivingConditions {
  const storm = day % 6 === 2;
  const winter = day % 40 >= 30;
  return {
    thermal: (winter ? -0.75 : 0.36) - (storm ? 0.18 : 0) - (i % 4) * 0.02,
    protein: 0.25 + (i % 4) * 0.2,
    variety: winter ? 0.34 : 0.83,
    sleepQuality: storm ? 0.55 : 0.85,
    workload: 0.25,
    noise: storm ? 0.82 : 0.18,
    danger: storm ? 0.91 : 0.1,
    autonomy: 0.75,
    companionship: day >= 14 ? 0.91 : 0.62,
  };
}
function newResidents(): Resident[] {
  return Array.from({ length: 24 }, (_, i) => {
    const id = `resident-${i}`,
      job = jobs[i % jobs.length];
    assert(job);
    let life = rememberExperience(newExperience(0), 0, `start-${id}`, {
      kind: 'conditions',
      conditions: climate(0, i),
    });
    life = rememberExperience(life, 0, `training-${id}`, {
      kind: 'practice',
      action: job,
      outcome: 0.95,
      difficulty: 0.54,
      danger: 0,
    });
    return { id, job, life, material: i % 9, stock: (i * 7) % 40, task: job };
  });
}

function run(times: Timings, persist: boolean) {
  let roster = measure(times, 'newResidents', newResidents);
  const results = { work: 0, rest: 0, seek: 0, agreed: 0, declined: 0 };
  for (let day = 1; day <= days; day++) {
    const at = day * DAY,
      bridge = day >= 14;
    const flood = day % 6 === 2 ? 1 : 0.08;
    measure(times, 'dawn', () => {
      for (const [i, r] of roster.entries()) {
        // A weekly delivery keeps some households above the scarcity threshold.
        if ((i + day) % 7 === 0) r.material = Math.min(12, r.material + 5);
        r.stock = Math.max(0, r.stock - 1);
        const state = readExperience(r.life, at);
        const adj = experienceTerms(state, { actionId: r.job, effort: 0.88, focus: 0.62, risk: flood });
        const burden = Math.max(0.04, 0.22 - adj.load - adj.skill - adj.caution + state.strain * 0.24);
        const route = comparePlans({
          now: at,
          goal: 'output',
          facts: r.material ? ['material'] : [],
          reward: Math.max(0.23, Math.min(1.3, 1.31 - r.stock * 0.028)),
          costPerHour: 0.055,
          steps: [
            {
              id: 'seek',
              requires: [],
              grants: ['material'],
              durationMs: HOUR,
              chance: bridge ? 0.98 : 0.76,
              cost: 0.16,
            },
            {
              id: r.job,
              requires: ['material'],
              grants: ['output'],
              durationMs: 3 * HOUR,
              chance: 0.98,
              cost: burden,
            },
          ],
          outsideOption: 0.07 + state.sleepLoss * 0.3,
        });
        assert(!route.truncated);
        r.task = route.selected?.steps[0]?.id ?? 'rest';
        if (r.task === r.job) {
          assert(r.material > 0);
          r.material--;
          r.stock += bridge ? 3 : 2;
          results.work++;
          r.life = rememberExperience(r.life, at, `work-${r.id}-${day}`, {
            kind: 'practice',
            action: r.job,
            outcome: 1,
            difficulty: 0.6,
            danger: flood,
          });
        } else if (r.task === 'seek') {
          r.material++;
          results.seek++;
        } else results.rest++;
        r.life = rememberExperience(r.life, at, `climate-${r.id}-${day}`, {
          kind: 'conditions',
          conditions: { ...climate(day, i), workload: r.task === 'rest' ? 0.04 : 0.58 },
        });
      }
    });
    measure(times, 'responses', () => {
      for (const [i, r] of roster.entries()) {
        const target = i % 3 === 0 ? 'regular' : `visitor-${(i + day) % 8}`;
        const noon = at + 6 * HOUR;
        if ((i + day) % 3 === 0) {
          const helped = target === 'regular' || (i + day) % 2 === 0;
          r.life = rememberExperience(r.life, noon, `talk-${r.id}-${day}`, {
            kind: 'encounter',
            other: target,
            help: helped ? 1 : -0.18,
            control: helped ? 0 : 0.46,
            repaired: helped ? 0.78 : 0,
          });
        }
        const state = readExperience(r.life, noon);
        const terms = experienceTerms(state, {
          actionId: r.job,
          target,
          effort: 0.65,
          focus: 0.42,
          risk: flood,
        });
        const margin =
          0.05 +
          terms.rapport +
          terms.load +
          terms.skill +
          terms.caution -
          0.24 * state.strain -
          (r.material < 4 ? 0.1 : 0);
        if (r.task !== 'rest' && margin >= 0.075) results.agreed++;
        else results.declined++;
      }
    });
    if (persist) roster = measure(times, 'roundTrip', () => JSON.parse(JSON.stringify(roster)) as Resident[]);
  }
  const text = JSON.stringify(roster);
  return {
    ...results,
    bytes: Buffer.byteLength(text),
    digest: createHash('sha256').update(text).digest('hex'),
  };
}

const expected = run(new Map(), false);
assert.equal(expected.work + expected.rest + expected.seek, 24 * days);
assert.equal(expected.agreed + expected.declined, 24 * days);
if (days >= 30)
  assert(expected.work && expected.rest && expected.seek && expected.agreed && expected.declined);
const timings: Timings = new Map();
for (let i = 0; i < rounds; i++) assert.deepEqual(run(timings, true), expected);
report('residents', timings, { people: 24, days, rounds, ...expected });
