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
  heardSpeech,
  inferBeliefs,
  matchAppointments,
  negotiationAt,
  newExperience,
  rememberExperience,
  speak,
} from '@adam0white/human-framework/experience';
import { projectPortablePerson, validatePortablePerson } from '@adam0white/human-framework/portable';
import { authoredPerson, exampleSpec, MINUTE, need, START } from './minimal.ts';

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
console.log('Packed projections passed.');
