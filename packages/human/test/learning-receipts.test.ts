/** Exercise the public run, including the difference between practice,
 * observation and forgetting. No mock faculty or retrospective subtraction. */
import { expect, test } from 'vitest';
import {
  exportRun,
  type Input,
  inspect,
  preview,
  type Run,
  replay,
  restoreRun,
  runWire,
  step,
} from '../src/index.ts';
import {
  actionRequest,
  actor,
  authoredPerson,
  DAY,
  exampleOffers,
  exampleSpec,
  MINUTE,
  need,
  openingInputs,
  resolutionInput,
  START,
  setup,
} from './support.ts';

const hour = 60 * MINUTE;
function workshop(lastPracticed = START) {
  const spec = exampleSpec();
  spec.definitions.skills = ['joinery', 'carving'].map((id) => ({ id, label: id, domain: 'motor' as const }));
  spec.definitions.skillTransfers = [{ from: 'joinery', to: 'carving', fraction: 0.4 }];
  const ada = authoredPerson('ada', 'Ada');
  ada.state.skills = spec.definitions.skills.map(({ id }) => ({
    id,
    level: 0.2,
    practicedMs: 0,
    lastPracticed,
  }));
  return setup([ada, authoredPerson('bora', 'Bora')], spec);
}
function reading(run: Run) {
  const person = need(inspect(run, { perspective: { kind: 'host' }, people: ['ada'], select: ['skills'] }))
    .people[0];
  if (person?.kind !== 'host') throw Error('missing host view');
  const found = person.parts.find((p) => p.select === 'skills');
  if (found?.select !== 'skills') throw Error('missing skill reading');
  return found.value.find((s) => s.id === 'joinery')?.competence;
}
function demo(id: string, level = 0.9): Input<'skill.witnessed'> {
  return {
    id,
    at: START,
    kind: 'skill.witnessed',
    source: { type: 'host', id: 'world' },
    payload: {
      person: 'ada',
      teacher: 'bora',
      skill: 'joinery',
      durationMs: hour,
      modelLevel: level,
      domain: 'motor',
      evidenceId: `${id}-seen`,
    },
  };
}
test.each(['ada', 'self'])('a learner cannot name %s as their own demonstrator', (teacher) => {
  const run = workshop(),
    before = exportRun(run),
    seen = demo('lesson');
  seen.payload.teacher = teacher;
  expect(step(run, { until: START, inputs: [seen] })).toMatchObject({
    ok: false,
    error: { code: 'invalid-admission' },
  });
  expect(exportRun(run)).toEqual(before);
  expect(need(step(run, { until: START, inputs: [demo('lesson')] })).learning).toMatchObject([
    { teacher: 'bora' },
  ]);
});

test('separate demonstrations in one step, no credit below the ceiling, no new practice history', () => {
  const run = workshop(),
    before = reading(run),
    original = exportRun(run);
  const input = { until: START, inputs: [demo('a'), demo('b', 0), demo('c')] };
  const result = need(step(run, input)),
    last = reading(run);
  const common = {
    person: 'ada',
    at: START,
    skill: 'joinery',
    kind: 'witness',
    teacher: 'bora',
    practicedMsDelta: 0,
  };
  expect(result.learning).toEqual([
    { ...common, evidenceId: 'a-seen', before, after: expect.any(Number) },
    { ...common, evidenceId: 'c-seen', before: result.learning?.[0]?.after, after: last },
  ]);
  expect(Object.isFrozen(result.learning?.[0])).toBe(true);
  expect(actor(run).skills.joinery?.practicedMs).toBe(0);
  expect(actor(run).skills.carving?.level).toBe(0.2);
  const wire = runWire(
    need(restoreRun(original)),
    JSON.stringify({ format: 'hf-run-wire', version: 1, operation: 'step', input }),
  );
  expect(JSON.parse(wire).result.value.learning).toEqual(result.learning);
  const saved = exportRun(run);
  expect(step(run, input)).toMatchObject({ ok: false });
  expect(exportRun(run)).toStrictEqual(saved);
  expect(need(replay(saved)).fullHash).toBe(saved.hashes.full);
  expect(need(step(need(restoreRun(saved)), { until: START + 1, inputs: [] })).learning).toBeUndefined();
});
test('a lesson counts only at settlement and shared skills gain no minutes', () => {
  const run = workshop(),
    until = START + 15 * MINUTE;
  const offers = exampleOffers('ada', ['work']).map((o) => ({
    ...o,
    demands: { ...o.demands, skill: { id: 'joinery', domain: 'motor' as const, difficulty: 0.3 } },
  }));
  const opening = need(step(run, { until, inputs: openingInputs([{ id: 'ada', offers }]) }));
  const start = actionRequest(opening, 'start');
  const first = exportRun(run);
  const answer = (disposition: 'accepted' | 'rejected') =>
    resolutionInput(start, 0, { disposition, observations: [] });
  expect(
    need(step(need(restoreRun(first)), { until: START, inputs: [answer('rejected')] })).learning,
  ).toBeUndefined();
  const pending = need(step(run, { until, inputs: [answer('accepted')] }));
  expect(pending.learning).toBeUndefined();
  const request = actionRequest(pending, 'finish');
  const before = reading(run);
  const settle = resolutionInput(request, 0, {
    disposition: 'completed',
    observations: [],
    outcome: {
      activityId: request.activityId,
      offerId: request.offerId,
      actionId: 'work',
      start: START,
      end: until,
      status: 'completed',
      evidenceId: 'planed',
      actual: {
        exposures: [],
        observedProgress: [],
        practice: { instruction: { teacherId: 'bora', level: 0.9 } },
      },
      fulfills: [],
      advances: [],
    },
  });
  const waiting = exportRun(run);
  for (const teacherId of ['ada', 'self']) {
    const bad = structuredClone(settle);
    const instructor = bad.payload.outcome?.actual.practice?.instruction;
    if (!instructor) throw Error('missing instructor');
    instructor.teacherId = teacherId;
    expect(step(run, { until, inputs: [bad] })).toMatchObject({
      ok: false,
      error: { code: 'invalid-admission' },
    });
    expect(exportRun(run)).toStrictEqual(waiting);
  }
  const done = need(step(run, { until, inputs: [settle] }));
  expect(done.learning).toEqual([
    {
      person: 'ada',
      at: until,
      skill: 'joinery',
      kind: 'practice',
      status: 'completed',
      guided: true,
      teacher: 'bora',
      evidenceId: 'planed',
      before,
      after: reading(run),
      practicedMsDelta: 15 * MINUTE,
    },
    {
      person: 'ada',
      at: until,
      skill: 'carving',
      kind: 'transfer',
      fromSkill: 'joinery',
      before,
      after: actor(run).skills.carving?.level,
      practicedMsDelta: 0,
    },
  ]);
});
test.each([1, 4 * MINUTE + 31])(
  'a failed or interrupted job counts only %i ms of actual practice',
  (elapsed) => {
    for (const status of ['failed', 'interrupted'] as const) {
      const run = workshop(START - hour),
        until = START + elapsed;
      const offers = exampleOffers('ada', ['work']).map((o) => ({
        ...o,
        demands: { ...o.demands, skill: { id: 'joinery', domain: 'motor' as const, difficulty: 0.3 } },
      }));
      const start = actionRequest(
        need(step(run, { until: START, inputs: openingInputs([{ id: 'ada', offers }]) })),
        'start',
      );
      const begin = resolutionInput(start, 0, { disposition: 'accepted', observations: [] });
      expect(need(step(run, { until: START, inputs: [begin] })).learning).toBeUndefined();
      const stop: Input<'activity.interrupted'> = {
        id: 'stop',
        at: until,
        source: { type: 'host', id: 'world' },
        kind: 'activity.interrupted',
        payload: {
          person: 'ada',
          activityId: actor(run).activity?.id ?? '',
          reason: 'The load tipped over.',
        },
      };
      const issued = need(
        step(run, {
          until,
          inputs: elapsed > MINUTE ? [{ ...demo('first'), at: START + MINUTE }, stop] : [stop],
        }),
      );
      if (elapsed > MINUTE)
        expect(issued.learning).toEqual([
          expect.objectContaining({ kind: 'witness', at: START + MINUTE, practicedMsDelta: 0 }),
        ]);
      const request = actionRequest(issued, 'interrupt'),
        before = reading(run);
      const settle = resolutionInput(request, 0, {
        disposition: status,
        observations: [],
        outcome: {
          activityId: request.activityId,
          offerId: request.offerId,
          actionId: 'work',
          start: START,
          end: request.boundaryAt,
          status,
          evidenceId: 'worked',
          actual: { exposures: [], observedProgress: [] },
          fulfills: [],
          advances: [],
        },
      });
      const result = need(step(run, { until, inputs: [settle] }));
      expect(result.learning?.[0]).toEqual({
        person: 'ada',
        skill: 'joinery',
        at: until,
        before,
        after: reading(run),
        kind: 'practice',
        status,
        evidenceId: 'worked',
        guided: false,
        practicedMsDelta: elapsed,
      });
      expect(actor(run).skills.joinery?.practicedMs).toBe(elapsed);
      expect(actor(run).skills.carving?.practicedMs).toBe(0);
    }
  },
);

test('previews and rejected steps publish no receipts. Retry agrees with separate steps', () => {
  const run = workshop(),
    first = demo('first'),
    until = START + MINUTE,
    second = { ...demo('second'), at: until };
  const initial = exportRun(run);
  for (const perspective of [{ kind: 'host' }, { kind: 'person', observer: 'ada' }] as const) {
    const input =
      perspective.kind === 'person' ? { ...first, source: { type: 'person' as const, id: 'ada' } } : first;
    const view = need(
      preview(run, { perspective, person: 'ada', until: START, inputs: [input], select: ['affect'] }),
    );
    expect(JSON.stringify(view)).not.toContain('practicedMsDelta');
  }
  const rejected = step(run, {
    until,
    inputs: [first, { ...second, payload: { ...second.payload, durationMs: -1 } }],
  });
  expect(rejected.ok).toBe(false);
  expect(rejected).not.toHaveProperty('learning');
  expect(exportRun(run)).toStrictEqual(initial);
  const again = need(step(run, { until, inputs: [first, second] }));
  const split = need(restoreRun(initial));
  const a = need(step(split, { until: START, inputs: [first] }));
  const b = need(step(split, { until, inputs: [second] }));
  expect(again.learning).toHaveLength(2);
  expect(again.learning).toEqual([...(a.learning ?? []), ...(b.learning ?? [])]);
  expect(reading(run)).toBe(reading(split));
  const observer = need(
    inspect(run, { perspective: { kind: 'person', observer: 'bora' }, people: ['ada'], select: ['skills'] }),
  );
  expect(JSON.stringify(observer)).not.toContain('first-seen');
  expect(JSON.stringify(observer)).not.toContain('practicedMsDelta');
});

test('one recorded practice per completed day and retained competence just before it', () => {
  const run = workshop();
  const sleepMs = 8 * hour;
  const rest = { person: 'bora', sleepMs, workMs: 0, effort: 0 };
  const work = { ...rest, person: 'ada', workMs: hour, effort: 0.25 };
  const practice = { skill: 'joinery', durationMs: hour, difficulty: 0.3, quality: 0.7 };
  const copy = need(restoreRun(exportRun(run)));
  need(step(copy, { until: START + DAY, inputs: [], passage: { days: 1, people: [work, rest] } }));
  const days = need(
    step(run, {
      until: START + 2 * DAY,
      inputs: [],
      passage: { days: 2, people: [{ ...work, practice }, rest] },
    }),
  );
  const log = days.learning?.filter((item) => item.kind === 'recorded-practice');
  expect(log).toHaveLength(2);
  expect(log?.[0]).toMatchObject({
    person: 'ada',
    skill: 'joinery',
    at: START + DAY,
    practicedMsDelta: hour,
    before: reading(copy),
  });
  expect(log?.[1]).toMatchObject({ at: START + 2 * DAY, practicedMsDelta: hour, after: reading(run) });
  expect(log?.[1]?.before).toBeLessThan(log?.[0]?.after ?? 0);
  expect(actor(run).skills.joinery?.practicedMs).toBe(2 * hour);
});
