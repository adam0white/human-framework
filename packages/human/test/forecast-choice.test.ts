import { expect, test } from 'vitest';
import { createPerson, createRun, type Offer, step } from '../src/index.ts';
import {
  accepted,
  DAY,
  HOST,
  HOUR,
  numericalPerson,
  numericalSpec,
  PERSON,
} from './run-numerical-fixture.ts';

const demands = { mode: 'awake' as const, effort: 0.41, focus: 0.5, requires: {} };
function load(id: string, durationMs: number, material: number): Offer {
  return {
    id,
    actionId: 'load',
    label: 'Load',
    person: PERSON,
    durationMs: 5 * 60_000,
    demands,
    participants: [],
    alongside: [],
    tags: [],
    norms: [],
    expected: {
      needs: { competence: 0.78 },
      material,
      followedBy: [{ durationMs, effort: 0.7, focus: 0.6, label: 'Carry' }],
      provenance: ['work'],
    },
    fulfills: [],
    advances: [],
    diminishes: [],
  };
}

function choose(changeAfterMs: number) {
  const spec = numericalSpec(8);
  spec.tuning = {
    will: { temperature: 0 },
    planning: { depth: 3 },
    cognition: { needScale: 2, effortScale: 2 },
  };
  spec.definitions.actions = [{ id: 'load', label: 'Load', demands, tags: [], norms: [] }];
  const person = numericalPerson(8);
  Object.assign(person.state.body, {
    satiety: 0.213,
    hydration: 0.61,
    sleepPressure: 0.2,
    bladder: { pending: 0.5, fill: 0.5 },
    fitness: 0.45,
  });
  const conceivedAt = -91 * DAY + changeAfterMs;
  person.state.family.pregnancy = {
    id: 'child',
    mother: { kind: 'actor', id: PERSON },
    father: { kind: 'unknown' },
    offspring: { kind: 'entity', id: 'child-reference' },
    conceivedAt,
    dueAt: conceivedAt + 280 * DAY,
    basis: { kind: 'authored', evidence: { kind: 'evidence', id: 'open' } },
  };
  const w = accepted(createRun(spec));
  accepted(createPerson(w, person));
  const offers = [load('crate', HOUR, 6), load('basket', HOUR / 2, 0)];
  const result = accepted(
    step(w, {
      until: 0,
      inputs: [
        {
          id: 'options',
          at: 0,
          source: HOST,
          kind: 'offers.received',
          payload: { person: PERSON, revision: 1, offers },
        },
        {
          id: 'request',
          at: 0,
          source: { type: 'person', id: PERSON },
          kind: 'decision.requested',
          payload: { person: PERSON, reason: 'job', treatment: 'ordinary', offerRevision: 1 },
        },
      ],
    }),
  );
  const data = result.events.find((e) => e.data.kind === 'decision')?.data;
  if (data?.kind !== 'decision') throw Error('Missing choice');
  return data.decision.chosenAffordanceId;
}

test('a change in the hunger forecast during loading can outweigh the extra pay for a longer carry', () => {
  // Same person and offers. Only the clock of the model's pregnancy modifier changes.
  // It rises after both trips in the first run and halfway through loading in the second.
  expect(choose(2 * HOUR)).toBe('crate');
  expect(choose(150_000)).toBe('basket');
});
