import { expect, test } from 'vitest';
import {
  agendaOwner,
  agendaTermsWithGoalEstimates,
  commitmentPressure,
  isUnderWay,
  pressureReachedAt,
  spanMeetsWindow,
} from '../src/agenda/agenda.ts';
import { activity, agendaContext, commitment, offer, outcome, person } from './w2-fixture.ts';

test('one completion keeps all named eligible duties, and one name still competes with the earliest window', () => {
  const p = person(),
    c = agendaContext(p);
  p.actor.agenda.commitments = [
    commitment('early', { until: 120000 }),
    commitment('late', { until: 300000 }),
  ];
  const act = activity(offer('work', { fulfills: ['early', 'late'] }));
  const both = agendaOwner.receive(p.actor.agenda, outcome(act), c).state;
  expect(both.commitments.map((x) => x.status)).toEqual(['kept', 'kept']);
  const one = agendaOwner.receive(p.actor.agenda, outcome(act, { fulfills: ['late'] }), c).state;
  expect(one.commitments.find((x) => x.id === 'early')?.status).toBe('kept');
  expect(one.commitments.find((x) => x.id === 'late')?.status).toBe('pending');
});
test('pressure inverse identifies the first safe millisecond of the closing ramp', () => {
  const c = commitment('duty');
  const at = pressureReachedAt(c, 0.8);
  if (at === undefined) throw new Error('Missing crossing');
  expect(commitmentPressure(c, at)).toBeGreaterThanOrEqual(0.8);
  expect(commitmentPressure(c, at - 1)).toBeLessThan(0.8);
});

test('counts only a daily prayer by its start; other duties and make-ups still count by overlap', () => {
  const window = { kind: 'worship' as const, from: 600000, until: 1200000 };
  const early = (over: object) => spanMeetsWindow(commitment('duty', { ...window, ...over }), 300000, 900000);
  expect(early({ normId: 'salah' })).toBe(false);
  expect(early({ normId: 'salah', makeUpOf: 'fajr' })).toBe(true);
  expect(early({ normId: 'eid-prayer' })).toBe(true);
  expect(early({ kind: 'duty' })).toBe(true);
});

test('a daily prayer pulls, and stays protected while under way, only when begun inside its window', () => {
  const MIN = 60000;
  const p = person();
  const pray = offer('pray', { durationMs: 90 * MIN });
  const fajr = commitment('fajr', {
    kind: 'worship',
    normId: 'salah',
    actions: ['pray'],
    from: 60 * MIN,
    until: 120 * MIN,
  });
  p.actor.agenda.commitments = [fajr];
  const pull = (at: number, startedAt?: number) => {
    p.actor.activity =
      startedAt === undefined
        ? null
        : { ...activity(pray), startedAt: startedAt * MIN, endsAt: (startedAt + 90) * MIN };
    return agendaTermsWithGoalEstimates({ ...p.actor, effective: p.frame.effective }, pray, at * MIN, 1).some(
      (term) => term.source === 'commitment:fajr',
    );
  };
  expect(pull(45)).toBe(false);
  expect(pull(70)).toBe(true);
  expect(pull(70, 65)).toBe(true);
  expect(pull(70, 45)).toBe(false);
  // Just after the window closes, with the prayer still running.
  expect(pull(125, 65)).toBe(true);
  expect(isUnderWay(p.actor, fajr, 125 * MIN)).toBe(true);
  expect(pull(125, 45)).toBe(false);
  expect(isUnderWay(p.actor, fajr, 125 * MIN)).toBe(false);
});
