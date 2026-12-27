/** A group may share a result. The other members never performed the act. */
import { expect, test } from 'vitest';
import { exportRun, type Input, replay, step } from '../src/index.ts';
import {
  actionRequest,
  actor,
  authoredPerson,
  exampleOffers,
  MINUTE,
  need,
  openingInputs,
  resolutionInput,
  START,
  setup,
} from './support.ts';

const end = START + 15 * MINUTE;
const shift = {
  sharedDutyId: 'lamp-crew',
  kind: 'duty',
  label: 'light the crossing',
  completion: 'end',
  from: START,
  until: end,
  importance: 0.9,
  actions: ['work'],
} as const;
function crew(repeat: boolean) {
  const people = ['ada', 'bora', 'cora', 'daud', 'eva'].map((id) => authoredPerson(id, id));
  for (const member of people) {
    const duty = {
      ...shift,
      ...(repeat ? { recurEveryMs: 60 * MINUTE } : {}),
      actions: ['work'],
      id: `${member.id}-job`,
    };
    member.state.agenda.commitments = [
      member.id === 'cora'
        ? { ...duty, until: end + MINUTE }
        : member.id === 'daud'
          ? { ...duty, sharedDutyId: 'library' }
          : member.id === 'eva'
            ? { ...duty, actions: ['wait'] }
            : duty,
    ];
  }
  return setup(people);
}
function complete(status: 'completed' | 'failed', repeat = false) {
  const run = crew(repeat);
  const offers = exampleOffers('ada', ['work']);
  const launch = actionRequest(
    need(step(run, { until: START, inputs: openingInputs([{ id: 'ada', offers }]) })),
    'start',
  );
  need(
    step(run, {
      until: START,
      inputs: [resolutionInput(launch, 0, { disposition: 'accepted', observations: [] })],
    }),
  );
  const finish = actionRequest(need(step(run, { until: end, inputs: [] })), 'finish');
  expect(actor(run, 'bora').agenda.commitments[0]?.status).toBe('pending');
  const input = resolutionInput(finish, 0, {
    disposition: status,
    observations: [],
    outcome: {
      activityId: finish.activityId,
      offerId: 'work',
      actionId: 'work',
      start: START,
      end,
      status,
      evidenceId: 'lamp',
      actual: { exposures: [], observedProgress: [] },
      fulfills: [],
      advances: [],
    },
  });
  need(step(run, { until: end, inputs: [input] }));
  return run;
}
test('the matching member is released exactly once with a causal link and earns no labour credit', () => {
  const run = complete('completed');
  expect(actor(run).agenda.commitments[0]?.status).toBe('kept');
  expect(actor(run, 'bora').agenda.commitments[0]?.status).toBe('released');
  expect(actor(run, 'bora').memory.episodes.some((e) => e.kind === 'outcome')).toBe(false);
  for (const id of ['cora', 'daud', 'eva'])
    expect(actor(run, id).agenda.commitments[0]?.status).toBe('pending');
  const saved = exportRun(run);
  const events = saved.current.events.filter((e) => e.data.kind === 'commitment-changed');
  expect(events).toHaveLength(2);
  expect(events[1]?.causeIds).toContain(events[0]?.id);
  expect(need(replay(saved)).fullHash).toBe(saved.hashes.full);
});
test('both members owe the next shift. One release carries the other person’s identity only once', () => {
  const run = complete('completed', true);
  need(step(run, { until: end + MINUTE, inputs: [] }));
  for (const id of ['ada', 'bora']) {
    const commitments = actor(run, id).agenda.commitments;
    const next = commitments.find((c) => c.status === 'pending');
    expect(next).toMatchObject({ sharedDutyId: 'lamp-crew', from: START + 60 * MINUTE });
    expect(next).not.toHaveProperty('coveredBy');
  }
  expect(actor(run, 'bora').agenda.commitments[0]).toMatchObject({ status: 'released', coveredBy: 'ada' });
  const save = exportRun(run);
  expect(need(replay(save)).fullHash).toBe(save.hashes.full);
});
test('failure produces neither a release nor another actor’s completed work', () => {
  const run = complete('failed');
  expect(actor(run, 'bora').agenda.commitments[0]?.status).toBe('pending');
  need(step(run, { until: end + 1, inputs: [] }));
  expect(actor(run, 'bora').agenda.commitments[0]?.status).toBe('broken');
});
test('a host cannot pass a promise, normative duty or open-ended completion off as group work', () => {
  const run = setup(),
    before = exportRun(run);
  for (const override of [{ kind: 'promise' as const }, { normId: 'prayer' }, { kind: 'worship' as const }]) {
    const request: Input<'agenda.requested'> = {
      id: 'join',
      at: START,
      source: { type: 'host', id: 'world' },
      kind: 'agenda.requested',
      payload: {
        person: 'ada',
        request: { type: 'commit', commitment: { ...shift, id: 'test', actions: ['work'], ...override } },
      },
    };
    expect(step(run, { until: START, inputs: [request] }).ok).toBe(false);
    expect(exportRun(run)).toEqual(before);
  }
  const ada = authoredPerson('ada', 'Ada');
  ada.state.agenda.commitments = [
    {
      id: 'shift',
      kind: 'duty',
      sharedDutyId: 'lamp',
      from: START,
      until: end,
      importance: 0.7,
      actions: ['work'],
    },
  ];
  expect(() => setup([ada])).toThrow();
});
