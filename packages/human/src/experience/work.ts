/**
 * Scope: one person's answer to a request for one shift. A standing arrangement
 * supplies another occasion to ask. It never counts as assent. The host checks
 * identities, contact, current terms and availability, then owns settlement.
 * A complete run still obtains the actor's decision through its normal offers.
 */
import type { DeepReadonly, Id, Unit } from '../run-schema.ts';
import {
  type ExperienceOffer,
  type ExperienceState,
  type ExperienceTerms,
  experienceTerms,
} from './experience.ts';
import { id, unit } from './guard.ts';

export type WorkOffer = Omit<ExperienceOffer, 'target' | 'mode'> & {
  requester: Id;
  /** Total benefit, fixed cost and value of doing something else for that
   * interval. Use the worker's own 0–1 utility scale for all three. */
  benefit: Unit;
  cost: Unit;
  outsideOption: Unit;
  durationMs: number;
  /** Uninterrupted time free from the current reading, including travel. */
  availableMs: number;
  /** A priority the person has already chosen to protect. */
  priority?: 'care' | 'commitment' | 'rest';
};

export type WorkDecision = {
  /** Private comparison before checking protected time. */
  margin: number;
  terms: ExperienceTerms;
} & (
  | { decision: 'accept'; reason: 'willing' }
  | { decision: 'defer'; reason: 'care' | 'commitment' | 'rest' | 'time' | 'strain' | 'risk' | 'combined' }
  | { decision: 'decline'; reason: 'relationship' | 'preference' | 'alternative' | 'combined' }
);

const priorities: readonly ProtectedTime['priority'][] = ['care', 'commitment', 'rest'];

function checkOffer(at: number, q: WorkOffer) {
  id(q.requester);
  id(q.actionId);
  if (q.requester === 'self') throw new RangeError('Expected another person to request work');
  if (q.place !== undefined) id(q.place);
  if (q.tags !== undefined) {
    if (!Array.isArray(q.tags) || q.tags.length > 64) throw new RangeError('Expected up to 64 tags');
    for (const tag of q.tags) id(tag);
  }
  for (const n of [q.effort, q.focus, q.benefit, q.cost, q.outsideOption]) unit(n);
  if (q.risk !== undefined) unit(q.risk);
  if (q.priority !== undefined && !priorities.includes(q.priority))
    throw new RangeError('Unknown work priority');
  if (
    ![at, q.durationMs, q.availableMs, at + q.durationMs, at + q.availableMs].every(Number.isSafeInteger) ||
    q.durationMs <= 0 ||
    q.availableMs < 0
  )
    throw new RangeError('Expected an exact work interval in milliseconds');
}

// A few additions of unit-scale terms can leave a rounding residue on a tie.
const roundoff = 16 * Number.EPSILON;
const aboveTie = (margin: number) => margin > roundoff;

/** Weigh one shift against the person's own alternative at the current reading.
 * Name a single cause only when removing it alone changes the decision and
 * removing its counterpart alone does not. Neither a tie nor a delay is assent. */
export function considerWork(
  state: DeepReadonly<ExperienceState>,
  offer: DeepReadonly<WorkOffer>,
): WorkDecision {
  checkOffer(state.at, offer);
  const { actionId, requester, place, tags, effort, focus, risk, priority } = offer;
  const terms = experienceTerms(state, { actionId, target: requester, place, tags, effort, focus, risk });
  const { load, caution, rapport, skill, purpose, precedent, recollection, resolve, recovery } = terms;
  const preference = skill + purpose + precedent + recollection + resolve + recovery;
  const base = offer.benefit - offer.cost - offer.outsideOption;
  const rested = base + preference + rapport;
  const net = rested + load + caution;
  if (!Number.isFinite(net)) throw new RangeError('Invalid experience terms');
  const reading = { margin: Math.abs(net) <= roundoff ? 0 : net, terms };
  if (priority) return { ...reading, decision: 'defer', reason: priority };
  if (offer.durationMs > offer.availableMs) return { ...reading, decision: 'defer', reason: 'time' };
  if (aboveTie(net)) return { ...reading, decision: 'accept', reason: 'willing' };

  // A change of conditions alone could make this shift worthwhile.
  if (aboveTie(rested)) {
    const withoutLoad = aboveTie(rested + caution);
    const withoutRisk = aboveTie(rested + load);
    return {
      ...reading,
      decision: 'defer',
      reason: withoutLoad === withoutRisk ? 'combined' : withoutLoad ? 'strain' : 'risk',
    };
  }
  // Even under favourable conditions the offer loses. Check the alternative
  // first with every favourable term and neither adverse one.
  const withoutObjections = base + Math.max(0, preference) + Math.max(0, rapport);
  if (!aboveTie(withoutObjections)) return { ...reading, decision: 'decline', reason: 'alternative' };
  const withoutRapport = aboveTie(base + preference);
  const withoutPreference = aboveTie(base + rapport);
  return {
    ...reading,
    decision: 'decline',
    reason:
      withoutRapport === withoutPreference ? 'combined' : withoutRapport ? 'relationship' : 'preference',
  };
}

/** A commitment the worker has chosen to protect. Times include travel and
 * exclude the final instant. A host need not disclose the purpose or location. */
export type ProtectedTime = {
  from: number;
  until: number;
  priority: NonNullable<WorkOffer['priority']>;
};

export type WorkWindow = Pick<WorkOffer, 'availableMs' | 'priority'> & {
  /** Earliest time the whole shift could fit, including now. Null if none
   * fits before the horizon. A free interval never reserves the person. */
  nextAt: number | null;
};

/** Look for one uninterrupted shift within known time. Overlapping or adjacent
 * obligations leave no usable gap. The earliest conflict explains a delay.
 * Recheck the calendar and the person's answer at the proposed start. */
export function workWindow(input: {
  now: number;
  until: number;
  durationMs: number;
  protectedTime: readonly ProtectedTime[];
}): WorkWindow {
  const { now, until, durationMs, protectedTime } = input;
  if (
    ![now, until, durationMs, until - now].every(Number.isSafeInteger) ||
    until < now ||
    durationMs <= 0 ||
    !Array.isArray(protectedTime) ||
    protectedTime.length > 256
  )
    throw new RangeError('Expected a bounded search interval and a positive shift');
  for (const p of protectedTime) {
    if (!Number.isSafeInteger(p.from) || !Number.isSafeInteger(p.until) || p.from >= p.until)
      throw new RangeError('Expected a nonempty protected interval');
    if (!priorities.includes(p.priority)) throw new RangeError('Unknown work priority');
  }
  const calendar = protectedTime
    .filter((p) => p.until > now && p.from < until)
    .sort(
      (a, b) =>
        a.from - b.from ||
        b.until - a.until ||
        priorities.indexOf(a.priority) - priorities.indexOf(b.priority),
    );
  const first = calendar[0];
  const availableMs = first ? Math.max(0, first.from - now) : until - now;
  if (availableMs >= durationMs) return { availableMs, nextAt: now };
  const conflict = first ? { availableMs, priority: first.priority } : { availableMs };
  let start = now;
  for (const period of calendar) {
    if (period.from - start >= durationMs) return { ...conflict, nextAt: start };
    start = Math.max(start, period.until);
    if (start >= until) return { ...conflict, nextAt: null };
  }
  return { ...conflict, nextAt: until - start >= durationMs ? start : null };
}
