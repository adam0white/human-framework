/** A year of provisioned routines for 200 complete HF actors.
 * Run one process under the shared suite lock. See docs/population-5.md.
 * --smoke exercises the same admissions on four people for one block. */
import assert from 'node:assert/strict';
import {
  createPerson,
  createRun,
  exportRun,
  type Input,
  inspect,
  replay,
  step,
  type TimePassage,
} from '../packages/human/src/index.ts';
import { RUN_ENGINE } from '../packages/human/src/run-engine.ts';
import { authoredPerson, DAY, exampleSpec, MINUTE, need, START } from './bench-g7-child-host.ts';
import { measure, report, type Timings } from './bench-timing.ts';

const smoke = process.argv.includes('--smoke');
const count = smoke ? 4 : 200;
const blocks = smoke ? 1 : 12;
const hour = MINUTE * 60;
const budget = 60_000;
const seed = 7;
const times: Timings = new Map();
const start = performance.now();
const spec = exampleSpec(seed);
spec.host = { id: 'world', edition: 'annual-workshop-1', schema: 'annual-workshop-1' };
spec.definitions.skills = [{ id: 'clay', label: 'Pottery', domain: 'motor' }];
const run = need(createRun(spec));
let people: TimePassage['people'] = measure(times, 'admit', () =>
  Array.from({ length: count }, (_, i) => {
    const person = `worker-${i}`;
    const p = authoredPerson(person, person, i % 2 ? 'male' : 'female');
    p.identity.birthAt = START - (20 + ((i * 23 + seed) % 60)) * DAY * 365.25;
    need(createPerson(run, p));
    return {
      person,
      workMs: 7 * hour,
      sleepMs: 8 * hour,
      effort: 0.4,
      practice: { skill: 'clay', durationMs: hour, difficulty: 0.55, quality: 0.7 },
    };
  }),
);
let tick = START;
let days = 0;
let events = 0;
let reports = 0;
const met = new Map<string, Set<string>>();
const checkTime = () => {
  if (performance.now() - start > budget) {
    report('workshop-over-budget', times, { RUN_ENGINE, count, days, events, tick, reports });
    throw new Error('Simulation exceeded 60 seconds.');
  }
};
for (let month = 1; month <= blocks; month++) {
  const span = Math.ceil((month * 365) / 12) - days;
  tick += span * DAY;
  const routine = measure(times, 'passage', () =>
    need(step(run, { until: tick, inputs: [], passage: { days: span, people } })),
  );
  assert(routine.reachedUntil && routine.at === tick && routine.boundary.type === 'until');
  days += span;
  events += routine.events.length;
  for (const e of routine.events) {
    if (e.data.kind === 'body-change' && e.data.change.kind === 'died') {
      assert(e.person && people.some((p) => p.person === e.person));
      people = people.filter((p) => p.person !== e.person);
    }
  }
  checkTime();
  // Rotate partners, preserving the stable roster order. A worker without a
  // partner has no social report this month. No receipts inside passage.
  const half = Math.floor(people.length / 2);
  const inputs: Input<'social.received'>[] = [];
  for (let i = 0; i < half; i++) {
    const left = people[i]?.person;
    const right = people[half + ((i + month - 1) % (people.length - half))]?.person;
    assert(left && right);
    for (const [person, other] of [
      [left, right],
      [right, left],
    ] as const) {
      const evidenceId = `inspection-${month}-${person}`;
      const ties = met.get(person) ?? new Set<string>();
      ties.add(other);
      met.set(person, ties);
      inputs.push({
        id: `input-${evidenceId}`,
        at: tick + 1000,
        source: { type: 'host', id: 'world' },
        kind: 'social.received',
        payload: { person, other, evidenceId, event: { kind: 'shared-work', byMe: true, magnitude: 1 } },
      });
    }
  }
  tick += 1000;
  const exchange = measure(times, 'exchange', () => need(step(run, { until: tick, inputs })));
  assert(exchange.reachedUntil && exchange.at === tick && exchange.boundary.type === 'until');
  const seen = new Set(inputs.map((e) => e.payload.evidenceId));
  for (const e of exchange.events) {
    if (e.data.kind === 'social-received') assert(e.data.applied && seen.delete(e.data.evidenceId));
  }
  assert.equal(seen.size, 0);
  events += exchange.events.length;
  reports += inputs.length;
  checkTime();
}
assert.equal(tick, START + days * DAY + blocks * 1000);
assert(people.length >= Math.ceil(count * 0.95));
const reading = measure(times, 'inspect', () =>
  need(
    inspect(run, {
      people: people.map((p) => p.person),
      perspective: { kind: 'host' },
      select: ['lifeStory', 'skills', 'relationships', 'summary'],
    }),
  ),
);
assert.equal(reading.at, tick);
assert.equal(reading.people.length, people.length);
for (const p of reading.people) {
  assert(p.kind === 'host' && p.parts.length === 4);
  for (const { select, value } of p.parts) {
    if (select === 'skills') assert.equal(value.find((s) => s.id === 'clay')?.practicedMs, days * hour);
    if (select === 'lifeStory') assert.equal(value.routineDays, days);
    if (select === 'summary') assert(value.alive);
    if (select === 'relationships') {
      const ids = new Set(value.ties.map((r) => r.otherId));
      for (const id of met.get(p.id) ?? []) assert(ids.has(id));
    }
  }
}
const simulationMs = performance.now() - start;
checkTime();
const archive = measure(times, 'export', () => exportRun(run));
for (const { person } of people) assert.equal(archive.current.people[person]?.now, tick);
const bytes = measure(times, 'encode', () => Buffer.byteLength(JSON.stringify(archive)));
const exact = measure(times, 'replay', () => need(replay(archive)));
assert(exact.verified && exact.fullHash === archive.hashes.full);
report(smoke ? 'workshop-smoke' : 'workshop', times, {
  RUN_ENGINE,
  seed,
  count,
  days,
  events,
  reports,
  tick,
  simulationMs,
  living: people.length,
  bytes,
  hash: exact.fullHash,
});
