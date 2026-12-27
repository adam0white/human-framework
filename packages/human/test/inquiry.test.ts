/** The value of finding out depends on uncertainty. Its cost is an ordinary
 * activity. Failed checks cannot award the labelled result or consume a retry. */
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
import { percept } from './w2-fixture.ts';

const prop = 'sluice-open';
const span = 15 * MINUTE;
const end = START + span;
const contact = { from: START, until: end, evidenceId: 'work-calendar' };
function inspectGate(odds?: number, overlap?: number) {
  const a = authoredPerson('ada', 'Ada');
  if (odds !== undefined) a.state.beliefs = [{ prop, logOdds: odds, updatedAt: START, sources: [] }];
  const r = setup([a, authoredPerson('bea', 'Bea')]);
  const offers = exampleOffers('ada', ['wait', 'work']);
  const search = offers[1];
  if (!search) throw Error('Missing action');
  search.demands.focus = 0.15;
  search.investigation = { prop, importance: 1 };
  if (overlap !== undefined) {
    search.target = 'bea';
    search.participants = ['bea'];
    search.contact = { ...contact, until: START + overlap };
  }
  const start = actionRequest(
    need(step(r, { until: START, inputs: openingInputs([{ id: 'ada', offers }]) })),
    'start',
  );
  return { r, start };
}
test('uncertainty can justify a costly inspection. A known answer removes its advantage', () => {
  expect(inspectGate().start.offerId).toBe('work');
  expect(inspectGate(4).start.offerId).toBe('wait');
  expect(inspectGate(-4).start.offerId).toBe('wait');
});
test('no answer at start, for a different actor, after failure or without spending the whole interval', () => {
  const { r, start } = inspectGate();
  const result = percept('gate', {
    investigated: prop,
    occurredAt: end,
    claims: [{ prop, value: false, confidence: 1 }],
  });
  const received = { person: 'ada', percepts: [result] };
  const early = resolutionInput(start, 0, {
    disposition: 'accepted',
    observations: [{ person: 'ada', percepts: [{ ...result, occurredAt: START }] }],
  });
  expect(step(r, { until: START, inputs: [early] }).ok).toBe(false);
  const raw: Input<'observation.received'> = {
    id: 'free',
    at: START,
    source: { type: 'host', id: 'world' },
    kind: 'observation.received',
    payload: { ...received, evidenceId: 'free', percepts: [{ ...result, occurredAt: START }] },
  };
  expect(step(r, { until: START, inputs: [raw] }).ok).toBe(false);
  need(
    step(r, {
      until: START,
      inputs: [resolutionInput(start, 0, { disposition: 'accepted', observations: [] })],
    }),
  );
  need(step(r, { until: end - 1, inputs: [] }));
  expect(actor(r).memory.beliefs).toEqual([]);
  const finish = actionRequest(need(step(r, { until: end, inputs: [] })), 'finish');
  const settle = (status: 'completed' | 'failed', row = received) =>
    resolutionInput(finish, 0, {
      disposition: status,
      observations: [row],
      outcome: {
        activityId: finish.activityId,
        offerId: 'work',
        actionId: 'work',
        start: START,
        end,
        status,
        evidenceId: 'visit',
        actual: { exposures: [], observedProgress: [] },
        fulfills: [],
        advances: [],
      },
    });
  const before = exportRun(r);
  for (const bad of [
    settle('failed'),
    settle('completed', { ...received, person: 'bea' }),
    settle('completed', { ...received, percepts: [{ ...result, investigated: 'other' }] }),
  ]) {
    expect(step(r, { until: end, inputs: [bad] }).ok).toBe(false);
    expect(exportRun(r)).toEqual(before);
  }
  need(step(r, { until: end, inputs: [settle('completed')] }));
  expect(actor(r).memory.beliefs[0]?.prop).toBe(prop);
  expect(actor(r).memory.beliefs[0]?.logOdds).toBeLessThan(0);
  expect(actor(r, 'bea').memory.beliefs).toHaveLength(0);
  const saved = exportRun(r);
  expect(need(replay(saved)).fullHash).toBe(saved.hashes.full);
});
test('a meeting fits exactly in the shared window. A one millisecond shortfall rules it out', () => {
  expect(inspectGate(undefined, span).start.offerId).toBe('work');
  expect(inspectGate(undefined, span - 1).start.offerId).toBe('wait');
});
test('a host can refuse a speech opportunity by recording the actual overlap. No reception is implied', () => {
  const r = setup([authoredPerson('ada', 'Ada'), authoredPerson('bea', 'Bea')]);
  const at = START;
  const row: Input<'conversation.requested'> = {
    id: 'meeting',
    at,
    source: { type: 'host', id: 'world' },
    kind: 'conversation.requested',
    payload: {
      speaker: 'ada',
      listener: 'bea',
      contact,
      topicIds: ['ferry'],
      maxClaims: 1,
      temptations: [],
      loyalWarning: false,
    },
  };
  const before = exportRun(r);
  expect(step(r, { until: end, inputs: [{ ...row, at: end }] }).ok).toBe(false);
  expect(exportRun(r)).toEqual(before);
  need(step(r, { until: at, inputs: [row] }));
  expect(actor(r, 'bea').memory.beliefs).toEqual([]);
});
