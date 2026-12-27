import { expect, test } from 'vitest';
import {
  comparePlans,
  type ExperienceEvidence,
  experienceTerms,
  exportRun,
  exportRunCopy,
  type Input,
  inspect,
  type LivingConditions,
  newExperience,
  type PlanQuery,
  readExperience,
  rememberExperience,
  replay,
  restoreRun,
  restoreRunCopy,
  step,
} from '../src/index.ts';
import {
  actor,
  authoredPerson,
  DAY,
  exampleOffers,
  MINUTE,
  need,
  openingInputs,
  START,
  setup,
} from './support.ts';

test('a one-step search always tries the direct solution before spending its budget', () => {
  const s = (id: string, requires: string[], grants: string[]) => ({
    id,
    requires,
    grants,
    durationMs: 1,
    chance: 1,
    cost: 0,
  });
  const steps = [s('a', [], ['key']), s('b', ['key'], ['goal']), s('z', [], ['goal'])];
  const q = { goal: 'goal', now: 0, facts: [], costPerHour: 0, reward: 1, maxSteps: 1, maxExpansions: 1 };
  const plan = comparePlans({ ...q, steps });
  expect(plan.selected?.steps.map((x) => x.id)).toEqual(['z']);
  expect(comparePlans({ ...q, steps: [...steps].reverse() })).toStrictEqual(plan);
});

const conditions: LivingConditions = {
  thermal: -0.9,
  workload: 1,
  noise: 0.7,
  sleepQuality: 0.4,
  danger: 0.5,
  protein: 0.4,
  variety: 0.5,
  autonomy: 0.25,
  companionship: 0.2,
};
const evidence = (experience: ExperienceEvidence, n = 0): Input<'experience.received'> => ({
  kind: 'experience.received',
  id: `input-${n}`,
  at: START,
  source: { type: 'host', id: 'world' },
  payload: { person: 'ada', evidenceId: `evidence-${n}`, experience },
});

test('experience evidence is causal per person, even under a new input ID after recovery', () => {
  const run = setup([authoredPerson('ada', 'Ada'), authoredPerson('bea', 'Bea')]);
  const practice = evidence({ kind: 'practice', action: 'haul', outcome: 1, difficulty: 1, danger: 0 });
  const duplicate = { ...practice, id: 'second-attempt' };
  const before = exportRun(run);
  expect(step(run, { until: START, inputs: [practice, duplicate] }).ok).toBe(false);
  expect(exportRun(run)).toStrictEqual(before);

  // A failed batch consumed neither the carrier nor the evidence. One lesson can
  // be experienced once by each participant.
  const peer = { ...practice, id: 'peer', payload: { ...practice.payload, person: 'bea' } };
  need(step(run, { until: START, inputs: [practice, peer] }));
  const archive = exportRun(run);
  expect(actor(run).experience.practices).toEqual(actor(run, 'bea').experience.practices);
  expect(need(replay(archive)).fullHash).toBe(archive.hashes.full);
  const states = [
    run,
    need(restoreRun(JSON.parse(JSON.stringify(archive)))),
    need(restoreRunCopy(exportRunCopy(run, { recent: true }))),
  ];
  for (const state of states) {
    const saved = exportRunCopy(state);
    const retry = { ...duplicate, at: START + 1 };
    expect(step(state, { until: retry.at, inputs: [retry] }).ok).toBe(false);
    expect(exportRunCopy(state)).toStrictEqual(saved);
    const changed = evidence({ kind: 'encounter', other: 'bea', help: 1, control: 0, repaired: 0 }, 1);
    changed.payload.evidenceId = practice.payload.evidenceId;
    expect(step(state, { until: START, inputs: [changed] }).ok).toBe(false);
    expect(exportRunCopy(state)).toStrictEqual(saved);
    need(
      step(state, {
        until: retry.at,
        inputs: [{ ...retry, payload: { ...retry.payload, evidenceId: 'next-lesson' } }],
      }),
    );
  }
});

test('a held exposure composes over a ten-day gap and leaves body, appetite and competence to their owners', () => {
  const base = newExperience(0),
    s = rememberExperience(base, 0, 'cold', { kind: 'conditions', conditions });
  const later = readExperience(s, DAY * 10);
  const split = readExperience(readExperience(s, DAY * 5), DAY * 10);
  for (const k of [
    'heat',
    'acclimation',
    'nutrition',
    'sleepLoss',
    'vigilance',
    'strain',
    'isolation',
  ] as const)
    expect(later[k]).toBeCloseTo(split[k], 12);
  expect(later.heat).toBeLessThan(later.acclimation);
  expect(later.nutrition).toBeLessThan(1);
  expect(later.isolation).toBeGreaterThan(0.5);
  expect(experienceTerms(later, { actionId: 'haul', focus: 0.3, effort: 1 }).load).toBeLessThan(-0.1);
  expect(experienceTerms(base, { actionId: 'haul', focus: 0.3, effort: 1 }).load).toEqual(-0);
  expect(s.conditions).not.toBe(conditions);
  expect(base.conditions).toBeNull();
});

test('a cue changes the chosen activity under identical offers, actors and random streams, and replays', () => {
  const decide = (cue: string) => {
    const run = setup();
    const offers = exampleOffers('ada', ['wait', 'work']);
    for (const o of offers) o.place = 'yard';
    const inputs = [
      evidence({ kind: 'resolution', cue, action: 'work', strength: 1 }),
      ...openingInputs([{ id: 'ada', offers }]),
    ];
    need(step(run, { until: START, inputs }));
    const record = exportRun(run);
    expect(need(replay(record)).fullHash).toBe(record.hashes.full);
    expect(
      inspect(run, {
        people: ['ada'],
        perspective: { kind: 'person', observer: 'ada' },
        select: ['experience'],
      }).ok,
    ).toBe(false);
    const result = need(
      inspect(run, { people: ['ada'], perspective: { kind: 'host' }, select: ['experience'] }),
    );
    expect(result.people[0]?.parts[0]?.value).toEqual(actor(run).experience);
    return record.current.pending[0];
  };
  expect(decide('elsewhere')).toMatchObject({ kind: 'action', offerId: 'wait' });
  expect(decide('yard')).toMatchObject({ kind: 'action', offerId: 'work' });
});

test('invalid experience input leaves the run and its receipts untouched', () => {
  const run = setup(),
    before = exportRun(run).hashes.full;
  for (const bad of [
    evidence({ kind: 'practice', action: 'read', conflict: 'read', outcome: 1, difficulty: 0, danger: 0 }),
    evidence({ kind: 'conditions', conditions: { ...conditions, thermal: 1.01 } }),
    evidence({ kind: 'credential', skill: 'survey', issuer: 'guild', until: START, status: 'issued' }),
    { ...evidence({ kind: 'conditions', conditions }), source: { type: 'person', id: 'ada' } },
  ]) {
    expect(step(run, { until: START, inputs: [bad as Input] }).ok).toBe(false);
    expect(exportRun(run).hashes.full).toBe(before);
  }
});

test('worked examples, conflicting methods, credentials and repair retain distinct evidence', () => {
  const add = (e: ExperienceEvidence) => {
    s = rememberExperience(s, 0, 'witness', e);
  };
  let s = newExperience(0);
  const local = { kind: 'example', action: 'haul', model: 'mentor', credibility: 1, endorsement: 1 } as const;
  add(local);
  const score = () => experienceTerms(s, { actionId: 'haul', focus: 0, effort: 0 }).precedent;
  const once = score();
  add(local);
  expect(score()).toEqual(once);
  add({ ...local, model: 'neighbour' });
  const pair = score();
  expect(pair).toBeGreaterThan(once);
  add(local);
  add({ ...local, model: 'neighbour' });
  expect(score()).toBe(pair);
  add({ ...local, endorsement: -1 });
  expect(score()).toBe(0);
  add({ ...local, credibility: 0 });
  expect(score()).toBe(once);
  const success = { kind: 'practice', action: 'haul', difficulty: 1, outcome: 1, danger: 0 } as const;
  add(success);
  const before = s.practices[0]?.confidence;
  add({ ...success, action: 'winch', conflict: 'haul' });
  expect(s.practices[0]?.confidence).toBeLessThan(before ?? 0);
  const license = {
    kind: 'credential',
    skill: 'lifting',
    issuer: 'yard',
    until: DAY,
    status: 'issued',
  } as const;
  add(license);
  add({ ...license, issuer: 'other', status: 'withdrawn' });
  expect(s.credentials).toHaveLength(1);
  expect(readExperience(s, DAY).credentials).toHaveLength(0);
  const breach = { kind: 'encounter', other: 'boss', control: 1, help: -1, repaired: 0 } as const;
  add(breach);
  add({ ...breach, control: 0, help: 1, repaired: 0.7 });
  expect(s.encounters[0]?.grievance).toBeCloseTo(0.3);
});

const routes: PlanQuery = {
  now: 0,
  goal: 'cart',
  reward: 12,
  costPerHour: 1,
  facts: ['boards'],
  steps: [
    { id: 'side', requires: ['boards'], grants: ['cart'], durationMs: 120 * MINUTE, chance: 1, cost: 1 },
    { id: 'ask', requires: [], grants: ['permission'], durationMs: 5 * MINUTE, chance: 1, cost: 0.1 },
    {
      id: 'main',
      requires: ['boards', 'permission'],
      grants: ['cart'],
      durationMs: 60 * MINUTE,
      chance: 1,
      cost: 1,
    },
  ],
};
test('explicit prerequisites, time, refusal risk and opportunity cost each change a plan', () => {
  const immediate = comparePlans(routes);
  expect(immediate.selected?.steps.map((x) => x.id)).toEqual(['ask', 'main']);
  expect(immediate.selected?.expectedCost).toBeCloseTo(1 + 0.1 + 65 / 60);
  const ask = (p: number) =>
    comparePlans({ ...routes, steps: routes.steps.map((s) => (s.id === 'ask' ? { ...s, chance: p } : s)) });
  expect(ask(0.2).selected?.steps[0]?.id).toBe('side');
  expect(ask(0).alternatives).toHaveLength(1);
  expect(comparePlans({ ...routes, costPerHour: 0 }).selected?.steps[0]?.id).toBe('side');
  expect(
    comparePlans({
      ...routes,
      steps: routes.steps.map((s) => (s.id === 'main' ? { ...s, opensAt: DAY } : s)),
    }).selected?.steps[0]?.id,
  ).toBe('side');
  expect(comparePlans({ ...routes, reward: 0 }).decision).toBe('decline');
  expect(comparePlans({ ...routes, facts: [] }).decision).toBe('unreachable');
  expect(comparePlans({ ...routes, maxExpansions: 1 }).decision).toBe('incomplete');
  expect(comparePlans({ ...routes, steps: [...routes.steps].reverse() })).toEqual(immediate);
  expect(comparePlans({ ...routes, deadline: 65 * MINUTE }).alternatives).toHaveLength(1);
});

test('a practice needs evidence from another individual before it can count towards a shared practice', () => {
  const run = setup();
  const model = (id: string, n: number) =>
    evidence({ kind: 'example', action: 'work', model: id, endorsement: 1, credibility: 1 }, n);
  const before = exportRun(run);
  for (const self of ['ada', 'self']) {
    expect(step(run, { until: START, inputs: [model(self, 0), model('bea', 1)] })).toMatchObject({
      ok: false,
      error: { code: 'invalid-admission' },
    });
    expect(exportRun(run)).toEqual(before);
  }
  need(step(run, { until: START, inputs: [model('bea', 0), model('cy', 1)] }));
  expect(actor(run).experience.practices[0]?.examples).toHaveLength(2);
});
