import { expect, test } from 'vitest';
import { normTerms, normVeto } from '../src/conscience/conscience.ts';
import { activity, commitment, held, offer, person } from './w2-fixture.ts';

test('held prohibition distinguishes survival food from prohibited harm; unknown understanding invents no veto', () => {
  const p = person(),
    food = offer('take-food', {
      norms: [{ normId: 'theft', relation: 'violates' }],
      expected: { needs: { food: 0.5 }, followedBy: [], provenance: [] },
    });
  expect(normVeto(p.actor, food, 0)).toBeUndefined();
  p.actor.conscience.norms = [held('theft', 'forbidden', 0.9)];
  expect(normVeto(p.actor, food, 0)?.reason).toBe('norm:theft');
  expect(normVeto(p.actor, food, 0.99)).toBeUndefined();
  const harm = offer('harm', {
    norms: [{ normId: 'harm-others', relation: 'violates' }],
    expected: { needs: { food: 0.5 }, followedBy: [], provenance: [] },
  });
  p.actor.conscience.norms = [held('harm-others', 'forbidden', 0.9)];
  expect(normVeto(p.actor, harm, 0.99)?.reason).toBe('norm:harm-others');
});

test('an answered obligation retains a recommended pull while an open duty keeps its obligatory pull', () => {
  const p = person();
  p.actor.conscience.norms = [held('fixture-duty')];
  const act = offer('work', { norms: [{ normId: 'fixture-duty', relation: 'fulfills' }] });
  p.actor.agenda.commitments = [commitment('duty', { normId: 'fixture-duty' })];
  const pending = normTerms(p.actor, act, { desperation: 0 })[0]?.value ?? 0;
  for (const c of p.actor.agenda.commitments) c.status = 'kept';
  const answered = normTerms(p.actor, act, { desperation: 0 })[0]?.value ?? 0;
  expect(answered).toBeGreaterThan(0);
  expect(answered).toBeLessThan(pending);
});

test('a daily prayer pulls at its obligatory weight only when it would begin inside its window', () => {
  const MIN = 60000;
  const p = person();
  p.actor.conscience.norms = [held('salah'), held('fixture-duty')];
  const pull = (normId: string, at: number, startedAt?: number) => {
    const act = offer('pray', { durationMs: 90 * MIN, norms: [{ normId, relation: 'fulfills' }] });
    p.actor.now = at * MIN;
    p.actor.activity = startedAt === undefined ? null : { ...activity(act), startedAt: startedAt * MIN };
    p.actor.agenda.commitments = [
      commitment('duty', { kind: 'worship', normId, actions: ['pray'], from: 120 * MIN, until: 180 * MIN }),
    ];
    return normTerms(p.actor, act, { desperation: 0 })[0]?.value ?? 0;
  };
  const ahead = pull('salah', 30),
    due = pull('salah', 120);
  expect(due).toBeGreaterThan(ahead);
  expect(pull('salah', 90)).toBe(ahead);
  expect(pull('salah', 119)).toBe(ahead);
  // Going on with a prayer begun too early cannot keep the window; one begun inside it can.
  expect(pull('salah', 130, 110)).toBe(ahead);
  expect(pull('salah', 130, 125)).toBe(due);
  // Any other norm keeps the hour's lead.
  expect(pull('fixture-duty', 90)).toBeGreaterThan(pull('fixture-duty', 30));
});
