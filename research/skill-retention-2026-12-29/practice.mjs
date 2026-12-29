// Run with node practice.mjs /path/to/a/built/HF/checkout.
// Imports only the example's public API and helper data. No private state reads.
import { strict as assert } from 'node:assert';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const file = pathToFileURL(
  resolve(process.argv[2] || process.cwd(), 'packages/human/examples/minimal.ts'),
).href;
const {
  operations: { createRun, createPerson, step, inspect, restoreRun, exportRun, replay },
  need,
  freshHost,
  openingInputs,
  exampleOffers,
  exampleSpec,
  authoredPerson,
  DAY,
  MINUTE,
  START,
  resolveRequest,
} = await import(file);
const person = 'nora',
  source = { type: 'host', id: 'world' };
function self(run) {
  const result = need(
    inspect(run, {
      perspective: { kind: 'person', observer: person },
      people: [person],
      select: ['skills'],
    }),
  );
  assert.equal(result.people[0]?.kind, 'self');
  return Object.fromEntries(result.people[0].parts[0].value.map((s) => [s.id, s]));
}
function init(skills, transfers = []) {
  const spec = exampleSpec(),
    author = authoredPerson(person, 'Nora');
  spec.definitions.skills = Object.keys(skills).map((id) => ({ id, label: id, domain: 'motor' }));
  spec.definitions.skillTransfers = transfers;
  author.state.skills = Object.entries(skills).flatMap(([id, value]) =>
    value ? [{ id, practicedMs: 0, lastPracticed: START, ...value }] : [],
  );
  const run = need(createRun(spec));
  need(createPerson(run, author));
  return run;
}
function act(run, skill) {
  const host = freshHost(), revision = 1, start = START, elapsed = 15 * MINUTE;
  const offers = exampleOffers(person, ['work']);
  if (skill) offers[0].demands.skill = { id: skill, domain: 'motor', difficulty: 0.5 };
  const jobs = [{ id: person, offers }];
  const accept = openingInputs(jobs).map((x) => ({
    ...x,
    at: start,
    id: x.id + '-' + revision,
    payload: {
      ...x.payload,
      ...(x.kind === 'offers.received' ? { revision } : { offerRevision: revision }),
    },
  }));
  const response = (frame, stage) => {
    assert.equal(frame.boundary.type, 'world-required');
    assert.equal(frame.boundary.requests.length, 1);
    assert.equal(frame.boundary.requests[0].stage, stage);
    return resolveRequest(host, frame.boundary.requests[0], new Map([[person, offers]]), new Set());
  };
  const until = start + elapsed;
  const startReceipt = response(need(step(run, { until: start, inputs: accept })), 'start');
  const active = need(step(run, { until: start, inputs: [startReceipt] }));
  assert(!active.learning);
  const close = {
    id: 'close-' + revision,
    at: start + 1,
    source,
    kind: 'offers.received',
    payload: { person, revision: revision + 1, offers: [] },
  };
  const request = need(step(run, { until, inputs: [close] }));
  assert(!request.learning);
  const settle = response(request, 'finish');
  const before = self(run);
  const settled = need(step(run, { until, inputs: [settle] }));
  assert.equal(settled.at, until);
  const after = self(run);
  for (const r of settled.learning ?? []) {
    assert.equal(r.person, person);
    assert.equal(r.at, until);
    if (before[r.skill]) assert.equal(r.before, before[r.skill].competence);
    assert.equal(r.after, after[r.skill].competence);
    assert.equal(r.practicedMsDelta, after[r.skill].practicedMs - (before[r.skill]?.practicedMs ?? 0));
  }
  const save = exportRun(run);
  const restored = need(restoreRun(JSON.parse(JSON.stringify(save))));
  assert.deepEqual(self(restored), after);
  assert.equal(need(replay(save)).fullHash, save.hashes.full);
  return { before, after, learning: settled.learning ?? [], end: settled.at, restored };
}

const engine = exportRun(need(createRun(exampleSpec()))).engine;
const receipts = !engine.package.endsWith('@5.1.3');
function retain(skill, fraction) {
  const hour = 60 * MINUTE;
  const run = init(
    {
      joinery: { level: 0.52, practicedMs: 40 * hour },
      turning: { level: 0.8, practicedMs: 200 * hour, lastPracticed: START - 180 * DAY },
    },
    fraction === null ? [] : [{ from: 'joinery', to: 'turning', fraction }],
  );
  const { before, after, learning, end, restored } = act(run, skill);
  const read = [before.turning.competence, after.turning.competence];
  for (const [days, total] of [
    [1, 1],
    [6, 7],
  ]) {
    const until = end + total * DAY;
    const result = need(
      step(restored, {
        until,
        inputs: [],
        passage: { days, people: [{ person, sleepMs: 8 * hour, workMs: 0, effort: 0 }] },
      }),
    );
    assert.equal(result.at, until);
    assert(!result.learning);
    read.push(self(restored).turning.competence);
  }
  const saved = exportRun(restored);
  assert.equal(need(replay(saved)).fullHash, saved.hashes.full);
  const changed = self(restored).turning.practicedMs - before.turning.practicedMs;
  assert.equal(changed, skill === 'turning' ? 15 * MINUTE : 0);
  return { kind: learning.find((r) => r.skill === 'turning')?.kind ?? null, read, changed };
}
const unskilled = retain(null, null);
const control = retain('joinery', null);
const zero = retain('joinery', 0);
const transfer = retain('joinery', 0.2);
const direct = retain('turning', null);
assert.deepEqual(unskilled, control);
if (receipts) {
  assert.deepEqual(zero, control);
  assert.equal(transfer.kind, 'transfer');
  assert.equal(direct.kind, 'practice');
}
for (const job of [transfer, direct]) {
  assert.equal(job.read[0], control.read[0]);
  assert(job.read[1] > control.read[1]);
}
console.log(
  JSON.stringify({ engine, turning: { control, zero, transfer, direct } }, null, 2),
);
if (receipts || process.argv.includes('--expect-monotone')) {
  const reversals = [];
  for (const [kind, job] of Object.entries({ transfer, direct }))
    for (const i of [2, 3])
      if (job.read[i] < control.read[i])
        reversals.push({ kind, days: i === 2 ? 1 : 7, actual: job.read[i], control: control.read[i] });
  assert.deepEqual(reversals, [], 'A positive lesson lowered retained competence');
}
