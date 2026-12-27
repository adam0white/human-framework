/** Same history, same opening. Only the cue changes. */
import { expect, test } from 'vitest';
import {
  experienceTerms,
  exportRun,
  type Input,
  type RecollectionQuery,
  readExperience,
  recollect,
  replay,
  restoreRun,
  step,
} from '../src/index.ts';
import {
  actionRequest,
  actor,
  authoredPerson,
  DAY,
  exampleOffers,
  exampleSpec,
  need,
  openingInputs,
  START,
  setup,
} from './support.ts';

function day(salience = 0.5) {
  const p = authoredPerson('ada', 'Ada');
  const job = {
    kind: 'outcome',
    action: 'work',
    actorId: 'ada',
    tags: [],
    basis: { kind: 'authored' as const, author: 'world' },
    provenance: ['daybook'],
  };
  p.biography = [
    {
      ...job,
      id: 'e0',
      at: START - 5000,
      placeId: 'pier',
      summary: 'I unloaded the boat at the pier. I was proud of my work.',
      salience,
      valence: 1,
    },
    {
      ...job,
      id: 'e1',
      at: START - 1000,
      placeId: 'locks',
      summary: 'A rope slipped at the locks.',
      salience: 1,
      valence: -1,
    },
  ];
  const spec = exampleSpec();
  spec.world.facts = ['pier', 'locks'].map((subject) => ({
    id: `fact-${subject}`,
    subject,
    predicate: 'open',
    value: true,
    at: START,
    provenance: { source: 'world', evidenceId: `open-${subject}` },
  }));
  return setup([p], spec);
}
const recall = (cue: RecollectionQuery['cue'], n = 1): Input<'experience.received'> => ({
  kind: 'experience.received',
  source: { type: 'host', id: 'world' },
  at: START,
  id: `recall-${n}`,
  payload: {
    person: 'ada',
    evidenceId: `prompt-${n}`,
    experience: { kind: 'recollection', episode: 'e0', cue },
  },
});
function choose(...cues: RecollectionQuery['cue'][]) {
  return offered(0.5, ...cues);
}
function offered(salience: number, ...cues: RecollectionQuery['cue'][]) {
  const run = day(salience),
    before = actor(run);
  const memories = cues.map(recall);
  const offers = exampleOffers('ada', ['wait', 'work']);
  if (!offers[1]) throw Error('No job');
  offers[1].place = 'pier';
  const choice = actionRequest(
    need(step(run, { until: START, inputs: [...memories, ...openingInputs([{ id: 'ada', offers }])] })),
    'start',
  );
  const after = actor(run);
  const record = exportRun(run);
  expect(need(replay(record)).fullHash).toEqual(record.hashes.full);
  expect(actor(need(restoreRun(record))).experience.recollections).toEqual(after.experience.recollections);
  return { choice: choice.offerId, before, after, row: after.experience.recollections[0] };
}
test('an action cue retrieves a competing episode while a specific location disambiguates', () => {
  const mistaken = choose('action');
  expect(mistaken.row).toMatchObject({ episode: 'e0', retrieved: 'e1', place: 'pier', valence: -1 });
  expect(mistaken.choice).toBe('wait');
  const exact = choose('place');
  expect(exact.row).toMatchObject({ episode: 'e0', retrieved: 'e0', valence: 1 });
  expect(exact.choice).toBe('work');
  const faint = offered(0.1, 'place');
  expect(faint.row).toMatchObject({ episode: 'e0', retrieved: 'e0', valence: 1 });
  expect(faint.choice).toBe('wait');
});
test('rehearsal strengthens the retrieved trace. A record corrects the association without rewriting either event', () => {
  const once = choose('action'),
    twice = choose('action', 'action');
  expect(twice.row?.clarity).toBeGreaterThan(once.row?.clarity ?? 1);
  const { before, after, row, choice } = choose('action', 'record');
  expect(row).toMatchObject({ episode: 'e0', retrieved: 'e0', cue: 'record', clarity: 1, valence: 1 });
  expect(choice).toBe('work');
  expect(after.experience.recollections).toHaveLength(1);
  for (const [i, e] of after.memory.episodes.entries()) {
    expect(e.summary).toBe(before.memory.episodes[i]?.summary);
    expect(e.valence).toBe(before.memory.episodes[i]?.valence);
  }
  expect(after.memory.beliefs).toEqual(before.memory.beliefs);
  expect(after.memory.expectations).toEqual(before.memory.expectations);
  const later = readExperience(after.experience, START + 21 * DAY);
  const term = (place: string) =>
    experienceTerms(later, { actionId: 'work', effort: 0, focus: 0, place }).recollection;
  expect(term('locks')).toBe(0);
  expect(term('pier')).toBeCloseTo(0.11);
});
test('absent and future memories fail without admitting a new event', () => {
  const run = day(),
    before = exportRun(run),
    bad = recall('action');
  if (bad.payload.experience.kind !== 'recollection') throw Error('Missing cue');
  bad.payload.experience.episode = 'e99';
  expect(step(run, { until: START, inputs: [bad] }).ok).toBe(false);
  expect(exportRun(run)).toEqual(before);
  const memory = actor(run).memory;
  expect(() =>
    recollect([], memory, { kind: 'recollection', episode: 'e0', cue: 'action' }, START - 2000, 'prompt'),
  ).toThrow();
});
