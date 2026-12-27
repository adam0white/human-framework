/** Keep the kiln, wheel and shift across chapters without inventing
 * a neighbour or discarding the work. */
import { expect, test } from 'vitest';
import {
  createPerson,
  createRun,
  exportRun,
  exportRunCopy,
  type Input,
  inspect,
  type PortablePerson,
  rememberExperience,
  replay,
  step,
  verifyRunCopy,
} from '../src/index.ts';
import {
  actionRequest,
  actor,
  authoredPerson,
  exampleOffers,
  exampleSpec,
  MINUTE,
  need,
  openingInputs,
  resolutionInput,
  START,
  setup,
} from './support.ts';

type Case = 'method' | 'duty' | 'target' | 'all';
const kiln = 'kiln';
const shift = 'night-shift';
const wheel = 'wheel@west';
const offset = 9000;
const destination = (source: string) => ({ kind: 'entity' as const, source, target: `new-${source}` });

function atWork(which: Case) {
  const person = authoredPerson('ada', 'Ada');
  const offers = exampleOffers('ada', ['work']);
  const job = offers[0];
  if (!job) throw Error('missing offer');
  const end = START + job.durationMs;
  const target = which === 'target' || which === 'all' ? { target: wheel } : {};
  Object.assign(job, target);
  const seen: Input[] = [];
  if (which === 'method' || which === 'all') {
    job.methodContext = kiln;
    job.demands.focus = 0.2;
    seen.push({
      id: 'look',
      kind: 'method.cues',
      at: START,
      source: { type: 'host', id: 'world' },
      payload: {
        person: 'ada',
        contextId: kiln,
        evidenceId: 'seen',
        cues: [{ cue: 'heat', value: 'warm' }],
      },
    });
  }
  if (which === 'duty' || which === 'all')
    person.state.agenda.commitments = [
      {
        id: 'shift-1',
        kind: 'duty',
        completion: 'end',
        actions: ['work'],
        sharedDutyId: shift,
        ...(which === 'all' ? { targetId: wheel } : {}),
        from: START,
        until: end + MINUTE,
        importance: 0.8,
      },
    ];
  const run = setup([person]);
  const inputs = [...seen, ...openingInputs([{ id: 'ada', offers }])];
  const begin = actionRequest(need(step(run, { until: START, inputs })), 'start');
  const welcome = resolutionInput(begin, 0, { disposition: 'accepted', observations: [] });
  need(step(run, { until: START, inputs: [welcome] }));
  const finish = actionRequest(need(step(run, { until: end, inputs: [] })), 'finish');
  const actual = resolutionInput(finish, 0, {
    disposition: 'completed',
    observations: [],
    outcome: {
      activityId: finish.activityId,
      actionId: job.actionId,
      offerId: job.id,
      ...target,
      start: START,
      end,
      status: 'completed',
      evidenceId: 'fired',
      actual: { exposures: [], observedProgress: [] },
      fulfills: [],
      advances: [],
    },
  });
  need(step(run, { until: end, inputs: [actual] }));
  const archive = exportRun(run);
  expect(need(replay(archive)).fullHash).toBe(archive.hashes.full);
  const reading = need(
    inspect(run, {
      perspective: { kind: 'host' },
      people: ['ada'],
      select: ['persona'],
      portable: { person: 'ada', castId: 'cast.ada', castRevision: '1' },
    }),
  ).people[0];
  const part = reading?.kind === 'host' ? reading.parts[0] : undefined;
  if (part?.select !== 'persona') throw Error('missing persona');
  const passport = structuredClone(part.value) as PortablePerson;
  if (!passport.retained?.experience) throw Error('missing retained experience');
  const opening = authoredPerson('guest', 'Guest');
  const spec = exampleSpec(42);
  spec.start = end + offset;
  const references = [kiln, shift, wheel].map(destination);
  opening.portable = { person: passport, mapping: { offsetMs: offset, references } };
  return { opening, spec, retained: passport.retained, end, mapping: opening.portable.mapping };
}

test.each(['method', 'duty', 'target'] as const)(
  'explicit mapping preserves a work %s without creating an actor',
  (which) => {
    const { opening, spec, end, mapping } = atWork(which);
    const id = { method: kiln, duty: shift, target: wheel }[which];
    const run = need(createRun(spec));
    const before = exportRun(run).hashes.full;
    mapping.references = [];
    expect(createPerson(run, opening)).toMatchObject({ ok: false, error: { path: '$.portable' } });
    expect(exportRun(run).hashes.full).toBe(before);
    mapping.references = [destination(id)];
    need(createPerson(run, opening));
    const who = actor(run, 'guest');
    if (which === 'method')
      expect(who.experience.attempts).toEqual([
        {
          action: 'work',
          context: 'new-kiln',
          cues: [{ cue: 'heat', value: 'warm' }],
          evidence: 'fired',
          success: true,
          start: START + offset,
          observedAt: START + offset,
          end: end + offset,
        },
      ]);
    if (which === 'duty')
      expect(who.agenda.commitments[0]).toMatchObject({
        sharedDutyId: 'new-night-shift',
        status: 'kept',
        until: end + offset + MINUTE,
      });
    if (which === 'target') {
      expect(who.memory.episodes[0]).toMatchObject({
        kind: 'outcome',
        actorId: 'guest',
        targetId: 'new-wheel@west',
      });
      expect(who.memory.expectations).toContainEqual(
        expect.objectContaining({ key: 'work@new-wheel@west', actionLength: 4 }),
      );
    }
    const archive = exportRun(run);
    expect(Object.keys(archive.current.people)).toEqual(['guest']);
    expect(archive.current.lifecycle.entities.some((e) => e.id === destination(id).target)).toBe(false);
    expect(need(verifyRunCopy(exportRunCopy(run))).fullHash).toBe(archive.hashes.full);
  },
);

test('the same work target survives a recollection, a targeted duty and an explicit action rename', () => {
  const { opening, spec, retained, mapping } = atWork('all');
  const original = retained.memory.episodes.find((e) => e.targetId === wheel);
  if (!retained.experience || !original) throw Error('missing work outcome');
  retained.experience = rememberExperience(
    retained.experience,
    retained.at,
    'review',
    {
      kind: 'recollection',
      episode: original.id,
      cue: 'record',
    },
    retained.memory,
  );
  mapping.references = [...mapping.references, { kind: 'action', source: 'work', target: 'repair@bay' }];
  spec.definitions.actions = spec.definitions.actions.map((action) =>
    action.id === 'work' ? { ...action, id: 'repair@bay' } : action,
  );
  const run = need(createRun(spec));
  need(createPerson(run, opening));
  const who = actor(run, 'guest');
  expect(who.memory.expectations).toContainEqual(
    expect.objectContaining({ key: 'repair@bay@new-wheel@west', actionLength: 10 }),
  );
  expect(who.experience.recollections[0]).toMatchObject({
    action: 'repair@bay',
    target: 'new-wheel@west',
    cue: 'record',
  });
  expect(who.experience.attempts[0]).toMatchObject({ context: 'new-kiln', action: 'repair@bay' });
  expect(who.agenda.commitments[0]).toMatchObject({
    actions: ['repair@bay'],
    targetId: 'new-wheel@west',
    status: 'kept',
  });
  expect(original.targetId).toBe(wheel);
  expect(need(replay(exportRun(run))).fullHash).toBe(exportRun(run).hashes.full);
});

test('a shift reference cannot stand in for the colleague who covered it', () => {
  const { opening, spec, retained, mapping } = atWork('duty');
  const duty = retained.agenda.commitments[0];
  if (!duty) throw Error('missing duty');
  duty.status = 'released';
  duty.coveredBy = shift;
  spec.definitions.sources = [...spec.definitions.sources, { type: 'person', id: 'peer' }];
  const run = need(createRun(spec));
  const before = exportRun(run).hashes.full;
  expect(createPerson(run, opening)).toMatchObject({ ok: false, error: { path: '$.portable' } });
  expect(exportRun(run).hashes.full).toBe(before);
  duty.coveredBy = 'co-worker';
  mapping.references = [...mapping.references, { kind: 'entity', source: 'co-worker', target: 'peer' }];
  need(createPerson(run, opening));
  expect(actor(run, 'guest').agenda.commitments[0]).toMatchObject({
    sharedDutyId: 'new-night-shift',
    coveredBy: 'peer',
    status: 'released',
  });
  expect(need(replay(exportRun(run))).fullHash).toBe(exportRun(run).hashes.full);
});

test('a person cue still needs a registered counterpart even when the target names a tool', () => {
  const { opening, spec, retained } = atWork('target');
  const event = retained.memory.episodes[0];
  if (!retained.experience || !event) throw Error('missing work outcome');
  const prior = retained.experience;
  const recall = (cue: 'person' | 'action') =>
    rememberExperience(
      prior,
      retained.at,
      'review',
      { kind: 'recollection', episode: event.id, cue },
      retained.memory,
    );
  const run = need(createRun(spec));
  retained.experience = recall('person');
  expect(createPerson(run, opening)).toMatchObject({ ok: false, error: { path: '$.portable' } });
  retained.experience = recall('action');
  need(createPerson(run, opening));
  expect(actor(run, 'guest').experience.recollections[0]).toMatchObject({
    target: 'new-wheel@west',
    cue: 'action',
  });
});
