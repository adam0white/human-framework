/** One listener. A second report is a memory of a report, not a second favour.
 * A safe outcome must have been attended before a later warning can change. */
import { expect, test } from 'vitest';
import { exportRun, type Input, type PerceptData, replay, step } from '../src/index.ts';
import { socialOwner } from '../src/social/social.ts';
import { actor, authoredPerson, DAY, need, START, setup } from './support.ts';
import { held, percept, person, socialContext } from './w2-fixture.ts';

function report(row: PerceptData, at: number): Input<'observation.received'> {
  return {
    id: `report-${row.id}`,
    at,
    kind: 'observation.received',
    source: { type: 'host', id: 'world' },
    payload: { person: 'ada', evidenceId: row.id, percepts: [row] },
  };
}
test('an act earns credit once across independent reports. Contradictory identity fails without changing state', () => {
  const run = setup([authoredPerson('ada', 'Ada'), authoredPerson('bea', 'Bea')]);
  const send = (id: string, deedId: string, dt: number, actorId = 'bea') => {
    const obs = percept(id, {
      deedId,
      actorId,
      targetId: 'ada',
      kind: 'help',
      channel: dt ? 'told' : 'saw',
      valence: 0.8,
      occurredAt: START,
    });
    return step(run, { until: START + dt, inputs: [report(obs, START + dt)] });
  };
  need(send('first', 'trip', 0));
  const balance = () => actor(run).social.relationships.find((x) => x.otherId === 'bea')?.ledger;
  const paid = balance();
  expect(paid).toBeLessThan(0);
  need(send('second', 'trip', 1));
  expect(balance()).toBe(paid);
  expect(actor(run).social.deeds).toHaveLength(1);
  const before = exportRun(run);
  expect(send('other', 'trip', 2, 'ada').ok).toBe(false);
  expect(exportRun(run)).toEqual(before);
  need(send('third', 'new-trip', 2));
  expect(balance()).toBeLessThan(paid ?? 0);
  const saved = exportRun(run);
  expect(need(replay(saved)).fullHash).toBe(saved.hashes.full);
});
test('rewarding a familiar deed changes respect less without changing the norm or the judgement', () => {
  const p = person();
  p.actor.conscience.norms = [held('fixture-rule', 'obligatory')];
  const observe = (n: number) => {
    const data = percept(`seen${n}`, {
      actorId: 'other',
      deedId: `visit${n}`,
      norms: [{ normId: 'fixture-rule', relation: 'fulfills' }],
    });
    const result = socialOwner.receive(
      p.actor.social,
      { kind: 'attended', percept: data },
      { ...socialContext(p), at: n },
    );
    p.actor.social = result.state;
    return result.effects.appraisals[0]?.appraisal.praiseworthiness;
  };
  const score = observe(0);
  expect(score).toBeGreaterThan(0);
  const initial = p.actor.social.relationships[0]?.respect ?? 0;
  expect(observe(1)).toBe(score);
  const next = p.actor.social.relationships[0]?.respect ?? 0;
  // Control with exactly the same pre-existing respect but no deed history.
  const tie = p.actor.social.relationships[0];
  if (!tie) throw Error('Missing relationship');
  tie.respect = initial;
  delete p.actor.social.deeds;
  expect(observe(2)).toBe(score);
  expect(p.actor.social.relationships[0]?.respect).toBeGreaterThan(next);
  for (let i = 3; i < 75; i++) observe(i);
  expect(p.actor.social.deeds).toHaveLength(64);
  expect(socialOwner.validate(p.actor.social)).toEqual([]);
});
test('only safe resolutions of the same danger moderate alarm. A new injury restores it', () => {
  const p = person();
  const attend = (row: PerceptData) => {
    const result = socialOwner.receive(
      p.actor.social,
      { kind: 'attended', percept: row },
      { ...socialContext(p), at: row.occurredAt },
    );
    p.actor.social = result.state;
    return result.effects.appraisals[0]?.appraisal.desirability;
  };
  const sight = (n: number, cue = 'dog') =>
    attend(
      percept(`bark${n}`, {
        deedId: `warning${n}`,
        occurredAt: n,
        threat: { cue, severity: 0.8, chance: 1, sourceId: 'field' },
      }),
    );
  const resolved = (n: number, safe: boolean) =>
    attend(percept(`still${n}`, { occurredAt: n + 1, threatOutcome: { deedId: `warning${n}`, safe } }));
  const first = sight(1);
  expect(first).toBeLessThan(0);
  expect(sight(2)).toBe(first);
  resolved(2, true);
  expect(sight(4)).toBeGreaterThan(first ?? 0);
  expect(sight(5, 'snake')).toBe(first);
  resolved(4, false);
  expect(sight(7)).toBe(first);
  resolved(7, true);
  expect(sight(16 * DAY)).toBe(first);
});
test('fear and mood can cross an actual sightline. No private state, no repeated charge for an unchanged expression', () => {
  const run = setup([authoredPerson('ada', 'Ada'), authoredPerson('bea', 'Bea')]);
  const see = (n: number, clarity: number) => {
    const at = START + n;
    need(
      step(run, {
        until: at,
        inputs: [
          {
            id: `see${n}`,
            at,
            kind: 'person.glimpsed',
            source: { type: 'host', id: 'world' },
            payload: {
              person: 'ada',
              evidenceId: `look${n}`,
              target: 'bea',
              clarity,
              signs: { fatigue: 0, pain: 0, fear: 0.9, mood: -0.7 },
            },
          },
        ],
      }),
    );
    return actor(run).affect.emotions.filter((e) => e.cause.includes('expression:'));
  };
  expect(see(0, 0)).toHaveLength(0);
  const first = see(1, 1);
  expect(first.map((e) => e.id).sort()).toEqual(['distress', 'fear']);
  expect(first.find((e) => e.id === 'fear')?.targetId).toBeUndefined();
  expect(see(2, 1).find((e) => e.id === 'fear')?.intensity).toBeLessThanOrEqual(
    first.find((e) => e.id === 'fear')?.intensity ?? 0,
  );
  expect(actor(run, 'bea').affect.emotions).toEqual([]);
  const record = exportRun(run);
  expect(need(replay(record)).fullHash).toBe(record.hashes.full);
});
