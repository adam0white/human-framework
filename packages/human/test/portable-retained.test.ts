import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import {
  createPerson,
  createRun,
  DEFAULT_NORMS,
  experienceTerms,
  exportRun,
  exportRunCopy,
  exportRunJournal,
  inspect,
  type PortableAdmission,
  type PortablePerson,
  projectPortablePerson,
  rememberExperience,
  replay,
  restoreRun,
  restoreRunJournal,
  step,
  validatePortablePerson,
  verifyRunCopy,
} from '../src/index.ts';
import {
  actor,
  authoredPerson,
  exampleOffers,
  exampleSpec,
  firstFixture,
  need,
  openingInputs,
  START,
  setup,
} from './support.ts';
import { percept } from './w2-fixture.ts';

function source(actionId = 'work', voiceId?: string) {
  const spec = exampleSpec();
  if (voiceId && voiceId !== 'player')
    spec.definitions.sources = [...spec.definitions.sources, { type: 'person', id: voiceId }];
  spec.definitions.norms = structuredClone(DEFAULT_NORMS);
  spec.definitions.actions = spec.definitions.actions.map((a) =>
    a.id === 'work' ? { ...a, id: actionId } : a,
  );
  const person = authoredPerson('ada', 'Ada');
  person.identity.castId = 'cast.ada';
  person.state.beliefs = [
    {
      prop: 'stairs-safe',
      logOdds: 1.2,
      updatedAt: START - 100,
      sources: [{ id: 'world', value: true }],
      provenance: { origin: 'world', firstFrom: 'world', at: START - 100, lineage: 'inspection-1' },
    },
  ];
  person.state.sourceTrust = [{ sourceId: 'world', trust: 0.7 }];
  person.state.agenda.exemptions = {
    traveling: { kind: 'known', value: true, evidenceIds: ['trip-1'] },
    illnessSeverity: { kind: 'unobserved' },
    validUntil: START + 120000,
  };
  const prayer = DEFAULT_NORMS.find((n) => n.id === 'salah');
  if (!prayer) throw Error('missing researched prayer norm');
  person.state.heldNorms = [
    {
      normId: 'salah',
      standing: 'obligatory',
      conviction: 0.8,
      provenance: structuredClone(prayer.provenance),
    },
  ];
  person.state.expectations = [
    { key: actionId, needs: { competence: 0.1 }, successRate: 0.7, samples: 3, valence: 0.2 },
  ];
  person.biography = [
    {
      id: 'e0',
      at: START - 200,
      kind: 'outcome',
      action: actionId,
      actorId: 'ada',
      ...(voiceId === undefined ? {} : { voiceId }),
      valence: 0.3,
      salience: 0.6,
      summary: 'I finished the earlier repair.',
      tags: ['completed'],
      basis: { kind: 'authored', author: 'world' },
      provenance: ['repair-1'],
    },
  ];
  person.state.agenda.commitments = [
    {
      id: 'c3',
      kind: 'duty',
      actions: [actionId],
      from: START,
      until: START + 60000,
      importance: 0.8,
      normId: 'salah',
    },
  ];
  person.state.agenda.owed = [
    {
      ofId: 'old-prayer',
      kind: 'worship',
      actions: [actionId],
      reason: 'missed',
      at: START - 1000,
      normId: 'salah',
    },
  ];
  const run = setup([person], spec);
  const reading = need(
    inspect(run, {
      perspective: { kind: 'host' },
      people: ['ada'],
      select: ['persona', 'calendar'],
      portable: { person: 'ada', castId: 'cast.ada', castRevision: '1' },
    }),
  );
  const part = reading.people[0];
  if (part?.kind !== 'host') throw Error('missing host projection');
  const portable = part.parts.find((p) => p.select === 'persona');
  if (portable?.select !== 'persona') throw Error('missing portable projection');
  return { run, spec, passport: structuredClone(portable.value) as PortablePerson };
}
function destination(passport: PortablePerson) {
  const spec = exampleSpec(42);
  spec.id = 'third-world';
  spec.host = { id: 'third-world', edition: 'third-world-1', schema: 'third-world-1' };
  spec.definitions.sources = [
    { type: 'host', id: 'third-world' },
    { type: 'voice', id: 'player' },
  ];
  spec.definitions.actions = spec.definitions.actions.map((a) =>
    a.id === 'work' ? { ...a, id: 'help' } : a,
  );
  spec.definitions.norms = structuredClone(DEFAULT_NORMS);
  const opening = authoredPerson('guest', 'Guest');
  opening.portable = {
    person: passport,
    mapping: {
      offsetMs: 0,
      references: [
        { kind: 'action', source: 'work', target: 'help' },
        { kind: 'source', source: 'world', target: 'third-world' },
      ],
    },
  };
  return { spec, opening: { ...opening, portable: opening.portable }, mapping: opening.portable.mapping };
}

test('supported public projection admits remembered beliefs, trust, duties and sourced calendar into a third world and replays', () => {
  const { run: sourceRun, passport } = source();
  expect(actor(sourceRun, 'ada').lastAction).toBe('work');
  expect(passport.version).toBe(2);
  expect(passport.retained?.calendar.norms.find((n) => n.id === 'salah')?.provenance.kind).toBe('religious');
  const { spec, opening } = destination(passport),
    before = structuredClone(opening);
  const run = need(createRun(spec));
  need(createPerson(run, opening));
  expect(opening).toEqual(before);
  const arrived = actor(run, 'guest');
  expect(arrived.lastAction).toBe('help');
  expect(arrived.memory.beliefs[0]).toMatchObject({
    prop: 'stairs-safe',
    logOdds: 1.2,
    sources: [{ id: 'third-world', value: true }],
    provenance: { origin: 'third-world', firstFrom: 'third-world', lineage: 'inspection-1' },
  });
  expect(arrived.memory.sourceTrust).toEqual({ 'third-world': 0.7 });
  expect(arrived.agenda.exemptions).toEqual({
    traveling: { kind: 'known', value: true, evidenceIds: ['trip-1'] },
    illnessSeverity: { kind: 'unobserved' },
    validUntil: START + 120000,
  });
  expect(arrived.memory.episodes[0]).toMatchObject({
    id: 'e0',
    actorId: 'guest',
    action: 'help',
    summary: 'I finished the earlier repair.',
  });
  expect(arrived.memory.expectations[0]?.key).toBe('help');
  expect(arrived.agenda.commitments[0]).toMatchObject({
    id: 'c3',
    status: 'pending',
    actions: ['help'],
    normId: 'salah',
  });
  expect(arrived.agenda.owed[0]).toMatchObject({ ofId: 'old-prayer', actions: ['help'], normId: 'salah' });
  const archive = exportRun(run);
  expect(exportRun(need(restoreRun(JSON.parse(JSON.stringify(archive))))).hashes).toEqual(archive.hashes);
  expect(need(replay(archive)).fullHash).toBe(archive.hashes.full);
});

test('retained expectations resolve complete action IDs containing @ before targeted keys', () => {
  const { passport } = source('work@stairs');
  if (passport.version !== 2) throw Error('expected retained passport');
  passport.retained.memory.expectations.push({
    ...firstFixture(passport.retained.memory.expectations),
    key: 'work@stairs@ada',
  });
  const { spec, opening } = destination(passport);
  spec.definitions.actions = spec.definitions.actions.map((a) =>
    a.id === 'help' ? { ...a, id: 'help@landing' } : a,
  );
  opening.portable.mapping.references = [
    { kind: 'action', source: 'work@stairs', target: 'help@landing' },
    { kind: 'source', source: 'world', target: 'third-world' },
  ];
  const run = need(createRun(spec));
  need(createPerson(run, opening));
  expect(actor(run, 'guest').memory.expectations.map((e) => e.key)).toEqual([
    'help@landing',
    'help@landing@guest',
  ]);
  const archive = exportRun(run);
  expect(need(replay(archive)).fullHash).toBe(archive.hashes.full);
});

test('missing action map, changed norm provenance, cast mismatch and memory counter rewind refuse atomically', () => {
  const { passport } = source();
  for (const change of ['action', 'norm', 'cast', 'counter', 'collision'] as const) {
    const { spec, opening } = destination(passport);
    if (change === 'action' && opening.portable)
      opening.portable.mapping.references = opening.portable.mapping.references.filter(
        (x) => x.kind !== 'action',
      );
    if (change === 'norm')
      spec.definitions.norms = spec.definitions.norms.map((n) =>
        n.id === 'salah' ? { ...n, label: 'Changed understanding' } : n,
      );
    if (change === 'cast') opening.identity.castId = 'other-cast';
    if (change === 'collision' && opening.portable)
      opening.portable.mapping.references = [
        ...opening.portable.mapping.references,
        { kind: 'source', source: 'other', target: 'third-world' },
      ];
    if (change === 'counter' && opening.portable?.person.retained)
      opening.portable.person.retained.memory.nextEpisode = 0;
    const run = need(createRun(spec)),
      before = exportRun(run).hashes.full;
    expect(createPerson(run, opening).ok, change).toBe(false);
    expect(exportRun(run).hashes.full).toBe(before);
    need(createPerson(run, authoredPerson('guest', 'Unchanged opening')));
  }
});

test.each(['entity', 'source'] as const)(
  'the arriving person owns both self aliases in %s mappings',
  (kind) => {
    const { passport } = source();
    const { spec, opening, mapping } = destination(passport);
    spec.definitions.sources = [...spec.definitions.sources, { type: 'person', id: 'peer' }];
    const base = mapping.references;
    const run = need(createRun(spec));
    const before = exportRun(run).hashes.full;
    for (const [from, to] of [
      ['ada', 'peer'],
      ['self', 'peer'],
      ['peer', 'guest'],
      ['peer', 'self'],
    ] as const) {
      mapping.references = [...base, { kind, source: from, target: to }];
      expect(createPerson(run, opening)).toMatchObject({ ok: false, error: { path: '$.portable' } });
      expect(exportRun(run).hashes.full).toBe(before);
    }
    mapping.references = [...base, { kind, source: kind === 'entity' ? 'ada' : 'self', target: 'guest' }];
    need(createPerson(run, opening));
    expect(actor(run, 'guest').memory.episodes[0]?.actorId).toBe('guest');
  },
);

test('an old neighbour named like the arrival needs a separate destination even without a self episode', () => {
  const { passport } = source();
  const episode = passport.retained?.memory.episodes[0];
  if (!episode) throw Error('missing episode');
  episode.actorId = 'guest';
  const { spec, opening, mapping } = destination(passport);
  spec.definitions.sources = [...spec.definitions.sources, { type: 'person', id: 'peer' }];
  const run = need(createRun(spec));
  expect(createPerson(run, opening).ok).toBe(false);
  mapping.references = [...mapping.references, { kind: 'entity', source: 'guest', target: 'peer' }];
  need(createPerson(run, opening));
  expect(actor(run, 'guest').memory.episodes[0]?.actorId).toBe('peer');
});

test('a remembered voice must remain a voice or a person in the receiving catalogue', () => {
  const { passport } = source('work', 'player');
  expect(passport.retained?.memory.episodes[0]?.voiceId).toBe('player');
  const { spec, opening, mapping } = destination(passport);
  spec.definitions.sources = [
    ...spec.definitions.sources,
    { type: 'shelf', id: 'archive' },
    { type: 'person', id: 'mentor' },
  ];
  const run = need(createRun(spec));
  const before = exportRun(run).hashes.full;
  const base = mapping.references;
  mapping.references = [...base, { kind: 'source', source: 'player', target: 'archive' }];
  expect(createPerson(run, opening)).toMatchObject({ ok: false, error: { path: '$.portable' } });
  expect(exportRun(run).hashes.full).toBe(before);
  mapping.references = [...base, { kind: 'source', source: 'player', target: 'mentor' }];
  need(createPerson(run, opening));
  expect(actor(run, 'guest').memory.episodes[0]?.voiceId).toBe('mentor');
  expect(need(replay(exportRun(run))).fullHash).toBe(exportRun(run).hashes.full);
});

test('the same person as speaker and contact cannot split or merge across role mappings', () => {
  const { passport } = source('work', 'teacher');
  const retained = passport.retained;
  if (!retained?.experience) throw Error('missing retained state');
  const { spec, opening, mapping } = destination(passport);
  spec.definitions.sources = [
    ...spec.definitions.sources,
    { type: 'person', id: 'mentor' },
    { type: 'person', id: 'other' },
  ];
  const run = need(createRun(spec));
  const before = exportRun(run).hashes.full;
  const prior = retained.experience;
  const base = mapping.references;
  for (const [from, to] of [
    ['teacher', 'other'],
    ['stranger', 'mentor'],
    ['teacher', 'mentor'],
  ] as const) {
    retained.experience = rememberExperience(prior, retained.at, 'visit', {
      kind: 'encounter',
      other: from,
      help: 0.5,
      control: 0,
      repaired: 0,
    });
    mapping.references = [
      ...base,
      { kind: 'source', source: 'teacher', target: 'mentor' },
      { kind: 'entity', source: from, target: to },
    ];
    const result = createPerson(run, opening);
    if (from === 'teacher' && to === 'mentor') need(result);
    else {
      expect(result).toMatchObject({ ok: false, error: { path: '$.portable' } });
      expect(exportRun(run).hashes.full).toBe(before);
    }
  }
  const admitted = actor(run, 'guest');
  expect(admitted.memory.episodes[0]?.voiceId).toBe('mentor');
  expect(admitted.experience.encounters[0]?.other).toBe('mentor');
  expect(need(replay(exportRun(run))).fullHash).toBe(exportRun(run).hashes.full);
});

test('a missing source norm cannot bypass calendar provenance, and a held interpretation stays personal', () => {
  const { passport } = source();
  if (!passport.retained) throw Error('missing retained state');
  const { calendar, heldNorms } = passport.retained;
  const norms = calendar.norms;
  const prayer = norms.find((n) => n.id === 'salah');
  const held = heldNorms.find((n) => n.normId === 'salah');
  if (!prayer || held?.provenance.kind !== 'religious') throw Error('missing mapped understanding');
  const { spec, opening } = destination(passport);
  const run = need(createRun(spec));
  const before = exportRun(run).hashes.full;
  calendar.norms = norms.filter((n) => n !== prayer);
  expect(createPerson(run, opening)).toMatchObject({ ok: false, error: { path: '$.portable' } });
  calendar.norms = [...norms, prayer];
  expect(createPerson(run, opening)).toMatchObject({ ok: false, error: { path: '$.portable' } });
  expect(exportRun(run).hashes.full).toBe(before);
  calendar.norms = norms;
  held.provenance.interpretationRef = 'personal-understanding';
  need(createPerson(run, opening));
  expect(actor(run, 'guest').conscience.norms[0]?.provenance).toEqual(held.provenance);
  expect(prayer.provenance).not.toEqual(held.provenance);
  expect(need(replay(exportRun(run))).fullHash).toBe(exportRun(run).hashes.full);
});

test.each(['marriage', 'courtship', 'pregnancy', 'mourning'] as const)(
  'the receiving chapter cannot start %s by importing a person',
  (kind) => {
    const { passport } = source();
    const { spec, opening } = destination(passport);
    spec.definitions.sources = [...spec.definitions.sources, { type: 'person', id: 'peer' }];
    const bonds = opening.state.bonds;
    if (kind === 'marriage') bonds.marriages = [{ spouseId: 'peer', since: START - 1 }];
    else if (kind === 'pregnancy')
      opening.state.family.pregnancy = {
        id: 'pregnancy',
        mother: { kind: 'actor', id: 'guest' },
        father: { kind: 'unknown' },
        offspring: { kind: 'entity', id: 'child' },
        conceivedAt: START - 1,
        dueAt: START + 280 * 86400000 - 1,
        basis: { kind: 'authored', evidence: { kind: 'evidence', id: 'local' } },
      };
    else if (kind === 'mourning') bonds.mourning = { forId: 'peer', since: START - 1, until: START + 1 };
    else
      bonds.courtships = [
        { withId: 'peer', since: START - 1, warmth: 1, appeal: 0.8, meetings: 6, lastAt: START },
      ];
    const run = need(createRun(spec));
    const before = exportRun(run).hashes.full;
    expect(createPerson(run, opening)).toMatchObject({ ok: false, error: { path: '$.portable' } });
    expect(exportRun(run).hashes.full).toBe(before);
    // Authored local history is still allowed for a native opening.
    const { portable: _admission, ...local } = structuredClone(opening);
    need(createPerson(need(createRun(spec)), local));
    opening.state.bonds = { marriages: [], courtships: [] };
    delete opening.state.family.pregnancy;
    need(createPerson(run, opening));
    expect(actor(run, 'guest').bonds).toMatchObject({ marriages: [], courtships: [] });
    expect(actor(run, 'guest').family.pregnancy).toBeUndefined();
  },
);

function cueArrival(extra: PortableAdmission['mapping']['references']) {
  const { passport } = source();
  if (!passport.retained?.experience) throw Error('missing experience');
  const life = passport.retained;
  const episode = life.memory.episodes[0];
  if (!episode) throw Error('missing episode');
  episode.placeId = 'yard';
  life.experience = rememberExperience(passport.retained.experience, life.at, 'lesson', {
    kind: 'resolution',
    action: 'work',
    cue: 'yard',
    strength: 1,
  });
  life.experience = rememberExperience(life.experience, life.at, 'pause', {
    kind: 'resolution',
    action: 'rest',
    cue: 'sunset',
    strength: 0.5,
  });
  life.experience = rememberExperience(
    life.experience,
    life.at,
    'review',
    {
      kind: 'recollection',
      episode: 'e0',
      cue: 'place',
    },
    life.memory,
  );
  const { spec, opening, mapping } = destination(passport);
  mapping.offsetMs = 2_956_234;
  spec.start = life.at + mapping.offsetMs;
  mapping.references = [...mapping.references, { kind: 'entity', source: 'yard', target: 'shop' }, ...extra];
  return { run: need(createRun(spec)), opening, at: spec.start, life, episode, mapping };
}

test('a place and a tag still trigger their respective resolutions after a clock and vocabulary change', () => {
  for (const agree of [false, true]) {
    const { run, opening, at } = cueArrival([
      { kind: 'proposition', source: 'sunset', target: 'dusk' },
      ...(agree ? [{ kind: 'proposition' as const, source: 'yard', target: 'shop' }] : []),
    ]);
    need(createPerson(run, opening));
    const arrived = actor(run, 'guest');
    const place = arrived.memory.episodes[0]?.placeId;
    expect(place).toBe('shop');
    expect(arrived.experience.recollections[0]).toMatchObject({ place, action: 'help', at });
    expect(arrived.experience.at).toBe(at);
    const terms = (where: { place?: string; tags?: string[] }, actionId = 'help') =>
      experienceTerms(arrived.experience, { actionId, effort: 0, focus: 0, ...where }).resolve;
    expect(terms({ place })).toBe(0.28);
    expect(terms({ place: 'yard' })).toBe(0);
    expect(terms({ tags: ['dusk'] }, 'rest')).toBe(0.14);
    const archive = exportRun(run);
    expect(need(replay(archive)).fullHash).toBe(archive.hashes.full);
  }
});

test('an explicit host place binding does not register a person or excuse a missing location', () => {
  for (const bad of ['actor', 'unmapped', 'encounter', 'witness', 'model', 'beneficiary'] as const) {
    const { run, opening, life, episode, mapping } = cueArrival([]);
    if (!life.experience) throw Error('missing experience');
    if (bad === 'actor') episode.actorId = 'yard';
    if (bad === 'unmapped') mapping.references = mapping.references.filter((r) => r.source !== 'yard');
    if (bad === 'witness') {
      episode.kind = 'family';
      episode.targetId = 'yard';
      life.experience = { ...life.experience, recollections: [] };
    }
    if (bad === 'beneficiary') {
      const first = life.agenda.commitments[0];
      if (!first) throw Error('missing duty');
      first.toId = 'yard';
    }
    if (bad === 'model')
      life.experience = rememberExperience(life.experience, life.at, 'example', {
        kind: 'example',
        action: 'work',
        model: 'yard',
        endorsement: 0.8,
        credibility: 0.7,
      });
    if (bad === 'encounter')
      life.experience = rememberExperience(life.experience, life.at, 'meeting', {
        kind: 'encounter',
        other: 'yard',
        control: 0,
        repaired: 0,
        help: 0.6,
      });
    expect(createPerson(run, opening), bad).toMatchObject({ ok: false, error: { path: '$.portable' } });
  }
});

test('a single cue cannot split, and different cues cannot merge across reference kinds', () => {
  for (const [from, to] of [
    ['yard', 'other'],
    ['sunset', 'shop'],
  ] as const) {
    const { run, opening } = cueArrival([{ kind: 'proposition', source: from, target: to }]);
    const before = exportRun(run).hashes.full;
    expect(createPerson(run, opening)).toMatchObject({ ok: false, error: { path: '$.portable' } });
    expect(exportRun(run).hashes.full).toBe(before);
  }
});

function translator(certificateOnly = false, peakLevel?: number) {
  const sourceSpec = exampleSpec();
  sourceSpec.definitions.skills = [
    { id: 'port', label: 'Port language', domain: 'language' },
    { id: 'rowing', label: 'Rowing', domain: 'motor' },
  ];
  const ada = authoredPerson('ada', 'Ada');
  ada.state.family.aptitudes = { rowing: 0.7 };
  if (!certificateOnly) {
    ada.state.skills = [
      {
        id: 'port',
        level: 0.9,
        practicedMs: 3_600_000,
        lastPracticed: START - 1234,
        ...(peakLevel === undefined ? {} : { peakLevel }),
      },
    ];
    ada.state.family.aptitudes.port = 1.2;
  }
  const origin = setup([ada], sourceSpec);
  need(
    step(origin, {
      until: START,
      inputs: [
        {
          kind: 'experience.received',
          id: 'permit',
          at: START,
          source: { type: 'host', id: 'world' },
          payload: {
            person: 'ada',
            evidenceId: 'permit-received',
            experience: {
              kind: 'credential',
              issuer: 'world',
              status: 'issued',
              skill: 'port',
              until: START + 500,
            },
          },
        },
      ],
    }),
  );
  const person = need(
    inspect(origin, {
      perspective: { kind: 'host' },
      people: ['ada'],
      select: ['persona'],
      portable: { person: 'ada', castId: 'cast.ada', castRevision: '1' },
    }),
  ).people[0];
  const projection = person?.kind === 'host' ? person.parts[0] : undefined;
  if (projection?.select !== 'persona') throw Error('missing passport');
  const passport = structuredClone(projection.value) as PortablePerson;
  const { spec, opening, mapping } = destination(passport);
  spec.definitions.skills = [
    { id: 'harbour', label: 'Port language', domain: 'language' },
    { id: 'rowing', label: 'Rowing', domain: 'motor' },
  ];
  mapping.references = [...mapping.references, { kind: 'skill', source: 'port', target: 'harbour' }];
  mapping.offsetMs = -1_800_000;
  spec.start += mapping.offsetMs;
  return { spec, opening, passport, mapping, origin, sourceSpec };
}

test('a certificate alone preserves a declared domain without conferring aptitude or competence', () => {
  const { spec, opening, passport, origin, sourceSpec } = translator(true);
  if (!passport.retained?.skills) throw Error('missing skills');
  expect(passport.retained.skills.find((q) => q.id === 'port')).toEqual({ id: 'port', domain: 'language' });
  const direct = {
    ...passport.source,
    castId: passport.castId,
    castRevision: passport.castRevision,
    person: actor(origin),
    history: [],
    calendar: passport.retained.calendar,
  };
  expect(() => projectPortablePerson(direct)).toThrow();
  expect(projectPortablePerson({ ...direct, skillDefinitions: sourceSpec.definitions.skills })).toEqual(
    passport,
  );
  const run = need(createRun(spec));
  need(createPerson(run, opening));
  const guest = actor(run, 'guest');
  expect(guest.skills.harbour).toBeUndefined();
  expect(guest.family.aptitudes.harbour).toBeUndefined();
  expect(guest.experience.credentials[0]?.skill).toBe('harbour');
  const language = spec.definitions.skills[0];
  if (!language) throw Error('missing domain');
  language.domain = 'motor';
  expect(createPerson(need(createRun(spec)), opening).ok).toBe(false);
});

test('a translated skill still lets its holder read after the authority to work expires', () => {
  for (const delay of [499, 500]) {
    const { spec, opening, passport } = translator();
    expect(passport.retained?.skills).toHaveLength(2);
    const run = need(createRun(spec));
    need(createPerson(run, opening));
    const guest = actor(run, 'guest');
    expect(guest.skills).toEqual({
      harbour: { level: 0.9, practicedMs: 3_600_000, lastPracticed: spec.start - 1234 },
    });
    expect(guest.family.aptitudes).toEqual({ harbour: 1.2, rowing: 0.7 });
    expect(guest.experience.credentials[0]).toMatchObject({
      skill: 'harbour',
      issuer: 'third-world',
      until: spec.start + 500,
    });
    const at = spec.start + delay;
    const host = { type: 'host' as const, id: spec.host.id };
    const offers = exampleOffers('guest', ['wait']);
    if (!offers[0]) throw Error('missing job');
    offers[0].requiresCredential = { skill: 'harbour', issuer: spec.host.id };
    const result = need(
      step(run, {
        until: at,
        inputs: [
          {
            kind: 'observation.received',
            id: 'sign',
            at,
            source: host,
            payload: {
              person: 'guest',
              evidenceId: 'notice',
              percepts: [
                percept('board', {
                  occurredAt: at,
                  salience: 1,
                  signal: { clarity: 1, minimum: 0.8, language: 'harbour' },
                }),
              ],
            },
          },
          ...openingInputs([{ id: 'guest', offers }]).map((input) => ({ ...input, at, source: host })),
        ],
      }),
    );
    expect(
      result.events.some(({ data }) => data.kind === 'observation-attended' && data.perceptId === 'board'),
    ).toBe(true);
    expect(result.boundary.type === 'world-required').toBe(delay < 500);
    const archive = exportRun(run);
    expect(need(replay(archive)).fullHash).toBe(archive.hashes.full);
  }
});

test('a translated skill keeps the earlier peak, current level and date through transfer and replay', () => {
  const { spec, opening, passport } = translator(false, 0.95);
  const record = passport.retained?.skills?.find((s) => s.id === 'port')?.learned;
  expect(record).toMatchObject({ level: 0.9, peakLevel: 0.95 });
  const run = need(createRun(spec));
  need(createPerson(run, opening));
  const save = exportRun(run);
  const guest = actor(need(restoreRun(JSON.parse(JSON.stringify(save)))), 'guest');
  expect(guest.skills.harbour).toEqual({ ...record, lastPracticed: spec.start - 1234 });
  expect(need(replay(save)).fullHash).toBe(save.hashes.full);
  if (!record) throw Error('missing port language');
  record.peakLevel = 0.8;
  expect(() => validatePortablePerson(passport)).toThrow();
  const fresh = need(createRun(spec));
  expect(createPerson(fresh, opening).ok).toBe(false);
  const local = authoredPerson('resident', 'Resident');
  local.state.skills = [{ id: 'harbour', ...record, lastPracticed: spec.start }];
  expect(createPerson(fresh, local).ok).toBe(false);
});

test('a late arrival neither renews an expired permit nor practises in transit', () => {
  const { spec, opening } = translator();
  const run = need(createRun(spec));
  need(createPerson(run, authoredPerson('local', 'Local')));
  const at = spec.start + 1000;
  need(
    step(run, {
      until: at,
      inputs: [
        {
          id: 'visitor',
          at,
          source: { type: 'host', id: spec.host.id },
          kind: 'person.arrived',
          payload: { authored: opening, arrivalEvidenceId: 'brought-by-ferry' },
        },
      ],
    }),
  );
  const visitor = need(
    inspect(run, {
      perspective: { kind: 'host' },
      people: [opening.id],
      select: ['experience', 'skills'],
    }),
  ).people[0];
  if (visitor?.kind !== 'host') throw Error('missing visitor');
  const experience = visitor.parts.find((p) => p.select === 'experience');
  const skills = visitor.parts.find((p) => p.select === 'skills');
  expect(experience?.value).toMatchObject({ at, credentials: [] });
  expect(skills?.value).toMatchObject([
    { id: 'harbour', practicedMs: 3_600_000, lastPracticed: spec.start - 1234 },
  ]);
  const hash = exportRun(run).hashes.full;
  const { opening: start, chunk, head } = need(exportRunJournal(run));
  const restored = need(restoreRunJournal({ opening: start, chunks: [chunk], head }));
  expect(exportRun(restored.run).hashes.full).toBe(hash);
  expect(need(verifyRunCopy(exportRunCopy(run))).fullHash).toBe(hash);
});

test('missing skills, changed domain, future practice and a conflicting opening cannot replace competence', () => {
  const { passport } = translator();
  const missing = structuredClone(passport);
  if (missing.retained) delete missing.retained.skills;
  expect(() => validatePortablePerson(missing)).toThrow();
  for (const problem of ['domain', 'future', 'duplicate', 'opening', 'aptitude', 'unmapped'] as const) {
    const { spec, opening, passport, mapping } = translator();
    const skill = passport.retained?.skills?.find((q) => q.id === 'port');
    const language = spec.definitions.skills[0];
    if (!passport.retained?.skills || !skill?.learned || !language) throw Error('missing language');
    if (problem === 'domain') language.domain = 'motor';
    if (problem === 'future') skill.learned.lastPracticed = START + 1;
    if (problem === 'duplicate') passport.retained.skills = [...passport.retained.skills, skill];
    if (problem === 'opening') opening.state.skills = [{ id: 'harbour', ...skill.learned }];
    if (problem === 'aptitude') opening.state.family.aptitudes.rowing = 2;
    if (problem === 'unmapped') mapping.references = mapping.references.filter((row) => row.kind !== 'skill');
    const run = need(createRun(spec)),
      before = exportRun(run).hashes.full;
    expect(createPerson(run, opening).ok, problem).toBe(false);
    expect(exportRun(run).hashes.full).toBe(before);
  }
});

test('future retained recall refuses atomically while a present recall restores and replays', () => {
  const { passport } = source();
  if (passport.version !== 2) throw Error('expected retained passport');
  const episode = firstFixture(passport.retained.memory.episodes);
  episode.recalledAt = passport.retained.at + 1;
  const { spec, opening } = destination(passport);
  const run = need(createRun(spec)),
    before = exportRun(run).hashes.full;
  expect(createPerson(run, opening).ok).toBe(false);
  expect(exportRun(run).hashes.full).toBe(before);
  episode.recalledAt = passport.retained.at;
  need(createPerson(run, opening));
  const archive = exportRun(run);
  expect(exportRun(need(restoreRun(JSON.parse(JSON.stringify(archive))))).hashes).toEqual(archive.hashes);
  expect(need(replay(archive)).fullHash).toBe(archive.hashes.full);
});

test('unsupported active work refuses projection without changing the run and a calm control succeeds', () => {
  const run = setup();
  const before = exportRun(run).hashes.full;
  const query = {
    perspective: { kind: 'host' as const },
    people: ['ada'],
    select: ['persona' as const],
    portable: { person: 'ada', castId: 'ada', castRevision: '1' },
  };
  expect(inspect(run, query).ok).toBe(true);
  expect(exportRun(run).hashes.full).toBe(before);
  const person = authoredPerson('ada', 'Ada');
  person.state.agenda.precommitments = [
    { id: 'pre1', action: 'work', bias: 0.3, fromMsOfDay: 0, toMsOfDay: 86399999 },
  ];
  const active = setup([person]),
    activeBefore = exportRun(active).hashes.full;
  expect(inspect(active, query).ok).toBe(false);
  expect(exportRun(active).hashes.full).toBe(activeBefore);
});

// Captured from actual @adam0white/human-framework@3.0.0 (engine 2.23.0)
// using createPerson, heldNorms, promise, seedSourceTrust, seedBelief, remember,
// snapshot and restore. This fixture has no HF4-manufactured legacy state.
test('actual native legacy source retains age, minute-based prayer duty, belief, trust and memory through a shifted arrival', () => {
  const native = JSON.parse(
    readFileSync(new URL('./fixtures/portable-legacy-2.23.json', import.meta.url), 'utf8'),
  );
  const spec = exampleSpec();
  spec.definitions.norms = structuredClone(DEFAULT_NORMS);
  spec.definitions.sources = [...spec.definitions.sources, { type: 'person', id: 'neighbor' }];
  const input = {
    castId: 'cast.legacy',
    castRevision: '1',
    game: 'legacy-source',
    engine: native.engineVersion,
    person: native.person,
    history: [],
    calendar: { definition: spec.definitions.calendar, norms: DEFAULT_NORMS },
    legacyNormProvenance: Object.fromEntries(DEFAULT_NORMS.map((n) => [n.id, n.provenance])),
    legacyNormCatalogue: native.sourceNorms,
  };
  const passport = projectPortablePerson(input);
  if (passport.version !== 2) throw Error('missing retained projection');
  expect(passport.retained.at).toBe(60000000);
  expect(passport.retained.bornAt).toBe(native.person.life.bornAt * 60000);
  const opening = authoredPerson('arrival', 'Arrival');
  opening.identity.birthAt = -500000000000;
  opening.identity.sex = passport.retained.sex === 'female' ? 'male' : 'female';
  const originalIdentity = structuredClone(opening.identity);
  opening.portable = {
    person: passport,
    mapping: {
      offsetMs: START - passport.retained.at,
      references: [{ kind: 'action', source: 'pray', target: 'work' }],
    },
  };
  const run = need(createRun(spec));
  need(createPerson(run, opening));
  const arrival = actor(run, 'arrival');
  expect(arrival.now - arrival.life.bornAt).toBe((native.person.now - native.person.life.bornAt) * 60000);
  expect(arrival.agenda.commitments[0]).toMatchObject({
    id: 'c1',
    kind: 'worship',
    status: 'pending',
    from: START,
    until: START + 3600000,
    actions: ['work'],
    normId: 'salah',
  });
  expect(arrival.memory.beliefs[0]).toMatchObject({
    prop: 'well:open',
    logOdds: native.person.memory.beliefs[0].logOdds,
    updatedAt: START,
  });
  expect(arrival.memory.sourceTrust).toEqual({ neighbor: 0.7 });
  expect(arrival.memory.episodes[0]).toMatchObject({
    id: 'e0',
    at: START - 600000,
    summary: 'Visited the well.',
  });
  const initialArchive = exportRun(run);
  expect(opening.identity).toEqual(originalIdentity);
  expect(initialArchive.initial.people[0]?.identity.birthAt).toBe(arrival.life.bornAt);
  expect(initialArchive.initial.people[0]?.identity.sex).toBe(passport.retained.sex);
  expect(exportRun(need(restoreRun(JSON.parse(JSON.stringify(initialArchive))))).hashes).toEqual(
    initialArchive.hashes,
  );
  need(step(run, { until: START + 1000, inputs: [] }));
  const archive = exportRun(run);
  expect(exportRun(need(restoreRun(JSON.parse(JSON.stringify(archive))))).hashes).toEqual(archive.hashes);
  expect(need(replay(archive)).fullHash).toBe(archive.hashes.full);
  expect(() => projectPortablePerson({ ...input, legacyNormProvenance: undefined })).toThrow();
  expect(() => projectPortablePerson({ ...input, engine: '2.21.0' })).toThrow();
  const divergent = structuredClone(native.sourceNorms);
  divergent[0].label = 'An unsourced replacement claim';
  expect(() => projectPortablePerson({ ...input, legacyNormCatalogue: divergent })).toThrow();
});

test('legacy optional exemption expiry converts minutes before shifted admission', () => {
  const native = JSON.parse(
    readFileSync(new URL('./fixtures/portable-legacy-2.23.json', import.meta.url), 'utf8'),
  );
  // A bounded legacy optional-field control; the actual native fixture is unchanged.
  native.person.agenda.exemptions = {
    traveling: { kind: 'known', value: true, evidenceIds: ['trip-legacy'] },
    illnessSeverity: { kind: 'unobserved' },
    validUntil: 1060,
  };
  const passport = projectPortablePerson({
    castId: 'cast.legacy',
    castRevision: '1',
    game: 'legacy-source',
    engine: native.engineVersion,
    person: native.person,
    history: [],
    calendar: { definition: exampleSpec().definitions.calendar, norms: DEFAULT_NORMS },
    legacyNormProvenance: Object.fromEntries(DEFAULT_NORMS.map((n) => [n.id, n.provenance])),
    legacyNormCatalogue: native.sourceNorms,
  });
  if (passport.version !== 2) throw Error('missing retained projection');
  expect(passport.retained.agenda.exemptions.validUntil).toBe(63600000);
  const spec = exampleSpec();
  spec.definitions.norms = structuredClone(DEFAULT_NORMS);
  spec.definitions.sources = [...spec.definitions.sources, { type: 'person', id: 'neighbor' }];
  const opening = authoredPerson('arrival', 'Arrival');
  opening.portable = {
    person: passport,
    mapping: {
      offsetMs: START - passport.retained.at,
      references: [{ kind: 'action', source: 'pray', target: 'work' }],
    },
  };
  const run = need(createRun(spec));
  need(createPerson(run, opening));
  expect(actor(run, 'arrival').agenda.exemptions).toMatchObject({
    traveling: { kind: 'known', value: true, evidenceIds: ['trip-legacy'] },
    validUntil: START + 3600000,
  });
  const archive = exportRun(run);
  expect(need(replay(archive)).fullHash).toBe(archive.hashes.full);
});

test('released approximate v1 still accepts an actual quiet native legacy shape with optional stores absent', () => {
  const native = JSON.parse(
    readFileSync(new URL('./fixtures/portable-legacy-2.23.json', import.meta.url), 'utf8'),
  );
  // The source duty is released explicitly in this source fixture control. Optional
  // gists and contradiction stores remain absent exactly as the source emitted them.
  native.person.agenda.commitments[0].status = 'released';
  const passport = projectPortablePerson({
    castId: 'cast.legacy',
    castRevision: '1',
    game: 'legacy-source',
    engine: native.engineVersion,
    person: native.person,
    history: ['Approximate arrival; the full source memory remains archived.'],
  });
  expect(passport.version).toBe(1);
  expect(passport.history[0]?.summary).toContain('full source memory remains archived');
  const { spec, opening } = destination(passport);
  opening.state.agenda.commitments = [
    { id: 'local', kind: 'duty', actions: ['help'], from: START, until: START + 60000, importance: 0.6 },
  ];
  const run = need(createRun(spec));
  need(createPerson(run, opening));
  expect(actor(run, 'guest').agenda.commitments[0]).toMatchObject({ id: 'local', actions: ['help'] });
  expect(need(replay(exportRun(run))).fullHash).toBe(exportRun(run).hashes.full);
});

test('runtime portable arrival preserves prior history and refuses invalid admission atomically', () => {
  const { passport } = source();
  passport.history = [{ game: 'prior-world', summary: 'Finished the earlier repair.' }];
  passport.omittedHistory = 3;
  const { spec, opening } = destination(passport);
  const run = need(createRun(spec));
  need(createPerson(run, authoredPerson('resident', 'Resident')));
  need(step(run, { until: START + 1000, inputs: [] }));
  opening.portable.mapping.offsetMs = 0;
  const input = {
    id: 'retained-arrival',
    at: START + 1001,
    source: { type: 'host' as const, id: spec.host.id },
    kind: 'person.arrived' as const,
    payload: { authored: opening, arrivalEvidenceId: 'accepted-job' },
  };
  const before = exportRun(run);
  const future = structuredClone(input);
  future.payload.authored.portable.mapping.offsetMs = 1002;
  expect(step(run, { until: START + 1001, inputs: [future] }).ok).toBe(false);
  expect(exportRun(run)).toEqual(before);
  const malformed = structuredClone(input);
  malformed.payload.authored.portable.person.castId = 'not a valid id';
  expect(step(run, { until: START + 1001, inputs: [malformed] }).ok).toBe(false);
  expect(exportRun(run)).toEqual(before);
  const invalid = structuredClone(input);
  invalid.payload.authored.portable.mapping.references = [];
  expect(step(run, { until: START + 1001, inputs: [invalid] }).ok).toBe(false);
  expect(exportRun(run)).toEqual(before);
  need(step(run, { until: START + 1001, inputs: [input] }));
  expect(actor(run, 'guest').memory.beliefs[0]?.prop).toBe('stairs-safe');
  expect(actor(run, 'guest').agenda.commitments[0]).toMatchObject({
    from: START,
    until: START + 60000,
    status: 'pending',
  });
  const query = {
    perspective: { kind: 'host' as const },
    people: ['guest'],
    select: ['persona' as const],
    portable: { person: 'guest', castId: 'cast.ada', castRevision: '1' },
  };
  const projected = need(inspect(run, query)).people[0];
  if (projected?.kind !== 'host') throw Error('missing host');
  const part = projected.parts.find((p) => p.select === 'persona');
  if (part?.select !== 'persona') throw Error('missing passport');
  expect(part.value.history).toEqual(passport.history);
  expect(part.value.omittedHistory).toBe(3);
  expect(inspect(run, { ...query, portable: { ...query.portable, castId: 'forged' } }).ok).toBe(false);
  const queued = structuredClone(input);
  queued.id = 'not-yet-arrived';
  queued.at = START + 2000;
  queued.payload.authored.portable.person.castId = 'forged';
  const deciding = openingInputs([{ id: 'resident', offers: exampleOffers('resident') }]).map((entry) => ({
    ...entry,
    at: START + 1002,
    source: { type: 'host' as const, id: spec.host.id },
  }));
  const boundary = need(step(run, { until: START + 2000, inputs: [...deciding, queued] }));
  expect(boundary.at).toBe(START + 1002);
  need(inspect(run, query));
  const archive = exportRun(run);
  const restored = need(restoreRun(JSON.parse(JSON.stringify(archive))));
  expect(exportRun(restored)).toEqual(archive);
  expect(inspect(restored, query)).toEqual(inspect(run, query));
  expect(need(replay(archive)).fullHash).toBe(archive.hashes.full);
  const late = need(createRun(spec));
  need(step(late, { until: START + 61000, inputs: [] }));
  need(step(late, { until: START + 61001, inputs: [{ ...input, at: START + 61001 }] }));
  expect(actor(late, 'guest').agenda.commitments[0]).toMatchObject({
    from: START,
    until: START + 60000,
    status: 'pending',
  });
  expect(need(replay(exportRun(late))).verified).toBe(true);
});

test('portable admission refuses a legacy key that names both an action and a targeted action', () => {
  const { passport } = source();
  if (passport.version !== 2) throw Error('Missing retained memory');
  const key = `work@${passport.source.personId}`;
  const targeted = { ...firstFixture(passport.retained.memory.expectations), key };
  passport.retained.memory.expectations.push(targeted);
  const { spec, opening } = destination(passport);
  spec.definitions.actions = [
    ...spec.definitions.actions,
    { ...firstFixture(spec.definitions.actions), id: key },
  ];
  const run = need(createRun(spec));
  expect(createPerson(run, opening).ok).toBe(false);
  targeted.actionLength = 'work'.length;
  need(createPerson(run, opening));
  expect(actor(run, opening.id).memory.expectations.at(-1)).toMatchObject({
    key: `help@${opening.id}`,
    actionLength: 'help'.length,
  });
});

test('HF5 carries practice and expiry through mapped actions, references and the new clock', () => {
  const { passport } = source();
  if (!passport.retained?.experience) throw Error('Missing experience');
  const retained = passport.retained;
  const practiced = rememberExperience(passport.retained.experience, retained.at, 'lesson', {
    kind: 'practice',
    action: 'work',
    outcome: 1,
    difficulty: 0.7,
    danger: 0,
  });
  const chosen = rememberExperience(practiced, retained.at, 'oath', {
    kind: 'purpose',
    purpose: 'repair',
    actions: ['work'],
    conflicts: ['rest'],
    importance: 0.6,
  });
  retained.experience = rememberExperience(chosen, retained.at, 'award', {
    kind: 'credential',
    issuer: 'world',
    skill: 'first-aid',
    status: 'issued',
    until: retained.at + 60000,
  });
  retained.experience = rememberExperience(retained.experience, retained.at, 'inspection', {
    kind: 'rule',
    rule: 'cross',
    given: [{ prop: 'stairs-safe', value: true }],
    conclude: { prop: 'passable', value: true },
    confidence: 0.9,
  });
  const { spec, opening } = destination(passport);
  if (!opening.portable) throw Error('missing mapping');
  const mapping = opening.portable.mapping;
  mapping.references = [
    ...mapping.references,
    { kind: 'proposition', source: 'stairs-safe', target: 'steps-clear' },
    { kind: 'proposition', source: 'passable', target: 'open' },
  ];
  const target = need(createRun(spec));
  need(createPerson(target, opening));
  const got = actor(target, 'guest').experience;
  expect(got.rules[0]).toMatchObject({
    given: [{ prop: 'steps-clear', value: true }],
    conclude: { prop: 'open', value: true },
    at: retained.at,
  });
  expect(actor(target, 'guest').memory.beliefs[0]?.prop).toBe('steps-clear');
  expect(got.practices[0]?.action).toBe('help');
  expect(got.purposes[0]).toMatchObject({
    purpose: 'repair',
    actions: ['help'],
    conflicts: ['rest'],
    since: retained.at,
  });
  const bad = structuredClone(passport);
  const purpose = bad.retained?.experience?.purposes[0];
  if (!purpose) throw Error('No held purpose');
  purpose.servedMs = 1;
  const impossible = destination(bad);
  expect(createPerson(need(createRun(impossible.spec)), impossible.opening).ok).toBe(false);
  expect(got.credentials[0]).toMatchObject({ issuer: 'third-world', until: retained.at + 60000 });
  expect(got.practices[0]?.evidence).toBe('lesson');
  expect(practiced.practices[0]?.action).toBe('work');
  const tampered = structuredClone(passport);
  if (tampered.retained) delete tampered.retained.experience;
  const invalid = destination(tampered);
  expect(createPerson(need(createRun(invalid.spec)), invalid.opening).ok).toBe(false);
});

test('the departing person cannot return as a model of their own social practice', () => {
  for (const model of ['ada', 'self']) {
    const { passport } = source();
    const r = passport.retained;
    if (!r?.experience) throw Error('Missing experience');
    r.experience = rememberExperience(r.experience, r.at, 'example', {
      kind: 'example',
      action: 'work',
      model,
      endorsement: 1,
      credibility: 1,
    });
    const { spec, opening } = destination(passport);
    const run = need(createRun(spec)),
      before = exportRun(run);
    expect(createPerson(run, opening)).toMatchObject({ ok: false, error: { path: '$.portable' } });
    expect(exportRun(run)).toEqual(before);
  }
});
