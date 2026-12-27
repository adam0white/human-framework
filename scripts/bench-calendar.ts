/** Opt in under the Lab suite lock. Node 26: node scripts/bench-calendar.ts [months]
 * One declared routine versus the same routine in calendar-sized steps.
 * This measures the cost of the declaration, not G7's meal receipts. */
import { strict as assert } from 'node:assert';
import {
  createPerson,
  createRun,
  exportRun,
  exportRunCopy,
  forkRun,
  lifeStory,
  replay,
  restoreRun,
  restoreRunCopy,
  step,
  type TimePassage,
} from '../packages/human/src/index.ts';
import { authoredPerson, DAY, exampleSpec, MINUTE, need, START } from './bench-g7-child-host.ts';
import { measure, report, type Timings } from './bench-timing.ts';

const months = Number(process.argv[2] ?? 36);
if (!Number.isSafeInteger(months) || months < 1 || months > 36)
  throw new Error('Usage: node scripts/bench-calendar.ts [1..36]');
const hour = 60 * MINUTE;
const endDay = (month: number) => Math.ceil((365.25 * month) / 12);
const days = endDay(months);
const until = START + days * DAY;
const spec = exampleSpec(21);
spec.host = { id: 'world', edition: 'calendar-1', schema: 'calendar-1' };
spec.definitions.skills = [{ id: 'clay', label: 'Pottery', domain: 'motor' }];
const run = need(createRun(spec));
const cast = [
  ['elif', 3, 'female'],
  ['Zehra', 31, 'female'],
  ['Yusuf', 34, 'male'],
  ['Maryam', 68, 'female'],
  ['Danyal', 52, 'male'],
  ['Tariq', 16, 'male'],
] as const;
const people: TimePassage['people'] = cast.map(([person, age, sex]) => {
  const p = authoredPerson(person, person, sex);
  p.identity.birthAt = START - age * 365.25 * DAY;
  need(createPerson(run, p));
  const works = age >= 18;
  return {
    person,
    sleepMs: (works ? 8 : 10) * hour,
    workMs: works ? 6 * hour : 0,
    effort: works ? 0.4 : 0,
    ...(works ? { practice: { skill: 'clay', durationMs: hour, difficulty: 0.55, quality: 0.7 } } : {}),
  };
});
const split = forkRun(run);
const times: Timings = new Map();
const all = measure(times, 'whole', () => need(step(run, { until, inputs: [], passage: { days, people } })));
assert(all.reachedUntil && all.at === until && all.boundary.type === 'until');

let living = people;
let next = 0;
for (let month = 1; month <= months; month++) {
  const end = START + endDay(month) * DAY;
  const passage = { days: endDay(month) - endDay(month - 1), people: living };
  const result = measure(times, 'month', () => need(step(split, { until: end, inputs: [], passage })));
  assert(result.reachedUntil && result.at === end && result.boundary.type === 'until');
  for (const event of result.events) {
    assert.deepEqual(event, all.events[next++]);
    if (event.data.kind === 'body-change' && event.data.change.kind === 'died') {
      assert(event.person && living.some((p) => p.person === event.person));
      living = living.filter((p) => p.person !== event.person);
    }
  }
}
assert.equal(next, all.events.length);

const json = measure(times, 'save', () => JSON.stringify(exportRun(run)));
const archive: ReturnType<typeof exportRun> = JSON.parse(json);
const divided = exportRun(split);
for (const key of ['people', 'continuations', 'queue', 'ownerClocks', 'rng'] as const)
  assert.deepEqual(divided.current[key], archive.current[key]);
for (const account of living) {
  const person = archive.current.people[account.person];
  assert(person?.body.alive && person.now === until && person.character.agedTo === until);
  assert.equal(lifeStory(person).routineDays, days);
  if (account.practice) assert.equal(person.skills.clay?.practicedMs, days * hour);
}

const verified = measure(times, 'replay', () => need(replay(archive)));
assert(verified.verified && verified.fullHash === archive.hashes.full);
const restored = measure(times, 'restore', () => need(restoreRun(JSON.parse(json))));
assert.equal(JSON.stringify(exportRun(restored)), json);
const copy = measure(times, 'copy', () => exportRunCopy(run));
const branch = measure(times, 'restoreCopy', () => need(restoreRunCopy(copy)));
const ordinary = { until: until + MINUTE, inputs: [] };
const continued = need(step(run, ordinary));
assert(continued.reachedUntil);
for (const other of [restored, branch]) {
  assert.deepEqual(need(step(other, ordinary)), continued);
  assert.equal(exportRunCopy(other).body, exportRunCopy(run).body);
}
report('calendar', times, {
  days,
  months,
  people: people.length,
  living: living.length,
  events: next,
  reached: until,
  bytes: { archive: Buffer.byteLength(json), copy: Buffer.byteLength(copy.body) },
  hash: archive.hashes.full,
  monthlyHash: divided.hashes.full,
  continued: exportRunCopy(run).digest,
});
