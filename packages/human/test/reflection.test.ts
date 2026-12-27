/** A year, a remembered act, an unrealized idea, a dream and a heard joke
 * leave different evidence. Exercise the public host boundary. */
import { expect, test } from 'vitest';
import {
  exportRun,
  type Humour,
  type Input,
  imagineScenes,
  inspect,
  lifeStory,
  newExperience,
  rememberExperience,
  replay,
  step,
} from '../src/index.ts';
import { actor, authoredPerson, DAY, exampleSpec, MINUTE, need, START, setup } from './support.ts';

function past() {
  const ada = authoredPerson('ada', 'Ada');
  const episode = {
    actorId: 'ada',
    kind: 'outcome',
    tags: ['completed'],
    basis: { kind: 'authored' as const, author: 'world' },
    provenance: ['diary'],
    valence: 0.65,
  };
  ada.biography = [
    {
      ...episode,
      id: 'e0',
      at: START - 2 * DAY,
      placeId: 'quay',
      action: 'work',
      summary: 'I repaired the boat.',
      salience: 0.8,
    },
    {
      ...episode,
      id: 'e1',
      at: START - DAY,
      placeId: 'yard',
      action: 'wait',
      summary: 'I sat by a broken cart.',
      salience: 0.7,
    },
    {
      ...episode,
      id: 'e2',
      at: START - 1,
      placeId: 'shed',
      action: 'wait',
      summary: 'I missed the bell.',
      salience: 1,
      tags: ['failed'],
      valence: -0.5,
    },
  ];
  const spec = exampleSpec();
  spec.world.facts = ['quay', 'yard', 'shed'].map((subject) => ({
    id: `location-${subject}`,
    subject,
    predicate: 'open',
    value: true,
    at: START,
    provenance: { source: 'world', evidenceId: `loc-${subject}` },
  }));
  return setup([ada], spec);
}
test('a variation uses two completed acts, excludes failure and suppresses familiar combinations', () => {
  const r = past(),
    a = actor(r),
    before = exportRun(r).hashes.full;
  const idea = imagineScenes(a, START);
  expect(idea.dream).toBeNull();
  expect(idea.variations).toContainEqual({
    mode: 'variation',
    action: 'work',
    place: 'yard',
    sources: ['e0', 'e1'],
  });
  expect(idea.variations.some((q) => q.sources.includes('e2'))).toBe(false);
  const actual = need(
    inspect(r, { perspective: { kind: 'host' }, people: ['ada'], select: ['imagination'] }),
  );
  expect(actual.people[0]?.parts[0]?.value).toEqual(idea);
  const experience = rememberExperience(a.experience, START, 'held', {
    kind: 'purpose',
    purpose: 'rest',
    actions: ['wait'],
    conflicts: ['work'],
    importance: 1,
  });
  expect(imagineScenes({ ...a, experience }, START).variations.some((q) => q.action === 'work')).toBe(false);
  const memory = { ...a.memory, episodes: a.memory.episodes.map((e) => ({ ...e, placeId: 'yard' })) };
  expect(imagineScenes({ ...a, memory }, START).variations).toEqual([]);
  expect(exportRun(r).hashes.full).toBe(before);
});
test('a dream joins earlier fragments only during sleep without adding autobiography or knowledge', () => {
  const awake = actor(past());
  const sleeping = { ...awake, body: { ...awake.body, asleep: true, since: START - 10 } };
  expect(imagineScenes(sleeping, START).dream).toBeNull();
  const result = imagineScenes(sleeping, START + 45 * MINUTE);
  expect(result.dream).toMatchObject({ mode: 'dream', sources: ['e0', 'e1'] });
  expect(result.variations).toEqual([]);
  expect(
    imagineScenes({ ...sleeping, body: { ...sleeping.body, alive: false } }, START + 45 * MINUTE).dream,
  ).toBeNull();
  expect(awake.memory.episodes).toHaveLength(3);
  expect(awake.memory.beliefs).toEqual([]);
});
test('the yearbook counts declared days once and never fabricates a scene for an uneventful year', () => {
  const r = setup();
  const days = 365;
  need(
    step(r, {
      until: START + days * DAY,
      inputs: [],
      passage: { days, people: [{ person: 'ada', workMs: 0, sleepMs: 480 * MINUTE, effort: 0 }] },
    }),
  );
  const a = actor(r),
    book = lifeStory(a);
  expect(book.routineDays).toBe(days);
  expect(book.days.length).toBeGreaterThan(0);
  expect(book.days.every((d) => d.routine)).toBe(true);
  expect(book.years.reduce((n, y) => n + y.routineDays, 0)).toBe(days - book.days.length);
  const saved = exportRun(r);
  expect(need(replay(saved)).fullHash).toBe(saved.hashes.full);
  need(step(r, { until: START + (days + 1) * DAY, inputs: [] }));
  const ordinary = lifeStory(actor(r));
  expect(ordinary.routineDays).toBe(days);
  expect(ordinary.days.at(-1)?.routine).toBeUndefined();
  expect(book.landmarks).toEqual([]);
  const request = { people: ['ada'], select: ['lifeStory', 'imagination'] as const };
  expect(inspect(r, { ...request, perspective: { kind: 'person', observer: 'ada' } }).ok).toBe(false);
  expect(need(inspect(r, { ...request, perspective: { kind: 'host' } })).people[0]?.parts[0]?.value).toEqual(
    ordinary,
  );
  const source = book.years[0];
  if (!source) throw Error('No retained year');
  const episodes = Array.from({ length: 15 }, (_, i) => ({
    id: `e${i}`,
    day: i,
    summary: `memory ${i}`,
    valence: 0.2,
    salience: i / 16,
  }));
  const aged = lifeStory({
    ...a,
    life: { ...a.life, bornAt: DAY - 365 * 18 * DAY },
    chronicleYears: [{ ...source, episodes }],
  });
  expect(aged.landmarks[0]?.ageAtClose).toBe(17);
  const list = lifeStory({ ...a, chronicleYears: [{ ...source, episodes }] }).landmarks;
  expect(list.map((x) => x.day)).toEqual([0, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
});
const joke: Humour = {
  kind: 'humour',
  motif: 'borrowed-hat',
  safe: true,
  welcome: true,
  surprise: 1,
  understood: 1,
};
function hearing(experience: Humour, n = 1): Input<'experience.received'> {
  return {
    id: `play-${n}`,
    kind: 'experience.received',
    source: { type: 'host', id: 'world' },
    at: START,
    payload: { person: 'ada', experience, evidenceId: `heard-${n}` },
  };
}
test('benign surprise can amuse once. Familiar, unsafe, unwelcome and unresolved material brings no joy', () => {
  const r = setup();
  const joy = () => actor(r).affect.emotions.find((e) => e.id === 'joy')?.intensity ?? 0;
  const before = joy();
  need(step(r, { until: START, inputs: [hearing(joke)] }));
  const laugh = joy();
  expect(laugh).toBeGreaterThan(before);
  const twice = setup();
  need(step(twice, { until: START, inputs: [hearing(joke), hearing(joke, 2)] }));
  expect(actor(twice).affect.emotions.find((e) => e.id === 'joy')?.intensity).toBe(laugh);
  expect(actor(twice).experience.play[0]?.amusement).toBe(0);
  const save = exportRun(twice);
  expect(need(replay(save)).fullHash).toBe(save.hashes.full);
  for (const patch of [{ welcome: false }, { safe: false }, { understood: 0 }, { surprise: 0 }]) {
    const memory = rememberExperience(newExperience(START), START, 'negative', { ...joke, ...patch });
    expect(memory.play[0]?.amusement).toBe(0);
  }
  const recovered = rememberExperience(actor(r).experience, START + 7 * DAY, 'again', joke);
  expect(recovered.play[0]?.amusement).toBeGreaterThan(0);
});
