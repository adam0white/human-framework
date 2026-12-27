/** A person's defeasible rules. Only the supplied readings can serve as facts.
 * Neither an inference nor an incentive writes a belief or a source receipt.
 * These confidence weights describe an authored character, not calibrated odds. */

import { cmpStr } from '../core/math.ts';
import type { DeepReadonly, Id, Time, Unit } from '../run-schema.ts';
import { id, unit } from './guard.ts';

export interface Premise {
  prop: Id;
  value: boolean;
}
export interface BeliefRule {
  rule: Id;
  given: readonly Premise[];
  conclude: Premise;
  confidence: Unit;
  /** Optional, reported tendency to favour one conclusion. Cannot create support. */
  preference?: { wanted: boolean; influence: Unit };
}
export interface HeldRule extends BeliefRule {
  at: Time;
  evidence: Id;
}
export interface BeliefSupport {
  rule: Id | null;
  value: boolean;
  /** Premise identifiers refer to rows in this same result. */
  premises: readonly Id[];
  /** Base strength before any reported partiality and strength actually used. */
  base: Unit;
  strength: Unit;
}
export interface BeliefConclusion {
  prop: Id;
  status: 'true' | 'false' | 'unknown' | 'conflicted';
  strength: Unit;
  support: readonly BeliefSupport[];
}
type Rules = DeepReadonly<readonly HeldRule[]>;
function checkPremise(p: Premise) {
  id(p.prop);
  if (typeof p.value !== 'boolean') throw new RangeError('Expected a claim with a truth value');
}
// The traversal visits every edge even when a premise has no current support.
// Otherwise a latent cycle could surface after another perception.
function order(rules: Rules, direct: Iterable<string>) {
  if (rules.length > 32) throw new RangeError('At most 32 held rules');
  const names = new Set<string>();
  const byClaim = new Map<string, DeepReadonly<HeldRule>[]>();
  for (const r of rules) {
    id(r.rule);
    id(r.evidence);
    checkPremise(r.conclude);
    unit(r.confidence);
    if (!Number.isSafeInteger(r.at) || !r.confidence || names.has(r.rule))
      throw new RangeError('Invalid or duplicate rule');
    if (r.preference) {
      unit(r.preference.influence);
      if (typeof r.preference.wanted !== 'boolean') throw new RangeError('Expected the preferred conclusion');
    }
    names.add(r.rule);
    if (!r.given.length || r.given.length > 8 || new Set(r.given.map((p) => p.prop)).size !== r.given.length)
      throw new RangeError('A rule needs one to eight distinct premises');
    for (const p of r.given) checkPremise(p);
    const into = byClaim.get(r.conclude.prop) ?? [];
    into.push(r);
    byClaim.set(r.conclude.prop, into);
  }
  const closed = new Set<Id>(),
    open = new Set<Id>();
  function visit(prop: Id) {
    if (closed.has(prop)) return;
    if (open.has(prop)) throw new RangeError('Belief rules must be acyclic');
    open.add(prop);
    for (const r of byClaim.get(prop) ?? []) for (const p of r.given) visit(p.prop);
    open.delete(prop);
    closed.add(prop);
  }
  for (const into of byClaim.values()) into.sort((a, b) => cmpStr(a.rule, b.rule));
  for (const prop of [...byClaim.keys(), ...direct].sort(cmpStr)) visit(prop);
  return { closed, byClaim };
}

export function checkRules(rules: Rules, now: Time) {
  if (!rules.length) return;
  order(rules, []);
  if (rules.some((r) => r.at > now || !Number.isSafeInteger(now - r.at)))
    throw new RangeError('Rule outside retained time');
}

/** Resolve rules in dependency order over the readings of one observer.
 * A conclusion needs all its premises. Convergent paths keep the strongest
 * support instead of counting a shared source twice. Any live opposition
 * suspends the conclusion, including its use in downstream rules. */
export function inferBeliefs(
  state: { rules: Rules },
  readings: readonly { prop: string; credence: Unit }[],
): BeliefConclusion[] {
  const direct = new Map<Id, Unit>();
  for (const b of readings) {
    unit(b.credence);
    if (direct.has(b.prop)) throw new RangeError('Duplicate belief');
    direct.set(b.prop, b.credence);
  }
  const { closed, byClaim } = order(state.rules, direct.keys());
  const resolved = new Map<Id, BeliefConclusion>();
  for (const prop of closed) {
    const support: BeliefSupport[] = [];
    const c = direct.get(prop) ?? 0.5;
    if (c !== 0.5) {
      const s = 2 * Math.abs(c - 0.5);
      support.push({ rule: null, premises: [], value: c > 0.5, base: s, strength: s });
    }
    for (const rule of byClaim.get(prop) ?? []) {
      let weakest = 1;
      for (const p of rule.given) {
        const x = resolved.get(p.prop);
        if (!x || x.status !== (p.value ? 'true' : 'false')) {
          weakest = 0;
          break;
        }
        weakest = Math.min(weakest, x.strength);
      }
      const base = weakest * rule.confidence;
      if (!base) continue;
      const pref = rule.preference;
      const tilt = pref ? pref.influence * (pref.wanted === rule.conclude.value ? 1 : -1) : 0;
      const strength = weakest * (rule.confidence + tilt * rule.confidence * (1 - rule.confidence));
      if (strength > 0)
        support.push({
          rule: rule.rule,
          value: rule.conclude.value,
          premises: rule.given.map((p) => p.prop),
          base,
          strength,
        });
    }
    let yes = 0,
      no = 0;
    for (const x of support)
      if (x.value) yes = Math.max(yes, x.strength);
      else no = Math.max(no, x.strength);
    const status = yes ? (no ? 'conflicted' : 'true') : no ? 'false' : 'unknown';
    resolved.set(prop, { prop, status, strength: yes && no ? 0 : Math.max(yes, no), support });
  }
  return [...resolved.values()];
}
