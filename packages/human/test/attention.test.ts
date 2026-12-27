/** Missing a detail must leave no private consequence, no matter how urgent it is. */
import { expect, test } from 'vitest';
import { exportRun, type Input, replay, step } from '../src/index.ts';
import { actor, authoredPerson, exampleSpec, need, START, setup } from './support.ts';
import { percept } from './w2-fixture.ts';

function read(ability: number, injured: boolean) {
  const spec = exampleSpec();
  spec.definitions.skills = [
    { id: 'port', label: 'Port dialect', domain: 'language' },
    { id: 'rowing', label: 'Rowing', domain: 'motor' },
  ];
  const ada = authoredPerson('ada', 'Ada');
  ada.state.skills = [{ id: 'port', level: ability, practicedMs: 3600000, lastPracticed: START }];
  if (injured)
    ada.state.body.injuries = [{ id: 'injury', part: 'eyes', severity: 1, healRatePerDay: 0, since: START }];
  return setup([ada], spec);
}
const notice = percept('board', {
  occurredAt: START,
  salience: 1,
  kind: 'threat',
  summary: 'The east pier is closed.',
  claims: [{ prop: 'closed', value: true, confidence: 1 }],
  signal: { clarity: 1, minimum: 0.6, language: 'port' },
});
function input(percepts: (typeof notice)[]): Input<'observation.received'> {
  return {
    id: 'gate',
    at: START,
    kind: 'observation.received',
    source: { type: 'host', id: 'world' },
    payload: { person: 'ada', evidenceId: 'quay', percepts },
  };
}
function attended(r: ReturnType<typeof read>, percepts: (typeof notice)[]) {
  const batch = need(step(r, { until: START, inputs: [input(percepts)] }));
  const save = exportRun(r);
  expect(need(replay(save)).fullHash).toEqual(save.hashes.full);
  return batch.events.flatMap((e) => (e.data.kind === 'observation-attended' ? [e.data.perceptId] : []));
}

test('an unreadable notice stays unknown, an interpreter can supply an independent report', () => {
  const partial = read(0.5, false),
    obscured = read(1, true),
    fluent = read(0.6, false);
  expect(attended(fluent, [notice])).toEqual(['board']);
  expect(attended(partial, [notice])).toEqual([]);
  expect(actor(partial).memory.episodes.some((e) => e.summary === notice.summary)).toBe(false);
  expect(actor(partial).memory.beliefs.some((b) => b.prop === 'closed')).toBe(false);
  expect(actor(fluent).memory.beliefs.find((b) => b.prop === 'closed')?.logOdds).toBeGreaterThan(0);
  const loud = {
    ...notice,
    id: 'call',
    channel: 'heard' as const,
    actorId: 'bora',
    signal: { clarity: 0.9, minimum: 0.6 },
  };
  expect(attended(obscured, [notice, loud])).toEqual(['call']);
  const invalid = read(1, false),
    before = exportRun(invalid);
  for (const bad of [
    { ...notice, signal: { clarity: 1, minimum: 0.5, language: 'rowing' } },
    { ...notice, channel: 'felt' as const },
    { ...notice, signal: { minimum: 0, clarity: 2 } },
  ]) {
    expect(step(invalid, { until: START, inputs: [input([notice, bad])] }).ok).toBe(false);
    expect(exportRun(invalid)).toEqual(before);
  }
  expect(attended(invalid, [notice])).toEqual(['board']);
});

test('shortfall competes only for discretionary places and missing messages take none', () => {
  const spare = read(1, false);
  const ada = authoredPerson('ada', 'Ada');
  ada.state.context.scarcity = { kind: 'known', value: 1, evidenceIds: ['rent'] };
  const tight = setup([ada]);
  const seen = Array.from({ length: 8 }, (_, i) =>
    percept(`mark-${i}`, { occurredAt: START, salience: 0.6 - i * 0.05 }),
  );
  const urgent = percept('alarm', { occurredAt: START, salience: 1 });
  const silent = percept('silence', {
    channel: 'heard',
    occurredAt: START,
    salience: 1,
    signal: { minimum: 0, clarity: 0 },
  });
  const ordinary = attended(spare, [silent, urgent, ...seen]);
  const constrained = attended(tight, [urgent, ...seen]);
  expect(ordinary).not.toContain('silence');
  expect(constrained.length).toBeLessThan(ordinary.length);
  expect(constrained).toContain('alarm');
  expect(constrained).toEqual(ordinary.slice(0, constrained.length));
});
