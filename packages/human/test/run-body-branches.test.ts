/** SCOPE: body branches decided at the cell anchor. The fed gate and the health floor are discrete branches of
 * the body's right-hand side; a cell ends where one changes, so a person can drain through being fed and can
 * starve to death at any step size instead of wedging the run. */
import { expect, test } from 'vitest';
import { authoredPerson, DAY, exampleSpec, need, START } from '../examples/minimal.ts';
import { createPerson, createRun, exportRun, replay, restoreRun, step } from '../src/index.ts';
import { accepted, HOUR, numericalPerson, numericalSpec, PERSON } from './run-numerical-fixture.ts';

test('a person below full health drains through the fed threshold without stalling', () => {
  const run = accepted(createRun(numericalSpec(1)));
  const person = numericalPerson(1);
  person.state.body.health = 0.9;
  accepted(createPerson(run, person));
  for (let h = 1; h <= 24; h++) accepted(step(run, { until: h * HOUR, inputs: [] }));
  expect(exportRun(run).current.people[PERSON]?.body.satiety).toBeLessThan(0.3);
}, 60_000);

test('a change due at admission is applied once, including when two people share the clock', () => {
  const advance = (health: number, downed: boolean, split = false) => {
    const run = need(createRun(exampleSpec()));
    const person = authoredPerson('ada', 'Ada');
    person.state.body.health = health;
    if (downed) person.state.body.downed = { since: START, reason: 'health' };
    need(createPerson(run, person));
    need(createPerson(run, authoredPerson('ben', 'Ben')));
    const times = split ? [START + 1, START + 57600] : [START + 57600];
    const changes = times.flatMap((until) =>
      need(step(run, { until, inputs: [] })).events.flatMap(({ at, data }) =>
        data.kind === 'body-change' ? [[at, data.change.kind]] : [],
      ),
    );
    const save = exportRun(run);
    expect(need(replay(save)).fullHash).toBe(save.hashes.full);
    expect(exportRun(need(restoreRun(structuredClone(save))))).toStrictEqual(save);
    const { people, continuations, ownerClocks } = save.current;
    return { changes, people, continuations, ownerClocks };
  };
  const first = advance(0.299, false);
  expect(first.changes).toEqual([[START, 'downed']]);
  expect(first).toStrictEqual(advance(0.299, false, true));
  const prior = advance(0.299, true);
  expect(prior.changes).toEqual([]);
  expect(first.people.ben).toStrictEqual(prior.people.ben);
  expect(advance(0.35, true).changes).toEqual([[START, 'stood']]);
  expect(advance(0.3, false).changes).toEqual([]);
});

test('an acute illness whose trend falls to its floor keeps the run advancing', () => {
  const run = accepted(createRun(numericalSpec(1)));
  const person = numericalPerson(1);
  person.state.body.health = 0.9;
  person.state.body.illnesses = [
    { id: 'flu', kind: 'flu', severity: 0.35, trendPerDay: -0.29, contagious: false, since: 0 },
  ];
  accepted(createPerson(run, person));
  for (let h = 1; h <= 24; h++) accepted(step(run, { until: h * HOUR, inputs: [] }));
  expect(exportRun(run).current.people[PERSON]?.body.illnesses[0]?.trendPerDay).toBeGreaterThanOrEqual(-0.3);
}, 60_000);

test('an observed illness preserves an omitted or supplied list through an ordinary save', () => {
  const run = need(createRun(exampleSpec()));
  need(createPerson(run, authoredPerson('ada', 'Ada')));
  const agents = ['dust'];
  need(
    step(run, {
      until: START + 1,
      inputs: ['cold', 'cough'].map((kind, i) => ({
        id: kind,
        at: START,
        kind: 'body.received' as const,
        source: { type: 'host' as const, id: 'world' },
        payload: {
          person: 'ada',
          evidenceId: kind,
          receipt: {
            type: 'illness' as const,
            illness: {
              kind,
              severity: 0.2,
              trendPerDay: -0.1,
              contagious: false,
              ...(i ? { aggravatedBy: agents } : {}),
            },
          },
        },
      })),
    }),
  );
  agents.push('later');
  const archive = exportRun(run);
  const illnesses = archive.current.people.ada?.body.illnesses;
  expect(illnesses?.find((i) => i.kind === 'cold')).not.toHaveProperty('aggravatedBy');
  expect(illnesses?.find((i) => i.kind === 'cough')?.aggravatedBy).toStrictEqual(['dust']);
  expect(exportRun(need(restoreRun(JSON.parse(JSON.stringify(archive)))))).toStrictEqual(archive);
});

test('an injured person keeps the run advancing', () => {
  const run = accepted(createRun(numericalSpec(1)));
  const person = numericalPerson(1);
  person.state.body.injuries = [
    { id: 'cut', part: 'arm', severity: 0.2, healRatePerDay: 0.5, since: 0, bleeding: 0.05 },
  ];
  accepted(createPerson(run, person));
  for (let h = 1; h <= 24; h++) accepted(step(run, { until: h * HOUR, inputs: [] }));
  expect(exportRun(run).current.at).toBe(24 * HOUR);
}, 60_000);

test('a person with no food starves to death at the same time under any step size', () => {
  const deathAt = (chunk: number) => {
    const spec = exampleSpec();
    spec.definitions.calendar.days = Array.from({ length: 6 }, (_, i) => ({
      dayIndex: i,
      start: i * DAY,
      windows: [],
    }));
    const run = need(createRun(spec));
    need(createPerson(run, authoredPerson('ada', 'Ada')));
    for (let at = START + chunk; at <= START + 5 * DAY; at += chunk)
      for (const e of need(step(run, { until: at, inputs: [] })).events)
        if (e.data.kind === 'body-change' && e.data.change.kind === 'died') return e.at;
    return null;
  };
  const hourly = deathAt(HOUR);
  expect(hourly).not.toBeNull();
  expect(deathAt(5 * DAY)).toBe(hourly);
}, 60_000);
