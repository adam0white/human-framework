import { expect, test } from 'vitest';
import { exportRun, type Input, replay, step } from '../src/index.ts';
import { actor, need, START, setup } from './support.ts';

/** Same event and explicit strategies, with no changes to faith, traits or the outcome. */
function receive(value: number, reframe?: number, appreciate = 0) {
  const run = setup();
  if (reframe !== undefined) {
    const style: Input<'experience.received'> = {
      id: 'report',
      source: { type: 'host', id: 'world' },
      at: START,
      kind: 'experience.received',
      payload: {
        person: 'ada',
        evidenceId: 'report-of-practice',
        experience: { kind: 'appraisal', reframe, appreciate },
      },
    };
    need(step(run, { until: START, inputs: [style] }));
  }
  const at = START + 1;
  const event: Input<'observation.received'> = {
    id: 'changes',
    source: { type: 'host', id: 'world' },
    at,
    kind: 'observation.received',
    payload: {
      person: 'ada',
      evidenceId: 'harvest',
      percepts: [
        {
          id: 'harvest-weight',
          occurredAt: at,
          channel: 'saw',
          kind: 'harvest',
          targetId: 'ada',
          salience: 1,
          valence: value,
          summary: 'The grain has been weighed.',
          near: true,
          claims: [],
          norms: [],
          advice: [],
          consequences: [],
          withdrawConsequences: [],
          witnesses: [],
          reports: [],
          provenance: ['world'],
        },
      ],
    },
  };
  need(step(run, { until: at, inputs: [event] }));
  const checkpoint = exportRun(run);
  expect(need(replay(checkpoint)).fullHash).toBe(checkpoint.hashes.full);
  const person = actor(run);
  const emotion = person.affect.emotions.find((e) => e.id === (value > 0 ? 'joy' : 'distress'));
  if (!emotion) throw Error('No appraisal of harvest');
  return { person, intensity: emotion.intensity };
}

test('reframing an actual setback tempers distress without changing the event', () => {
  const plain = receive(-0.45),
    revised = receive(-0.45, 1);
  expect(revised.intensity).toBeGreaterThan(0);
  expect(revised.intensity).toBeLessThan(plain.intensity);
  expect(revised.person.memory.episodes).toEqual(plain.person.memory.episodes);
  expect(revised.person.body).toEqual(plain.person.body);
  expect(receive(-0.45, 0, 1).intensity).toBe(plain.intensity);
});
test('appreciation amplifies a received benefit without attributing it to a person', () => {
  const plain = receive(0.45),
    noticed = receive(0.45, 0, 1);
  expect(noticed.intensity).toBeGreaterThan(plain.intensity);
  expect(noticed.person.social).toEqual(plain.person.social);
  expect(noticed.person.affect.emotions.some((e) => e.id === 'gratitude')).toBe(false);
  expect(receive(0.45, 1).intensity).toBe(plain.intensity);
});
