import { expect, test } from 'vitest';
import { exportRun, replay, restoreRun } from '../src/index.ts';
import {
  actor,
  authoredPerson,
  exampleOffers,
  exampleSpec,
  firstFixture,
  freshHost,
  MINUTE,
  need,
  openingInputs,
  START,
  serve,
  setup,
} from './support.ts';

test('action and target separators cannot pool outcomes or curiosity errors', () => {
  const spec = exampleSpec();
  const id = 'worker';
  const base = firstFixture(spec.definitions.actions);
  spec.definitions.actions = ['work', 'work@east'].map((action) => ({ ...base, id: action }));
  const run = setup([authoredPerson(id, 'Worker')], spec);
  const work = firstFixture(exampleOffers(id, ['work']));
  const first = { ...work, id: 'first', target: 'east@desk' };
  const second = { ...work, id: 'second', actionId: 'work@east', target: 'desk' };
  serve(run, freshHost(), new Map([[id, [first, second]]]), START + 31 * MINUTE, [
    ...openingInputs([{ id, offers: [first] }]),
    {
      id: 'next',
      at: START + MINUTE,
      kind: 'offers.received',
      source: { type: 'host', id: 'world' },
      payload: { person: id, revision: 2, offers: [second] },
    },
  ]);
  const learned = actor(run, id);
  expect(learned.curiosity.recent.map((a) => a.action)).toEqual([first.actionId, second.actionId]);
  expect(learned.memory.expectations.map((x) => x.samples)).toEqual([1, 1, 1, 1]);
  expect(learned.curiosity.errors.map((x) => x.n)).toEqual([1, 1]);
  const archive = exportRun(run);
  expect(need(replay(archive)).fullHash).toEqual(archive.hashes.full);
  expect(actor(need(restoreRun(archive)), id).memory.expectations).toEqual(learned.memory.expectations);
});
