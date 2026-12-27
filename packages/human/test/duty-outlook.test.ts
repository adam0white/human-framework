import { expect, test } from 'vitest';
import {
  type DutyObservation,
  dutyOutlook,
  exportRun,
  type Input,
  probeChoice,
  step,
  traceRequest,
} from '../src/index.ts';
import {
  actionRequest,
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

const hour = 60 * MINUTE;
const host = { type: 'host', id: 'world' } as const;
const duty = { observer: 'bea', person: 'ada', duty: 'sentinel' };
const spans = [
  { label: 'watch', durationMs: 4 * hour, load: { effort: 0.3, focus: 0.3, mode: 'awake' as const } },
];
const observed: DutyObservation[] = Array.from({ length: 6 }, (_, i) => {
  const from = START - (6 - i) * 24 * hour;
  const end = i < 3 ? 'finished' : i < 5 ? 'left' : 'relieved';
  return {
    ...duty,
    id: `day-${i}`,
    fatigue: i < 3 ? 0.55 : 1,
    from,
    until: from + 4 * hour,
    through: from + (i < 3 ? 4 : 3) * hour,
    end,
  };
});
function report(fatigue?: number, satiety = 0.5) {
  const ada = authoredPerson('ada', 'Ada');
  ada.state.body.satiety = satiety;
  const r = setup([ada, authoredPerson('bea', 'Bea')]);
  if (fatigue !== undefined)
    need(
      step(r, {
        until: START,
        inputs: Array.from({ length: 6 }, (_, i) => ({
          at: START,
          id: `report-${i}`,
          source: host,
          kind: 'person.reported' as const,
          payload: {
            person: 'bea',
            target: 'ada',
            teller: 'bea',
            evidenceId: `report-${i}`,
            key: 'fatigue' as const,
            value: fatigue,
            weight: 1,
          },
        })),
      }),
    );
  return r;
}
test('two unseen bodies give identical whole-shift readings. A relief remains uncertain', () => {
  const q = { ...duty, spans, observed };
  const tired = report(1, 0.1),
    hidden = report(1, 0.9),
    fresh = report(0.55);
  const before = exportRun(tired);
  const high = need(dutyOutlook(tired, q));
  expect(high).toEqual(need(dutyOutlook(hidden, q)));
  expect(high.body.evidence?.ageMs).toBe(0);
  expect(high.body.projection.status).toBe('available');
  expect(high.departures).toMatchObject({
    kind: 'observed',
    lower: 2 / 3,
    upper: 1,
    unknown: 1,
    finished: 0,
  });
  expect(need(dutyOutlook(fresh, q)).departures).toMatchObject({
    kind: 'observed',
    lower: 0,
    upper: 0,
    finished: 3,
  });
  expect(need(dutyOutlook(report(), q)).departures).toMatchObject({
    kind: 'unknown',
    reason: 'no-current-cue',
  });
  expect(need(dutyOutlook(tired, { ...q, observed: observed.slice(-2) })).departures).toMatchObject({
    kind: 'unknown',
    comparable: 2,
  });
  expect(dutyOutlook(tired, { ...q, observer: 'ada' }).ok).toBe(false);
  expect(dutyOutlook(tired, { ...q, observed: observed.map((x) => ({ ...x, observer: 'secret' })) }).ok).toBe(
    false,
  );
  expect(dutyOutlook(tired, { ...q, observed: [...observed, ...observed] }).ok).toBe(false);
  expect(exportRun(tired)).toEqual(before);
});

const query = {
  person: 'ada',
  observer: 'bea',
  adviceId: 'hold',
  from: START,
  until: START + 10 * MINUTE,
  caution: 'bell',
  reply: 'yes',
  arrival: 'at-post',
  handover: 'baton',
  departure: 'left',
};
const bell: Input<'observation.received'> = {
  id: 'warn',
  at: START,
  source: host,
  kind: 'observation.received',
  payload: {
    person: 'ada',
    evidenceId: 'alarm',
    percepts: [percept('bell', { channel: 'heard', occurredAt: START, salience: 1 })],
  },
};
const suggest: Input<'suggestion.received'> = {
  kind: 'suggestion.received',
  id: 'ask',
  at: START,
  source: { type: 'voice', id: 'player' },
  payload: {
    person: 'ada',
    received: {
      kind: 'ordinary',
      suggestion: { voiceId: 'player', adviceId: 'hold', affordanceId: 'work', strength: 1 },
    },
  },
};
function request(hurt: boolean) {
  const ada = authoredPerson('ada', 'Ada');
  if (hurt)
    ada.state.body.injuries = [{ id: 'cut', part: 'legs', severity: 0.9, healRatePerDay: 0, since: START }];
  const r = setup([ada, authoredPerson('bea', 'Bea')]);
  const offers = exampleOffers('ada', ['work']);
  if (!offers[0]) throw new Error('No work');
  offers[0].demands.requires = { moving: 0.9 };
  const result = need(
    step(r, { until: START, inputs: [bell, ...openingInputs([{ id: 'ada', offers }]), suggest] }),
  );
  return { r, result };
}
test('a caution alone creates no reply. A refused assignment and an accepted but uncompleted shift stay distinct', () => {
  const caution = report();
  need(step(caution, { until: START, inputs: [bell] }));
  expect(need(traceRequest(exportRun(caution), query))).toMatchObject({
    decision: null,
    activity: null,
    seen: { caution: { at: START } },
  });
  const refusal = need(traceRequest(exportRun(request(true).r), query));
  expect(refusal).toMatchObject({ decision: { verdict: 'refused' }, activity: null });
  expect(refusal.seen.reply).toBeUndefined();
  const { r, result } = request(false);
  const start = actionRequest(result, 'start');
  const pending = need(traceRequest(exportRun(r), query));
  expect(pending.activity?.settled).toEqual([]);
  expect(pending.decision?.verdict).toBe('assented');
  const arrival = percept('at-post', { occurredAt: START, actorId: 'ada', salience: 0.9 });
  need(
    step(r, {
      until: START,
      inputs: [
        resolutionInput(start, 0, {
          disposition: 'accepted',
          observations: [{ person: 'bea', percepts: [arrival] }],
        }),
      ],
    }),
  );
  need(step(r, { until: query.until, inputs: [] }));
  const mid = need(traceRequest(exportRun(r), query));
  expect(mid).toMatchObject({
    closed: true,
    seen: { arrival: { at: START } },
    activity: { id: start.activityId, settled: [{ disposition: 'accepted' }] },
  });
  expect(mid.seen.handover).toBeUndefined();
  expect(mid.seen.departure).toBeUndefined();
  const end = START + 15 * MINUTE;
  const finish = actionRequest(need(step(r, { until: end, inputs: [] })), 'finish');
  const bad = resolutionInput(finish, 0, {
    disposition: 'failed',
    observations: [{ person: 'bea', percepts: [{ ...arrival, id: 'left', occurredAt: end }] }],
    outcome: {
      activityId: finish.activityId,
      offerId: 'work',
      actionId: 'work',
      start: START,
      end,
      status: 'failed',
      evidenceId: 'failed',
      actual: { exposures: [], observedProgress: [] },
      fulfills: [],
      advances: [],
    },
  });
  need(step(r, { until: end, inputs: [bad] }));
  const archive = exportRun(r);
  const after = need(traceRequest(archive, query));
  expect(after.activity?.settled.map((x) => x.disposition)).toEqual(['accepted', 'failed']);
  expect(after.seen.departure?.at).toBe(end);
  expect(after.seen.handover).toBeUndefined();
  expect(traceRequest(archive, { ...query, handover: 'left' }).ok).toBe(false);
});

test('a bystander can witness a rejected start without inventing arrival. Bad observations leave the request retryable', () => {
  const { r, result } = request(false);
  const first = actionRequest(result, 'start');
  const reply = percept('turned-away', { occurredAt: START, actorId: 'ada', salience: 1 });
  const deliver = (person: string, at: number) =>
    step(r, {
      until: START,
      inputs: [
        resolutionInput(first, 0, {
          disposition: 'rejected',
          observations: [{ person, percepts: [{ ...reply, occurredAt: at }] }],
        }),
      ],
    });
  const before = exportRun(r);
  expect(deliver('missing', START).ok).toBe(false);
  expect(deliver('bea', START + 1).ok).toBe(false);
  expect(exportRun(r)).toEqual(before);
  const rows = need(deliver('bea', START)).events.filter((e) => e.data.kind === 'observation-attended');
  expect(rows).toMatchObject([{ phase: 2, person: 'bea', data: { perceptId: 'turned-away' } }]);
  const record = need(traceRequest(exportRun(r), { ...query, reply: 'turned-away' }));
  expect(record.seen.reply?.at).toBe(START);
  expect(record.seen.arrival).toBeUndefined();
  expect(record.activity?.settled.map((e) => e.disposition)).toEqual(['rejected']);
});

test.each(['work', 'unavailable', null])(
  'a command to %s and advice from its issuer have separate records',
  (offerId) => {
    const ask = structuredClone(suggest);
    if (ask.payload.received.kind !== 'ordinary') throw new Error('Expected ordinary advice');
    ask.payload.received.suggestion.affordanceId = 'rest';
    const orders: Input<'coercion.received'>[] = offerId
      ? [
          {
            id: 'issue',
            at: START,
            source: host,
            kind: 'coercion.received',
            payload: { person: 'ada', voiceId: 'player', orderId: 'new', offerId, repeat: true },
          },
        ]
      : [];
    for (const messages of [
      [ask, ...orders],
      [...orders, ask],
    ]) {
      const r = setup([authoredPerson('ada', 'Ada'), authoredPerson('bea', 'Bea')]);
      const inputs = [
        ...openingInputs([{ id: 'ada', offers: exampleOffers('ada', ['work', 'rest']) }]),
        ...messages,
      ];
      const result = need(step(r, { until: START, inputs }));
      const archive = exportRun(r);
      const trace = need(traceRequest(archive, query));
      const { boundary } = need(probeChoice(archive, 0));
      const terms = boundary.decision.considered
        .flatMap((c) => c.terms)
        .filter((t) => t.source === 'suggestion:player');
      if (offerId) {
        expect(trace).toMatchObject({ decision: null, activity: null });
        expect(result.events.some((e) => e.data.kind === 'suggestion-resolved')).toBe(false);
        expect(terms).toHaveLength(0);
        expect(boundary.decision.suggestion?.verdict).toBe(offerId === 'work' ? 'commanded' : 'refused');
        if (offerId === 'work') expect(boundary.task?.actionId).toBe('work');
      } else {
        expect(trace.decision?.verdict).toBe('assented');
        expect(trace.activity).not.toBeNull();
        expect(boundary.task?.actionId).toBe('rest');
        expect(terms).toHaveLength(1);
      }
    }
  },
);

test('one observed start gives at most one departure, including an immediate departure', () => {
  const r = report(1);
  const same = Array.from({ length: 3 }, (_, i) => ({
    ...duty,
    id: String(i),
    fatigue: 1,
    from: START - 4 * hour,
    until: START,
    through: START - 4 * hour,
    end: 'left' as const,
  }));
  const q = { ...duty, observed: same, spans };
  expect(dutyOutlook(r, q)).toMatchObject({ ok: false, error: { code: 'invalid-admission' } });
  expect(need(dutyOutlook(r, { ...q, observed: same.slice(0, 1) })).departures).toMatchObject({
    kind: 'unknown',
    comparable: 1,
  });
  const different = same.map((o, i) => ({
    ...o,
    from: o.from + i * hour,
    through: o.through + i * hour,
    until: o.until + i * hour,
  }));
  const earlier = different.map((o) => ({
    ...o,
    from: o.from - 3 * hour,
    through: o.through - 3 * hour,
    until: o.until - 3 * hour,
  }));
  expect(need(dutyOutlook(r, { ...q, observed: earlier })).departures).toMatchObject({
    kind: 'observed',
    lower: 1,
    upper: 1,
  });
});

test('the named source of ordinary or family advice must be the sending voice', () => {
  const r = setup([authoredPerson('ada', 'Ada'), authoredPerson('bea', 'Bea')]);
  const before = exportRun(r);
  const messages: Input<'suggestion.received'>['payload']['received'][] = [
    { kind: 'ordinary', suggestion: { voiceId: 'bea', adviceId: 'hold', affordanceId: 'work', strength: 1 } },
    {
      kind: 'family-approval',
      voiceId: 'bea',
      approval: 1,
      acceptOfferId: 'work',
      declineOfferId: 'rest',
      evidenceId: 'word',
      adviceId: 'hold',
    },
  ];
  for (const received of messages) {
    const entry = { ...suggest, payload: { person: 'ada', received } };
    expect(step(r, { until: START, inputs: [entry] })).toMatchObject({
      ok: false,
      error: { code: 'invalid-admission' },
    });
    expect(exportRun(r)).toEqual(before);
  }
  need(step(r, { until: START, inputs: [suggest] }));
});
