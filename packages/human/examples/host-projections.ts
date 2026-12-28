/** Public package example. A host supplies facts. Each projection is detached. */
import { strict as assert } from 'node:assert';
import {
  createPerson,
  createRun,
  DEFAULT_NORMS,
  exportRun,
  inspect,
  NARRATION_TEMPLATES,
  wordingIssue,
} from '@adam0white/human-framework';
import { type CalendarDay, canonicalTickInputs, eidPrayer } from '@adam0white/human-framework/authoring';
import {
  comparePlans,
  considerWork,
  heardSpeech,
  inferBeliefs,
  matchAppointments,
  negotiationAt,
  newExperience,
  readExperience,
  rememberExperience,
  speak,
  workWindow,
} from '@adam0white/human-framework/experience';
import { projectPortablePerson, validatePortablePerson } from '@adam0white/human-framework/portable';
import { authoredPerson, DAY, exampleSpec, MINUTE, need, START } from './minimal.ts';

const spec = exampleSpec();
assert.equal(
  wordingIssue({
    ...spec.definitions.lexicon,
    wordings: { 'decision.act': NARRATION_TEMPLATES['decision.act'] },
  }),
  undefined,
);
assert.equal(
  wordingIssue({ ...spec.definitions.lexicon, wordings: { 'decision.act': ['{missing}'] } })?.code,
  'invalid-schema',
);
const run = need(createRun(spec));
need(createPerson(run, authoredPerson('ada', 'Ada')));
const view = need(inspect(run, { perspective: { kind: 'host' }, people: ['ada'], select: ['community'] }));
assert.equal(view.people[0]?.parts[0]?.select, 'community');
const archive = exportRun(run);
const passport = projectPortablePerson({
  castId: 'ada',
  castRevision: '1',
  engine: archive.engine.package.split('@').at(-1) || '',
  game: 'village',
  person: archive.current.people.ada,
  history: [],
});
assert.equal(validatePortablePerson(passport).castId, 'ada');

const eid = DEFAULT_NORMS.find((n) => n.id === 'eid-prayer');
assert.ok(eid);
const day: CalendarDay = {
  dayIndex: 0,
  start: 0,
  windows: [],
  eid: {
    from: START + 90 * MINUTE,
    until: START + 180 * MINUTE,
    normId: eid.id,
    provenance: structuredClone(eid.provenance),
  },
};
assert.equal(eidPrayer(day)?.from, START + 90 * MINUTE);
const trade = rememberExperience(newExperience(START), START, 'apprenticeship', {
  kind: 'credential',
  skill: 'carpentry',
  issuer: 'workshop',
  status: 'issued',
  until: START + 480 * MINUTE,
});
const result = comparePlans({
  now: START,
  facts: trade.credentials.map((c) => c.skill),
  goal: 'shelter',
  reward: 8,
  costPerHour: 1,
  deadline: START + 60 * MINUTE,
  steps: [
    {
      id: 'repair',
      requires: ['carpentry'],
      grants: ['shelter'],
      durationMs: 30 * MINUTE,
      chance: 1,
      cost: 1,
    },
  ],
});
assert.equal(result.decision, 'act');
assert.equal(result.selected?.steps[0]?.id, 'repair');
const ferry = rememberExperience(trade, START, 'ferry-book', {
  kind: 'rule',
  rule: 'dock',
  given: [{ prop: 'flood', value: false }],
  conclude: { prop: 'berth', value: true },
  confidence: 0.75,
});
const claims = inferBeliefs(ferry, [{ prop: 'flood', credence: 0.1 }]);
assert.equal(claims.find((c) => c.prop === 'berth')?.status, 'true');
// Both people must make time. A meeting does not itself settle a trade.
const interval = { from: START, until: START + 30 * MINUTE };
const schedule = matchAppointments({
  durationMs: 15 * MINUTE,
  proposers: [{ ...interval, person: 'ada', ranked: ['bora'] }],
  hosts: [{ ...interval, person: 'bora', ranked: ['ada'] }],
});
const meeting = schedule.pairs[0];
assert.ok(meeting);
const expected = [
  { sender: 'ada', sequence: 0 },
  { sender: 'bora', sequence: 0 },
];
const arrivals = expected.map((k) => ({ ...k, tick: 5, payload: 'present' })).reverse();
assert.equal(canonicalTickInputs(5, arrivals.slice(0, 1), expected), undefined);
const ready = canonicalTickInputs(5, arrivals, expected);
assert.ok(ready);
const participants = ready.map((x) => x.sender);
assert.deepEqual(participants, ['ada', 'bora']);
const started = { participants, until: meeting.until, messages: [] };
const offer = speak(started, 'ada', START, 'price', { kind: 'offer', terms: 'repair-for-two' });
assert.deepEqual(heardSpeech(offer, 'bora', START), []);
const heard = speak(offer, 'bora', START + MINUTE, 'read', { kind: 'heard', message: 'price' });
assert.equal(negotiationAt(heard, START + MINUTE).state, 'open');
const deal = speak(heard, 'bora', START + 2 * MINUTE, 'accept', { kind: 'promise', offer: 'price' });
assert.equal(negotiationAt(deal, meeting.until).state, 'agreed');
assert.equal(heardSpeech(deal, 'bora', meeting.until)[0]?.id, 'price');

// In a separate household, Bora asks Ada which shift she wants. Only Ada
// compares these readings. A previous repair gave her actual practice.
const trained = rememberExperience(trade, START, 'bench', {
  kind: 'practice',
  action: 'repair',
  outcome: 1,
  difficulty: 0.7,
  danger: 0,
});
const shift = {
  requester: 'bora',
  actionId: 'repair',
  durationMs: 60 * MINUTE,
  availableMs: 60 * MINUTE,
  effort: 1,
  focus: 0.8,
  benefit: 0.24,
  cost: 0.1,
  outsideOption: 0.1,
};
const choice = ['carry', 'repair']
  .map((actionId) => ({ actionId, ...considerWork(trained, { ...shift, actionId }) }))
  .filter((answer) => answer.decision === 'accept')
  .sort((a, b) => b.margin - a.margin)[0];
assert.equal(choice?.actionId, 'repair');

// Ada plans to attend the gathering and to take someone home afterwards.
// She could still do a short job first. The time alone cannot accept a job.
assert.ok(day.eid);
const protectedTime = [
  { ...day.eid, priority: 'commitment' },
  { from: START + 170 * MINUTE, until: START + 205 * MINUTE, priority: 'care' },
] as const;
const window = workWindow({
  now: START + 45 * MINUTE,
  until: START + 300 * MINUTE,
  durationMs: shift.durationMs,
  protectedTime,
});
assert.equal(
  considerWork(readExperience(trained, START + 45 * MINUTE), { ...shift, ...window }).reason,
  'commitment',
);
assert.equal(window.nextAt, START + 205 * MINUTE);

const quiet = {
  thermal: 0,
  protein: 1,
  variety: 1,
  sleepQuality: 1,
  workload: 0,
  noise: 0,
  danger: 0,
  autonomy: 1,
  companionship: 1,
};
const busy = rememberExperience(trained, START, 'night-shifts', {
  kind: 'conditions',
  conditions: { ...quiet, sleepQuality: 0.2, workload: 1 },
});
const week = 7 * DAY;
const tired = readExperience(busy, START + week);
assert.equal(considerWork(tired, shift).reason, 'strain');
const breakTime = rememberExperience(tired, tired.at, 'leave', { kind: 'conditions', conditions: quiet });
const rested = readExperience(breakTime, breakTime.at + week);
assert.equal(considerWork(rested, shift).decision, 'accept');
const pressed = rememberExperience(rested, rested.at, 'threat', {
  kind: 'encounter',
  other: 'bora',
  help: 0,
  control: 1,
  repaired: 0,
});
assert.equal(considerWork(pressed, shift).decision, 'decline');
console.log('Packed projections passed.');
