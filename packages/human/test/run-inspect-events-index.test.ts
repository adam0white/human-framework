/** SCOPE: cursor reads and conditional forecasts on a live, two-person journal. */
import { expect, test, vi } from 'vitest';
import { createPerson, createRun, exportRun, inspect, preview, readRunHistory, step } from '../src/index.ts';
import { rendererOwner } from '../src/narrate/literal.ts';
import { readKernel } from '../src/run-kernel.ts';
import { accepted, HOST, numericalPerson, numericalSpec, PERSON } from './run-numerical-fixture.ts';

function history() {
  const run = accepted(createRun(numericalSpec(4)));
  const first = numericalPerson(4);
  const second = numericalPerson(4);
  second.id = 'second';
  accepted(createPerson(run, first));
  accepted(createPerson(run, second));
  accepted(step(run, { until: 0, inputs: [] }));
  accepted(
    step(run, {
      until: 3,
      inputs: [
        {
          id: 'first-event',
          at: 1,
          source: HOST,
          kind: 'quantity.observed',
          payload: { person: PERSON, evidenceId: 'one', truth: 20, difficulty: 0 },
        },
        {
          id: 'second-event',
          at: 2,
          source: HOST,
          kind: 'quantity.observed',
          payload: { person: 'second', evidenceId: 'two', truth: 10, difficulty: 0 },
        },
        {
          id: 'third-event',
          at: 3,
          source: HOST,
          kind: 'quantity.observed',
          payload: { person: PERSON, evidenceId: 'three', truth: 30, difficulty: 0 },
        },
      ],
    }),
  );
  return run;
}

test('host event parts preserve projected order and cursor across people', () => {
  const run = history();
  const query = {
    perspective: { kind: 'host' as const },
    people: ['second', PERSON],
    select: ['events' as const],
  };
  const all = accepted(inspect(run, query));
  const quantity = all.events.filter((e) => e.data.kind === 'quantity-estimated');
  expect(quantity).toHaveLength(3);
  const firstEvent = quantity[0];
  if (!firstEvent) throw new Error('Missing first event');
  const tail = accepted(inspect(run, { ...query, afterEvent: firstEvent.id }));
  expect(tail.events).toEqual(all.events.slice(all.events.findIndex((e) => e.id === firstEvent.id) + 1));
  expect(tail.people.map((p) => p.id)).toEqual(['second', PERSON]);
  expect(
    tail.people.map((p) =>
      ((p.parts[0]?.value ?? []) as typeof tail.events).filter((e) => e.data.kind === 'quantity-estimated'),
    ),
  ).toEqual([[quantity[1]], [quantity[2]]]);

  const cursor = quantity[1]?.id;
  if (!cursor) throw new Error('Missing second event');
  expect(
    inspect(run, { ...query, afterEvent: cursor, perspective: { kind: 'person', observer: PERSON } }),
  ).toMatchObject({ ok: false, error: { code: 'unknown-id', path: '$.afterEvent' } });
  // Count accesses to a real entry before the cursor without using a clock.
  const { events } = readKernel(run).current;
  const first = events[0];
  let reads = 0;
  Object.defineProperty(events, 0, {
    get() {
      reads++;
      return first;
    },
  });
  const latest = accepted(inspect(run, { ...query, afterEvent: cursor }));
  query.people.reverse();
  expect(latest.people.map((p) => p.id)).toEqual(['second', PERSON]);
  expect(latest.events).toEqual(all.events.slice(all.events.findIndex((e) => e.id === cursor) + 1));
  expect(reads).toBe(0);
});

test('forecast renders only new events and detaches host inputs and results', () => {
  const run = history();
  const before = exportRun(run);
  const oldIds = new Set(readKernel(run).current.events.map((e) => e.id));
  const input = {
    id: 'future',
    at: 4,
    source: HOST,
    kind: 'quantity.observed' as const,
    payload: { person: PERSON, evidenceId: 'future', truth: 40, difficulty: 0 },
  };
  const query = { perspective: { kind: 'host' as const }, person: PERSON, until: 4, inputs: [input] };
  const render = vi.spyOn(rendererOwner, 'render');
  try {
    const result = accepted(preview(run, query));
    const future = result.possibilities.find((e) => e.data.kind === 'quantity-estimated');
    if (!future) throw new Error('Future quantity missing');
    const saved = structuredClone(result);
    input.payload.truth = 0;
    query.inputs.length = 0;
    expect(Reflect.set(future.data, 'kind', 'modified')).toBe(false);
    expect(result).toStrictEqual(saved);
    expect(render.mock.calls.some(([event]) => oldIds.has(event.id))).toBe(false);
    expect(exportRun(run)).toStrictEqual(before);
  } finally {
    render.mockRestore();
  }
  const reached = accepted(step(run, { until: 4, inputs: [input] }));
  input.payload.truth = 80;
  expect(Reflect.set(reached.events, 'length', 0)).toBe(false);
  expect(readRunHistory(exportRun(run)).at(-1)?.inputs[0]).toMatchObject({ payload: { truth: 0 } });
});

test('a self forecast skips other actor records', () => {
  const run = history();
  const { people } = readKernel(run).current;
  const other = people.second;
  let reads = 0;
  Object.defineProperty(people, 'second', {
    get() {
      reads++;
      return other;
    },
  });
  const query = {
    perspective: { kind: 'person' as const, observer: PERSON },
    person: PERSON,
    until: 4,
    inputs: [],
  };
  expect(accepted(preview(run, query)).at).toBe(4);
  expect(reads).toBe(0);
});

test('forecast rejects duplicate selections from the admitted snapshot', () => {
  const run = history();
  // The descriptor contains duplicates. Later reads could give a different answer.
  const inconsistent = new Proxy(
    {
      perspective: { kind: 'host' as const },
      person: PERSON,
      until: 4,
      inputs: [],
      select: ['affect' as const, 'affect' as const],
    },
    { get: () => undefined },
  );
  expect(preview(run, inconsistent)).toMatchObject({
    ok: false,
    error: { code: 'duplicate-id', path: '$.select' },
  });
});
