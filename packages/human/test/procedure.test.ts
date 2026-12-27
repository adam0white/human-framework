/** A sign has to distinguish outcomes. Repeated observations under the same
 * circumstances, interrupted acts and a teacher's unobserved state do not. */
import { expect, test } from 'vitest';
import { type Attempt, exportRun, type Input, inferProcedure, replay, step } from '../src/index.ts';
import {
  actionRequest,
  actor,
  exampleOffers,
  MINUTE,
  need,
  openingInputs,
  resolutionInput,
  START,
  setup,
} from './support.ts';

const context = 'kiln';
const cue = (value: string) => ({ cue: 'heat', value });
function sample(i: number, success: boolean): Attempt {
  const at = START + i * MINUTE;
  return {
    context,
    observedAt: at,
    cues: [cue(success ? 'warm' : 'cold'), { cue: 'shelf', value: 'wood' }],
    action: 'bake',
    start: at,
    end: at + 10,
    success,
    evidence: `case-${i}`,
  };
}
const trials = [true, false, false, true].map((success, i) => sample(i, success));
const question = {
  action: 'bake',
  context,
  cues: [cue('warm')],
  at: START + 6 * MINUTE,
  observedAt: START + 6 * MINUTE,
};
test('positive and negative outcomes distinguish a cue. Constant, absent and contradicted cues do not', () => {
  const pos = inferProcedure(trials, question);
  expect(pos.support).toBeGreaterThan(0);
  expect(pos.alternatives).toEqual([
    {
      cue: cue('warm'),
      sequence: ['bake'],
      matching: ['case-0', 'case-3'],
      contrasting: ['case-1', 'case-2'],
    },
  ]);
  expect(inferProcedure(trials, { ...question, cues: [cue('cold')] }).support).toBeLessThan(0);
  expect(inferProcedure(trials, { ...question, cues: [{ cue: 'shelf', value: 'wood' }] }).support).toBe(0);
  expect(
    inferProcedure(
      trials.map((r) => (r.success ? r : { ...r, cues: [{ cue: 'shelf', value: 'wood' }] })),
      question,
    ).support,
  ).toBe(0);
  expect(
    inferProcedure(
      trials.map((r) => ({ ...r, observedAt: START })),
      question,
    ).support,
  ).toBe(0);
  const error = { ...sample(4, false), cues: [cue('warm')] };
  expect(inferProcedure([...trials, error], question).support).toBe(0);
  expect(() => inferProcedure([...trials, { ...error, evidence: 'case-1' }], question)).toThrow();
});
test('two similarly reliable observations that disagree call for another trial', () => {
  const log = trials.map((r) => ({
    ...r,
    cues: [...r.cues, { cue: 'stone', value: r.success ? 'red' : 'black' }],
  }));
  const query = { ...question, cues: [cue('warm'), { cue: 'stone', value: 'black' }] };
  expect(inferProcedure(log, query)).toMatchObject({ conflict: true, support: 0 });
  const same = inferProcedure(log, { ...query, cues: [cue('warm'), { cue: 'stone', value: 'red' }] });
  expect(same.alternatives).toHaveLength(2);
  expect(same.support).toBe(inferProcedure(trials, question).support);
});
test('two distinct preparation steps predict the result only in unbroken order', () => {
  const sequence = (r: Attempt) => [
    { ...r, success: true, action: r.success ? 'dry' : 'soak', evidence: `prep-${r.evidence}` },
    {
      ...r,
      start: r.start + 10,
      end: r.start + 20,
      success: true,
      action: 'shape',
      evidence: `shape-${r.evidence}`,
    },
    { ...r, start: r.start + 20, end: r.start + 30 },
  ];
  const next = sample(4, true);
  const log = trials.flatMap(sequence).concat(sequence(next).slice(0, 2));
  const q = {
    ...question,
    at: next.start + 20,
    observedAt: next.observedAt,
    cues: [{ cue: 'shelf', value: 'wood' }],
  };
  const reading = inferProcedure(log, q);
  expect(reading.support).toBeGreaterThan(0);
  expect(reading.alternatives.map((a) => a.sequence)).toEqual([['dry', 'shape', 'bake']]);
  expect(inferProcedure(log, { ...q, at: q.at + 1 }).support).toBe(0);
  expect(inferProcedure(log, { ...q, observedAt: q.observedAt + 1 }).support).toBe(0);
});

function actual(value: 'warm' | 'cold', focus = 0.2, left = false) {
  const run = setup(),
    offers = exampleOffers('ada', ['work']);
  const job = offers[0];
  if (!job) throw Error('missing work');
  job.methodContext = context;
  job.demands.focus = focus;
  const observe: Input<'method.cues'> = {
    id: 'look',
    kind: 'method.cues',
    at: START,
    source: { type: 'host', id: 'world' },
    payload: { person: 'ada', contextId: context, evidenceId: 'seen', cues: [cue(value)] },
  };
  const launch = actionRequest(
    need(step(run, { until: START, inputs: [observe, ...openingInputs([{ id: 'ada', offers }])] })),
    'start',
  );
  const welcome = resolutionInput(launch, 0, { disposition: 'accepted', observations: [] });
  need(step(run, { until: START, inputs: [welcome] }));
  const end = START + job.durationMs;
  const exit: Input<'method.context-left'> = {
    id: 'gone',
    kind: 'method.context-left',
    at: START + 5 * MINUTE,
    source: observe.source,
    payload: { contextId: context, person: 'ada' },
  };
  const finish = actionRequest(need(step(run, { until: end, inputs: left ? [exit] : [] })), 'finish');
  expect(actor(run).experience.attempts).toHaveLength(0);
  const status = value === 'warm' ? 'completed' : 'failed';
  const settled = resolutionInput(finish, 0, {
    disposition: status,
    observations: [],
    outcome: {
      activityId: finish.activityId,
      actionId: 'work',
      offerId: 'work',
      start: START,
      end,
      status,
      evidenceId: 'fired',
      actual: { exposures: [], observedProgress: [] },
      fulfills: [],
      advances: [],
    },
  });
  need(step(run, { until: end, inputs: [settled] }));
  const save = exportRun(run);
  expect(need(replay(save)).fullHash).toBe(save.hashes.full);
  return actor(run).experience.attempts;
}
test('actual focused work learns from success and failure, never from a missing context or zero attention', () => {
  expect(actual('warm')).toMatchObject([{ success: true, cues: [cue('warm')], evidence: 'fired' }]);
  expect(actual('cold')).toMatchObject([{ success: false, cues: [cue('cold')] }]);
  expect(actual('warm', 0)).toEqual([]);
  expect(actual('cold', 0.25, true)).toEqual([]);
});
