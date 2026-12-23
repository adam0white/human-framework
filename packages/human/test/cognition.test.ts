import { expect, test } from 'vitest';
import { cognitionOwner } from '../src/cognition/cognition.ts';
import { willOwner } from '../src/will/will.ts';
import { activity, commitment, decisionContext, held, offer, person } from './w2-fixture.ts';

test('risk and effort remain distinct costs and option ordering cannot alter terms', () => {
  const p = person();
  const risky = offer('forage', {
      demands: { effort: 0.5, focus: 0, mode: 'awake', requires: {} },
      expected: {
        needs: {},
        followedBy: [],
        provenance: [],
        risk: { chance: 0.5, severity: 0.5, kind: 'animal' },
      },
    }),
    rest = offer('rest');
  const a = cognitionOwner.terms(decisionContext(p, [risky, rest]));
  const b = cognitionOwner.terms(decisionContext(p, [rest, risky]));
  expect(a).toEqual(b);
  for (const source of ['risk', 'effort'])
    expect(a.terms.find((t) => t.offerId === 'forage' && t.term.source === source)?.term.value).toBeLessThan(
      0,
    );
});
test('a daily precommitment acts inside its window and release removes that bias', () => {
  const p = person();
  p.frame = { ...p.frame, at: 3600000 };
  p.actor.now = p.frame.at;
  p.actor.will.precommitments = [
    { id: 'avoid', action: 'forage', bias: -0.8, fromMsOfDay: 0, toMsOfDay: 7200000 },
  ];
  const offers = [offer('forage')];
  const term = () =>
    cognitionOwner.terms(decisionContext(p, offers)).terms.find((t) => t.term.source === 'precommit:avoid')
      ?.term.value;
  expect(term()).toBeCloseTo(-0.8);
  p.frame = { ...p.frame, at: 10800000 };
  expect(term()).toBeUndefined();
  p.actor.will = willOwner.receive(
    p.actor.will,
    { type: 'release-precommitment', precommitmentId: 'avoid' },
    { ...p.frame, actor: p.actor, offers },
  ).state;
  expect(p.actor.will.precommitments).toEqual([]);
});

test('an open window does not strengthen the norm pull of a prayer begun before it', () => {
  const p = person();
  p.frame.at = 10 * 60000;
  p.actor.now = p.frame.at;
  p.actor.conscience.norms = [held('salah')];
  const pray = offer('pray', {
    durationMs: 70 * 60000,
    norms: [{ normId: 'salah', relation: 'fulfills' }],
  });
  const pull = (startedAt: number, from = 0) => {
    p.actor.activity = { ...activity(pray), startedAt, endsAt: startedAt + pray.durationMs };
    p.actor.agenda.commitments = [
      commitment('fajr', { kind: 'worship', normId: 'salah', actions: ['pray'], from, until: 60 * 60000 }),
    ];
    const { terms } = cognitionOwner.terms(decisionContext(p, [pray]));
    return terms.find((t) => t.term.source === 'norm:salah')?.term.value ?? 0;
  };
  const closed = pull(-5 * 60000, 20 * 60000);
  expect(closed).toBeGreaterThan(0);
  expect(pull(-5 * 60000)).toBe(closed);
  expect(pull(5 * 60000)).toBeGreaterThan(closed);
});
