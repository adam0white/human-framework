/** Scope: the observer's recent social appraisals. The observer may remember
 * two reports of the same act but must not award two favours, injuries or
 * judgements. No inference from similar words, names or time alone. */
import type { AppraisalData, DeepReadonly, Id, PerceptData, SocialState, Time } from '../run-schema.ts';

const DAY = 86400000;
const SIZE = 64;
export interface WitnessedDeed {
  id: Id;
  at: Time;
  receivedAt: Time;
  kind: Id;
  actor?: Id;
  target?: Id;
  threat?: { cue: Id; source?: Id; about: Id; outcome?: { at: Time; safe: boolean } };
}
function matching(a: WitnessedDeed, b: WitnessedDeed) {
  return a.kind === b.kind && a.actor === b.actor && a.target === b.target;
}

/** Only explicitly resolved, matching exposures count. A renewed loss
 * cancels the attenuation. The prospect itself and actual harms stay intact. */
function alarm(memory: WitnessedDeed[], event: WitnessedDeed) {
  const now = event.at,
    danger = event.threat;
  if (!danger) return 1;
  let lastHarm = -Infinity;
  const safe: Time[] = [];
  for (const r of memory) {
    const t = r.threat,
      o = t?.outcome;
    if (
      !t ||
      !o ||
      t.cue !== danger.cue ||
      t.source !== danger.source ||
      t.about !== danger.about ||
      o.at >= now
    )
      continue;
    if (o.safe) safe.push(o.at);
    else lastHarm = Math.max(lastHarm, o.at);
  }
  let count = 0;
  for (const at of safe) if (at > lastHarm) count += Math.max(0, 1 - (now - at) / (14 * DAY));
  return 1 - (0.45 * count) / (2 + count);
}

/** Apply the social part of one attended percept. No identifier keeps the
 * original ungrouped semantics. Reports still enter attention and memory. */
export function witness(state: SocialState, person: Id, pc: DeepReadonly<PerceptData>, at: Time) {
  const history = state.deeds ?? [];
  const result = { duplicate: false, novelty: 1, alarm: 1 };
  if (pc.threatOutcome) {
    const outcome = pc.threatOutcome;
    const prior = history.find((r) => r.id === outcome.deedId);
    // A warning can fall below the attention budget or leave the window.
    // Its outcome is still observable, with no named fear to revise.
    if (pc.occurredAt > at) throw new RangeError('A resolution cannot occur in the future');
    if (prior?.threat) {
      if (pc.occurredAt < prior.at) throw new RangeError('A resolution cannot precede the threat');
      const old = prior.threat.outcome;
      if (old && (old.at !== pc.occurredAt || old.safe !== outcome.safe))
        throw new RangeError('Inconsistent threat resolution');
      prior.threat.outcome = { at: pc.occurredAt, safe: outcome.safe };
    }
  }
  if (!pc.deedId) return result;
  const event: WitnessedDeed = {
    id: pc.deedId,
    at: pc.occurredAt,
    receivedAt: at,
    kind: pc.kind,
    ...(pc.actorId ? { actor: pc.actorId } : {}),
    ...(pc.targetId ? { target: pc.targetId } : {}),
  };
  if (event.at > at) throw new RangeError('A deed cannot occur in the future');
  const same = history.find((d) => d.id === event.id);
  if (same) {
    if (!matching(same, event) || same.at !== event.at) throw new RangeError('Inconsistent deed identity');
    result.duplicate = true;
    return result;
  }
  if (pc.threat?.cue) {
    const source = pc.threat.sourceId ?? pc.actorId;
    event.threat = { cue: pc.threat.cue, about: pc.threat.aboutId ?? person, ...(source ? { source } : {}) };
    result.alarm = alarm(history, event);
  }
  // Habituation changes the extra approval of a familiar positive act.
  // Actual help, harm, obligations and the judgement of right/wrong keep
  // their full amounts. Distinct actors and recipients have separate records.
  if (pc.actorId && pc.norms.length) {
    let recent = 0;
    for (const d of history) if (matching(d, event) && d.at <= event.at && event.at - d.at < DAY) recent++;
    result.novelty = 1 / (1 + 0.25 * Math.min(4, recent));
  }
  if (history.length === SIZE) history.shift();
  history.push(event);
  state.deeds = history;
  return result;
}
export function validDeeds(rows: DeepReadonly<WitnessedDeed[]>) {
  return (
    rows.length <= SIZE &&
    new Set(rows.map((r) => r.id)).size === rows.length &&
    rows.every((r, i) => {
      const o = r.threat?.outcome;
      return (
        r.at <= r.receivedAt &&
        (rows[i - 1]?.receivedAt ?? r.receivedAt) <= r.receivedAt &&
        (!o || o.at >= r.at)
      );
    })
  );
}

/** Respond to a newly seen change in expression. The inputs are estimates
 * formed from visible cues. There is no read of the other actor's state,
 * no attribution of blame and no identification of a hidden threat. */
export function expressionChange(
  before: DeepReadonly<SocialState>,
  after: SocialState,
  other: Id,
  clarity: number,
  at: Time,
) {
  const results: AppraisalData[] = [];
  if (!clarity) return results;
  const cues = (s: DeepReadonly<SocialState>) => s.impressions.find((i) => i.targetId === other)?.cues;
  const old = cues(before),
    current = cues(after);
  if (!current) return results;
  for (const key of ['fear', 'mood']) {
    const a = old?.find((x) => x.key === key)?.mean ?? 0;
    const b = current.find((x) => x.key === key)?.mean ?? 0;
    // Only motion away from neutral can communicate the expressed feeling.
    const change = Math.max(0, Math.abs(b) - (a * b > 0 ? Math.abs(a) : 0));
    if (change < 0.01) continue;
    const gain = change * clarity * 0.18;
    const cause = `expression:${key}:${other}`;
    if (key === 'fear') results.push({ kind: 'prospect', at, desirability: -gain, likelihood: 1, cause });
    else results.push({ kind: 'event', at, desirability: gain * Math.sign(b), cause });
  }
  return results;
}
