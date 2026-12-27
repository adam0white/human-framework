import { type Attempt, appendAttempt, checkAttempts } from './procedure.ts';
import {
  accountTerm,
  type Recollection,
  type RecollectionQuery,
  recollect,
  reviseAccount,
  validAccounts,
} from './recollection.ts';
import { type Humour, hearHumour, type PlayMemory } from './reflection.ts';
/** Scope: a person's learned response to sustained living conditions, local
 * practice, consent, loss of control and recovery. This is a game model.
 * Fast needs, illness, obligations and actual competence keep their own owners.
 * No inference of access, consent or expertise from a demographic attribute. */

import { clamp01, clampSigned, decay } from '../core/math.ts';
import type { DeepReadonly, Id, Signed, Time, Unit } from '../run-schema.ts';
import { id, unit } from './guard.ts';
import { type BeliefRule, checkRules, type HeldRule } from './inference.ts';

/** Held until replaced. Thermal exposure runs from cold (-1) to hot (+1)
 * after clothing and shelter. Diet describes composition, not calories. */
export interface LivingConditions {
  thermal: Signed;
  protein: Unit;
  variety: Unit;
  sleepQuality: Unit;
  workload: Unit;
  noise: Unit;
  danger: Unit;
  autonomy: Unit;
  companionship: Unit;
}

/** Evidence about a particular action or practice, never a universal rule. */
export type ExperienceEvidence =
  | ({ kind: 'rule' } & BeliefRule)
  | { kind: 'forget-rule'; rule: Id }
  | RecollectionQuery
  | Humour
  | { kind: 'conditions'; conditions: LivingConditions }
  /** Self-reported strategies for attending to everyday gains and setbacks. */
  | { kind: 'appraisal'; reframe: Unit; appreciate: Unit }
  | { kind: 'practice'; action: Id; outcome: Unit; difficulty: Unit; danger: Unit; conflict?: Id }
  | { kind: 'example'; action: Id; model: Id; endorsement: Signed; credibility: Unit; observedAt?: Time }
  /** Zero importance releases this purpose. Other values bind until revised. */
  | { kind: 'purpose'; purpose: Id; actions: readonly Id[]; conflicts: readonly Id[]; importance: Unit }
  | { kind: 'credential'; skill: Id; issuer: Id; status: 'issued' | 'withdrawn'; until: Time }
  | { kind: 'resolution'; action: Id; cue: Id; strength: Unit }
  | { kind: 'encounter'; other: Id; help: Signed; control: Unit; repaired: Unit };
export interface LearnedPractice {
  action: Id;
  confidence: Unit;
  calibrationError: Unit;
  aversion: Unit;
  familiarity: Unit;
  /** Each source has one revisable observation. */
  examples: readonly { model: Id; observedAt: Time; endorsement: Signed; credibility: Unit; evidence: Id }[];
  cue: Id | null;
  resolve: Unit;
  evidence: Id;
}
export interface PersonalEncounter {
  other: Id;
  goodwill: Signed;
  pressure: Unit;
  grievance: Unit;
  evidence: Id;
}
export interface Credential {
  skill: Id;
  issuer: Id;
  until: Time;
  evidence: Id;
}
export interface HeldPurpose {
  purpose: Id;
  actions: readonly Id[];
  conflicts: readonly Id[];
  importance: Unit;
  evidence: Id;
  since: Time;
  /** Elapsed time in completed actions only. Separate clocks allow mixed histories. */
  servedMs: number;
  opposedMs: number;
  last: { action: Id; at: Time; evidence: Id } | null;
}
export interface ExperienceState {
  at: Time;
  conditions: LivingConditions | null;
  appraisal: { reframe: Unit; appreciate: Unit; evidence: Id } | null;
  heat: Signed;
  acclimation: Signed;
  nutrition: Unit;
  sleepLoss: Unit;
  vigilance: Unit;
  strain: Unit;
  isolation: Unit;
  practices: readonly LearnedPractice[];
  encounters: readonly PersonalEncounter[];
  credentials: readonly Credential[];
  purposes: readonly HeldPurpose[];
  rules: readonly HeldRule[];
  play: readonly PlayMemory[];
  attempts: readonly Attempt[];
  recollections: readonly Recollection[];
}
export type ExperienceOffer = {
  actionId: Id;
  target?: Id;
  place?: Id;
  tags?: readonly Id[];
  effort: Unit;
  focus: Unit;
  risk?: Unit;
  mode?: 'awake' | 'sleep';
};
export interface ExperienceTerms {
  load: number;
  recovery: number;
  skill: number;
  caution: number;
  precedent: number;
  resolve: number;
  rapport: number;
  purpose: number;
  recollection: number;
}
const DAY = 86400000;
const MAX_PRACTICES = 32;
const MAX_EXAMPLES = 8;
const MAX_TIES = 32;
const MAX_CREDENTIALS = 32;
const MAX_PURPOSES = 8;
const MAX_ACTIONS = 12;
const minute = 60000;
function clock(at: Time) {
  if (!Number.isSafeInteger(at)) throw new RangeError('Expected an exact time in milliseconds');
}
function conditions(value: DeepReadonly<LivingConditions>): LivingConditions {
  const { thermal, protein, variety, sleepQuality, workload, noise, danger, autonomy, companionship } = value;
  unit(thermal, -1);
  for (const n of [protein, variety, sleepQuality, workload, noise, danger, autonomy, companionship]) unit(n);
  return { thermal, protein, variety, sleepQuality, workload, noise, danger, autonomy, companionship };
}

/** Start with no exposure history. An unknown setting adds no assumed strain. */
export function newExperience(at: Time): ExperienceState {
  clock(at);
  return {
    at,
    conditions: null,
    appraisal: null,
    heat: 0,
    acclimation: 0,
    nutrition: 1,
    sleepLoss: 0,
    vigilance: 0,
    strain: 0,
    isolation: 0,
    practices: [],
    encounters: [],
    credentials: [],
    purposes: [],
    rules: [],
    play: [],
    attempts: [],
    recollections: [],
  };
}

/** Project the same retained state used by a run into a later time.
 * Partial projections compose under constant exposure to floating-point error.
 * A gap costs one decay per quantity, independent of the number of days. */
export function readExperience(source: DeepReadonly<ExperienceState>, at: Time): ExperienceState {
  clock(at);
  const span = at - source.at;
  if (span < 0 || !Number.isSafeInteger(span)) throw new RangeError('Experience time must advance exactly');
  const c = source.conditions;
  const toward = (level: number, target: number, days: number) =>
    span === 0 || level === target ? level : decay(level, span / minute, days * (DAY / minute), target);
  // Independent responses to an explicitly held context keep results invariant
  // to how a renderer, worker or game loop divides a day.
  const heat = c ? toward(source.heat, c.thermal, 1 / 12) : source.heat;
  const acclimation = c ? toward(source.acclimation, c.thermal, 12) : source.acclimation;
  const nutrition = c ? toward(source.nutrition, 0.6 * c.protein + 0.4 * c.variety, 18) : source.nutrition;
  const sleepLoss = c ? toward(source.sleepLoss, 1 - c.sleepQuality, 2) : source.sleepLoss;
  const vigilance = c ? toward(source.vigilance, 0.7 * c.danger + 0.3 * c.noise, 0.25) : source.vigilance;
  const strain = c
    ? toward(
        source.strain,
        clamp01(
          0.3 * c.workload +
            0.25 * c.danger +
            0.2 * (1 - c.autonomy) +
            0.15 * (1 - c.sleepQuality) +
            0.1 * c.noise,
        ),
        7,
      )
    : source.strain;
  const isolation = c ? toward(source.isolation, 1 - c.companionship, 4) : source.isolation;
  return {
    at,
    conditions: c ? { ...c } : null,
    appraisal: source.appraisal && { ...source.appraisal },
    heat,
    acclimation,
    nutrition,
    sleepLoss,
    vigilance,
    strain,
    isolation,
    practices: source.practices.map((p) => ({
      ...p,
      confidence: toward(p.confidence, 0.5, 180),
      familiarity: toward(p.familiarity, 0, 90),
      aversion: toward(p.aversion, 0, 21),
      calibrationError: toward(p.calibrationError, 0, 30),
      examples: p.examples.map((e) => ({ ...e, credibility: toward(e.credibility, 0, 100) })),
      resolve: toward(p.resolve, 0, 10),
    })),
    encounters: source.encounters.map((e) => ({
      ...e,
      goodwill: toward(e.goodwill, 0, 365),
      pressure: toward(e.pressure, 0, 2),
      grievance: toward(e.grievance, 0, 45),
    })),
    rules: source.rules.map(copyRule),
    attempts: source.attempts.map((r) => ({ ...r, cues: r.cues.map((c) => ({ ...c })) })),
    play: source.play.map((x) => ({ ...x })),
    recollections: source.recollections.map((r) => ({ ...r })),
    purposes: source.purposes.map((p) => ({
      ...p,
      actions: [...p.actions],
      conflicts: [...p.conflicts],
      last: p.last && { ...p.last },
    })),
    credentials: source.credentials.filter((q) => q.until > at).map((q) => ({ ...q })),
  };
}

function copyRule(r: DeepReadonly<HeldRule>): HeldRule {
  return {
    rule: r.rule,
    given: r.given.map((p) => ({ ...p })),
    conclude: { ...r.conclude },
    confidence: r.confidence,
    ...(r.preference ? { preference: { ...r.preference } } : {}),
    at: r.at,
    evidence: r.evidence,
  };
}

/** Apply dated, bounded evidence. Repeated reports by a single model cannot
 * manufacture consensus. A credential is issued and revoked by the same source. */
export function rememberExperience(
  source: DeepReadonly<ExperienceState>,
  at: Time,
  evidence: Id,
  event: DeepReadonly<ExperienceEvidence>,
  memory?: DeepReadonly<Pick<import('../run-schema.ts').MemoryState, 'episodes' | 'nextEpisode'>>,
): ExperienceState {
  id(evidence);
  const s = readExperience(source, at);
  switch (event.kind) {
    case 'humour':
      s.play = hearHumour(s, event, evidence);
      break;
    case 'recollection': {
      if (!memory) throw new RangeError('A recollection needs the observer’s own retained episodes');
      const recalled = recollect(s.recollections, memory, event, at, evidence);
      s.recollections = reviseAccount(s.recollections, recalled);
      if (!validAccounts(s.recollections, at, memory)) throw new RangeError('Invalid account');
      break;
    }
    case 'rule':
    case 'forget-rule': {
      id(event.rule);
      const rules = s.rules.filter((r) => r.rule !== event.rule);
      if (event.kind === 'rule') rules.push(copyRule({ ...event, at, evidence }));
      checkRules(rules, s.at);
      s.rules = rules;
      break;
    }
    case 'conditions':
      s.conditions = conditions(event.conditions);
      break;
    case 'appraisal':
      unit(event.reframe);
      unit(event.appreciate);
      s.appraisal = { reframe: event.reframe, appreciate: event.appreciate, evidence };
      break;
    case 'purpose': {
      id(event.purpose);
      unit(event.importance);
      if (!validActions(event)) throw new RangeError('Expected distinct purpose actions and conflicts');
      for (const a of event.actions) id(a);
      for (const a of event.conflicts) id(a);
      const old = s.purposes.find((p) => p.purpose === event.purpose);
      const rest = s.purposes.filter((p) => p.purpose !== event.purpose);
      if (event.importance > 0) {
        if (rest.length >= MAX_PURPOSES) throw new RangeError('Too many active purposes');
        // Changing what counts starts a new account. Reweighting or reordering does not.
        const same =
          old && sameActions(event.actions, old.actions) && sameActions(event.conflicts, old.conflicts);
        rest.push(
          same
            ? { ...old, evidence, importance: event.importance }
            : {
                purpose: event.purpose,
                actions: [...event.actions],
                conflicts: [...event.conflicts],
                importance: event.importance,
                evidence,
                since: at,
                servedMs: 0,
                opposedMs: 0,
                last: null,
              },
        );
      }
      s.purposes = rest;
      break;
    }
    case 'credential': {
      id(event.skill);
      id(event.issuer);
      clock(event.until);
      const rest = s.credentials.filter((q) => q.skill !== event.skill || q.issuer !== event.issuer);
      if (event.status === 'issued') {
        if (event.until <= at) throw new RangeError('Credential must extend into the future');
        if (rest.length >= MAX_CREDENTIALS) throw new RangeError('Too many active credentials');
        rest.push({ skill: event.skill, issuer: event.issuer, until: event.until, evidence });
      } else if (event.status !== 'withdrawn') throw new RangeError('Unknown credential status');
      s.credentials = rest;
      break;
    }
    case 'encounter': {
      id(event.other);
      unit(event.help, -1);
      unit(event.control);
      unit(event.repaired);
      const old = s.encounters.find((e) => e.other === event.other);
      const previous = old?.goodwill ?? 0;
      const goodwill = clampSigned(previous + (event.help - previous) * (event.help < previous ? 0.45 : 0.2));
      const pressure = clamp01((old?.pressure ?? 0) * 0.5 + event.control);
      const harm = clamp01(Math.max(0, -event.help) + event.control * 0.45);
      // Repair can address earlier harm, never erase the harm of this encounter.
      const grievance = clamp01((old?.grievance ?? 0) * (1 - event.repaired) + harm);
      s.encounters = [
        ...s.encounters.filter((e) => e.other !== event.other).slice(1 - MAX_TIES),
        { other: event.other, goodwill, pressure, grievance, evidence },
      ];
      break;
    }
    case 'practice':
    case 'example':
    case 'resolution': {
      id(event.action);
      const old = s.practices.find((p) => p.action === event.action);
      const entry: LearnedPractice = old
        ? { ...old, evidence }
        : {
            action: event.action,
            confidence: 0.5,
            calibrationError: 0,
            aversion: 0,
            familiarity: 0,
            examples: [],
            cue: null,
            resolve: 0,
            evidence,
          };
      let others = s.practices.filter((p) => p.action !== event.action).slice(1 - MAX_PRACTICES);
      if (event.kind === 'practice') {
        unit(event.outcome);
        unit(event.difficulty);
        unit(event.danger);
        const error = event.outcome - entry.confidence;
        entry.calibrationError = clamp01(0.7 * entry.calibrationError + 0.3 * Math.abs(error));
        entry.confidence = clamp01(entry.confidence + error * (0.18 + 0.2 * event.difficulty));
        entry.aversion = clamp01(entry.aversion * 0.72 + 0.28 * event.danger);
        entry.familiarity += (1 - entry.familiarity) * (0.12 + 0.15 * event.outcome);
        if (event.conflict !== undefined) {
          id(event.conflict);
          if (event.conflict === event.action) throw new RangeError('A method cannot interfere with itself');
          // Negative transfer needs a host-specified pair of conflicting procedures.
          others = others.map((p) =>
            p.action === event.conflict
              ? {
                  ...p,
                  confidence: p.confidence * (1 - 0.12 * event.difficulty),
                  familiarity: p.familiarity * (1 - 0.08 * event.difficulty),
                  evidence,
                }
              : p,
          );
        }
      } else if (event.kind === 'example') {
        id(event.model);
        unit(event.credibility);
        unit(event.endorsement, -1);
        const observedAt = event.observedAt ?? at;
        clock(observedAt);
        if (observedAt > at || !Number.isSafeInteger(at - observedAt))
          throw new RangeError('Expected a reached example');
        const prior = entry.examples.find((e) => e.model === event.model);
        if (prior && prior.observedAt > observedAt) return s;
        // A withdrawal keeps the last observation time so a delayed older
        // report cannot revive the position while its source is retained.
        const rest = entry.examples.filter((e) => e.model !== event.model);
        entry.examples = [
          ...rest.slice(1 - MAX_EXAMPLES),
          {
            model: event.model,
            observedAt,
            endorsement: event.endorsement,
            credibility:
              observedAt === at
                ? event.credibility
                : decay(event.credibility, (at - observedAt) / minute, (100 * DAY) / minute, 0),
            evidence,
          },
        ];
      } else {
        id(event.cue);
        unit(event.strength);
        entry.cue = event.cue;
        entry.resolve = event.strength;
      }
      s.practices = [...others, entry];
      break;
    }
    default:
      throw new RangeError('Unknown experience evidence');
  }
  return s;
}

function validActions(event: { actions: readonly Id[]; conflicts: readonly Id[] }) {
  const { actions, conflicts } = event;
  return (
    Array.isArray(actions) &&
    Array.isArray(conflicts) &&
    actions.length > 0 &&
    actions.length + conflicts.length <= MAX_ACTIONS &&
    new Set([...actions, ...conflicts]).size === actions.length + conflicts.length
  );
}
function sameActions(a: readonly Id[], b: readonly Id[]) {
  return a.length === b.length && a.every((x) => b.includes(x));
}
function direction(p: DeepReadonly<HeldPurpose>, action: Id) {
  return p.actions.includes(action) ? 1 : p.conflicts.includes(action) ? -1 : 0;
}

export function recordAttempt(
  source: DeepReadonly<ExperienceState>,
  row: DeepReadonly<Attempt>,
): ExperienceState {
  const state = readExperience(source, row.end);
  state.attempts = appendAttempt(source.attempts, row);
  return state;
}
/** Only the outcome owner can attest completion. Credit the overlap with each
 * still held purpose, including one first adopted during the activity. */
export function recordPurposeWork(
  source: DeepReadonly<ExperienceState>,
  action: Id,
  start: Time,
  end: Time,
  evidence: Id,
): ExperienceState | undefined {
  if (!source.purposes.some((p) => direction(p, action) !== 0 && end > Math.max(start, p.since))) return;
  const s = readExperience(source, end);
  for (const p of s.purposes) {
    const way = direction(p, action),
      span = end - Math.max(start, p.since);
    if (!way || span <= 0) continue;
    if (way > 0) p.servedMs += span;
    else p.opposedMs += span;
    if (!Number.isSafeInteger(p.servedMs + p.opposedMs)) throw new RangeError('Inexact purpose history');
    p.last = { at: end, action, evidence };
  }
  return s;
}

/** Agreement among named sources observed by this person alone. Two neutral
 * observations regularize the signed support. Fading testimony below 1/16 no
 * longer counts as an active voice. This never creates a conscience rule. */
export interface PracticeConsensus {
  support: Signed;
  forCount: number;
  againstCount: number;
  standing: 'unobserved' | 'individual' | 'contested' | 'shared';
}
function consensus(p: DeepReadonly<LearnedPractice> | undefined): PracticeConsensus {
  let weight = 2,
    support = 0,
    forCount = 0,
    againstCount = 0;
  if (p)
    for (const e of p.examples) {
      weight += e.credibility;
      const value = e.credibility * e.endorsement;
      support += value;
      if (value >= 1 / 16) forCount++;
      if (value <= -1 / 16) againstCount++;
    }
  const total = forCount + againstCount;
  return {
    support: support / weight,
    forCount,
    againstCount,
    standing:
      total === 0
        ? 'unobserved'
        : total === 1
          ? 'individual'
          : forCount && againstCount
            ? 'contested'
            : 'shared',
  };
}
export function practiceConsensus(s: DeepReadonly<ExperienceState>, action: Id): PracticeConsensus {
  return consensus(s.practices.find((p) => p.action === action));
}

/** Report separate signed adjustments. A negative term never overrides the will,
 * a refusal, a legal prerequisite, or the host's account of what is possible. */
export function experienceTerms(s: DeepReadonly<ExperienceState>, offer: ExperienceOffer): ExperienceTerms {
  const p = s.practices.find((x) => x.action === offer.actionId);
  const peer = offer.target === undefined ? undefined : s.encounters.find((x) => x.other === offer.target);
  const support = p?.examples.length ? consensus(p).support : 0;
  let purpose = 0;
  for (const held of s.purposes) purpose += held.importance * direction(held, offer.actionId);
  const exposure = Math.abs(s.heat - 0.35 * s.acclimation);
  const physical = clamp01(0.4 * exposure + 0.3 * (1 - s.nutrition) + 0.3 * s.strain);
  const mental = clamp01(0.45 * s.sleepLoss + 0.35 * s.vigilance + 0.2 * s.strain);
  return {
    recollection: accountTerm(s.recollections, s.at, offer),
    purpose: 0.28 * clampSigned(purpose),
    load: -0.32 * (offer.effort * physical + offer.focus * mental),
    recovery:
      offer.mode === 'sleep' ? 0.18 * s.sleepLoss : offer.tags?.includes('company') ? 0.14 * s.isolation : 0,
    skill: p ? (p.confidence - 0.5) * (0.15 + 0.1 * p.familiarity) * (1 - p.calibrationError) : 0,
    caution: -(offer.risk ?? 0) * (0.2 * s.vigilance + (p?.aversion ?? 0) * 0.25),
    precedent: support * 0.13,
    resolve: p?.cue && (p.cue === offer.place || offer.tags?.includes(p.cue)) ? p.resolve * 0.28 : 0,
    rapport: peer ? 0.16 * peer.goodwill - 0.18 * peer.pressure - 0.25 * peer.grievance : 0,
  };
}

/** Verify semantic bounds in addition to the closed structural archive checks. */
export function experienceIssue(
  s: DeepReadonly<ExperienceState>,
  now: Time,
  person: Id,
  memory?: DeepReadonly<import('../run-schema.ts').MemoryState>,
): string | undefined {
  try {
    if (s.attempts.length) checkAttempts(s.attempts, s.at);
  } catch {
    return 'invalid trial history';
  }

  if (
    s.play.length > 8 ||
    new Set(s.play.map((q) => q.motif)).size !== s.play.length ||
    s.play.some(
      (q, i) =>
        q.at > s.at ||
        !Number.isSafeInteger(s.at - q.at) ||
        q.amusement > 0.24 ||
        q.at < (s.play[i - 1]?.at ?? q.at),
    )
  )
    return 'invalid play history';
  if (s.recollections.length && !validAccounts(s.recollections, s.at, memory))
    return 'invalid recollection history';
  if (s.rules.length) {
    try {
      checkRules(s.rules, s.at);
    } catch {
      return 'invalid belief rules';
    }
  }
  if (s.at > now || !Number.isSafeInteger(now - s.at)) return 'experience clock outside run';
  if (
    s.practices.length > MAX_PRACTICES ||
    s.practices.some((p) => p.examples.length > MAX_EXAMPLES) ||
    s.encounters.length > MAX_TIES ||
    s.purposes.length > MAX_PURPOSES ||
    s.credentials.length > MAX_CREDENTIALS
  )
    return 'experience capacity exceeded';
  if (
    s.practices.some((p) => p.examples.some((e) => e.model === person || e.model === 'self')) ||
    s.encounters.some((e) => e.other === person || e.other === 'self')
  )
    return 'experience requires another person';
  if (
    new Set(s.practices.map((p) => p.action)).size !== s.practices.length ||
    s.practices.some((p) => new Set(p.examples.map((e) => e.model)).size !== p.examples.length) ||
    new Set(s.encounters.map((e) => e.other)).size !== s.encounters.length ||
    new Set(s.purposes.map((p) => p.purpose)).size !== s.purposes.length ||
    new Set(s.credentials.map((q) => JSON.stringify([q.skill, q.issuer]))).size !== s.credentials.length
  )
    return 'duplicate experience key';
  for (const p of s.purposes) {
    const span = p.servedMs + p.opposedMs;
    if (
      !validActions(p) ||
      !p.importance ||
      p.since > s.at ||
      !Number.isSafeInteger(s.at - p.since) ||
      !Number.isSafeInteger(span) ||
      span > s.at - p.since ||
      (p.last
        ? p.last.at > s.at ||
          span > p.last.at - p.since ||
          !(direction(p, p.last.action) > 0 ? p.servedMs : direction(p, p.last.action) < 0 ? p.opposedMs : 0)
        : span !== 0)
    )
      return 'invalid purpose history';
  }
  if (
    s.practices.some((p) =>
      p.examples.some((e) => e.observedAt > s.at || !Number.isSafeInteger(s.at - e.observedAt)),
    )
  )
    return 'invalid example time';
  if (s.credentials.some((q) => q.until <= s.at)) return 'invalid credential interval';
  return undefined;
}
