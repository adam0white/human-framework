/** Aptitude is ordinary person state for practice and received demonstrations. */
import { expect, test } from 'vitest';
import { createPerson, createRun, exportRun, inspect, restoreRun, step } from '../src/index.ts';
import type { Input } from '../src/run-schema.ts';
import { actor, authoredPerson, exampleOffers, exampleSpec, MINUTE, need, START, setup } from './support.ts';

test('two always-present aptitudes change witnessed learning without inventing practice time', () => {
  const quick = authoredPerson('ada', 'Ada'),
    slow = authoredPerson('bora', 'Bora');
  quick.state.family.aptitudes = { smith: 2 };
  slow.state.family.aptitudes = { smith: 0.5 };
  const spec = exampleSpec();
  spec.definitions.skills = [{ id: 'smith', label: 'smith', domain: 'motor' }];
  spec.definitions.sources = [...spec.definitions.sources, { type: 'person', id: 'teacher' }];
  const run = setup([quick, slow], spec);
  const demonstration = (person: string): Input<'skill.witnessed'> => ({
    id: `host:watched:${person}`,
    at: START,
    source: { type: 'host', id: 'world' },
    kind: 'skill.witnessed',
    payload: {
      person,
      teacher: 'teacher',
      skill: 'smith',
      durationMs: 120 * MINUTE,
      modelLevel: 0.9,
      domain: 'motor',
      evidenceId: `demonstration:${person}`,
    },
  });
  const inputs = [demonstration('ada'), demonstration('bora')];
  const before = structuredClone(inputs);
  need(step(run, { until: START, inputs }));
  const a = actor(run).skills.smith,
    b = actor(run, 'bora').skills.smith;
  if (!a || !b) throw new Error('Missing actual witnessed learning');
  expect(a.level).toBeGreaterThan(b.level);
  expect(b.level).toBeGreaterThan(0);
  expect(a.practicedMs).toBe(0);
  expect(b.practicedMs).toBe(0);
  expect(inputs).toStrictEqual(before);
  const hash = exportRun(run).hashes.full;
  expect(step(run, { until: START, inputs }).ok).toBe(false);
  expect(exportRun(run).hashes.full).toBe(hash);
});

test('nonfinite authored aptitude rejects atomically instead of becoming neutral during repair', () => {
  const spec = exampleSpec();
  spec.definitions.skills = [{ id: 'smith', label: 'smith', domain: 'motor' }];
  spec.definitions.sources = [...spec.definitions.sources, { type: 'person', id: 'ada' }];
  const run = need(createRun(spec)),
    person = authoredPerson('ada', 'Ada');
  person.state.family.aptitudes = { smith: Number.POSITIVE_INFINITY };
  const before = exportRun(run),
    authored = structuredClone(person);
  expect(createPerson(run, person).ok).toBe(false);
  expect(person).toStrictEqual(authored);
  expect(exportRun(run)).toStrictEqual(before);
  person.state.family.aptitudes = { smith: 1 };
  need(createPerson(run, person));
  expect(actor(run).family.aptitudes).toStrictEqual({ smith: 1 });
});

test('a demonstration must teach a forecastable skill in its declared domain', () => {
  const spec = exampleSpec();
  spec.definitions.skills = [{ id: 'craft', label: 'craft', domain: 'motor' }];
  const person = 'learner';
  const run = setup([authoredPerson(person, 'Learner')], spec);
  const demo: Input<'skill.witnessed'> = {
    id: 'lesson',
    at: START,
    source: { type: 'host', id: 'world' },
    kind: 'skill.witnessed',
    payload: {
      person,
      teacher: 'teacher',
      skill: 'missing',
      durationMs: 60 * MINUTE,
      modelLevel: 1,
      domain: 'motor',
      evidenceId: 'lesson-seen',
    },
  };
  const forecast = () =>
    inspect(run, {
      perspective: { kind: 'host' },
      people: [person],
      select: [],
      skill: { person, skill: demo.payload.skill, difficulty: 0.3 },
    });
  const learn = () => step(run, { until: START, inputs: [demo] });
  const before = exportRun(run);
  const result = learn();
  expect(forecast()).toMatchObject({ ok: false, error: { code: 'unknown-id' } });
  expect([result.ok, actor(run, person).skills.missing]).toEqual([false, undefined]);
  demo.payload.skill = 'craft';
  demo.payload.domain = 'language';
  expect(learn().ok).toBe(false);
  const seen: Input<'observation.received'> = {
    id: 'seen',
    at: START,
    source: demo.source,
    kind: 'observation.received',
    payload: {
      person,
      evidenceId: 'saw-lesson',
      percepts: [
        {
          id: 'lesson',
          occurredAt: START,
          channel: 'saw',
          kind: 'fact',
          actorId: demo.payload.teacher,
          salience: 1,
          summary: 'A demonstration.',
          claims: [],
          norms: [],
          advice: [],
          consequences: [],
          withdrawConsequences: [],
          witnesses: [],
          reports: [],
          provenance: ['world'],
          demonstrates: { skill: 'craft', level: 1, durationMs: MINUTE, domain: 'language' },
        },
      ],
    },
  };
  expect(step(run, { until: START, inputs: [seen] })).toMatchObject({
    ok: false,
    error: { path: '$.inputs[0].payload.percepts[0].demonstrates.domain' },
  });
  expect(exportRun(run)).toEqual(before);
  for (const teacher of [person, 'self', 'visitor']) {
    const copy = need(restoreRun(before));
    const direct = structuredClone(seen);
    const percept = direct.payload.percepts[0];
    if (!percept?.demonstrates) throw new Error('missing demonstration');
    percept.actorId = teacher;
    percept.demonstrates.domain = 'motor';
    const result = need(step(copy, { until: START, inputs: [direct] }));
    expect(result.events.some((e) => e.data.kind === 'observation-attended')).toBe(true);
    if (teacher === 'visitor') expect(result.learning).toMatchObject([{ kind: 'witness', teacher }]);
    else {
      expect(result.learning).toBeUndefined();
      expect(actor(copy, person).skills.craft).toBeUndefined();
    }
  }
  demo.payload.domain = 'motor';
  need(learn());
  expect(need(forecast()).skill?.competence).toBeGreaterThan(0);
});

test('practice offers reject undeclared skills before the book is installed', () => {
  const run = setup();
  const person = actor(run).id;
  const offers = exampleOffers(person, ['work']);
  const offer = offers[0];
  if (!offer) throw new Error('Missing work offer');
  offer.demands.skill = { id: 'missing', difficulty: 0.3, domain: 'motor' };
  const result = step(run, {
    until: START,
    inputs: [
      {
        id: 'practice',
        at: START,
        source: { type: 'host', id: 'world' },
        kind: 'offers.received',
        payload: { person, revision: 1, offers },
      },
    ],
  });
  expect(result).toMatchObject({ ok: false, error: { code: 'unknown-id' } });
});
