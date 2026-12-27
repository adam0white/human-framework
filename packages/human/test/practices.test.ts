import { expect, test } from 'vitest';
import { exportRun, type Input, practiceConsensus, readExperience, replay, step } from '../src/index.ts';
import { actor, authoredPerson, DAY, need, START, setup } from './support.ts';

function report(
  n: number,
  actorId: string | undefined,
  endorsement: number,
  observed = n,
): Input<'observation.received'> {
  return {
    id: `report-${n}`,
    at: START + n,
    source: { type: 'host', id: 'world' },
    kind: 'observation.received',
    payload: {
      person: 'ada',
      evidenceId: `example-${n}`,
      percepts: [
        {
          id: `act-${n}`,
          occurredAt: START + observed,
          channel: 'saw',
          kind: 'lesson',
          ...(actorId ? { actorId } : {}),
          salience: 1,
          summary: 'A neighbour shows a way to share work.',
          modelsPractice: { action: 'work', endorsement },
          near: true,
          claims: [],
          norms: [],
          advice: [],
          consequences: [],
          withdrawConsequences: [],
          witnesses: ['ada', 'bora', 'casey'],
          reports: [],
          provenance: ['world'],
        },
      ],
    },
  };
}

test('attending a practice changes local precedent, with one revisable position per model', () => {
  const run = setup(['ada', 'bora', 'casey'].map((x) => authoredPerson(x, x)));
  const original = actor(run).conscience.norms;
  const view = (id = 'ada') => practiceConsensus(actor(run, id).experience, 'work');
  const see = (input: Input) => need(step(run, { until: input.at, inputs: [input] }));
  expect(view().standing).toBe('unobserved');
  see(report(1, 'bora', 1));
  see(report(2, 'bora', 1));
  expect(view()).toMatchObject({ standing: 'individual', forCount: 1 });
  expect(view('casey').standing).toBe('unobserved');
  see(report(3, 'casey', 1));
  expect(view()).toMatchObject({ standing: 'shared', forCount: 2 });
  expect(view().support).toBeGreaterThan(0);
  see(report(4, 'bora', -1));
  expect(view()).toMatchObject({ standing: 'contested', forCount: 1, againstCount: 1 });
  see(report(5, 'bora', 1, 2));
  expect(view().standing).toBe('contested');
  see(report(6, 'ada', 1));
  expect(view().forCount).toBe(1);
  expect(actor(run).conscience.norms).toEqual(original);
  expect(practiceConsensus(readExperience(actor(run).experience, START + DAY * 800), 'work').standing).toBe(
    'unobserved',
  );
  const archive = exportRun(run);
  expect(need(replay(archive)).fullHash).toBe(archive.hashes.full);
  const unidentifiable = report(7, undefined, 1);
  expect(step(run, { until: unidentifiable.at, inputs: [unidentifiable] }).ok).toBe(false);
  expect(exportRun(run).hashes.full).toEqual(archive.hashes.full);
});
