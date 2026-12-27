/** Scope: bounded planning over a person's explicit beliefs about an opportunity.
 * The search cannot grant access, compel a helper, observe hidden host state, or
 * execute its answer. A host must offer and settle the first action normally. */
import { cmpStr } from '../core/math.ts';
import type { Id, Time, Unit } from '../run-schema.ts';

export interface KnownStep {
  id: Id;
  requires: readonly Id[];
  grants: readonly Id[];
  consumes?: readonly Id[];
  durationMs: number;
  opensAt?: Time;
  closesAt?: Time;
  chance: Unit;
  /** Paid on attempting this step even if it fails. */
  cost: number;
  /** Additional loss on failure. */
  loss?: number;
}
export interface PlanQuery {
  now: Time;
  facts: readonly Id[];
  steps: readonly KnownStep[];
  goal: Id;
  reward: number;
  deadline?: Time;
  /** Opportunity cost, in the same units as reward. Waiting counts. */
  costPerHour: number;
  outsideOption?: number;
  maxSteps?: number;
  maxExpansions?: number;
}
export interface Route {
  steps: readonly { id: Id; start: Time; end: Time }[];
  arrive: Time;
  chance: number;
  expectedCost: number;
  expectedUtility: number;
}
export interface PlanComparison {
  decision: 'satisfied' | 'act' | 'wait' | 'decline' | 'unreachable' | 'incomplete';
  selected: Route | null;
  /** Best complete route for each different first step. */
  alternatives: readonly Route[];
  expansions: number;
  truncated: boolean;
}
function integer(value: number, min: number, max: number) {
  if (!Number.isSafeInteger(value) || value < min || value > max)
    throw new RangeError('Invalid planning bound or clock');
}
function name(value: string) {
  if (typeof value !== 'string' || !value || value.length > 256 || value.normalize('NFC') !== value)
    throw new RangeError('Invalid planning identifier');
}
function ids(values: readonly string[]) {
  if (!Array.isArray(values) || values.length > 64 || new Set(values).size !== values.length)
    throw new RangeError('Invalid or repeated facts');
  for (const key of values) name(key);
}
function price(value: number) {
  if (!Number.isFinite(value) || value < 0 || value > 1e12) throw new RangeError('Invalid planning cost');
}
function byPreference(a: Route, b: Route) {
  const score =
    b.expectedUtility - a.expectedUtility ||
    b.chance - a.chance ||
    a.arrive - b.arrive ||
    a.steps.length - b.steps.length;
  if (score) return score;
  for (let i = 0; i < a.steps.length; i++) {
    const comparison = cmpStr(a.steps[i]?.id ?? '', b.steps[i]?.id ?? '');
    if (comparison) return comparison;
  }
  return 0;
}

/** Compare known contingent routes, charging a later step only if reached.
 * Each listed opportunity may be taken once. Failure stops that route. Exact
 * within the depth bound unless truncated. No RNG draw or actor mutation. */
export function comparePlans(query: PlanQuery): PlanComparison {
  const {
    now,
    steps,
    goal,
    reward,
    costPerHour,
    deadline = Number.MAX_SAFE_INTEGER,
    outsideOption = 0,
    maxSteps = 5,
    maxExpansions = 4096,
  } = query;
  integer(now, Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER);
  integer(deadline, now, Number.MAX_SAFE_INTEGER);
  integer(maxSteps, 1, 8);
  integer(maxExpansions, 1, 65536);
  ids(query.facts);
  name(goal);
  price(reward);
  price(costPerHour);
  price(Math.abs(outsideOption));
  if (typeof outsideOption !== 'number' || !Array.isArray(steps) || steps.length > 64)
    throw new RangeError('Invalid decision or too many steps');
  const seen = new Set<string>();
  for (const s of steps) {
    name(s.id);
    ids(s.requires);
    ids(s.grants);
    ids(s.consumes ?? []);
    if (seen.has(s.id)) throw new RangeError('Repeated opportunity id');
    seen.add(s.id);
    price(s.cost);
    price(s.loss ?? 0);
    integer(s.durationMs, 1, Number.MAX_SAFE_INTEGER);
    integer(s.opensAt ?? now, Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER);
    integer(
      s.closesAt ?? Number.MAX_SAFE_INTEGER,
      s.opensAt ?? Number.MIN_SAFE_INTEGER,
      Number.MAX_SAFE_INTEGER,
    );
    if (!Number.isFinite(s.chance) || s.chance < 0 || s.chance > 1)
      throw new RangeError('Invalid probability');
  }
  const facts = new Set(query.facts);
  if (facts.has(goal))
    return { decision: 'satisfied', selected: null, alternatives: [], expansions: 0, truncated: false };
  // Work backwards from explicit consequences first. An incidental offer with
  // no path to the goal cannot steal the bounded search budget.
  const relevant = new Set([goal]);
  const options = new Set<KnownStep>();
  for (let i = 0; i < maxSteps; i++) {
    const before = new Set(relevant);
    for (const s of steps)
      if (s.chance > 0 && s.grants.some((key: Id) => before.has(key))) {
        options.add(s);
        for (const key of s.requires) relevant.add(key);
        for (const key of s.consumes ?? []) relevant.add(key);
      }
    if (before.size === relevant.size) break;
  }
  const ordered = [...options].sort((a, b) => cmpStr(a.id, b.id));
  const best = new Map<string, Route>();
  let expansions = 0,
    truncated = false;
  type Node = { route: Route; known: Set<string> };
  const queue: Node[] = [
    { route: { steps: [], arrive: now, chance: 1, expectedCost: 0, expectedUtility: 0 }, known: facts },
  ];
  search: for (let i = 0; i < queue.length; i++) {
    const node = queue[i];
    if (!node) break;
    const { route, known } = node;
    for (const s of ordered) {
      if (
        route.steps.some((step) => step.id === s.id) ||
        !s.requires.every((item) => known.has(item)) ||
        s.consumes?.some((item) => !known.has(item)) ||
        s.grants.every((item) => known.has(item))
      )
        continue;
      const start = Math.max(route.arrive, s.opensAt ?? now),
        end = start + s.durationMs;
      if (
        !Number.isSafeInteger(end) ||
        !Number.isSafeInteger(end - now) ||
        end > deadline ||
        (s.closesAt !== undefined && end > s.closesAt)
      )
        continue;
      if (expansions >= maxExpansions) {
        truncated = true;
        break search;
      }
      expansions++;
      const timeCost = costPerHour * ((end - route.arrive) / 3600000);
      const expectedCost =
        route.expectedCost + route.chance * (timeCost + s.cost + (1 - s.chance) * (s.loss ?? 0));
      const chance = route.chance * s.chance;
      const next: Route = {
        steps: [...route.steps, { id: s.id, start, end }],
        arrive: end,
        chance,
        expectedCost,
        expectedUtility: chance * reward - expectedCost,
      };
      const first = route.steps[0]?.id ?? s.id;
      const old = best.get(first);
      if (s.grants.includes(goal)) {
        if (!old || byPreference(next, old) < 0) best.set(first, next);
      } else if (next.steps.length < maxSteps && (!old || next.expectedUtility >= old.expectedUtility)) {
        // Nonnegative future costs and chances <=1 make this an admissible upper bound.
        const updated = new Set(known);
        for (const key of s.consumes ?? []) updated.delete(key);
        for (const key of s.grants) updated.add(key);
        queue.push({ known: updated, route: next });
      }
    }
  }
  const alternatives = [...best.values()].sort(byPreference);
  const chosen = alternatives[0];
  // Do not turn an exhausted search or a utility tie with declining into assent.
  const selected = !truncated && chosen && chosen.expectedUtility > outsideOption ? chosen : null;
  const decision = truncated
    ? 'incomplete'
    : !chosen
      ? 'unreachable'
      : !selected
        ? 'decline'
        : selected.steps[0]?.start === now
          ? 'act'
          : 'wait';
  return { decision, selected, alternatives, expansions, truncated };
}
