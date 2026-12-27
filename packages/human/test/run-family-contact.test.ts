import { expect, test } from 'vitest';
import * as run from '../src/run.ts';
import { accepted, DAY, HOST, numericalPerson, numericalSpec, PERSON } from './run-numerical-fixture.ts';

test('late factual contact applies once at admission and survives restore and replay', () => {
  const sim = accepted(run.createRun(numericalSpec(1)));
  const child = numericalPerson(1);
  child.identity.birthAt = -5 * 365.25 * DAY;
  const carer = numericalPerson(2);
  carer.id = 'carer';
  carer.state.values.benevolence = 1;
  carer.state.relationships = [
    {
      otherId: PERSON,
      affection: 0.9,
      trust: 0.8,
      respect: 0.7,
      familiarity: 1,
      roles: [],
      ledger: 0,
      lastInteraction: 0,
    },
  ];
  accepted(run.createPerson(sim, child));
  accepted(run.createPerson(sim, carer));
  const input = (id: string, at: number, from: number, to: number) => ({
    id,
    at,
    source: HOST,
    kind: 'family.contact' as const,
    payload: {
      person: PERSON,
      caregiver: 'carer',
      evidenceId: id,
      from,
      to,
      activities: [],
      observationIds: [],
    },
  });
  const subject = (archive: ReturnType<typeof run.exportRun>) => {
    const person = archive.current.people[PERSON];
    if (!person) throw new Error('Missing admitted child');
    return person;
  };
  const before = subject(run.exportRun(sim)).values.benevolence;
  accepted(run.step(sim, { until: DAY * 2, inputs: [input('first', DAY * 2, 0, DAY)] }));
  const first = run.exportRun(sim);
  expect(subject(first).family.raisedMs).toBe(DAY);
  expect(subject(first).values.benevolence).toBeGreaterThan(before);
  accepted(run.step(sim, { until: DAY * 2 + 1, inputs: [input('duplicate', DAY * 2 + 1, 0, DAY)] }));
  const duplicate = run.exportRun(sim);
  expect(subject(duplicate).family.raisedMs).toBe(DAY);
  expect(subject(duplicate).values.benevolence).toBe(subject(first).values.benevolence);
  const future = run.step(sim, {
    until: DAY * 2 + 2,
    inputs: [input('future', DAY * 2 + 2, DAY, DAY * 2 + 3)],
  });
  expect(future.ok).toBe(false);
  expect(run.exportRun(sim)).toEqual(duplicate);
  expect(run.exportRun(accepted(run.restoreRun(duplicate)))).toEqual(duplicate);
  expect(accepted(run.replay(duplicate)).fullHash).toBe(duplicate.hashes.full);
});

test('a caregiver must actually discuss an interpretation with a receptive child', () => {
  function hear(say: boolean, age = 8, explicit = false, disagree = false) {
    const sim = accepted(run.createRun(numericalSpec(1)));
    const child = numericalPerson(1);
    child.identity.birthAt = -age * 365.25 * DAY;
    if (explicit) child.state.promptings = { reading: 'intrusion', readingSource: 'prior', responses: [] };
    accepted(run.createPerson(sim, child));
    const inputs = (disagree ? ['first', 'second'] : ['first']).map((id, i) => {
      const carer = numericalPerson(2 + i);
      carer.id = id;
      carer.state.relationships = [
        {
          otherId: PERSON,
          affection: 0.95,
          trust: 0.8,
          respect: 0.7,
          familiarity: 1,
          roles: [],
          ledger: 0,
          lastInteraction: 0,
        },
      ];
      carer.state.promptings = { reading: i === 0 ? 'whisper' : 'inclination', responses: [] };
      accepted(run.createPerson(sim, carer));
      return {
        id,
        at: 120000,
        source: HOST,
        kind: 'family.contact' as const,
        payload: {
          person: PERSON,
          caregiver: id,
          evidenceId: `discussion-${id}`,
          from: 0,
          to: 120000,
          activities: [],
          observationIds: [],
          discussedPrompts: say,
        },
      };
    });
    accepted(run.step(sim, { until: 120000, inputs }));
    const archive = run.exportRun(sim);
    expect(accepted(run.replay(archive)).fullHash).toBe(archive.hashes.full);
    return archive.current.people[PERSON]?.promptings;
  }
  expect(hear(false)).toMatchObject({ reading: 'none' });
  expect(hear(true)).toMatchObject({ reading: 'whisper', readingSource: 'first', recent: [], responses: [] });
  expect(hear(true, 25)?.reading).toBe('none');
  expect(hear(true, 7, true)?.reading).toBe('intrusion');
  expect(hear(true, 7, false, true)?.reading).toBe('none');
});
