/** The host supplies one repeated routine. Fast rhythms stay at their
 * reported phase while slow faculties and real scheduled evidence advance. */
import { expect, test } from 'vitest';
import { pregnancyWeeks } from '../src/family/family.ts';
import * as HF from '../src/index.ts';
import { courtshipStage, inMourning } from '../src/partnering/partnering.ts';
import { archiveHashes } from '../src/run-archive.ts';
import { packHistory } from '../src/run-history.ts';
import { numericalPerson, numericalSpec } from './run-numerical-fixture.ts';
import {
  actor,
  authoredPerson,
  DAY,
  exampleOffers,
  exampleSpec,
  freshHost,
  MINUTE,
  need,
  openingInputs,
  START,
  serve,
  setup,
} from './support.ts';

const HOUR = 60 * MINUTE;
const rest = { person: 'ada', workMs: 0, sleepMs: 8 * HOUR, effort: 0 };
const work = {
  ...rest,
  workMs: 7 * HOUR,
  effort: 0.6,
  practice: { skill: 'clay', durationMs: HOUR, difficulty: 0.5, quality: 0.7 },
};
function batch(days: number, people: HF.TimePassage['people'] = [rest], at = START): HF.StepBatch {
  return { until: at + days * DAY, inputs: [], passage: { days, people } };
}
function workshop(health?: number) {
  const spec = exampleSpec();
  spec.definitions.skills = ['clay', 'wood'].map((id) => ({ id, label: id, domain: 'motor' as const }));
  const potter = authoredPerson('ada', 'Ada');
  if (health !== undefined) potter.state.body.health = health;
  potter.state.skills = ['clay', 'wood'].map((id) => ({
    id,
    level: 0.4,
    practicedMs: HOUR,
    lastPracticed: START,
  }));
  return setup([potter], spec);
}

test('a zero transfer leaves the other skill on its original forgetting curve', () => {
  const trace = (fraction?: number) => {
    const spec = exampleSpec();
    spec.definitions.skills = ['clay', 'wood'].map((id) => ({ id, label: id, domain: 'motor' as const }));
    if (fraction !== undefined) spec.definitions.skillTransfers = [{ from: 'clay', to: 'wood', fraction }];
    const potter = authoredPerson('ada', 'Ada');
    potter.state.skills = [{ id: 'wood', level: 0.9, practicedMs: 0, lastPracticed: START - 180 * DAY }];
    const run = setup([potter], spec);
    const result = need(HF.step(run, batch(1, [work])));
    need(HF.step(run, batch(1, [rest], result.at)));
    const person = need(
      HF.inspect(run, { perspective: { kind: 'host' }, people: ['ada'], select: ['skills'] }),
    ).people[0];
    if (person?.kind !== 'host') throw new Error('missing retained competence');
    const skills = person.parts.find((p) => p.select === 'skills');
    if (skills?.select !== 'skills') throw new Error('missing skill reading');
    return { changes: result.learning, nextDay: skills.value.find((s) => s.id === 'wood') };
  };
  const control = trace();
  expect(control.nextDay?.lastPracticed).toBe(START - 180 * DAY);
  expect(trace(0)).toStrictEqual(control);
  expect(trace(Number.MIN_VALUE)).toStrictEqual(control);
});

test('a fall due at admission needs ordinary time and cannot earn a day of practice', () => {
  const run = workshop(0.299);
  const before = HF.exportRun(run);
  expect(HF.step(run, batch(1, [work])).ok).toBe(false);
  expect(HF.exportRun(run)).toStrictEqual(before);
  need(HF.step(run, { until: START + 1, inputs: [] }));
  expect(actor(run).body.downed?.since).toBe(START);
  expect(actor(run).skills.clay?.practicedMs).toBe(HOUR);
  expect(HF.step(run, batch(1, [work], START + 1)).ok).toBe(false);
});

test('ten days equal two fives at a non-midnight anchor, including after ordinary time resumes', () => {
  const a = workshop(),
    b = HF.forkRun(a);
  const events = need(HF.step(a, batch(10, [work]))).events;
  const first = need(HF.step(b, batch(5, [work])));
  const second = need(HF.step(b, batch(5, [work], first.at)));
  expect(events).toStrictEqual([...first.events, ...second.events]);
  const checkpoint = HF.exportRun(a);
  const person = actor(a);
  expect(person.now).toBe(START + 10 * DAY);
  expect(person.character.agedTo).toBe(person.now);
  expect(person.body.fitness).toBeGreaterThan(0.5);
  expect(person.skills.clay?.practicedMs).toBe(11 * HOUR);
  expect(person.skills.clay?.level).toBeGreaterThan(0.4);
  expect(person.skills.wood?.practicedMs).toBe(HOUR);
  expect(person.skills.wood?.lastPracticed).toBe(START);
  const reading = need(HF.inspect(a, { perspective: { kind: 'host' }, people: ['ada'], select: ['skills'] }))
    .people[0];
  if (reading?.kind !== 'host') throw new Error('missing retained competence');
  const skills = reading.parts.find((p) => p.select === 'skills');
  if (skills?.select !== 'skills') throw new Error('missing skill reading');
  expect(skills.value.find((s) => s.id === 'wood')?.competence).toBeLessThan(0.4);
  const equal = () => {
    const one = HF.exportRun(a).current,
      two = HF.exportRun(b).current;
    // Transaction count necessarily differs. The resumed people and RNG must agree exactly.
    expect(one.people).toStrictEqual(two.people);
    expect(one.continuations).toStrictEqual(two.continuations);
    expect(one.ownerClocks).toStrictEqual(two.ownerClocks);
    expect(one.queue).toStrictEqual(two.queue);
    expect(one.rng).toStrictEqual(two.rng);
  };
  equal();
  const archived = need(HF.restoreRun(checkpoint));
  const copy = HF.exportRunCopy(a);
  expect(HF.verifyRunCopy(copy).ok).toBe(true);
  const copied = need(HF.restoreRunCopy(JSON.parse(JSON.stringify(copy))));
  const journal = need(HF.exportRunJournal(a));
  const recovered = need(
    HF.restoreRunJournal({
      opening: journal.opening,
      chunks: [journal.chunk],
      head: journal.head,
    }),
  ).run;
  for (const run of [a, b, archived, copied, recovered])
    need(HF.step(run, { until: person.now + HOUR, inputs: [] }));
  equal();
  const after = HF.exportRun(a);
  for (const run of [archived, copied, recovered]) expect(HF.exportRun(run)).toStrictEqual(after);
  expect(need(HF.replay(after)).fullHash).toBe(after.hashes.full);
  expect(actor(a).body.hydration).toBeLessThan(person.body.hydration);
});

test('closed-form detraining at 90 days, memory folding, courtship, mourning and fading ties use elapsed time', () => {
  const ada = authoredPerson('ada', 'Ada');
  ada.biography = [
    {
      id: 'e0',
      at: START - 100 * DAY,
      kind: 'observation',
      valence: 0.9,
      salience: 1,
      summary: 'The kiln held.',
      tags: ['clay'],
      basis: { kind: 'authored', author: 'world' },
      provenance: [],
    },
  ];
  ada.state.relationships = [
    {
      otherId: 'bora',
      affection: 0.8,
      trust: 0.7,
      respect: 0.6,
      familiarity: 1,
      roles: ['friend'],
      ledger: 0,
      lastInteraction: START,
    },
  ];
  ada.state.bonds.courtships = [
    { withId: 'bora', since: START, warmth: 1, appeal: 0.8, meetings: 6, lastAt: START },
  ];
  ada.state.bonds.mourning = { forId: 'late', since: START, until: START + 10 * DAY };
  const run = setup([ada, authoredPerson('bora', 'Bora', 'male')]);
  const before = actor(run);
  const cast = [rest, { ...rest, person: 'bora' }];
  const p = HF.exportRun(run).initial.effective.builtins.PARTNERING_DEFAULTS;
  const stage = () => {
    const a = actor(run);
    return courtshipStage(a.bonds, 'bora', a.now, p);
  };
  expect(stage()).toBe('courting');
  expect(inMourning(before.bonds, before.now)).toBe(true);
  need(HF.step(run, batch(30, cast)));
  expect(stage()).toBe('ready');
  expect(inMourning(actor(run).bonds, actor(run).now)).toBe(false);
  need(HF.step(run, batch(60, cast, START + 30 * DAY)));
  const after = actor(run);
  expect(stage()).toBe('courting');
  expect(after.body.fitness).toBeCloseTo(0.375, 12);
  for (const key of [
    'satiety',
    'hydration',
    'sleepPressure',
    'pain',
    'sleepDebtHours',
    'exertion',
    'depletion',
    'bladder',
  ] as const)
    expect(after.body[key]).toStrictEqual(before.body[key]);
  expect(after.needs).toEqual(before.needs);
  expect(after.affect.mood).toEqual(before.affect.mood);
  expect(after.social.relationships[0]?.familiarity).toBeLessThan(1);
  expect(before.memory.episodes).toHaveLength(1);
  expect(after.memory.episodes).toHaveLength(0);
  expect(after.memory.gists).toHaveLength(1);
  expect(after.bonds.marriages).toHaveLength(0);
  expect(after.bonds.courtships[0]?.meetings).toBe(6);
  const archive = HF.exportRun(run);
  expect(
    archive.current.continuations[0]?.life.hazards.find((h) => h.key.kind === 'mortality')?.acceptedIntegral,
  ).toBeGreaterThan(0);
  expect(need(HF.replay(archive)).fullHash).toBe(archive.hashes.full);
});

test('healing and acute recovery use elapsed rest, sleep and work without a treatment receipt', () => {
  const ada = authoredPerson('ada', 'Ada');
  ada.state.body.health = 0.85;
  ada.state.body.injuries = [{ id: 'cut', part: 'arm', severity: 0.42, healRatePerDay: 0.1, since: START }];
  ada.state.body.illnesses = [
    { id: 'flu', kind: 'flu', severity: 0.35, trendPerDay: -0.2, contagious: false, since: START },
  ];
  const rested = setup([ada]),
    awake = HF.forkRun(rested);
  need(HF.step(rested, batch(1)));
  need(HF.step(awake, batch(1, [{ ...rest, sleepMs: 0 }])));
  const first = actor(rested).body;
  expect(first.injuries[0]?.severity).toBeLessThan(actor(awake).body.injuries[0]?.severity ?? 0);
  expect(first.illnesses[0]?.severity).toBeLessThan(0.35);
  need(HF.step(rested, batch(9, [rest], START + DAY)));
  const recovered = actor(rested).body;
  expect(recovered.health).toBeGreaterThan(0.85);
  expect(recovered.injuries).toHaveLength(0);
  expect(recovered.illnesses).toHaveLength(0);
  expect(recovered.lastSleep).toBeUndefined();
});

test('a caller cannot rewrite daily work by recomputing the archive hashes', () => {
  const run = workshop();
  const account = structuredClone(work);
  need(HF.step(run, batch(2, [account])));
  account.practice.durationMs = 2 * HOUR;
  const good = HF.exportRun(run);
  const history: HF.AcceptedTransaction[] = JSON.parse(JSON.stringify(HF.readRunHistory(good)));
  const practice = history[0]?.passage?.people[0]?.practice;
  expect(practice?.durationMs).toBe(HOUR);
  if (!practice) throw new Error('missing practice');
  practice.durationMs = 2 * HOUR;
  const forged = { ...good, history: packHistory(history) };
  forged.hashes = archiveHashes(forged);
  expect(HF.replay(forged).ok).toBe(false);
  expect(HF.restoreRun(forged).ok).toBe(false);
  expect(HF.exportRun(run)).toStrictEqual(good);
});

test('mortality integrates the reached budget once at the analytical crossing, then practice ends', () => {
  const spec = exampleSpec(7);
  spec.definitions.skills = [{ id: 'clay', label: 'clay', domain: 'motor' }];
  const elder = authoredPerson('ada', 'Ada');
  const year = 365.25 * DAY;
  elder.identity.birthAt = START - 112 * year;
  elder.state.body.fitness = 0.25;
  const run = setup([elder], spec);
  need(HF.step(run, { until: START + 1, inputs: [] }));
  const budget = HF.exportRun(run).current.continuations[0]?.life.hazards.find(
    (h) => h.key.kind === 'mortality',
  )?.threshold;
  if (!budget) throw new Error('missing mortality threshold');
  // Solve the age-only Gompertz cumulative hazard independently of the numerical cells.
  const slope = Math.LN2 / 8,
    initial = 0.0005 * 2 ** ((112 - 30) / 8);
  const crossing =
    START + Math.ceil((year * Math.log1p((slope * budget.exponentialBudget) / initial)) / slope);
  expect(crossing).toBeGreaterThan(START + 40 * DAY);
  expect(crossing).toBeLessThan(START + 41 * DAY);
  const divided = HF.forkRun(run);
  const result = need(HF.step(run, batch(60, [work], START + 1)));
  expect(
    result.events
      .filter((e) => e.data.kind === 'body-change' && e.data.change.kind === 'died')
      .map((e) => e.at),
  ).toEqual([crossing]);
  expect(actor(run).body.alive).toBe(false);
  expect(actor(run).skills.clay?.practicedMs).toBe(40 * HOUR);
  const archive = HF.exportRun(run);
  const died = need(HF.step(divided, batch(45, [work], START + 1)));
  expect(died.events).toStrictEqual(result.events.filter((e) => e.at <= died.at));
  expect(HF.step(divided, batch(15, [work], died.at)).ok).toBe(false);
  need(HF.step(divided, batch(15, [], died.at)));
  const split = HF.exportRun(divided);
  expect(split.current.people).toStrictEqual(archive.current.people);
  expect(split.current.continuations).toStrictEqual(archive.current.continuations);
  expect(split.current.rng).toStrictEqual(archive.current.rng);
  expect(need(HF.replay(archive)).fullHash).toBe(archive.hashes.full);
});

test('one chronic onset survives a split, a save and a replay at the analytical crossing', () => {
  const year = 365.25 * DAY;
  const person = authoredPerson('ada', 'Ada');
  person.identity.birthAt = START - 90 * year;
  person.state.body.fitness = 0.25;
  const run = setup([person], exampleSpec(2483));
  need(HF.step(run, { until: START + 1, inputs: [] }));
  const split = HF.forkRun(run);
  const opening = HF.exportRun(run).current;
  const budget = opening.continuations[0]?.life.hazards.find(
    (h) => h.key.channelId === 'hypertension',
  )?.threshold;
  if (!budget) throw new Error('missing chronic threshold');
  // The daily routine holds fitness at its floor. The only varying risk factor is age.
  const slope = Math.LN2 / 14;
  const initial = 0.012 * 2 ** ((90 - 40) / 14) * (1 + 0.6 * (0.5 - 0.25));
  const crossing =
    START + Math.ceil((year * Math.log1p((slope * budget.exponentialBudget) / initial)) / slope);
  expect(crossing).toBeGreaterThan(START + 5 * DAY);
  expect(crossing).toBeLessThan(START + 6 * DAY);
  const interval = need(HF.step(run, batch(15, [rest], opening.at)));
  expect(
    interval.events
      .filter((e) => e.data.kind === 'body-change' && e.data.change.kind === 'illness')
      .map((e) => e.at),
  ).toEqual([crossing]);
  const current = HF.exportRun(run).current;
  expect(current.people.ada?.body.illnesses).toMatchObject([
    { kind: 'hypertension', chronic: true, since: crossing },
  ]);
  const hazard = current.continuations[0]?.life.hazards.find((h) => h.key.channelId === 'hypertension');
  expect(hazard).toMatchObject({ episodeOrdinal: 1, threshold: null });
  const first = need(HF.step(split, batch(6, [rest], opening.at)));
  const restored = need(HF.restoreRun(HF.exportRun(split)));
  need(HF.step(restored, batch(9, [rest], first.at)));
  const archive = HF.exportRun(restored);
  expect(archive.current.people).toStrictEqual(current.people);
  expect(archive.current.continuations).toStrictEqual(current.continuations);
  expect(need(HF.replay(archive)).fullHash).toBe(archive.hashes.full);
  expect(HF.verifyRunCopy(HF.exportRunCopy(run)).ok).toBe(true);
});

test('ordinary choices finish first and queued evidence keeps its exact delivery time', () => {
  const run = workshop();
  const offers = exampleOffers('ada');
  const book = new Map([['ada', offers]]);
  const host = freshHost();
  const future = START + 2 * DAY;
  const pending = need(
    HF.step(run, {
      until: future,
      inputs: [
        ...openingInputs([{ id: 'ada', offers }]),
        {
          id: 'future-drink',
          at: future,
          kind: 'body.received',
          source: { type: 'host', id: 'world' },
          payload: {
            person: 'ada',
            evidenceId: 'water',
            receipt: {
              type: 'consumed',
              actionReceipt: 'cup',
              received: { food: 0, water: 0.4 },
            },
          },
        },
      ],
    }),
  );
  expect(pending.boundary.type).toBe('world-required');
  serve(run, host, book, START, [], pending);
  expect(actor(run).activity).toBeTruthy();
  expect(HF.step(run, batch(1))).toMatchObject({
    ok: false,
    error: { message: expect.stringMatching(/activities/) },
  });
  const ready = serve(run, host, book, START + 30 * MINUTE, [
    {
      id: 'close',
      at: START + MINUTE,
      kind: 'offers.received',
      source: { type: 'host', id: 'world' },
      payload: { person: 'ada', revision: 2, offers: [] },
    },
  ]);
  const passed = need(HF.step(run, batch(1, [rest], ready.at)));
  const checkpoint = HF.exportRun(run);
  expect(HF.step(run, batch(1, [rest], passed.at))).toMatchObject({
    ok: false,
    error: { message: expect.stringMatching(/queued/) },
  });
  expect(HF.exportRun(run)).toStrictEqual(checkpoint);
  const ordinary = need(
    HF.step(run, { until: future, inputs: [], fidelity: { mode: 'daily', dayMs: DAY, anchor: START } }),
  );
  const receipt = ordinary.events.find(
    (e) => e.data.kind === 'input-disposed' && e.data.disposition.inputId === 'future-drink',
  );
  expect(receipt?.at).toBe(future);
  expect(need(HF.replay(HF.exportRun(run))).verified).toBe(true);
});

test('holds the reached prefix and existing draw of a live doze hazard', () => {
  const tired = authoredPerson('ada', 'Ada');
  tired.state.body.doze.context = { posture: 'reclined', stimulation: 0 };
  tired.state.body.sleepPressure = 0.97;
  const run = setup([tired]);
  need(HF.step(run, { until: START + 100, inputs: [] }));
  const before = HF.exportRun(run).current,
    opening = before.continuations[0]?.doze.hazard;
  expect(opening?.threshold).not.toBeNull();
  expect(opening?.acceptedThroughMs).toBeGreaterThan(before.at);
  need(HF.step(run, batch(5, [rest], before.at)));
  const after = HF.exportRun(run).current,
    held = after.continuations[0]?.doze.hazard;
  expect(after.people.ada?.rng).toStrictEqual(before.people.ada?.rng);
  expect(held?.threshold).toStrictEqual(opening?.threshold);
  expect(held?.acceptedIntegral).toBeGreaterThan(0);
  expect(held?.acceptedIntegral).toBeLessThan(opening?.acceptedIntegral ?? 0);
  expect(held?.activeIntegralCell).toBeNull();
  expect(after.people.ada?.body.asleep).toBe(false);
  need(HF.step(run, { until: after.at + HOUR, inputs: [] }));
  expect(actor(run).body.asleep).toBe(true);
});

test('holds an armed crisis budget, ages emotions and refuses to cross an active crisis', () => {
  const person = numericalPerson(1);
  person.state.affect.mood.valence = -1;
  person.state.affect.emotions = [
    { id: 'grief', intensity: 1, cause: 'authored-loss', since: 0, halfLifeMs: 7 * DAY },
  ];
  person.state.body.sleepPressure = 0.1;
  person.state.body.sleepDebtHours = 0;
  person.state.body.doze.context = { posture: 'upright', stimulation: 1 };
  const run = need(HF.createRun(numericalSpec(1)));
  need(HF.createPerson(run, person));
  const control = need(HF.step(HF.forkRun(run), { until: 2 * DAY, inputs: [] }));
  const onset = control.events.find((e) => e.data.kind === 'crisis' && e.data.change === 'onset');
  if (!onset) throw new Error('ordinary trajectory did not reach an onset');
  const people = [{ ...rest, person: person.id }];
  need(HF.step(run, { until: onset.at - 1, inputs: [] }));
  const before = HF.exportRun(run).current;
  const opening = before.continuations[0]?.crisis.hazard;
  if (!opening?.threshold) throw new Error('no armed crisis budget');
  const active = HF.forkRun(run);
  need(HF.step(active, { until: onset.at, inputs: [] }));
  const blocked = HF.exportRun(active);
  expect(blocked.current.people[person.id]?.affect.crisis.active).toBeDefined();
  expect(HF.step(active, batch(1, people, onset.at)).ok).toBe(false);
  expect(HF.exportRun(active)).toStrictEqual(blocked);

  const result = need(HF.step(run, batch(1, people, before.at)));
  expect(result.events.some((e) => e.data.kind === 'crisis')).toBe(false);
  const saved = HF.exportRun(run);
  const after = saved.current;
  const held = after.continuations[0]?.crisis.hazard;
  expect(held?.threshold).toStrictEqual(opening.threshold);
  expect(held?.acceptedIntegral).toBeGreaterThan(0);
  expect(held?.acceptedIntegral).toBeLessThan(opening.threshold.exponentialBudget);
  expect(held?.activeIntegralCell).toBeNull();
  const a = before.people[person.id],
    b = after.people[person.id];
  if (!a || !b) throw new Error('missing actor');
  expect(b.rng).toStrictEqual(a.rng);
  expect(b.affect.crisis.stress).toBe(a.affect.crisis.stress);
  expect(b.affect.mood).toStrictEqual(a.affect.mood);
  expect(b.affect.emotions[0]?.intensity).toBeLessThan(a.affect.emotions[0]?.intensity ?? 0);
  const restored = need(HF.restoreRun(saved));
  const next = { until: after.at + HOUR, inputs: [] };
  const resumed = need(HF.step(restored, next));
  expect(resumed).toStrictEqual(need(HF.step(run, next)));
  expect(resumed.events.some((e) => e.data.kind === 'crisis' && e.data.change === 'onset')).toBe(true);
});

test('records missed commitments, advances pregnancy and stops before a delivery would need host evidence', () => {
  const ada = authoredPerson('ada', 'Ada');
  ada.state.agenda.commitments = [
    {
      id: 'meet',
      kind: 'promise',
      actions: ['work'],
      toId: 'bora',
      from: START,
      until: START + MINUTE,
      importance: 0.8,
      label: 'help Bora at the mill',
    },
  ];
  const run = setup([ada, authoredPerson('bora', 'Bora', 'male')]);
  const declaration = [rest, { ...rest, person: 'bora' }];
  need(
    HF.step(run, {
      until: START + 1,
      inputs: [
        {
          id: 'conception',
          at: START,
          kind: 'lifecycle.received',
          source: { type: 'host', id: 'world' },
          payload: {
            type: 'conception',
            mother: { kind: 'actor', id: 'ada' },
            father: { kind: 'identified', entity: { kind: 'entity', id: 'second-parent' } },
            offspring: { kind: 'entity', id: 'offscreen-child' },
            pregnancyId: 'pregnancy',
            basis: { evidence: { kind: 'evidence', id: 'conception-proof' }, worldRevision: 0 },
          },
        },
      ],
    }),
  );
  need(HF.step(run, batch(7, declaration, START + 1)));
  const after = actor(run);
  expect(after.agenda.commitments.find((c) => c.id === 'meet')?.status).toBe('broken');
  expect(after.memory.episodes.find((e) => e.kind === 'missed')?.at).toBe(START + MINUTE + 1);
  expect(pregnancyWeeks(after.family, after.now)).toBeCloseTo(1, 7);
  const checkpoint = HF.exportRun(run);
  expect(HF.step(run, batch(365, declaration, after.now)).ok).toBe(false);
  expect(HF.exportRun(run)).toStrictEqual(checkpoint);
  expect(need(HF.replay(checkpoint)).fullHash).toBe(checkpoint.hashes.full);
});

test('refuses incomplete, unsafe and conflicting daily accounts atomically and permits an ordinary retry', () => {
  const run = workshop(),
    before = HF.exportRun(run);
  for (const invalid of [
    batch(0),
    batch(1.5),
    batch(1, []),
    batch(1, [rest, rest]),
    batch(1, [{ ...rest, person: 'absent' }]),
    batch(1, [{ ...rest, effort: 1 }]),
    batch(1, [{ ...work, sleepMs: DAY }]),
    batch(1, [{ ...rest, sleepMs: -1 }]),
    batch(1, [{ ...work, practice: { ...work.practice, skill: 'unknown' } }]),
    batch(1, [{ ...work, practice: { ...work.practice, durationMs: 8 * HOUR } }]),
    { ...batch(1), until: START + DAY + 1 },
    { ...batch(1), fidelity: { mode: 'fine' } as const },
    { ...batch(1), inputs: openingInputs([{ id: 'ada', offers: exampleOffers('ada') }]) },
  ])
    expect(HF.step(run, invalid).ok).toBe(false);
  expect(HF.exportRun(run)).toStrictEqual(before);
  need(HF.step(run, { until: START + MINUTE, inputs: [] }));
  const bleeding = authoredPerson('ada', 'Ada');
  bleeding.state.body.injuries = [
    { id: 'cut', part: 'arm', severity: 0.2, healRatePerDay: 0.5, since: START, bleeding: 0.05 },
  ];
  const injured = setup([bleeding]);
  expect(HF.step(injured, batch(1)).ok).toBe(false);
  need(HF.step(injured, { until: START + MINUTE, inputs: [] }));
  // An emergency discovered after the first day rolls the entire interval back.
  const dehydrated = authoredPerson('ada', 'Ada');
  dehydrated.state.body.hydration = 0;
  const dry = setup([dehydrated]);
  const opening = HF.exportRun(dry);
  expect(HF.step(HF.forkRun(dry), batch(1)).ok).toBe(true);
  const refused = HF.step(dry, batch(4));
  if (refused.ok) throw new Error('an emergency passed without ordinary care');
  expect(refused.error.message).toMatch(/emergency/);
  expect(HF.exportRun(dry)).toStrictEqual(opening);
  need(HF.step(dry, { until: START + MINUTE, inputs: [] }));
  const pending = workshop();
  const result = need(
    HF.step(pending, {
      until: START + DAY,
      inputs: openingInputs([{ id: 'ada', offers: exampleOffers('ada') }]),
    }),
  );
  expect(result.boundary.type).toBe('world-required');
  const stopped = HF.exportRun(pending);
  expect(HF.step(pending, batch(1, [rest], result.at)).ok).toBe(false);
  expect(HF.exportRun(pending)).toStrictEqual(stopped);
});
