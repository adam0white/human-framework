/**
 * Measure the actual public engine. Run from one checkout with Node 26.
 *   node scripts/bench-frontier.ts [all|frames|minutes|batch|day|crowd|choices|copies] [rounds]
 *   node scripts/bench-frontier.ts aged [rounds]      (same older checkpoint, excluded from all)
 *   node scripts/bench-frontier.ts passage [rounds]   (HF 5 only, excluded from all)
 *   node scripts/bench-frontier.ts residents [rounds] (14 active people, excluded from all)
 *   node scripts/bench-frontier.ts routes [rounds]    (6 people comparing trips, excluded from all)
 * For a comparison put this script and bench-timing.ts beside an older checkout's
 * unchanged bench-g7-child-host.ts. Run both under the same full-suite lock.
 * Startup, construction and final correctness checks are outside timed calls.
 */
import { strict as assert } from 'node:assert';
import {
  createPerson,
  createRun,
  exportRun,
  exportRunCopy,
  forkRun,
  type Input,
  type Offer,
  replay,
  restoreRun,
  restoreRunCopy,
  step,
} from '../packages/human/src/index.ts';
import { authoredPerson, DAY, exampleSpec, MINUTE, need, START } from './bench-g7-child-host.ts';
import { measure, report, type Timings } from './bench-timing.ts';

const [which = 'all', count = '5'] = process.argv.slice(2);
const rounds = Number(count);
const common = ['frames', 'minutes', 'batch', 'day', 'crowd', 'choices', 'copies'] as const;
const modes = [...common, 'passage', 'residents', 'routes'] as const;
if (!Number.isSafeInteger(rounds) || rounds < 1 || !['all', 'aged', ...modes].includes(which))
  throw new Error(
    'use [all|frames|minutes|batch|day|crowd|choices|copies|passage|residents|routes|aged] [positive rounds]',
  );
const host = { type: 'host', id: 'world' } as const;
const ids = (n: number) => Array.from({ length: n }, (_, i) => `actor-${i}`);
function open(n: number, variant: number, workshop = false, residents = false) {
  const spec = exampleSpec(29);
  if (workshop) spec.definitions.skills = [{ id: 'clay', label: 'Pottery', domain: 'motor' }];
  const names = ids(n);
  spec.definitions.sources = [
    ...spec.definitions.sources,
    ...names.map((id) => ({ type: 'person' as const, id })),
  ];
  const run = need(createRun(spec));
  names.forEach((id, i) => {
    const p = authoredPerson(id, `P${i}`, i % 2 ? 'male' : 'female');
    p.identity.birthAt = START - (21 + i) * 365 * DAY;
    p.state.body.satiety = 0.8 - i / 100;
    // Distinct initial conditions across repetitions prevent cache reuse
    // between otherwise identical fresh runs, even with the same tuning.
    p.state.body.sleepPressure = 0.2 + i / 100 + (variant % 10000) * 1e-6;
    p.state.traits.extraversion = 0.35 + i / 100;
    if (residents)
      p.state.affect.emotions = [
        {
          id: i % 2 ? 'hope' : 'distress',
          intensity: 0.15 + i / 100,
          cause: 'news',
          since: START,
          halfLifeMs: 90 * MINUTE,
        },
      ];
    if (workshop) {
      p.state.skills = [{ id: 'clay', level: 0.4, practicedMs: 3600000, lastPracticed: START }];
      if (i % 6 === 0)
        p.state.body.injuries = [
          { id: `bruise-${i}`, part: 'arm', severity: 0.2, healRatePerDay: 0.04, since: START },
        ];
    }
    need(createPerson(run, p));
  });
  return run;
}
const coverage = (run: ReturnType<typeof open>) => {
  const archive = exportRun(run);
  return {
    reached: archive.current.at,
    transactions: archive.current.counters.nextTransaction - 1,
    events: archive.current.counters.nextEvent - 1,
    history: archive.hashes.history,
    current: archive.hashes.current,
  };
};
function advance(mode: 'frames' | 'minutes' | 'batch' | 'day' | 'crowd', times: Timings, variant: number) {
  const n = mode === 'frames' ? 6 : mode === 'minutes' || mode === 'batch' ? 24 : 3;
  const run = open(n, variant);
  const dt =
    mode === 'frames'
      ? 50
      : mode === 'minutes'
        ? MINUTE
        : mode === 'batch'
          ? 60 * MINUTE
          : mode === 'crowd'
            ? 6 * 60 * MINUTE
            : DAY;
  const calls = mode === 'frames' ? 240 : mode === 'minutes' ? 60 : 1;
  const fidelity =
    mode === 'day' ? ({ mode: 'daily', dayMs: DAY, anchor: START } as const) : { mode: 'fine' as const };
  for (let i = 1; i <= calls; i++) {
    const until = START + i * dt;
    const inputs: Input[] =
      mode === 'day'
        ? [1, 7, 13, 19].flatMap((hour) =>
            ids(n).map((person) => ({
              id: `meal-${hour}-${person}`,
              at: START + hour * 60 * MINUTE,
              source: host,
              kind: 'body.received' as const,
              payload: {
                person,
                evidenceId: `food-${hour}-${person}`,
                receipt: {
                  type: 'consumed' as const,
                  actionReceipt: `meal-${hour}-${person}`,
                  received: { food: 0.5, water: 0.5 },
                },
              },
            })),
          )
        : [];
    if (mode === 'crowd')
      for (const person of ids(n)) {
        const evidenceId = `hall-${person}`;
        inputs.push({
          id: evidenceId,
          at: START,
          source: host,
          kind: 'ambient.received',
          payload: {
            person,
            evidenceId,
            environment: {
              contextId: 'hall',
              readings: {
                cold: 0.2,
                dark: 0.1,
                crowding: 0.92,
                beauty: 0.1,
                weather: 0.3,
                outdoors: false,
                dayLengthHours: 12,
              },
              basis: { kind: 'received', evidenceId, at: START, validUntil: START + DAY },
            },
          },
        });
      }
    const result = measure(times, mode, () => need(step(run, { until, inputs, fidelity })));
    assert(result.at === until && result.reachedUntil && result.boundary.type === 'until');
  }
  return coverage(run);
}
/** A board of twelve short actions or three routes and a rest. Resolve
 * the chosen actions and keep their changing activities. The larger
 * resident run also asks each worker to plan for the walk home. */
function choices(times: Timings, run: ReturnType<typeof open>, perPerson = 24, people = 2, journeys = false) {
  const minutes = journeys ? 15 : 5;
  const counts = journeys ? { work: 3, rest: 1, wait: 0 } : { work: 4, rest: 4, wait: 4 };
  const book = new Map<string, Offer>();
  const inputs: Input[] = [];
  for (const person of ids(people)) {
    const offers: Offer[] = [];
    for (const [actionId, count] of Object.entries(counts))
      for (let i = 0; i < count; i++) {
        const id = `${person}-${actionId}-${i}`;
        const offer: Offer = {
          id,
          actionId,
          label: id,
          person,
          durationMs: minutes * MINUTE,
          participants: [],
          alongside: [],
          demands: {
            effort: actionId === 'work' ? 0.2 + i / 10 : 0,
            focus: 0.04 * i,
            mode: 'awake',
            requires: {},
          },
          tags: actionId === 'rest' ? ['rest'] : [],
          norms: [],
          expected: {
            needs: actionId === 'rest' ? { rest: 0.1 + i / 50 } : { competence: i / 50 },
            followedBy:
              people > 2 && actionId === 'work'
                ? [{ label: 'Walk home', durationMs: 15 * MINUTE, effort: 0.25 }]
                : [],
            provenance: ['bench'],
          },
          fulfills: [],
          advances: [],
          diminishes: [],
        };
        // Three bookings with the same immediate work but different walks,
        // prices and risks. Resolve the booking, not the predicted walk.
        if (journeys && actionId === 'work') {
          offer.demands = { effort: 0.42, focus: 0.52, mode: 'awake', requires: {} };
          offer.expected = {
            needs: { meaning: 0.3, competence: 0.25 },
            risk: { kind: 'road', chance: 0.1 * i, severity: 0.3 },
            material: 4 + 2 * i,
            followedBy: [{ durationMs: (6 + 1.5 * i) * 60 * MINUTE, effort: 0.56, focus: 0.38 }],
            provenance: ['bench'],
          };
        }
        book.set(id, offer);
        offers.push(offer);
      }
    inputs.push(
      {
        id: `offer-${person}`,
        at: START,
        source: host,
        kind: 'offers.received',
        payload: { person, revision: 1, offers },
      },
      {
        id: `pick-${person}`,
        at: START,
        source: host,
        kind: 'decision.requested',
        payload: { person, reason: 'opening', treatment: 'ordinary', offerRevision: 1 },
      },
    );
  }
  const until = START + (perPerson * minutes - 1) * MINUTE;
  let batch = inputs,
    completed = 0,
    starts = 0;
  const active = new Map<string, number>();
  for (let i = 0; ; i++) {
    assert(i < 8 * perPerson, 'unexpected host request loop');
    const result = measure(times, i === 0 ? 'decide' : 'decisionStep', () =>
      need(step(run, { until, inputs: batch })),
    );
    if (i === 0) {
      assert.equal(result.at, START);
      assert.equal(result.events.filter((e) => e.data.kind === 'decision').length, people);
    }
    if (result.boundary.type === 'until') {
      assert(result.at === until && result.reachedUntil);
      break;
    }
    batch = result.boundary.requests.map((r) => {
      if (r.kind !== 'action' || r.stage === 'interrupt') throw new Error('unexpected request');
      const offer = book.get(r.offerId);
      assert(offer);
      if (r.stage === 'start') {
        starts++;
        active.set(r.activityId, r.boundaryAt);
      } else completed++;
      const start = active.get(r.activityId);
      assert(start !== undefined);
      if (r.stage === 'finish') active.delete(r.activityId);
      return {
        id: `receipt-${r.id}`,
        at: r.boundaryAt,
        kind: 'action.resolved',
        source: host,
        payload: {
          person: r.person,
          requestId: r.id,
          requestHash: r.requestHash,
          activityId: r.activityId,
          stage: r.stage,
          worldRevision: r.worldRevision,
          observations: [],
          disposition: r.stage === 'start' ? 'accepted' : 'completed',
          ...(r.stage === 'finish'
            ? {
                outcome: {
                  activityId: r.activityId,
                  offerId: r.offerId,
                  actionId: offer.actionId,
                  start,
                  end: r.boundaryAt,
                  status: 'completed' as const,
                  evidenceId: `done-${r.id}`,
                  actual: { exposures: [], observedProgress: [] },
                  fulfills: [],
                  advances: [],
                },
              }
            : {}),
        },
      };
    });
  }
  assert(
    completed === people * (perPerson - 1) && starts === people * perPerson && active.size === people,
    'expected every action to complete except one open action per person',
  );
  return { run, completed, starts };
}
/** A late host resume. Both people are just over a minute from finishing.
 * Measure fresh branches and restores from the same fixed, grown journals. */
function aged() {
  const perPerson = 120;
  const { run, completed, starts } = choices(new Map(), open(2, 0), perPerson);
  const start = coverage(run);
  // Each new decision after a finish occupies the next millisecond.
  const finishAt = start.reached + MINUTE + (perPerson - 1);
  const whole = exportRunCopy(run);
  const recent = exportRunCopy(run, { recent: true });
  const resume = (times: Timings, offset: number) => {
    const branch = measure(times, 'agedFork', () => forkRun(run));
    const next = { inputs: [], until: finishAt + offset };
    const immediate = need(step(branch, next));
    assert.equal(immediate.at, finishAt);
    assert(immediate.boundary.type === 'world-required' && immediate.boundary.requests.length === 2);
    assert(immediate.boundary.requests.every((r) => r.kind === 'action' && r.stage === 'finish'));
    const { fullResult, saved } = measure(times, 'agedResume', () => {
      const restored = measure(times, 'agedRestore', () => need(restoreRunCopy(whole)));
      const fullResult = measure(times, 'agedStep', () => need(step(restored, next)));
      const saved = measure(times, 'agedSave', () => exportRunCopy(restored));
      return { fullResult, saved };
    });
    const { shortResult, trimmed } = measure(times, 'recentResume', () => {
      const short = measure(times, 'recentRestore', () => need(restoreRunCopy(recent)));
      const shortResult = measure(times, 'recentStep', () => need(step(short, next)));
      const trimmed = measure(times, 'recentSave', () => exportRunCopy(short, { recent: true }));
      return { shortResult, trimmed };
    });
    assert.deepEqual(fullResult, immediate);
    assert.deepEqual(shortResult, immediate);
    assert.equal(saved.body, exportRunCopy(branch).body);
    assert.equal(trimmed.body, exportRunCopy(branch, { recent: true }).body);
    return { reached: immediate.at, digest: [saved.digest, trimmed.digest] };
  };
  const control = resume(new Map(), 0);
  const times: Timings = new Map();
  const samples = Array.from({ length: rounds }, (_, i) => resume(times, i + 1));
  assert.deepEqual(resume(new Map(), 0), control);
  assert.equal(exportRunCopy(run).body, whole.body);
  report('aged', times, {
    ...start,
    completed,
    starts,
    bytes: { whole: Buffer.byteLength(whole.body), recent: Buffer.byteLength(recent.body) },
    control,
    samples,
  });
}
function copies(times: Timings, variant: number) {
  const { run, completed, starts } = choices(new Map(), open(2, variant));
  const { archive, text } = measure(times, 'nativeSave', () => {
    const archive = exportRun(run);
    return { archive, text: JSON.stringify(archive) };
  });
  const copy = measure(times, 'copy', () => exportRunCopy(run));
  const fork = measure(times, 'fork', () => forkRun(run));
  assert.equal(exportRunCopy(fork).body, copy.body);
  const restored = measure(times, 'restoreCopy', () => need(restoreRunCopy(copy)));
  assert.equal(exportRun(restored).hashes.full, archive.hashes.full);
  assert.equal(exportRunCopy(restored).body, copy.body);
  assert.equal(measure(times, 'replay', () => need(replay(archive))).fullHash, archive.hashes.full);
  const native = measure(times, 'nativeLoad', () => need(restoreRun(JSON.parse(text))));
  assert.equal(exportRun(native).hashes.full, archive.hashes.full);
  const next = { until: archive.current.at + 50, inputs: [] };
  const updated = measure(times, 'restoreStepCopy', () => {
    const live = need(restoreRunCopy(copy));
    assert(need(step(live, next)).reachedUntil);
    return exportRunCopy(live);
  });
  assert(need(step(run, next)).reachedUntil);
  assert.equal(measure(times, 'appendCopy', () => exportRunCopy(run)).body, updated.body);
  assert(need(step(native, next)).reachedUntil);
  assert.equal(exportRun(native).hashes.full, exportRun(run).hashes.full);
  return { ...coverage(run), completed, starts, bytes: Buffer.byteLength(copy.body), digest: updated.digest };
}
function passage(times: Timings, variant: number) {
  const run = open(12, variant, true);
  const split = forkRun(run);
  const hour = 60 * MINUTE;
  const people = ids(12).map((person, i) => ({
    person,
    sleepMs: 8 * hour,
    workMs: 7 * hour,
    effort: 0.2 + i / 20,
    ...(i % 2 ? { practice: { skill: 'clay', durationMs: hour, difficulty: 0.55, quality: 0.7 } } : {}),
  }));
  const batch = (days: number, until: number) => ({ until, inputs: [], passage: { days, people } });
  const end = START + 30 * DAY;
  assert(measure(times, 'passage', () => need(step(run, batch(30, end)))).reachedUntil);
  const archive = exportRun(run);
  assert(need(step(split, batch(15, START + 15 * DAY))).reachedUntil);
  assert(need(step(split, batch(15, end))).reachedUntil);
  const check = exportRun(split);
  assert.deepEqual(check.current.people, archive.current.people);
  assert.deepEqual(check.current.continuations, archive.current.continuations);
  assert.equal(need(replay(archive)).fullHash, archive.hashes.full);
  return coverage(run);
}
function runOne(mode: (typeof modes)[number], times: Timings, variant: number) {
  if (mode === 'passage') return passage(times, variant);
  if (mode === 'copies') return copies(times, variant);
  if (mode === 'residents' || mode === 'routes') {
    const trips = mode === 'routes';
    const people = trips ? 6 : 14;
    const run = open(people, variant, false, true);
    const { completed, starts } = measure(times, mode, () =>
      choices(times, run, trips ? 2 : 6, people, trips),
    );
    const archive = exportRun(run);
    assert.equal(need(replay(archive)).fullHash, archive.hashes.full);
    return { ...coverage(run), completed, starts };
  }
  if (mode === 'choices') {
    const run = open(2, variant);
    const { completed, starts } = measure(times, mode, () => choices(times, run));
    return { ...coverage(run), completed, starts };
  }
  return advance(mode, times, variant);
}
if (which === 'aged') aged();
for (const mode of modes) {
  if (which === 'all' ? mode === 'passage' || mode === 'residents' || mode === 'routes' : which !== mode)
    continue;
  const control = runOne(mode, new Map(), 0);
  const times: Timings = new Map();
  const samples = Array.from({ length: rounds }, (_, i) => runOne(mode, times, i + 1));
  // The warm-up has distinct inputs. Revisit it after all measured calls to
  // check that intervening runs have not changed any result or replay evidence.
  assert.deepEqual(runOne(mode, new Map(), 0), control);
  assert(samples.every((s) => s.reached === control.reached && s.transactions === control.transactions));
  report(mode, times, { control, samples });
}
