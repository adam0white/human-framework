/** Rowan walked with Senna to the ferry. They have fifteen minutes at the mill.
 * Rowan can watch Senna cut a hinge, cut one alone, or ask for guidance.
 * Solo and guided work differ only in the instruction on Rowan's receipt.
 */
import { strict as assert } from 'node:assert';
import {
  createPerson,
  createRun,
  type DeepReadonly,
  type Input,
  inspect,
  type Offer,
  type StepResult,
  step,
} from '@adam0white/human-framework';
import {
  authoredPerson,
  exampleOffers,
  exampleSpec,
  freshHost,
  MINUTE,
  need,
  openingInputs,
  resolveRequest,
  START,
} from './minimal.ts';

const durationMs = 15 * MINUTE;
const end = START + durationMs;
const skill = 'joinery';
const teacher = 'senna';
const person = 'rowan';
const level = 0.84;
const source = { type: 'host', id: 'world' } as const;

function job(who: string, watching = false): Offer {
  const [base] = exampleOffers(who, ['work']);
  assert(base);
  const id = watching ? 'watch' : 'cut';
  const demands = { ...base.demands, focus: 0.5 };
  if (!watching) demands.skill = { id: skill, difficulty: 0.3, domain: 'motor' };
  return {
    ...base,
    id,
    actionId: id,
    label: watching ? 'watch the joiner' : 'cut a hinge',
    demands,
    durationMs,
    place: 'mill',
  };
}

function morning(choice: 'watch' | 'alone' | 'guided') {
  const spec = exampleSpec(7);
  spec.definitions.skills = [{ id: skill, label: 'Joinery', domain: 'motor' }];
  spec.definitions.actions = [job(person), job(person, true)].map(({ id, label, demands, tags, norms }) => ({
    id,
    label,
    demands,
    tags,
    norms,
  }));
  const run = need(createRun(spec));
  for (const actor of [authoredPerson(person, 'Rowan'), authoredPerson(teacher, 'Senna')]) {
    actor.state.skills = [
      { id: skill, level: actor.id === teacher ? level : 0.18, practicedMs: 0, lastPracticed: START },
    ];
    need(createPerson(run, actor));
  }
  // Read the learner's own skill, independently of the host's learning receipts.
  function read() {
    const view = need(
      inspect(run, {
        perspective: { kind: 'person', observer: person },
        people: [person],
        select: ['skills'],
      }),
    );
    const [self] = view.people;
    assert(self?.kind === 'self');
    const [part] = self.parts;
    assert(part?.select === 'skills');
    const value = part.value.find((s) => s.id === skill);
    assert(value);
    return value;
  }

  const learner = job(person, choice === 'watch');
  const joiner = job(teacher);
  const jobs = [learner, joiner].map((offer) => ({ id: offer.person, offers: [offer] }));
  const book = new Map(jobs.map(({ id, offers }) => [id, offers]));
  const host = freshHost();
  function answer(frame: DeepReadonly<StepResult>) {
    assert(frame.boundary.type === 'world-required');
    const seen = new Set<string>();
    return [...frame.boundary.requests]
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
      .map((q) => resolveRequest(host, q, book, seen));
  }
  // Close the offers before either adult can start a second hinge.
  const close = jobs.map(
    ({ id }): Input => ({
      id: `close-${id}`,
      source,
      at: end - 1,
      kind: 'offers.received',
      payload: { person: id, revision: 2, offers: [] },
    }),
  );
  const start = need(step(run, { until: end, inputs: [...openingInputs(jobs), ...close] }));
  const finish = need(step(run, { until: end, inputs: answer(start) }));
  assert.equal(finish.at, end);
  const before = read();
  const inputs = answer(finish);
  function completed(offer: Offer) {
    const entry = inputs.find((i) => i.kind === 'action.resolved' && i.payload.person === offer.person);
    assert(entry?.kind === 'action.resolved');
    const outcome = entry.payload.outcome;
    assert(
      outcome?.actionId === offer.id &&
        outcome.status === 'completed' &&
        outcome.start === START &&
        outcome.end === end,
    );
    return outcome;
  }
  const mine = completed(learner);
  completed(joiner);
  if (choice === 'guided') {
    mine.actual.practice = { instruction: { teacherId: teacher, level } };
  }
  if (choice === 'watch') {
    inputs.push({
      id: 'hinge',
      at: end + 1,
      source,
      kind: 'skill.witnessed',
      payload: {
        person,
        teacher,
        skill,
        durationMs,
        domain: 'motor',
        modelLevel: level,
        evidenceId: 'first-hinge',
      },
    });
  }
  // Only pending resolutions can enter the finishing instant. Report the
  // demonstration one millisecond later, in the same transaction.
  const result = need(step(run, { until: end + 1, inputs }));
  assert(result.boundary.type === 'until');
  const after = read();
  const noon = need(step(run, { until: START + 300 * MINUTE, inputs: [] }));
  assert(noon.boundary.type === 'until');
  const later = read();
  assert.equal(later.practicedMs, after.practicedMs);
  assert(later.competence < after.competence);
  // Only Rowan's receipt describes Rowan's learning. Senna has a receipt of her own.
  assert.equal(result.learning?.length, 2);
  const own = (result.learning ?? []).filter((r) => r.person === person && r.skill === skill);
  const minutes = own.reduce((sum, r) => sum + r.practicedMsDelta, 0) / MINUTE;
  assert.equal(own.length, 1); // This particular lesson has only one change per person.
  const [row] = own;
  assert(row && row.at === after.lastPracticed);
  if (choice === 'watch') {
    assert(row.kind === 'witness' && row.teacher === teacher && row.evidenceId === 'first-hinge');
  } else {
    assert(row.kind === 'practice' && row.status === 'completed' && row.evidenceId === mine.evidenceId);
    assert.equal(row.guided, choice === 'guided');
    assert.equal(row.teacher, choice === 'guided' ? teacher : undefined);
  }
  assert.equal(row.practicedMsDelta, after.practicedMs - before.practicedMs);
  assert.equal(noon.learning, undefined);
  // Allow one millisecond of forgetting between the separate readings.
  assert(Math.abs(row.before - before.competence) < 1e-9);
  assert(Math.abs(row.after - after.competence) < 1e-9);
  return { choice, minutes, atFerry: after.competence, atNoon: later.competence };
}

const watch = morning('watch'),
  alone = morning('alone'),
  guided = morning('guided');
assert.equal(watch.minutes, 0);
assert.equal(alone.minutes, 15);
assert.equal(guided.minutes, alone.minutes);
assert(watch.atFerry > 0.18 && alone.atFerry > watch.atFerry && guided.atFerry > alone.atFerry);
console.table(
  [watch, alone, guided].map(({ choice, minutes, atFerry, atNoon }) => ({
    choice,
    minutes,
    atFerry: atFerry.toFixed(6),
    atNoon: atNoon.toFixed(6),
  })),
);
