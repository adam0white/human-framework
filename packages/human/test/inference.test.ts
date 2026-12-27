/** A carrier needs both a safe crossing and work on the far bank.
 * Changing one witness must change the actual attempt without adding a fact. */
import { expect, test } from 'vitest';
import {
  type ExperienceEvidence,
  exportRun,
  type Input,
  inferBeliefs,
  newExperience,
  rememberExperience,
  replay,
  step,
} from '../src/index.ts';
import {
  actionRequest,
  actor,
  authoredPerson,
  exampleOffers,
  need,
  openingInputs,
  START,
  setup,
} from './support.ts';

const crossing = {
  kind: 'rule',
  rule: 'open-gate',
  given: [{ prop: 'closed', value: false }],
  conclude: { prop: 'passable', value: true },
  confidence: 0.8,
  preference: { wanted: true, influence: 1 },
} as const;
const work = {
  kind: 'rule',
  rule: 'cargo',
  given: [crossing.conclude, { prop: 'order', value: true }],
  conclude: { prop: 'paid', value: true },
  confidence: 1,
} as const;
const block = {
  kind: 'rule',
  rule: 'danger',
  given: [{ prop: 'flood', value: true }],
  conclude: { prop: 'passable', value: false },
  confidence: 0.5,
} as const;
const rules = [work, crossing, block];
const evidence = (experience: ExperienceEvidence, n: number): Input<'experience.received'> => ({
  kind: 'experience.received',
  at: START,
  id: `rule-${n}`,
  source: { type: 'host', id: 'world' },
  payload: { person: 'ada', experience, evidenceId: `letter-${n}` },
});
const life = rules.reduce((s, r, i) => rememberExperience(s, START, `letter-${i}`, r), newExperience(START));
const report = [
  { prop: 'order', credence: 1 },
  { prop: 'closed', credence: 0.125 },
];
test('reasoning identifies both witnesses, suspends downstream claims and never counts shared evidence twice', () => {
  expect(inferBeliefs(life, []).find((x) => x.prop === 'paid')?.status).toBe('unknown');
  const supported = inferBeliefs(life, report);
  expect(supported.find((x) => x.prop === 'paid')).toMatchObject({
    status: 'true',
    support: [{ rule: 'cargo', premises: ['passable', 'order'] }],
  });
  const path = supported.find((x) => x.prop === 'passable')?.support[0];
  expect(path?.base).toBeCloseTo(0.6);
  expect(path?.strength).toBeCloseTo(0.72);
  const echo = rememberExperience(life, START, 'copy', { ...crossing, rule: 'copy' });
  const twice = inferBeliefs(echo, report);
  expect(twice.find((x) => x.prop === 'paid')?.strength).toEqual(path?.strength);
  const opposed = inferBeliefs(life, [...report, { prop: 'flood', credence: 1 }]);
  expect(opposed.find((x) => x.prop === 'passable')).toMatchObject({
    status: 'conflicted',
    strength: 0,
    support: [{ rule: 'danger' }, { rule: 'open-gate' }],
  });
  expect(opposed.find((x) => x.prop === 'paid')).toMatchObject({
    status: 'unknown',
    strength: 0,
    support: [],
  });
  expect(inferBeliefs(life, report)).toEqual(supported);
});
test('a preference can change the weight of an inference. It cannot reverse a certain premise or create evidence', () => {
  const hoped = rememberExperience(life, START, 'reverse', {
    ...crossing,
    preference: { wanted: false, influence: 1 },
  });
  const read = (credence: number) =>
    inferBeliefs(hoped, [{ prop: 'closed', credence }]).find((x) => x.prop === 'passable');
  expect(read(0.125)?.strength).toBeCloseTo(0.48);
  expect(read(0.5)?.status).toBe('unknown');
  expect(read(0.99)?.status).toBe('unknown');
});
function choose(flood: boolean, withdraw = false) {
  const a = authoredPerson('ada', 'Ada');
  a.state.beliefs = ['order', 'closed', ...(flood ? ['flood'] : [])].map((prop) => ({
    prop,
    logOdds: prop === 'closed' ? -4 : 4,
    updatedAt: START,
    sources: [],
  }));
  const r = setup([a]);
  const offers = exampleOffers('ada', ['wait', 'work']);
  if (!offers[1]) throw Error('Missing freight offer');
  offers[1].expected.contingent = { prop: 'paid', value: true, material: 24 };
  const inputs = rules.map(evidence);
  if (withdraw) inputs.push(evidence({ kind: 'forget-rule', rule: 'danger' }, 4));
  const result = need(
    step(r, { until: START, inputs: [...inputs, ...openingInputs([{ id: 'ada', offers }])] }),
  );
  const person = actor(r);
  expect(person.memory.beliefs.map((b) => b.prop)).not.toContain('paid');
  const saved = exportRun(r);
  expect(need(replay(saved)).fullHash).toEqual(saved.hashes.full);
  return {
    choice: actionRequest(result, 'start').offerId,
    term: person.trace
      .at(-1)
      ?.considered.flatMap((c) => c.terms)
      .find((t) => t.source === 'evidence:contingent'),
  };
}
test('a contrary report changes the actual job. Withdrawing a rule leaves the original reports intact', () => {
  expect(choose(false)).toMatchObject({ choice: 'work', term: { ref: 'paid' } });
  expect(choose(true)).toEqual({ choice: 'wait', term: undefined });
  expect(choose(true, true).choice).toBe('work');
});
test('reject a latent cycle even if no belief can currently trigger it. Leave the run usable', () => {
  const r = setup(),
    before = exportRun(r);
  for (const bad of [
    { ...block, given: [work.conclude] },
    { ...block, given: [...block.given, ...block.given] },
    { ...block, given: [] },
  ]) {
    expect(step(r, { until: START, inputs: [work, crossing, bad].map(evidence) })).toMatchObject({
      ok: false,
      error: { code: 'invalid-admission' },
    });
    expect(exportRun(r)).toEqual(before);
  }
  need(step(r, { until: START, inputs: rules.map(evidence) }));
  expect(actor(r).experience.rules).toEqual(life.rules);
});
