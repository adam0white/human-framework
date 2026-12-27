/** A five-minute request may unlock a one-hour task. Two hours of direct
 * work are legal regardless. Both choices use the same person and seed. */
import { expect, test } from 'vitest';
import { exportRun, replay, step } from '../src/index.ts';
import {
  actor,
  authoredPerson,
  DAY,
  exampleOffers,
  exampleSpec,
  MINUTE,
  need,
  openingInputs,
  START,
  setup,
} from './support.ts';

function compare(
  chance: number | null,
  price = 0,
  delay = 0,
  forecastAt?: { comfortAt: number; spentAt: number },
) {
  const a = authoredPerson('ada', 'Ada'),
    b = authoredPerson('bea', 'Bea');
  const spec = exampleSpec();
  const [base] = exampleOffers('ada', ['wait']);
  if (!base) throw Error('offer missing');
  const ask = {
    ...base,
    id: 'ask',
    actionId: 'ask',
    target: 'bea',
    durationMs: 5 * MINUTE,
    label: 'Ask',
    expected: { ...base.expected, forgonePerHour: price, ...(forecastAt ? { forecastAt } : {}) },
  };
  const direct = {
    ...base,
    id: 'direct',
    actionId: 'work',
    label: 'Direct',
    durationMs: 120 * MINUTE,
    expected: { ...base.expected, forgonePerHour: price, ...(forecastAt ? { forecastAt } : {}) },
    demands: { ...base.demands, effort: 0.4 },
  };
  spec.definitions.actions = [
    ...spec.definitions.actions,
    { id: 'ask', label: 'Ask', demands: ask.demands, tags: [], norms: [] },
  ];
  a.state.agenda.goals = [
    {
      id: 'job',
      label: 'job',
      serves: ['competence'],
      progress: 0,
      advancedBy: [{ action: 'work', amount: 1 }],
      importance: 1,
      baseImportance: 1,
      completionHalfLifeMs: 2 * 60 * MINUTE,
    },
  ];
  if (chance !== null)
    a.state.consequences = [
      {
        sourceId: 'world',
        claims: [
          {
            id: 'access',
            revision: 1,
            trigger: { action: 'ask', targetId: 'bea' },
            successor: { action: 'work', durationMs: 60 * MINUTE, effort: 0.4 },
            availableFrom: START + delay,
            availableUntil: START + 2 * DAY,
            expiresAt: START + DAY,
            chance,
            confidence: 1,
          },
        ],
        withdrawals: [],
        basis: { kind: 'authored', author: 'author', evidence: { kind: 'evidence', id: 'known' } },
      },
    ];
  const run = setup([a, b], spec);
  const inputs = openingInputs([{ id: 'ada', offers: [direct, ask] }]);
  need(step(run, { until: START, inputs }));
  const rec = exportRun(run);
  const request = rec.current.pending[0];
  if (request?.kind !== 'action') throw Error('Expected an actual attempt');
  expect(need(replay(rec)).fullHash).toBe(rec.hashes.full);
  const person = actor(run);
  expect(person.prospection.entries.some((c) => c.triggeredAt !== undefined)).toEqual(false);
  return { issue: request.offerId, trace: person.trace.at(-1)?.considered };
}

test('known access can justify asking. Unknown access, refusal and the next day can favour doing it directly', () => {
  expect(compare(null).issue).toBe('direct');
  expect(compare(1).issue).toBe('ask');
  expect(compare(0).issue).toBe('direct');
  expect(compare(1, 0, DAY).issue).toBe('direct');
});

test('forgone income changes the chosen request with the same body, permission, effort, goal and random stream', () => {
  const free = compare(0.65),
    paid = compare(0.65, 1);
  expect(free.issue).toBe('direct');
  expect(paid.issue).toBe('ask');
  expect(compare(0.65, 1, 60 * MINUTE).issue).toBe('direct');
  const value = (v: typeof free, id: string, term: string) =>
    v.trace?.find((x) => x.affordanceId === id)?.terms.find((t) => t.source === term)?.value ?? 0;
  expect(value(free, 'direct', 'prospection:time')).toBe(0);
  expect(value(paid, 'direct', 'prospection:time')).toBeCloseTo(Math.exp(-2 / 10) - 1, 4);
  // Access is contingent. The initial five minutes are spent even on refusal.
  const time = (ms: number) => Math.exp(-ms / (10 * 60 * MINUTE)) - 1;
  expect(value(paid, 'ask', 'prospection:time')).toBeCloseTo(time(5 * MINUTE), 4);
  const later = 'prospection:cost:world:access';
  expect(value(paid, 'ask', later) - value(free, 'ask', later)).toBeCloseTo(
    0.65 * 0.9 * (time(65 * MINUTE) - time(5 * MINUTE)),
    3,
  );
  expect(value(paid, 'ask', 'goal:job')).toEqual(value(free, 'ask', 'goal:job'));
});

test('rejects an impossible outside rate atomically', () => {
  const run = setup(),
    before = exportRun(run).hashes.full;
  for (const rate of [-0.5, 1_000_001]) {
    const offers = exampleOffers('ada');
    for (const o of offers) o.expected.forgonePerHour = rate;
    expect(step(run, { until: START, inputs: openingInputs([{ id: 'ada', offers }]) }).ok).toBe(false);
    expect(exportRun(run).hashes.full).toBe(before);
  }
});

test('a matched pair without a goal distinguishes a duration preference from a tie', () => {
  const pair = (rate: number) => {
    const run = setup();
    const offers = exampleOffers('ada', ['work', 'work']).map((o, i) => ({
      ...o,
      id: i ? 'short' : 'long',
      durationMs: (i ? 60 : 120) * MINUTE,
      expected: { ...o.expected, forgonePerHour: rate },
    }));
    need(step(run, { until: START, inputs: openingInputs([{ id: 'ada', offers }]) }));
    const d = actor(run).trace.at(-1);
    if (d?.considered.length !== 2) throw Error('missing alternatives');
    const { short, long } = Object.fromEntries(d.considered.map((c) => [c.affordanceId, c.utility]));
    if (short === undefined || long === undefined) throw Error('missing duration');
    return { choice: d.chosenAffordanceId, values: { short, long } };
  };
  const unknown = pair(0),
    known = pair(1);
  expect(unknown.values.long).toEqual(unknown.values.short);
  expect(known.choice).toBe('short');
  expect(known.values.short - known.values.long).toBeCloseTo(Math.exp(-0.1) - Math.exp(-0.2), 3);
});

test('a tight physical limit prices the hour after access, without inventing work after a refusal', () => {
  const allDay = { comfortAt: 0.97, spentAt: 0.99 },
    shortDay = { comfortAt: 0.1, spentAt: 0.25 };
  const ordinary = compare(1, 0, 0, allDay);
  const guarded = compare(1, 0, 0, shortDay);
  expect(ordinary.issue).toBe('ask');
  expect(guarded.issue).toBe('direct');
  expect(compare(0, 0, 0, shortDay).issue).toBe('direct');
  const direct = (result: typeof ordinary) => result.trace?.find((x) => x.affordanceId === 'direct')?.utility;
  expect(direct(ordinary)).toEqual(direct(guarded));
});

test('forecast limits cannot reverse costs or divide by zero', () => {
  const run = setup(),
    before = exportRun(run);
  for (const spentAt of [0.2, 0.7]) {
    const offers = exampleOffers('ada');
    for (const o of offers) o.expected.forecastAt = { comfortAt: 0.7, spentAt };
    const result = step(run, { until: START, inputs: openingInputs([{ id: 'ada', offers }]) });
    expect(result).toMatchObject({ ok: false, error: { code: 'invalid-admission' } });
  }
  expect(exportRun(run)).toStrictEqual(before);
});
