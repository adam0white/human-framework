import { expect, test } from 'vitest';
import { compareChoices, exportRun, exportRunJournal, type Input, probeChoice, step } from '../src/index.ts';
import {
  actionRequest,
  authoredPerson,
  exampleOffers,
  exampleSpec,
  MINUTE,
  need,
  openingInputs,
  resolutionInput,
  START,
  setup,
} from './support.ts';

test('a running task cannot transfer its progress or inertia to a new task in the same slot', () => {
  for (const variant of ['job', 'place', 'name'] as const) {
    const r = setup();
    const work = exampleOffers('ada', ['work'])[0];
    const rest = exampleOffers('ada', ['rest'])[0];
    if (!work || !rest) throw Error('Missing offers');
    const old = { ...work, id: 'slot', target: 'north' };
    const start = actionRequest(
      need(step(r, { until: START, inputs: openingInputs([{ id: 'ada', offers: [old] }]) })),
      'start',
    );
    need(
      step(r, {
        until: START,
        inputs: [resolutionInput(start, 0, { disposition: 'accepted', observations: [] })],
      }),
    );
    const next =
      variant === 'job'
        ? { ...rest, id: 'slot', target: 'north' }
        : variant === 'place'
          ? { ...old, target: 'south' }
          : { ...old, label: 'Still working' };
    const source = { type: 'host' as const, id: 'world' };
    const at = START + 1;
    const result = need(
      step(r, {
        until: at,
        inputs: [
          {
            id: 'a',
            at,
            source,
            kind: 'offers.received',
            payload: { person: 'ada', revision: 2, offers: [next] },
          },
          {
            id: 'b',
            at,
            source,
            kind: 'decision.requested',
            payload: { person: 'ada', reason: 'check', offerRevision: 2, treatment: 'ordinary' },
          },
        ],
      }),
    );
    const { boundary } = need(probeChoice(exportRun(r), 1));
    expect(boundary.task).toMatchObject({ id: 'slot', target: next.target, actionId: next.actionId });
    expect(!!boundary.decision.review).toBe(variant === 'name');
    if (variant === 'name') {
      expect(boundary.selection.ranked[0]?.inertia).toBeGreaterThan(0);
      expect(result.boundary.type).not.toBe('world-required');
    } else {
      expect(boundary.selection.ranked[0]?.inertia).toBe(0);
      expect(actionRequest(result, 'interrupt').activityId).toBe(start.activityId);
    }
  }
});

function at(offset: number) {
  const person = authoredPerson('ada', 'Ada');
  person.state.retention.trace = 0;
  const run = setup([person], { ...exampleSpec(), tuning: { will: { temperature: 0.5 } } });
  const time = START + offset * MINUTE;
  const base = exampleOffers('ada', ['wait'])[0];
  if (!base) throw new Error('Missing example');
  const offers = Array.from({ length: 13 }, (_, i) => ({ ...base, id: `work-${i}` }));
  const inputs = openingInputs([{ id: 'ada', offers }]).map((input) => ({ ...input, at: time }));
  need(step(run, { until: time, inputs }));
  return exportRun(run);
}
test('host reads a complete selection at the actual instant without a saved trace, including the sampled uniform', () => {
  const early = at(0);
  const late = at(5);
  expect(early.current.people.ada?.trace).toEqual([]);
  const { difference: d } = need(compareChoices(early, late));
  expect(d?.kind).toBe('timing');
  const one = d?.left;
  if (!one) throw new Error('Missing choice');
  expect(one.decision.considered).toHaveLength(13);
  expect(one.selection.ranked).toHaveLength(13);
  expect(one.selection.temperature).toBe(0.5);
  const words = one.before.words;
  expect(one.selection.draw).toBe(((words.a + words.b + words.d) >>> 0) / 2 ** 32);
  expect(one.after.identity.uniformDraws).toBe(one.before.identity.uniformDraws + 1);
  expect(one.after.words.d).toBe((words.d + 1) >>> 0);
  expect(Object.isFrozen(one.before.words)).toBe(true);
  expect(early.current.events.some((event) => 'selection' in event.data)).toBe(false);
  expect(need(compareChoices(early, early))).toEqual({ matched: 1, difference: null });
  expect(need(compareChoices(early, exportRun(setup()))).difference?.kind).toBe('unpaired');
  const broken = structuredClone(late);
  Reflect.set(broken.hashes, 'full', 'f'.repeat(64));
  expect(compareChoices(early, broken)).toMatchObject({
    ok: false,
    error: { path: expect.stringMatching(/^\$\.right\b/) },
  });
});

test('a host reusing one slot for a different destination changes the job, even in a mixed journal comparison', () => {
  function deliver(target: string, label: string) {
    const r = setup();
    const base = exampleOffers('ada', ['wait'])[0];
    if (!base) throw new Error('Missing task');
    const opened = need(exportRunJournal(r));
    const inputs = openingInputs([{ id: 'ada', offers: [{ ...base, id: 'slot', target, label }] }]);
    need(step(r, { until: START, inputs }));
    const saved = need(exportRunJournal(r, opened.cursor));
    return {
      archive: exportRun(r),
      journal: { opening: opened.opening, chunks: [saved.chunk], head: saved.head },
    };
  }
  const n = deliver('north', 'Wait for the ferry');
  const s = deliver('south', 'Wait for the ferry');
  expect(need(compareChoices(n.archive, s.journal)).difference).toMatchObject({
    kind: 'choice',
    left: { task: { target: 'north' } },
    right: { task: { target: 'south' } },
  });
  expect(need(compareChoices(s.journal, n.archive)).matched).toBe(0);
  expect(need(compareChoices(n.journal, deliver('north', 'Wait at the ferry').archive))).toEqual({
    matched: 1,
    difference: null,
  });
});

test('a fixed-draw score experiment recovers the full unpaid alternative from an independent run', () => {
  function wages(pay: number) {
    const base = exampleOffers('ada', ['work'])[0];
    if (!base) throw new Error('Missing work');
    const offers = [
      { ...base, id: 'a' },
      { ...base, id: 'z', expected: { ...base.expected, material: pay } },
    ];
    const r = setup();
    need(step(r, { until: START, inputs: openingInputs([{ id: 'ada', offers }]) }));
    return exportRun(r);
  }
  const paid = wages(3),
    unpaid = wages(0);
  const trial = need(probeChoice(paid, 0, { sources: ['material'] }));
  expect(trial.boundary.selection.proposed).toBe('z');
  expect(trial.changedProposal).toBe(true);
  expect(trial.removedTerms).toBe(1);
  expect(trial.without.proposed).toBe('a');
  expect(trial.without).toEqual(need(probeChoice(unpaid, 0)).boundary.selection);
  const sampled = need(probeChoice(at(0), 0, { sources: ['nothing'] }));
  expect(sampled.boundary.selection.draw).not.toBeNull();
  expect(sampled.without).toEqual(sampled.boundary.selection);
  expect(probeChoice(paid, 1).ok).toBe(false);
  expect(probeChoice(paid, 0, { sources: ['material', 'material'] }).ok).toBe(false);
  expect(probeChoice({ ...paid, hashes: { ...paid.hashes, full: 'a'.repeat(64) } }, 0).ok).toBe(false);
});

test('replay shows the veto that a later command overrides without changing the order', () => {
  for (const target of ['none', 'work', 'rest']) {
    const a = authoredPerson('ada', 'Ada');
    a.state.voices = [
      { voiceId: 'player', trust: 0.1 },
      { voiceId: 'boss', trust: 0.5 },
    ];
    a.biography = [
      {
        kind: 'outcome',
        action: 'rest',
        actorId: 'ada',
        voiceId: 'player',
        tags: [],
        basis: { kind: 'authored', author: 'world' },
        provenance: ['daybook'],
        id: 'e0',
        at: START - 1000,
        summary: 'I accepted rest but missed the train.',
        salience: 1,
        valence: -1,
      },
    ];
    const spec = exampleSpec();
    spec.definitions.sources = [...spec.definitions.sources, { type: 'voice', id: 'boss' }];
    const r = setup([a], spec);
    const suggest: Input<'suggestion.received'> = {
      kind: 'suggestion.received',
      id: 'ask',
      at: START,
      source: { type: 'voice', id: 'player' },
      payload: {
        person: 'ada',
        received: {
          kind: 'ordinary',
          suggestion: { voiceId: 'player', adviceId: 'hold', affordanceId: 'rest', strength: 1 },
        },
      },
    };
    const order: Input<'coercion.received'> = {
      id: 'cmd',
      at: START,
      source: { type: 'host', id: 'world' },
      kind: 'coercion.received',
      payload: { person: 'ada', voiceId: 'boss', orderId: 'go', offerId: target, repeat: true },
    };
    const inputs = [
      ...openingInputs([{ id: 'ada', offers: exampleOffers('ada', ['rest', 'wait', 'work']) }]),
      suggest,
      ...(target === 'none' ? [] : [order]),
    ];
    need(step(r, { until: START, inputs }));
    const b = need(probeChoice(exportRun(r), 0)).boundary;

    expect(b.selection.vetoes).toMatchObject([{ id: 'rest', reason: 'distrust' }]);
    expect(b.selection.ranked.map((x) => x.id).sort()).toEqual(['wait', 'work']);
    if (target !== 'none') {
      expect(b.decision.chosenAction).toBe(target);
      expect(b.decision.considered.find((c) => c.affordanceId === 'rest')?.vetoed).toBeUndefined();
    }
  }
});
