/** Did Rowan see Senna cut the hinge? See joinery.ts for supervised work. */
import { strict as assert } from 'node:assert';
import {
  createPerson,
  createRun,
  type Input,
  inspect,
  type PerceptData,
  step,
} from '@adam0white/human-framework';
import { authoredPerson, exampleSpec, MINUTE, need, START } from './minimal.ts';

const person = 'rowan';
const teacher = 'senna'; // A visiting joiner outside this run.
const skill = 'joinery';
const domain = 'motor';
const level = 0.84;
const durationMs = 15 * MINUTE;
const evidenceId = 'first-hinge';
const source = { type: 'host', id: 'world' } as const;

// Pick one input for the lesson. Keep the same id even if delivery is retried.
function lesson(choice: 'watched' | 'quiet' | 'busy'): Input {
  const base = { id: 'rowan-first-hinge', at: START, source };
  if (choice === 'watched') {
    return {
      ...base,
      kind: 'skill.witnessed',
      payload: { person, evidenceId, teacher, skill, domain, durationMs, modelLevel: level },
    };
  }
  // Seeing the cut is uncertain. Let it compete with other events in this delivery.
  const scene: PerceptData = {
    id: 'cut',
    occurredAt: START,
    channel: 'saw',
    kind: 'work',
    salience: 0.4,
    summary: 'Senna cuts a wooden hinge.',
    actorId: teacher,
    near: true,
    claims: [],
    norms: [],
    advice: [],
    consequences: [],
    withdrawConsequences: [],
    witnesses: [],
    reports: [],
    provenance: [evidenceId],
  };
  // The cut requires detail. Omitting signal allows any positive sight for coarse details.
  const percepts: PerceptData[] = [
    { ...scene, signal: { clarity: 1, minimum: 0.6 }, demonstrates: { skill, level, durationMs, domain } },
  ];
  if (choice === 'busy') {
    for (let i = 0; i < 6; i++) {
      percepts.push({
        ...scene,
        id: `arrival-${i}`,
        actorId: `visitor-${i}`,
        salience: 0.7,
        kind: 'arrival',
        provenance: [`ferry-${i}`],
        summary: 'A passenger steps off the ferry.',
      });
    }
  }
  return { ...base, kind: 'observation.received', payload: { person, evidenceId, percepts } };
}

function watch(state: 'awake' | 'asleep' | 'injured' | 'down', input: Input) {
  const spec = exampleSpec();
  spec.definitions.skills = [{ id: skill, label: 'Joinery', domain }];
  const run = need(createRun(spec));
  const rowan = authoredPerson(person, 'Rowan');
  rowan.state.skills = [{ id: skill, level: 0.18, practicedMs: 0, lastPracticed: START }];
  const body = rowan.state.body;
  if (state === 'asleep')
    Object.assign(body, { asleep: true, since: START - 60 * MINUTE, sleepPressure: 0.8 });
  if (state === 'injured')
    body.injuries = [{ id: 'eyes', part: 'eyes', severity: 1, healRatePerDay: 0, since: START }];
  if (state === 'down') body.downed = { since: START, reason: 'fallen' };
  need(createPerson(run, rowan));

  const result = need(step(run, { until: START, inputs: [input] }));
  const own = need(
    inspect(run, {
      perspective: { kind: 'person', observer: person },
      people: [person],
      select: ['skills'],
    }),
  ).people[0];
  assert(own?.kind === 'self');
  const skills = own.parts[0];
  assert(skills?.select === 'skills');
  const reading = skills.value.find((s) => s.id === skill);
  assert(reading);
  assert.equal(reading.practicedMs, 0);
  const rows = result.learning ?? [];
  assert.equal(rows.length, reading.competence > 0.18 ? 1 : 0);
  if (rows.length) {
    const row = rows[0];
    assert(row?.kind === 'witness' && row.teacher === teacher && row.practicedMsDelta === 0);
    assert.equal(row.after, reading.competence);
  }
  return reading.competence;
}

const witnessed = watch('awake', lesson('watched'));
assert(witnessed > 0.18);
assert.equal(watch('awake', lesson('quiet')), witnessed);
assert.equal(watch('down', lesson('quiet')), witnessed);
assert.equal(watch('awake', lesson('busy')), 0.18);
assert.equal(watch('asleep', lesson('quiet')), 0.18);
assert.equal(watch('injured', lesson('quiet')), 0.18);
console.log('Watching taught Rowan a little. Missing the cut taught nothing. Neither added practice time.');
