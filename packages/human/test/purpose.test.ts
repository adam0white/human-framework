/** Contrast incurred time, offered time, authority and actual skill at the public boundary. */
import { expect, test } from 'vitest';
import {
  type ExperienceEvidence,
  experienceTerms,
  exportRun,
  type Input,
  newExperience,
  readExperience,
  rememberExperience,
  replay,
  step,
} from '../src/index.ts';
import {
  actionRequest,
  actor,
  DAY,
  exampleOffers,
  exampleSpec,
  MINUTE,
  need,
  openingInputs,
  resolutionInput,
  START,
  setup,
} from './support.ts';

const work = {
  kind: 'purpose',
  purpose: 'keep-the-ferry',
  actions: ['work'],
  conflicts: ['rest'],
  importance: 1,
} as const;
const license = {
  kind: 'credential',
  skill: 'rigging',
  issuer: 'guild',
  status: 'issued',
  until: START + DAY,
} as const;
const evidence = (experience: ExperienceEvidence, n: number): Input<'experience.received'> => ({
  kind: 'experience.received',
  at: START,
  id: `learn-${n}`,
  source: { type: 'host', id: 'world' },
  payload: { person: 'ada', evidenceId: `account-${n}`, experience },
});

function offerJob(received: ExperienceEvidence[], permit = false, difficulty?: number, lag = 0) {
  const spec = exampleSpec();
  spec.definitions.skills = [{ id: 'rigging', domain: 'motor', label: 'Rigging' }];
  const run = setup(undefined, spec);
  const offers = exampleOffers('ada', ['wait', 'work']);
  const job = offers[1];
  if (!job) throw Error('Missing job');
  if (permit) job.requiresCredential = { skill: 'rigging', issuer: 'guild' };
  if (difficulty !== undefined) job.demands.skill = { id: 'rigging', domain: 'motor', difficulty };
  const inputs = [
    ...received.map(evidence),
    ...openingInputs([{ id: 'ada', offers }]).map((i) => ({ ...i, at: START + lag })),
  ];
  const result = need(step(run, { until: START + lag, inputs }));
  const begin = actionRequest(result, 'start');
  return { run, job, begin };
}

test('vocation changes voluntary choice, but only a completed activity enters the account', () => {
  expect(offerJob([]).begin.offerId).toBe('wait');
  const { run, job, begin } = offerJob([work]);
  expect(begin.offerId).toBe('work');
  const held = () => actor(run).experience.purposes[0];
  need(
    step(run, {
      until: START,
      inputs: [resolutionInput(begin, 0, { disposition: 'accepted', observations: [] })],
    }),
  );
  const end = START + job.durationMs;
  const finish = actionRequest(need(step(run, { until: end, inputs: [] })), 'finish');
  expect(held()).toMatchObject({ servedMs: 0, opposedMs: 0, last: null });
  const receipt = resolutionInput(finish, 0, {
    disposition: 'completed',
    observations: [],
    outcome: {
      activityId: finish.activityId,
      offerId: job.id,
      actionId: job.actionId,
      start: START,
      end,
      status: 'completed',
      evidenceId: 'finished',
      actual: { exposures: [], observedProgress: [] },
      fulfills: [],
      advances: [],
    },
  });
  need(step(run, { until: end, inputs: [receipt] }));
  expect(held()).toMatchObject({
    servedMs: 15 * MINUTE,
    opposedMs: 0,
    last: { at: end, action: 'work', evidence: 'finished' },
  });
  expect(step(run, { until: end, inputs: [receipt] }).ok).toBe(false);
  expect(held()?.servedMs).toBe(15 * MINUTE);
  const record = exportRun(run);
  expect(need(replay(record)).fullHash).toBe(record.hashes.full);
});

test('long commitments survive a year, allow disagreement and can be relinquished', () => {
  const life = rememberExperience(newExperience(0), 0, 'oath', work);
  const year = readExperience(life, 365 * DAY);
  const term = (actionId: string) => experienceTerms(year, { actionId, effort: 0, focus: 0 }).purpose;
  expect(term('work')).toBeGreaterThan(0);
  expect(term('wait')).toBe(0);
  expect(term('rest')).toBeLessThan(0);
  const second = rememberExperience(year, year.at, 'care', {
    ...work,
    purpose: 'care',
    actions: ['rest'],
    conflicts: ['work'],
  });
  expect(experienceTerms(second, { actionId: 'work', effort: 0, focus: 0 }).purpose).toBe(0);
  expect(rememberExperience(year, year.at, 'released', { ...work, importance: 0 }).purposes).toEqual([]);
  expect(life.purposes).toHaveLength(1);
});

test('a permit matches both skill and issuer, can be withdrawn and never confers skill', () => {
  const pick = (...licenses: ExperienceEvidence[]) => offerJob([work, ...licenses], true).begin.offerId;
  expect(pick()).toBe('wait');
  expect(pick({ ...license, issuer: 'port' })).toBe('wait');
  expect(pick({ ...license, skill: 'towing' })).toBe('wait');
  expect(pick(license)).toBe('work');
  const expires = (until: number) =>
    offerJob([work, { ...license, until }], true, undefined, MINUTE).begin.offerId;
  expect(expires(START + MINUTE + 1)).toBe('work');
  expect(expires(START + MINUTE)).toBe('wait');
  expect(pick(license, { ...license, status: 'withdrawn' })).toBe('wait');
  expect(offerJob([work, license], true, 1).begin.offerId).toBe('wait');
});

test('a contradictory mandate and capacity overflow reject the complete transaction', () => {
  const r = setup(),
    hash = exportRun(r).hashes.full;
  for (const inputs of [
    [evidence({ ...work, conflicts: ['work'] }, 0)],
    Array.from({ length: 9 }, (_, i) => evidence({ ...work, purpose: `x${i}` }, i)),
  ]) {
    expect(step(r, { until: START, inputs })).toMatchObject({
      ok: false,
      error: { code: 'invalid-admission' },
    });
    expect(exportRun(r).hashes.full).toEqual(hash);
  }
});
