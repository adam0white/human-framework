/** SCOPE: a run whose past was cut goes on exactly as the whole run, and says so when asked for the past.
 * The whole run takes the same inputs and is compared in every field of its state.
 * Control: without the newest transaction a run cannot take its next step.
 */
import { beforeAll, expect, test } from 'vitest';
import * as HF from '../src/index.ts';
import { commitTransaction, readKernel, stageTransaction } from '../src/run-kernel.ts';
import { RECENT_LIMIT, recentParts } from '../src/run-recent.ts';
import type {
  CommunicationRequest,
  DeepReadonly,
  Input,
  Run,
  RunEvent,
  StepResult,
} from '../src/run-schema.ts';
import {
  authoredPerson,
  exampleOffers,
  freshHost,
  MINUTE,
  need,
  openingInputs,
  START,
  serve,
  setup,
} from './support.ts';
import { percept } from './w2-fixture.ts';

const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const source = { type: 'host' as const, id: 'world' };
const offers = exampleOffers('ada');
const book = new Map([['ada', offers]]);
const recent = (run: Run): HF.RunCopy => HF.exportRunCopy(run, { recent: true });
/** Through JSON text, as a host stores it. */
const cut = (run: Run): Run => need(HF.restoreRunCopy(JSON.parse(JSON.stringify(recent(run)))));
const eventsOf = (run: Run) => readKernel(run).current.events as readonly [RunEvent, ...RunEvent[]];
const refusal = (result: { ok: true } | { ok: false; error: { message: string } }): string =>
  result.ok ? 'accepted' : result.error.message;

test('a recent copy is identical after restoring people with overlapping episode IDs', () => {
  const run = setup([authoredPerson('ada', 'Ada'), authoredPerson('bora', 'Bora')]);
  // Both first episodes fall outside the tail. Only Bora still needs that ID.
  const inputs = Array.from(
    { length: RECENT_LIMIT + 2 },
    (_, i): Input<'observation.received'> => ({
      id: `watch-${i}`,
      at: START + i,
      source,
      kind: 'observation.received',
      payload: {
        person: i === 1 ? 'bora' : 'ada',
        evidenceId: `evidence-${i}`,
        percepts: [percept(`sight-${i}`, { occurredAt: START + i, salience: 1, near: true })],
      },
    }),
  );
  need(HF.step(run, { until: START + RECENT_LIMIT + 1, inputs }));
  const recentEntries = recentParts(readKernel(run)).receipts.allocated;
  expect(recentEntries).toHaveLength(RECENT_LIMIT + 1);
  expect(recentEntries[0]?.scope).toEqual({ kind: 'person', person: 'bora' });
  const restored = need(HF.restoreRunCopy(HF.exportRunCopy(run)));
  expect(recent(restored).digest).toBe(recent(run).digest);
});

test('a trim keeps each memory counter witness, including malformed ordinals that still need refusal', () => {
  const run = setup([authoredPerson('ada', 'Ada'), authoredPerson('bora', 'Bora')]);
  const staged = stageTransaction(run);
  const allocate = (person: string, kind: 'episode' | 'gist', id: string) =>
    staged.receipts.allocated.push({
      scope: { kind: 'person', person },
      allocatedAt: START,
      reference: { kind, id },
    });
  // Fault injection through the private journal. A later, larger valid ID
  // cannot make a malformed ID admissible through a recent copy or a fork.
  allocate('ada', 'episode', 'e01');
  allocate('ada', 'episode', 'e2');
  allocate('ada', 'gist', 'g10');
  allocate('ada', 'gist', 'g9');
  for (let i = 0; i <= RECENT_LIMIT; i++) allocate('bora', 'episode', `e${i}`);
  commitTransaction(run, staged);
  const assertWitnesses = (branch: Run) => {
    expect(readKernel(branch).allocations.get('ada')).toEqual([
      { kind: 'episode', id: 'e01' },
      { kind: 'gist', id: 'g10' },
    ]);
    expect(readKernel(branch).allocations.get('bora')).toEqual([{ kind: 'episode', id: `e${RECENT_LIMIT}` }]);
  };
  const restored = need(HF.restoreRunCopy(HF.exportRunCopy(run)));
  for (const branch of [run, restored, HF.forkRun(restored)]) {
    assertWitnesses(branch);
    assertWitnesses(cut(branch));
    HF.trimRun(branch);
    assertWitnesses(branch);
  }
});

function passport(): HF.PortablePerson {
  const run = setup();
  const view = need(
    HF.inspect(run, {
      perspective: { kind: 'host' },
      people: ['ada'],
      select: ['persona'],
      portable: { person: 'ada', castId: 'cast.guest', castRevision: '1' },
    }),
  ).people[0];
  const part = view?.kind === 'host' ? view.parts.find((p) => p.select === 'persona') : undefined;
  if (part?.select !== 'persona') throw new Error('Missing passport');
  const person = structuredClone(part.value) as HF.PortablePerson;
  person.history = [{ game: 'prior-world', summary: 'Finished the earlier repair.' }];
  person.omittedHistory = 3;
  return person;
}
function arrival(id: string, name: string, at: number): Input<'person.arrived'> {
  const authored = authoredPerson(id, name);
  authored.identity.castId = 'cast.guest';
  authored.portable = {
    person: passport(),
    mapping: { offsetMs: 0, references: [{ kind: 'source', source: 'world', target: 'world' }] },
  };
  return {
    id: `arrival:${id}`,
    at,
    source,
    kind: 'person.arrived',
    payload: { authored, arrivalEvidenceId: `accepted:${id}` },
  };
}
function persona(run: Run, person: string, castId = 'cast.guest') {
  return HF.inspect(run, {
    perspective: { kind: 'host' },
    people: [person],
    select: ['persona'],
    portable: { person, castId, castRevision: '1' },
  });
}

const CUT = START + 6 * HOUR;
const run = setup([
  (() => {
    const ada = authoredPerson('ada', 'Ada');
    ada.state.body.injuries = [
      { id: 'ankle', part: 'legs', severity: 0.5, healRatePerDay: 0.08, since: START },
    ];
    ada.state.agenda.commitments = [
      {
        id: 'word',
        kind: 'promise',
        toId: 'bora',
        actions: ['work'],
        from: START,
        until: START + 9 * DAY,
        importance: 0.4,
        label: 'check the landing',
      },
    ];
    return ada;
  })(),
  authoredPerson('bora', 'Bora', 'male'),
]);
const host = freshHost();
let reached: DeepReadonly<StepResult>;

beforeAll(() => {
  serve(run, host, book, CUT, [
    ...openingInputs([{ id: 'ada', offers }]),
    arrival('cem', 'Cem', START + HOUR),
  ]);
  // Stop at a host boundary, with another admission accepted but still in the queue.
  reached = need(HF.step(run, { until: CUT + DAY, inputs: [arrival('deniz', 'Deniz', CUT + 20 * HOUR)] }));
}, 60_000);

test('cut runs go on as the whole run does over several days, in every field', () => {
  const state = readKernel(run).current;
  expect(reached.boundary.type).toBe('world-required');
  expect(state.pending).not.toHaveLength(0);
  expect(state.people.ada?.body.injuries).toHaveLength(1);
  expect(state.people.ada?.agenda.commitments[0]?.status).toBe('pending');
  expect(state.people.deniz).toBeUndefined();

  const whole = HF.forkRun(run);
  const trimmed = HF.forkRun(run);
  HF.trimRun(trimmed);
  let copied = cut(run);
  const hosts = [structuredClone(host), structuredClone(host), structuredClone(host)] as const;
  expect(recent(copied)).toStrictEqual(recent(run));
  for (let day = 1; day <= 3; day++) {
    const until = CUT + day * DAY;
    const start = day === 1 ? reached : undefined;
    const results = [
      serve(whole, hosts[0], book, until, [], start),
      serve(copied, hosts[1], book, until, [], start),
      serve(trimmed, hosts[2], book, until, [], start),
    ];
    expect(results[1]).toStrictEqual(results[0]);
    expect(results[2]).toStrictEqual(results[0]);
    // All state but the two journals' older part; the newest part of those is compared below.
    const { events: _a, receipts: _b, ...expected } = readKernel(whole).current;
    for (const other of [copied, trimmed]) {
      const { events: _c, receipts: _d, ...actual } = readKernel(other).current;
      expect(JSON.stringify(actual)).toBe(JSON.stringify(expected));
      expect(HF.exportRun(other).current).toStrictEqual(HF.exportRun(whole).current);
    }
    // One cut late, a cut every day, and a cut in place keep the same.
    copied = cut(copied);
    HF.trimRun(trimmed);
    expect(recent(copied).body).toBe(recent(whole).body);
    expect(HF.exportRunCopy(trimmed).body).toBe(recent(whole).body);
  }
  expect(hosts[1].completed).toBeGreaterThan(host.completed);
  expect(readKernel(copied).current.people.deniz).toBeDefined();
  // The whole run lived well past what a cut keeps, so the cuts did drop something.
  const lived = readKernel(whole).current;
  const kept = readKernel(trimmed).current;
  expect(lived.events.length).toBeGreaterThan(RECENT_LIMIT * 2);
  expect(kept.events.length).toBeLessThan(RECENT_LIMIT + 20);
  expect(kept.receipts.effects.length).toBeLessThanOrEqual(RECENT_LIMIT);
  expect(recent(whole).body.length).toBeLessThan(HF.exportRunCopy(whole).body.length / 2);
}, 120_000);

test('a cut run still knows who came during the run', () => {
  const whole = HF.forkRun(run);
  let copied = cut(run);
  const trimmed = HF.forkRun(run);
  HF.trimRun(trimmed);
  const runs = [whole, copied, trimmed].map((each) => ({ run: each, host: structuredClone(host) }));
  for (const each of runs) serve(each.run, each.host, book, CUT + DAY, [], reached);
  for (const each of runs) serve(each.run, each.host, book, CUT + DAY + HOUR);
  copied = cut(copied);
  HF.trimRun(trimmed);
  // One came before the cut and one waited in the queue across it.
  for (const id of ['cem', 'deniz'])
    for (const other of [copied, trimmed]) {
      const reading = need(persona(other, id));
      expect(reading).toStrictEqual(need(persona(whole, id)));
      expect(JSON.stringify(reading)).toContain('Finished the earlier repair.');
      expect(refusal(persona(other, id, 'cast.forged'))).toContain('Cast identity differs');
    }
  // Never admitted during the run: the same answer too.
  for (const id of ['ada', 'bora']) expect(persona(copied, id)).toStrictEqual(persona(whole, id));
  // Control: without the stored admission the same question loses this person's earlier history.
  readKernel(copied).arrivals = [];
  expect(JSON.stringify(need(persona(copied, 'cem')))).not.toContain('Finished the earlier repair.');
}, 60_000);

test('a cut run refuses clearly what needs the past', () => {
  const whole = HF.forkRun(run);
  serve(whole, structuredClone(host), book, CUT + DAY, [], reached);
  const first = eventsOf(whole)[0].id;
  const lived = HF.forkRun(whole);
  const { cursor } = need(HF.exportRunJournal(whole));
  const before = recent(whole);
  expect(HF.hasFullHistory(whole)).toBe(true);
  expect(HF.hasFullHistory(need(HF.restoreRunCopy(HF.exportRunCopy(whole))))).toBe(true);
  // A recent copy reads the run only.
  expect(recent(whole)).toStrictEqual(before);
  expect(need(HF.replay(HF.exportRun(whole))).verified).toBe(true);

  HF.trimRun(whole);
  for (const other of [
    whole,
    cut(lived),
    HF.forkRun(whole),
    need(HF.restoreRunCopy(HF.exportRunCopy(whole))),
  ]) {
    expect(HF.hasFullHistory(other)).toBe(false);
    const archive = JSON.parse(JSON.stringify(HF.exportRun(other)));
    expect(refusal(HF.restoreRun(archive))).toContain('past of this run was cut');
    expect(refusal(HF.replay(archive))).toContain('past of this run was cut');
    expect(() => HF.readRunHistory(archive)).toThrow('past of this run was cut');
    expect(refusal(HF.exportRunJournal(other))).toContain('past of this run was cut');
    const read = { perspective: { kind: 'host' as const }, people: [], select: [] };
    expect(refusal(HF.inspect(other, { ...read, diagnostic: 'full-hash' }))).toContain('was cut');
    expect(refusal(HF.inspect(other, { ...read, select: ['events'] }))).toContain('was cut');
    expect(refusal(HF.inspect(other, { ...read, select: ['events'], afterEvent: first }))).toContain(
      'was cut',
    );
    // From a retained cursor on, the reading is complete.
    const query = {
      ...read,
      select: ['events' as const, 'current' as const],
      afterEvent: eventsOf(other)[0].id,
    };
    expect(need(HF.inspect(other, query))).toStrictEqual(need(HF.inspect(lived, query)));
  }
  expect(refusal(HF.exportRunJournal(whole, cursor))).toContain('past of this run was cut');
}, 60_000);

test('a person still reads a told claim when the request came before the cut', () => {
  const talk = setup([authoredPerson('ada', 'Ada'), authoredPerson('bora', 'Bora', 'male')]);
  const asked = need(
    HF.step(talk, {
      until: START + 1,
      inputs: [
        {
          id: 'fact',
          at: START,
          source,
          kind: 'fact.confirmed',
          payload: {
            person: 'ada',
            prop: 'bridge-open',
            value: true,
            evidenceId: 'seen',
            observationId: 'seen:1',
          },
        },
        {
          id: 'gate',
          at: START,
          source,
          kind: 'fact.confirmed',
          payload: {
            person: 'ada',
            prop: 'gate-open',
            value: true,
            evidenceId: 'gate',
            observationId: 'seen:2',
          },
        },
        {
          id: 'ask',
          at: START + 1,
          source,
          kind: 'conversation.requested',
          payload: {
            speaker: 'ada',
            listener: 'bora',
            topicIds: ['bridge-open', 'gate-open'],
            maxClaims: 2,
            temptations: [],
            loyalWarning: false,
          },
        },
      ],
    }),
  );
  const request = (
    asked.boundary.type === 'world-required' ? asked.boundary.requests[0] : undefined
  ) as DeepReadonly<CommunicationRequest>;
  const items = request.items.map((item) => item.id);
  const heard: Input<'communication.resolved'> = {
    id: 'heard',
    at: START + 1,
    source,
    kind: 'communication.resolved',
    payload: {
      requestId: request.id,
      requestHash: request.requestHash,
      worldRevision: request.worldRevision,
      speaker: 'ada',
      emittedItemIds: items,
      received: [{ recipient: 'bora', evidenceId: 'heard:1', attention: 1, itemIds: items }],
    },
  };
  // The request is far older than the newest entries: only the rule for pending requests keeps it.
  const padded = HF.forkRun(talk);
  const filler = eventsOf(padded)[0];
  const stage = stageTransaction(padded);
  for (let n = 0; n < RECENT_LIMIT + 10; n++)
    stage.events.push({ ...filler, id: `filler:${n}`, data: { ...filler.data } });
  commitTransaction(padded, stage);
  const other = cut(padded);
  expect(readKernel(other).current.events.length).toBeGreaterThan(RECENT_LIMIT);
  expect(readKernel(other).current.events.length).toBeLessThan(readKernel(padded).current.events.length);
  const reading = (from: Run) => {
    const result = need(HF.step(from, { until: START + 2, inputs: [heard] }));
    const query = {
      perspective: { kind: 'person' as const, observer: 'bora' },
      people: ['bora'],
      select: ['events' as const, 'beliefs' as const],
    };
    const told = result.events.find((event) => event.data.kind === 'claim-told');
    if (!told) throw new Error('Missing told claim');
    return { query, told: told.id };
  };
  const { query, told } = reading(padded);
  const all = need(HF.inspect(padded, query)).events;
  const suffix = need(HF.inspect(padded, { ...query, afterEvent: told })).events;
  expect(all.filter((e) => e.data.kind === 'claim-heard')).toHaveLength(2);
  expect(suffix).toStrictEqual(all.slice(all.findIndex((e) => e.id === told) + 1));
  expect(reading(other).told).toBe(told);
  // Reading after the claim checks that this person could see it: that joins the request and its receipt.
  for (const later of [other, cut(other), cut(padded)])
    expect(need(HF.inspect(later, { ...query, afterEvent: told }))).toStrictEqual(
      need(HF.inspect(padded, { ...query, afterEvent: told })),
    );

  // Extending the tail to a second request can uncover an earlier told claim.
  // The original request must still be retained in that case.
  const record = readKernel(padded);
  const first = record.current.events.find(
    (e) => e.data.kind === 'communication-requested' && e.data.request.id === request.id,
  );
  const claim = record.current.events.find((e) => e.id === told);
  if (first?.data.kind !== 'communication-requested' || claim?.data.kind !== 'claim-told')
    throw new Error('Missing communication evidence');
  const events: RunEvent[] = [
    filler,
    first,
    { ...first, id: 'ask:2', data: { ...first.data, request: { ...first.data.request, id: 'second' } } },
    claim,
    ...Array.from({ length: RECENT_LIMIT }, (_, i) => ({ ...filler, id: `pad:${i}` })),
    { ...claim, id: 'told:2', data: { ...claim.data, deliveryRequestId: 'second' } },
  ];
  const extended = recentParts({ ...record, current: { ...record.current, events, pending: [] } });
  expect(extended.events).toEqual(events.slice(1));
});

test('a repeated input is still refused while its receipt is kept', () => {
  const other = cut(run);
  const queued = arrival('deniz', 'Deniz', CUT + 21 * HOUR);
  const again = (target: Run) => HF.step(target, { until: CUT + DAY, inputs: [queued] });
  expect(again(other)).toStrictEqual(again(run));
  expect(again(other).ok).toBe(false);
});

test('control: the newest transaction has to stay', () => {
  const parts = recentParts(readKernel(run));
  expect(parts.history.map((entry) => entry.ordinal)).toEqual([readKernel(run).history?.length]);
  const bare = cut(run);
  readKernel(bare).history = null;
  expect(() => serve(bare, structuredClone(host), book, CUT + DAY, [], reached)).toThrow();
});
