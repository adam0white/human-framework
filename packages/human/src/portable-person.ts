/** SCOPE: versioned person exchange across HF engine generations. Version 1 is
 * approximate; version 2 retains supported memory and obligations with explicit
 * calendar/provenance mapping. Source runtime continuations and RNG stay archived.
 * Unsupported active work refuses admission; no recovery or settlement is implied.
 */

import { type ExperienceState, experienceIssue } from './experience/experience.ts';
import { canonicalJson, compareCodePoints } from './run-canonical.ts';
import type * as T from './run-schema.ts';
import { validateData } from './run-validation.ts';

export type PortableCalendar = {
  definition: T.CalendarDefinition;
  norms: T.DeepReadonly<readonly T.SourcedNorm[]>;
};
export type PortableRetainedState = {
  /** Required for HF5 sources. Older sources did not record this evidence. */
  experience?: ExperienceState;
  /** An aptitude or a certificate can precede the first lesson. Only learned carries a level. */
  skills?: readonly { id: T.Id; domain: T.LearningDomain; learned?: T.Skill; aptitude?: number }[];
  at: T.Time;
  bornAt: T.Time;
  sex: T.LifeCourse['sex'];
  memory: T.MemoryState;
  heldNorms: readonly T.HeldNorm[];
  agenda: Pick<T.AgendaState, 'commitments' | 'owed' | 'lapse' | 'nextId' | 'exemptions'>;
  calendar: PortableCalendar;
};
export type PortableAdmission = {
  person: PortablePerson;
  mapping: {
    offsetMs: number;
    references: readonly {
      kind: 'action' | 'entity' | 'source' | 'norm' | 'proposition' | 'skill';
      source: string;
      target: string;
    }[];
  };
};

interface PortablePersonBase {
  format: 'hf-portable-person';
  castId: string;
  castRevision: string;
  source: { game: string; engine: string; personId: string };
  state: {
    traits: Record<string, number>;
    values: Record<string, number>;
    body: {
      satiety: number;
      hydration: number;
      sleepPressure: number;
      exertion: number;
      fitness: number;
      health: number;
      pain: number;
      sleepDebtHours: number;
    };
    mood: { valence: number; arousal: number };
  };
  history: { game: string; summary: string }[];
  omittedHistory: number;
}
export type PortablePerson = PortablePersonBase &
  ({ version: 1; retained?: never } | { version: 2; retained: PortableRetainedState });
type Data = Record<string, unknown>;
const TRAITS = ['honesty', 'emotionality', 'extraversion', 'agreeableness', 'conscientiousness', 'openness'];
const VALUES = [
  'benevolence',
  'universalism',
  'tradition',
  'conformity',
  'security',
  'achievement',
  'power',
  'hedonism',
  'stimulation',
  'selfDirection',
];
const BODY = [
  'satiety',
  'hydration',
  'sleepPressure',
  'exertion',
  'fitness',
  'health',
  'pain',
  'sleepDebtHours',
];
const refusal =
  'This person cannot continue here with this saved history. Keep the source chapter or export it. Your saved history has not been replaced.';
function fail(): never {
  throw new Error(refusal);
}
function object(v: unknown): Data {
  if (
    !v ||
    typeof v !== 'object' ||
    Array.isArray(v) ||
    ![Object.prototype, null].includes(Object.getPrototypeOf(v))
  )
    fail();
  return v as Data;
}
function keys(v: Data, expected: string[]): void {
  if (Object.keys(v).sort().join(',') !== [...expected].sort().join(',')) fail();
}
function number(v: unknown, min = 0, max = 1): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) fail();
  return v;
}
function units(v: unknown, names: string[]): Record<string, number> {
  const d = object(v);
  keys(d, names);
  return Object.fromEntries(names.map((k) => [k, number(d[k])]));
}
function token(v: unknown): string {
  if (
    typeof v !== 'string' ||
    !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/.test(v) ||
    ['constructor', 'prototype', '__proto__'].includes(v)
  )
    fail();
  return v;
}
function engine(v: unknown): string {
  if (typeof v !== 'string' || !/^(?:2\.(?:21|23)\.0|[345]\.\d+\.\d+)$/.test(v)) fail();
  return v;
}
export function validatePortablePerson(input: unknown): PortablePerson {
  const p = object(input);
  keys(p, [
    'format',
    'version',
    'castId',
    'castRevision',
    'source',
    'state',
    'history',
    'omittedHistory',
    ...(p.version === 2 ? ['retained'] : []),
  ]);
  if (p.format !== 'hf-portable-person' || ![1, 2].includes(p.version as number)) fail();
  if (p.version === 2 && !validateData('PortableRetainedState', p.retained).ok) fail();
  token(p.castId);
  token(p.castRevision);
  const source = object(p.source);
  keys(source, ['game', 'engine', 'personId']);
  token(source.game);
  const personId = token(source.personId);
  const edition = engine(source.engine);
  if (p.version === 2) {
    const retained = p.retained as PortableRetainedState;
    if (edition.startsWith('5.') !== (retained.experience !== undefined)) fail();
    if (edition.startsWith('5.') !== (retained.skills !== undefined)) fail();
    if (retained.experience && experienceIssue(retained.experience, retained.at, personId, retained.memory))
      fail();
    const seen = new Set<string>();
    const credentials = new Set(retained.experience?.credentials.map((q) => q.skill));
    for (const { id, learned, aptitude } of retained.skills ?? []) {
      if (seen.has(id) || (!learned && aptitude === undefined && !credentials.has(id))) fail();
      seen.add(id);
      if (aptitude !== undefined) number(aptitude, 0.25, 4);
      if (
        learned &&
        ((learned.peakLevel !== undefined && learned.peakLevel < learned.level) ||
          learned.lastPracticed > retained.at ||
          !Number.isSafeInteger(retained.at - learned.lastPracticed))
      )
        fail();
    }
  }
  const state = object(p.state);
  keys(state, ['traits', 'values', 'body', 'mood']);
  units(state.traits, TRAITS);
  units(state.values, VALUES);
  const body = object(state.body);
  keys(body, BODY);
  for (const k of BODY) number(body[k], 0, k === 'sleepDebtHours' ? 168 : 1);
  const mood = object(state.mood);
  keys(mood, ['valence', 'arousal']);
  number(mood.valence, -1);
  number(mood.arousal);
  if (!Array.isArray(p.history) || p.history.length > 16) fail();
  for (const h of p.history) {
    const entry = object(h);
    keys(entry, ['game', 'summary']);
    token(entry.game);
    if (typeof entry.summary !== 'string' || !entry.summary.trim() || entry.summary.length > 240) fail();
  }
  if (!Number.isSafeInteger(p.omittedHistory) || number(p.omittedHistory, 0, Number.MAX_SAFE_INTEGER) < 0)
    fail();
  return structuredClone(input) as PortablePerson;
}
function array(v: unknown): unknown[] {
  if (!Array.isArray(v)) fail();
  return v;
}
/** Refuse source state that this approximate contract cannot honour. Unknown
 * clinical or temporal state is never converted into a healthy, debt-free arrival.
 */
function quiet(person: Data, modern: boolean, retained = false): void {
  const body = object(person.body),
    agenda = object(person.agenda);
  if (modern) {
    number(body.depletion);
    array(agenda.owed);
    array(object(person.will).precommitments);
    const projects = object(person.projects);
    array(projects.contributions);
    array(projects.setbacks);
    array(projects.prospects);
    array(projects.history);
    if (projects.pendingAct) fail();
    object(person.family);
    const bonds = object(person.bonds);
    array(bonds.courtships);
    array(bonds.marriages);
    object(body.exposures);
    if (person.activity !== null) fail();
  }
  if (
    body.alive !== true ||
    body.asleep !== false ||
    person.activity ||
    body.downed ||
    array(body.injuries).length ||
    array(body.illnesses).length ||
    (!retained &&
      array(agenda.commitments).some((c) => {
        const duty = object(c);
        return (
          !['kept', 'broken', 'released'].includes(String(duty.status)) ||
          duty.recurEvery !== undefined ||
          duty.recurEveryMs !== undefined
        );
      })) ||
    (!retained && agenda.owed !== undefined && array(agenda.owed).length) ||
    (!retained && agenda.lapse) ||
    array(agenda.goals).some((g) => object(g).status === 'active') ||
    (agenda.precommitments !== undefined && array(agenda.precommitments).length)
  )
    fail();
  if (person.will && array(object(person.will).precommitments).length) fail();
  if (person.pursuit && object(person.pursuit).current) fail();
  if (person.conscience && array(object(person.conscience).breaches).some((b) => !object(b).repaired)) fail();
  const projects = person.projects === undefined ? undefined : object(person.projects);
  if (projects && (projects.currentGoalId || (Array.isArray(projects.goals) && projects.goals.length)))
    fail();
  const family = person.family === undefined ? undefined : object(person.family),
    bonds = person.bonds === undefined ? undefined : object(person.bonds);
  const mourning = bonds?.mourning === undefined ? undefined : object(bonds.mourning);
  if (
    family?.pregnancy ||
    (mourning &&
      number(person.now, -Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER) <
        number(mourning.until, -Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER)) ||
    (bonds && array(bonds.courtships).length) ||
    (bonds && array(bonds.marriages).some((m) => object(m).endedAt === undefined))
  )
    fail();
  // Exposure cannot disappear on HF3 entry. Depletion becomes at least as much sleep pressure.
  if (
    body.exposures &&
    (Array.isArray(body.exposures) ? body.exposures : Object.values(object(body.exposures))).some((x) => {
      const e = object(x);
      return number(e.recent) !== 0 || number(e.cumulative, 0, Number.MAX_VALUE) !== 0;
    })
  )
    fail();
}
function bodyDepletion(b: Data): number {
  return b.depletion === undefined ? 0 : number(b.depletion);
}
/** Preserve the stored practice anchors. The source host supplies domains
 * because they live in the definitions outside the actor. */
function retainedSkills(person: Data, definitions: T.DeepReadonly<readonly T.SkillDefinition[]>) {
  const levels = object(person.skills);
  const aptitudes = object(object(person.family).aptitudes);
  const domains = new Map(definitions.map((q) => [q.id, q.domain]));
  if (domains.size !== definitions.length) fail();
  const ids = new Set([...Object.keys(levels), ...Object.keys(aptitudes)]);
  for (const row of array(object(person.experience).credentials)) {
    const id = object(row).skill;
    if (typeof id === 'string' && domains.has(id)) ids.add(id);
  }
  return [...ids].sort(compareCodePoints).map((id) => {
    const domain = domains.get(id);
    if (!domain) fail();
    return {
      id,
      domain,
      ...(Object.hasOwn(levels, id) ? { learned: levels[id] } : {}),
      ...(Object.hasOwn(aptitudes, id) ? { aptitude: aptitudes[id] } : {}),
    };
  });
}
/** Legacy 2.21/2.23/3.x source clocks are minutes. This explicit projection
 * converts semantic times, never scheduler continuations or RNG. Missing optional
 * legacy stores mean empty stores; missing held-norm provenance requires a caller
 * supplied sourced attribution, not a guessed ruling.
 */
function retainedState(
  person: Data,
  calendar: PortableCalendar,
  sourceEngine: string,
  normProvenance?: Record<string, T.NormProvenance>,
  legacyCatalogue?: readonly unknown[],
  skillDefinitions: T.DeepReadonly<readonly T.SkillDefinition[]> = [],
): PortableRetainedState {
  const modern = /^[45]\./.test(sourceEngine);
  const memory = structuredClone(object(person.memory));
  const agenda = object(person.agenda);
  if (!modern) {
    memory.gists ??= [];
    memory.nextGist ??= 0;
    memory.contradictions ??= [];
  }
  const heldNorms = structuredClone(array(object(person.conscience).norms));
  const retained = {
    ...(sourceEngine.startsWith('5.')
      ? {
          experience: structuredClone(person.experience),
          skills: retainedSkills(person, skillDefinitions),
        }
      : {}),
    at: person.now,
    bornAt: object(person.life).bornAt,
    sex: object(person.life).sex,
    memory,
    heldNorms,
    agenda: {
      exemptions: structuredClone(
        agenda.exemptions ?? { traveling: { kind: 'unobserved' }, illnessSeverity: { kind: 'unobserved' } },
      ),
      commitments: structuredClone(array(agenda.commitments)),
      owed: structuredClone(agenda.owed ?? []),
      nextId: agenda.nextId,
      ...(agenda.lapse === undefined ? {} : { lapse: structuredClone(agenda.lapse) }),
    },
    calendar,
  };
  if (!modern) {
    const ms = (time: unknown) => {
      const value = number(time, -Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER) * 60000;
      if (!Number.isSafeInteger(value)) fail();
      return value;
    };
    retained.at = ms(retained.at);
    retained.bornAt = ms(retained.bornAt);
    const exemptions = object(retained.agenda.exemptions);
    if (exemptions.validUntil !== undefined) exemptions.validUntil = ms(exemptions.validUntil);
    for (const v of [...array(memory.episodes), ...array(memory.gists)]) {
      const episode = object(v);
      episode.at = ms(episode.at);
      if (episode.recalledAt !== undefined) episode.recalledAt = ms(episode.recalledAt);
      for (const key of ['firstAt', 'lastAt'])
        if (episode[key] !== undefined) episode[key] = ms(episode[key]);
    }
    for (const v of array(memory.beliefs)) {
      const belief = object(v);
      belief.updatedAt = ms(belief.updatedAt);
      if (belief.provenance) object(belief.provenance).at = ms(object(belief.provenance).at);
    }
    for (const v of array(memory.contradictions)) object(v).at = ms(object(v).at);
    for (const v of retained.agenda.commitments) {
      const commitment = object(v);
      commitment.from = ms(commitment.from);
      commitment.until = ms(commitment.until);
      if (commitment.recurEvery !== undefined) {
        commitment.recurEveryMs = ms(commitment.recurEvery);
        delete commitment.recurEvery;
      }
      if (commitment.recurUntil !== undefined) commitment.recurUntil = ms(commitment.recurUntil);
      if (commitment.exempt) object(commitment.exempt).at = ms(object(commitment.exempt).at);
    }
    for (const v of array(retained.agenda.owed)) {
      const owed = object(v);
      owed.at = ms(owed.at);
      if (owed.lapseSince !== undefined) owed.lapseSince = ms(owed.lapseSince);
    }
    if (retained.agenda.lapse) object(retained.agenda.lapse).since = ms(object(retained.agenda.lapse).since);
    for (const v of heldNorms) {
      const held = object(v);
      if (held.provenance === undefined) {
        const provenance = normProvenance?.[String(held.normId)];
        const sourced = calendar.norms.find((n) => n.id === held.normId);
        if (!provenance || !sourced || canonicalJson(provenance) !== canonicalJson(sourced.provenance))
          fail();
        const legacy = legacyCatalogue?.find((n) => object(n).id === held.normId);
        const { provenance: _provenance, ...claim } = sourced;
        const comparable = {
          ...claim,
          exemptions: claim.exemptions.map(({ provenance: _p, ...exemption }) => exemption),
        };
        if (
          !legacy ||
          canonicalJson({
            ...object(legacy),
            sources: object(legacy).sources ?? [],
            exemptions: object(legacy).exemptions ?? [],
          }) !== canonicalJson(comparable)
        )
          fail();
        held.provenance = structuredClone(provenance);
      }
    }
  }
  const parsed = validateData('PortableRetainedState', retained);
  if (!parsed.ok) fail();
  return structuredClone(parsed.value) as PortableRetainedState;
}
export function projectPortablePerson(input: {
  castId: string;
  castRevision: string;
  game: string;
  engine: string;
  person: unknown;
  history: string[];
  previous?: T.DeepReadonly<PortablePerson>;
  calendar?: PortableCalendar;
  /** HF5 retained projections need the source definitions of every held skill and aptitude. */
  skillDefinitions?: T.DeepReadonly<readonly T.SkillDefinition[]>;
  legacyNormProvenance?: Record<string, T.NormProvenance>;
  legacyNormCatalogue?: readonly unknown[];
}): PortablePerson {
  const p = object(input.person);
  if (p.engine !== undefined && p.engine !== input.engine) fail();
  quiet(p, /^[45]\./.test(engine(input.engine)), input.calendar !== undefined);
  const b = object(p.body),
    affect = object(p.affect);
  const prior = input.previous === undefined ? undefined : validatePortablePerson(input.previous);
  if (prior?.version === 2 && input.calendar === undefined) fail();
  if (prior && (prior.castId !== input.castId || prior.castRevision !== input.castRevision)) fail();
  const retained =
    input.calendar === undefined
      ? undefined
      : retainedState(
          p,
          input.calendar,
          input.engine,
          input.legacyNormProvenance,
          input.legacyNormCatalogue,
          input.skillDefinitions,
        );
  const entries = [
    ...(prior?.history ?? []),
    ...input.history.map((summary) => ({ game: input.game, summary })),
  ];
  if (input.history.length > 16) fail();
  return validatePortablePerson({
    format: 'hf-portable-person',
    version: input.calendar === undefined ? 1 : 2,
    ...(retained === undefined ? {} : { retained }),
    castId: input.castId,
    castRevision: input.castRevision,
    source: { game: input.game, engine: engine(input.engine), personId: token(p.id) },
    state: {
      traits: units(p.traits, TRAITS),
      values: units(p.values, VALUES),
      body: Object.fromEntries(
        BODY.map((k) => [
          k,
          k === 'sleepDebtHours'
            ? /^[45]\./.test(input.engine)
              ? b.sleepDebtHours
              : (b.sleepDebt ?? 0)
            : k === 'sleepPressure'
              ? Math.max(number(b.sleepPressure), bodyDepletion(b))
              : b[k],
        ]),
      ),
      mood: structuredClone(affect.mood),
    },
    history: entries.slice(-16),
    omittedHistory: (prior?.omittedHistory ?? 0) + Math.max(0, entries.length - 16),
  });
}
/** One admission into an authored HF4 or HF5 opening or a fresh HF3 person. The host
 * keeps the complete validated passport in its replay input, including history.
 * The receiving host owns local roles, biographies and clock/RNG construction.
 */
export function admitPortablePerson<T>(input: unknown, opening: T): T {
  const portable = validatePortablePerson(input);
  if (portable.version === 2) fail();
  const target = structuredClone(opening);
  const p = object(target),
    modern = Object.hasOwn(p, 'state');
  const state = modern ? object(p.state) : p;
  const b = object(state.body),
    incoming = portable.state.body;
  // The receiving chapter keeps its authored routines. Only the source must
  // have no unresolved duty: admission does not erase any receiving commitment.
  if (b.alive === false || b.asleep || b.downed || array(b.injuries).length || array(b.illnesses).length)
    fail();
  // Exact clinical compatibility is required; this contract carries no diagnosis conversion.
  if (b.health !== incoming.health || b.pain !== incoming.pain) fail();
  state.traits = structuredClone(portable.state.traits);
  state.values = structuredClone(portable.state.values);
  if (!modern && state.character) {
    const character = object(state.character);
    character.baseTraits = structuredClone(portable.state.traits);
    character.baseValues = structuredClone(portable.state.values);
  }
  for (const k of BODY) {
    if (k === 'sleepDebtHours') b[modern ? k : 'sleepDebt'] = incoming[k];
    else b[k] = incoming[k as keyof typeof incoming];
  }
  object(state.affect).mood = structuredClone(portable.state.mood);
  return target;
}
