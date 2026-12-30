/** Would the same offer interest a worker after a week of poor sleep? */
import assert from 'node:assert/strict';
import {
  appraiseExchange,
  type ExchangeQuery,
  experienceTerms,
  type LivingConditions,
  newExperience,
  readExperience,
  rememberExperience,
} from '@adam0white/human-framework/experience';

const now = 28 * 86_400_000;
const observer = newExperience(now - 7 * 86_400_000);
const conditions = {
  thermal: 0,
  protein: 1,
  variety: 1,
  autonomy: 1,
  companionship: 1,
  sleepQuality: 1,
  workload: 0,
  noise: 0,
  danger: 0,
};
const query: ExchangeQuery = {
  side: 'buy',
  now,
  site: 'offer',
  total: 8,
  hourValue: 24,
  held: 10,
  reserve: 2,
  notes: [10, 10, 11].map((buy, i) => ({ site: String(i), at: now, buy })),
  receipts: [{ receipt: 'completed', at: now, kind: 'work', units: 2, cash: 0, workMs: 20 * 60_000 }],
};
const original = JSON.stringify({ observer, query });
function assess(changes: Partial<LivingConditions>) {
  const week = rememberExperience(observer, observer.at, 'shift', {
    kind: 'conditions',
    conditions: { ...conditions, ...changes },
  });
  const state = readExperience(week, now);
  const terms = experienceTerms(state, { actionId: 'replenish', effort: 1, focus: 1 });
  const result = appraiseExchange({ ...query, workTerms: terms });
  assert.deepEqual(appraiseExchange({ ...query, workTerms: terms }), result);
  return { load: terms.load, ...result };
}
const rest = assess({});
const strain = assess({ sleepQuality: 0.2, workload: 1, noise: 1, danger: 1 });
console.log(JSON.stringify({ rest, strain }, null, 2));
assert.equal(JSON.stringify({ observer, query }), original);
assert.deepEqual(rest.comparison, strain.comparison);
assert.equal(rest.comparison.grade, 'Good');
assert.ok(strain.load < rest.load);
assert.ok(strain.personal.value !== null && rest.personal.value !== null);
assert.ok(strain.personal.value > rest.personal.value);
assert.equal(rest.label, null);
assert.equal(strain.label, 'Good');
console.log('PASS. Same price and work receipt. Only the prior week’s conditions changed.');
