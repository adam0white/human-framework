import { expect, test } from 'vitest';
import {
  createPerson,
  createRun,
  DEFAULT_NORMS,
  exportRun,
  inspect,
  replay,
  restoreRun,
  step,
} from '../src/index.ts';
import {
  actor,
  authoredPerson,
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

test('supplied prayer times give a holder five sourced worship duties and replay', () => {
  const spec = exampleSpec();
  const salah = DEFAULT_NORMS.find((norm) => norm.id === 'salah');
  if (!salah) throw new Error('Missing salah norm');
  spec.definitions.norms = [salah];
  const action = spec.definitions.actions[0];
  if (!action) throw new Error('Missing action');
  spec.definitions.actions = [...spec.definitions.actions, { ...action, id: 'pray', label: 'pray' }];
  spec.definitions.calendar.days = [
    {
      dayIndex: 0,
      start: 0,
      windows: [],
      prayers: {
        fajrMs: 8 * 60 * MINUTE,
        sunriseMs: 9 * 60 * MINUTE,
        dhuhrMs: 12 * 60 * MINUTE,
        asrMs: 15 * 60 * MINUTE,
        maghribMs: 18 * 60 * MINUTE,
        ishaMs: 20 * 60 * MINUTE,
      },
      nextFajrMs: 8 * 60 * MINUTE,
    },
  ];
  const holder = authoredPerson('ada', 'Ada');
  holder.identity.castId = 'cast.ada';
  holder.state.heldNorms = [
    { normId: 'salah', standing: 'obligatory', conviction: 1, provenance: salah.provenance },
  ];
  const run = need(createRun(spec));
  need(createPerson(run, holder));
  need(createPerson(run, authoredPerson('bea', 'Bea')));
  const archive = exportRun(run);
  expect(archive.current.people.ada?.agenda.commitments.map(({ id }) => id)).toEqual([
    'salah:0:fajr',
    'salah:0:dhuhr',
    'salah:0:asr',
    'salah:0:maghrib',
    'salah:0:isha',
  ]);
  expect(archive.current.people.bea?.agenda.commitments).toEqual([]);
  const reading = need(
    inspect(run, {
      perspective: { kind: 'host' },
      people: ['ada'],
      select: ['persona', 'calendar'],
      portable: { person: 'ada', castId: 'cast.ada', castRevision: '1' },
    }),
  );
  const entry = reading.people[0];
  if (entry?.kind !== 'host') throw new Error('Missing host reading');
  const persona = entry.parts.find((part) => part.select === 'persona');
  if (persona?.select !== 'persona') throw new Error('Missing portable person');
  const arriving = authoredPerson('guest', 'Guest');
  arriving.portable = {
    person: JSON.parse(JSON.stringify(persona.value)),
    mapping: { offsetMs: MINUTE, references: [] },
  };
  const receiving = need(createRun({ ...spec, start: spec.start + MINUTE }));
  need(createPerson(receiving, arriving));
  const retained = exportRun(receiving);
  expect(retained.current.people.guest?.agenda.commitments).toEqual(
    archive.current.people.ada?.agenda.commitments.map((duty) => ({
      ...duty,
      from: duty.from + MINUTE,
      until: duty.until + MINUTE,
    })),
  );
  expect(need(replay(retained)).fullHash).toBe(retained.hashes.full);

  need(step(run, { until: 9 * 60 * MINUTE + 1, inputs: [] }));
  expect(exportRun(run).current.people.ada?.agenda.owed.some((item) => item.ofId === 'salah:0:fajr')).toBe(
    true,
  );
  const bad = structuredClone(spec);
  const badDay = bad.definitions.calendar.days[0];
  if (!badDay) throw new Error('Missing calendar day');
  delete badDay.nextFajrMs;
  expect(createRun(bad).ok).toBe(false);
  const stepped = exportRun(run);
  expect(need(replay(stepped)).fullHash).toBe(stepped.hashes.full);
  expect(exportRun(need(restoreRun(stepped))).hashes.full).toBe(stepped.hashes.full);
});

test('adjacent prayer days must agree on dawn regardless of input order', () => {
  const spec = exampleSpec();
  const { calendar } = spec.definitions;
  const hour = 60 * MINUTE;
  const prayers = {
    fajrMs: 5 * hour,
    sunriseMs: 6 * hour,
    dhuhrMs: 12 * hour,
    asrMs: 15 * hour,
    maghribMs: 18 * hour,
    ishaMs: 20 * hour,
  };
  const first = { dayIndex: 0, start: 0, windows: [], prayers, nextFajrMs: prayers.fajrMs };
  const second = { ...first, dayIndex: 1, start: calendar.dayMs };
  calendar.days = [second, first];
  expect(createRun(spec).ok).toBe(true);
  first.nextFajrMs += MINUTE;
  expect(createRun(spec)).toMatchObject({ ok: false, error: { path: '$.definitions.calendar.days' } });
});

test('unsourced Ramadan and Eid calendar fields are refused at admission', () => {
  const provenance = { kind: 'authored-world' as const, author: 'test', ruleId: 'day', edition: '1' };
  const admit = (extra: object) => {
    const spec = exampleSpec();
    spec.definitions.calendar.days = [{ dayIndex: 0, start: 0, windows: [], ...extra }];
    return createRun(spec);
  };
  const from = 9 * 60 * MINUTE,
    until = 11 * 60 * MINUTE;
  expect(admit({}).ok).toBe(true);
  for (const extra of [
    { fasting: { normId: 'fast', from, until, violatingActions: ['work'], provenance } },
    { eid: { normId: 'eid', from, until, provenance } },
  ])
    expect(admit(extra)).toMatchObject({
      ok: false,
      error: { code: 'invalid-admission', path: '$.definitions.calendar.days' },
    });
});

test('a daily prayer keeps its window only when it begins inside it', () => {
  const salah = DEFAULT_NORMS.find((norm) => norm.id === 'salah');
  if (!salah) throw new Error('Missing salah norm');
  /** Ada begins to pray at START; dawn and sunrise are given in minutes from then. */
  const pray = (dawn: number, sunrise: number, lasting: number) => {
    const spec = exampleSpec();
    const hour = 60 * MINUTE;
    const action = spec.definitions.actions[0];
    if (!action) throw new Error('Missing action');
    spec.definitions.norms = [salah];
    spec.definitions.actions = [...spec.definitions.actions, { ...action, id: 'pray', label: 'pray' }];
    const fajrMs = START + dawn * MINUTE;
    const prayers = {
      fajrMs,
      sunriseMs: START + sunrise * MINUTE,
      dhuhrMs: 12 * hour,
      asrMs: 15 * hour,
      maghribMs: 18 * hour,
      ishaMs: 20 * hour,
    };
    spec.definitions.calendar.days = [{ dayIndex: 0, start: 0, windows: [], prayers, nextFajrMs: fajrMs }];
    const ada = authoredPerson('ada', 'Ada');
    ada.state.heldNorms = [
      { normId: 'salah', standing: 'obligatory', conviction: 1, provenance: salah.provenance },
    ];
    const run = setup([ada], spec);
    const offers = exampleOffers('ada').map((offer) => ({
      ...offer,
      id: 'pray',
      actionId: 'pray',
      durationMs: lasting * MINUTE,
    }));
    serve(
      run,
      freshHost(),
      new Map([['ada', offers]]),
      START + (lasting + 1) * MINUTE,
      openingInputs([{ id: 'ada', offers }]),
    );
    const archive = exportRun(run);
    expect(need(replay(archive)).fullHash).toBe(archive.hashes.full);
    const { agenda } = actor(run);
    return {
      fajr: agenda.commitments.find((duty) => duty.id === 'salah:0:fajr')?.status,
      owed: agenda.owed.map((debt) => debt.ofId),
    };
  };
  // Begun five minutes before dawn and ended after it: Fajr can still be prayed.
  expect(pray(5, 65, 15)).toEqual({ fajr: 'pending', owed: [] });
  // The same early start, still under way at sunrise: the window has closed without Fajr.
  // Closing it as any unprayed duty is an engineering default; the record is silent on an early start.
  expect(pray(5, 65, 70)).toEqual({ fajr: 'broken', owed: ['salah:0:fajr'] });
  // Begun inside the window and finished after sunrise: in its time (research/decisions.md).
  expect(pray(-30, 30, 40)).toEqual({ fajr: 'kept', owed: [] });
});

test('fast and Eid windows schedule only for holders. Missing the recommended prayer costs personal disappointment, with no breach or debt', () => {
  const spec = exampleSpec(),
    ada = authoredPerson('ada', 'Ada');
  const fasting = DEFAULT_NORMS.find((n) => n.id === 'sawm-ramadan'),
    eid = DEFAULT_NORMS.find((n) => n.id === 'eid-prayer');
  const base = spec.definitions.actions[0];
  if (!fasting || !eid || !base) throw Error('Missing definitions');
  spec.definitions.norms = [fasting, eid];
  spec.definitions.actions = [
    ...spec.definitions.actions,
    ...['eat', 'drink', 'pray-eid'].map((id) => ({ ...base, id, label: id })),
  ];
  const tomorrow = 86400000;
  const fastDay = {
    dayIndex: 0,
    start: 0,
    windows: [],
    fasting: {
      normId: fasting.id,
      from: START + MINUTE,
      until: START + 3 * MINUTE,
      violatingActions: ['eat', 'drink'],
      provenance: fasting.provenance,
    },
  };
  const eidDay = {
    dayIndex: 1,
    start: tomorrow,
    windows: [],
    eid: {
      normId: eid.id,
      from: tomorrow + START,
      until: tomorrow + START + 5 * MINUTE,
      provenance: eid.provenance,
    },
  };
  spec.definitions.calendar.days = [fastDay, eidDay];
  ada.state.heldNorms = [
    { normId: fasting.id, standing: 'obligatory', conviction: 1, provenance: fasting.provenance },
    { normId: eid.id, standing: 'recommended', conviction: 0.9, provenance: eid.provenance },
  ];
  const run = setup([ada, authoredPerson('brin', 'Brin')], spec);
  const commitments = () => actor(run).agenda.commitments;
  expect(commitments()).toMatchObject([
    { kind: 'abstain', normId: fasting.id, violatedBy: ['eat', 'drink'] },
    { kind: 'worship', normId: eid.id, actions: ['pray-eid'] },
  ]);
  expect(actor(run, 'brin').agenda.commitments).toHaveLength(0);
  need(step(run, { until: fastDay.fasting.until + 1, inputs: [] }));
  expect(commitments()[0]?.status).toBe('kept');
  const later = need(restoreRun(exportRun(run)));
  need(step(later, { until: eidDay.eid.until + 1, inputs: [] }));
  const person = actor(later);
  expect(person.agenda.owed).toHaveLength(0);
  expect(person.conscience.breaches).toHaveLength(0);
  expect(person.memory.episodes.filter((e) => e.kind === 'missed' && e.action === 'pray-eid')).toHaveLength(
    1,
  );
  expect(
    person.affect.emotions.some((e) => e.id === 'distress' && e.cause === 'missed:worship:pray-eid'),
  ).toBe(true);
  const archive = exportRun(later);
  expect(need(replay(archive)).fullHash).toBe(archive.hashes.full);
  for (const wrong of [
    { ...fastDay.fasting, violatingActions: ['drink', 'drink'] },
    { ...fastDay.fasting, violatingActions: ['absent'] },
    { ...fastDay.fasting, until: fastDay.fasting.from },
    { ...fastDay.fasting, provenance: eid.provenance },
    { ...fastDay.fasting, from: -1 },
  ]) {
    const invalid = structuredClone(spec);
    invalid.definitions.calendar.days = [{ ...fastDay, fasting: wrong }];
    expect(createRun(invalid).ok).toBe(false);
  }
});
