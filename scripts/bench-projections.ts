/**
 * SCOPE: live six-person cursor reads and an observer's conditional choice.
 * node scripts/bench-projections.ts [rounds]
 * Use the same script in both checkouts. With HF_BENCH_SAMPLES=1 compare
 * the output files using node scripts/bench-compare.ts --exact.
 */
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import {
  createPerson,
  createRun,
  type Input,
  type InspectQuery,
  inspect,
  type PreviewQuery,
  preview,
  step,
} from '../packages/human/src/index.ts';
import { authoredPerson, exampleSpec, MINUTE, need, START } from './bench-g7-child-host.ts';
import { measure, report, type Timings } from './bench-timing.ts';

const rounds = Number(process.argv[2] ?? 40);
assert(Number.isSafeInteger(rounds) && rounds > 0, 'provide positive rounds');
const times: Timings = new Map();
const spec = exampleSpec(29);
const people = ['one', 'two', 'three', 'four', 'five', 'six'];
const source = { type: 'host', id: 'world' } as const;
spec.definitions.sources = [
  ...spec.definitions.sources,
  ...people.map((id) => ({ type: 'person' as const, id })),
];
const run = need(createRun(spec));
for (const id of people) need(createPerson(run, authoredPerson(id, id)));
const person = 'one';
function choice(at: number): PreviewQuery {
  return {
    perspective: { kind: 'person', observer: person },
    person,
    until: at,
    inputs: [
      {
        id: 'offer',
        kind: 'offers.received',
        at,
        source,
        payload: {
          person,
          revision: 1,
          offers: spec.definitions.actions.map(({ id, demands, tags, norms }) => ({
            id,
            actionId: id,
            label: id,
            person,
            durationMs: 5 * MINUTE,
            demands,
            tags,
            norms,
            participants: [],
            alongside: [],
            expected: { needs: id === 'rest' ? { rest: 0.1 } : {}, followedBy: [], provenance: ['bench'] },
            fulfills: [],
            advances: [],
            diminishes: [],
          })),
        },
      },
      {
        id: 'choose',
        kind: 'decision.requested',
        at,
        source,
        payload: { person, reason: 'opening', treatment: 'ordinary', offerRevision: 1 },
      },
    ],
  };
}

// Keep the same cursor distance and decision at each checkpoint. All prior
// events came from actual admitted inputs. No private journal edits or cuts.
let count = 0;
let events = 0;
function checkpoint(batches: number) {
  const size = 96;
  let recent: string[] = [];
  while (count < batches * size) {
    const at = START + (count / size) * MINUTE;
    const inputs: Input[] = Array.from({ length: size }, (_, offset) => {
      const i = count + offset;
      const who = people[i % people.length];
      assert(who);
      const id = `reading-${i}`;
      return {
        id,
        at,
        source,
        kind: 'quantity.observed',
        payload: { person: who, evidenceId: id, truth: 10 + (i % 7), difficulty: 0.2 },
      };
    });
    const advanced = need(step(run, { until: at, inputs }));
    assert(advanced.reachedUntil && advanced.boundary.type === 'until');
    recent = advanced.events.slice(-9).map((event) => event.id);
    events += advanced.events.length;
    count += size;
  }
  const first = recent[0];
  const last = recent.at(-1);
  assert(first && last && recent.length === 9);
  const read: InspectQuery = {
    perspective: { kind: 'host' },
    people,
    select: ['summary', 'body', 'affect', 'agenda', 'relationships', 'skills', 'events'],
    afterEvent: first,
  };
  const conditional = choice(START + (batches - 1) * MINUTE + 1);
  const caughtUp = { ...read, afterEvent: last };
  const tail = () => need(inspect(run, read));
  const empty = () => need(inspect(run, caughtUp));
  const predict = () => need(preview(run, conditional));
  const expected = { tail: tail(), empty: empty(), predict: predict() };
  assert.deepEqual(
    expected.tail.events.map((e) => e.id),
    recent.slice(1),
  );
  assert.equal(expected.empty.events.length, 0);
  assert(expected.predict.possibilities.some((e) => e.data.kind === 'decision'));
  for (let i = 0; i < 10; i++) {
    tail();
    empty();
    predict();
  }
  for (let i = 0; i < rounds; i++) {
    assert.deepEqual(measure(times, `tail-${count}`, tail), expected.tail);
    assert.deepEqual(measure(times, `predict-${count}`, predict), expected.predict);
    assert.deepEqual(measure(times, `empty-${count}`, empty), expected.empty);
  }
  return {
    inputs: count,
    events,
    digest: createHash('sha256').update(JSON.stringify(expected)).digest('hex'),
  };
}
report('projections', times, [1, 64, 256].map(checkpoint));
