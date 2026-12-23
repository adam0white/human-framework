import { expect, test } from 'vitest';
import { willOwner } from '../src/will/will.ts';
import { activity, commitment, decisionContext, held, offer, person } from './w2-fixture.ts';

test('a held closing obligation blocks an option that would miss it while a feasible fulfilling offer remains', () => {
  const p = person();
  p.frame.at = 55 * 60000;
  p.actor.now = p.frame.at;
  p.actor.will.temperature = 0;
  p.actor.conscience.norms = [held('fixture-duty')];
  p.actor.agenda.commitments = [
    commitment('duty', { normId: 'fixture-duty', actions: ['work'], from: 0, until: 60 * 60000 }),
  ];
  const work = offer('work', { durationMs: 5 * 60000 }),
    linger = offer('linger', { durationMs: 20 * 60000 });
  const c = decisionContext(p, [work, linger]);
  c.terms = [
    {
      id: 'linger',
      cause: 'input',
      person: 'person',
      at: p.frame.at,
      applyPhase: 5,
      from: 'needs',
      to: 'will',
      offerId: 'linger',
      term: { source: 'need:leisure', value: 2 },
    },
  ];
  const decision = willOwner.decide(p.actor.will, c).decision;
  expect(decision.chosenAffordanceId).toBe('work');
  expect(decision.considered.find((o) => o.affordanceId === 'linger')?.vetoed?.omission).toBe('duty');
});

test('continuing a prayer begun before its window does not count as keeping it while a fresh one would', () => {
  const p = person();
  p.frame.at = 55 * 60000;
  p.actor.now = p.frame.at;
  p.actor.will.temperature = 0;
  p.actor.conscience.norms = [held('salah')];
  const early = offer('early', { actionId: 'pray', durationMs: 70 * 60000 }),
    fresh = offer('fresh', { actionId: 'pray', durationMs: 5 * 60000 });
  const vetoed = (startedAt: number) => {
    p.actor.activity = { ...activity(early), startedAt, endsAt: startedAt + early.durationMs };
    p.actor.agenda.commitments = [
      commitment('fajr', { kind: 'worship', normId: 'salah', actions: ['pray'], from: 0, until: 60 * 60000 }),
    ];
    const decision = willOwner.decide(p.actor.will, decisionContext(p, [early, fresh])).decision;
    return decision.considered.find((option) => option.affordanceId === 'early')?.vetoed?.omission;
  };
  expect(vetoed(5 * 60000)).toBeUndefined();
  expect(vetoed(-5 * 60000)).toBe('fajr');
});

test('a running prayer begun before its window is reviewed when the closing stretch it cannot keep begins', () => {
  const p = person();
  p.frame.at = 42 * 60000;
  p.actor.now = p.frame.at;
  p.actor.conscience.norms = [held('salah')];
  p.actor.agenda.commitments = [
    commitment('fajr', { kind: 'worship', normId: 'salah', actions: ['pray'], from: 0, until: 60 * 60000 }),
  ];
  const pray = offer('pray', { durationMs: 70 * 60000 });
  const review = (startedAt: number) => {
    p.actor.activity = { ...activity(pray), startedAt, endsAt: startedAt + pray.durationMs };
    return willOwner.decide(p.actor.will, decisionContext(p, [pray])).nextBoundary;
  };
  expect(review(5 * 60000)).toBeNull();
  expect(review(-5 * 60000)).toBe(45 * 60000);
});
