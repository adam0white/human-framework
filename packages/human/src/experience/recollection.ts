/** Reconstructive recall, separate from the original episodic record.
 * A weak trace can borrow the feeling of a stronger later event sharing
 * its cue. The stored link makes that error, repetition and correction
 * inspectable. No testimony, act, skill or belief is synthesized. */

import { decay } from '../core/math.ts';
import type { DeepReadonly, Episode, Id, MemoryState, Signed, Time, Unit } from '../run-schema.ts';
import { id, unit } from './guard.ts';

export type RecollectionQuery = {
  kind: 'recollection';
  episode: Id;
  /** 'record' means the host supplied the original record as a precise cue. */
  cue: 'action' | 'place' | 'person' | 'record';
};
export interface Recollection {
  episode: Id;
  retrieved: Id;
  cue: RecollectionQuery['cue'];
  action: Id;
  place?: Id;
  target?: Id;
  valence: Signed;
  clarity: Unit;
  at: Time;
  evidence: Id;
}
type Memory = DeepReadonly<Pick<MemoryState, 'episodes' | 'nextEpisode'>>;
type Entry = DeepReadonly<Episode>;
const limit = 16;
const day = 86400000;

function shared(a: Entry, b: Entry, cue: RecollectionQuery['cue']) {
  switch (cue) {
    case 'place':
      return a.placeId !== undefined && b.placeId === a.placeId;
    case 'action':
      return b.action === a.action;
    case 'person': {
      const other = a.targetId ?? a.actorId;
      return other !== undefined && (b.targetId ?? b.actorId) === other;
    }
    case 'record':
      return a.id === b.id;
    default:
      throw new RangeError('Unknown recall cue');
  }
}
function strength(e: Entry, at: Time) {
  unit(e.salience);
  if (!Number.isSafeInteger(e.at) || e.at > at || !Number.isSafeInteger(at - e.at))
    throw new RangeError('Episode outside the recall clock');
  return e.salience / (1 + (at - e.at) / (14 * day));
}

/** The original trace has an identity advantage. A recent reconstruction
 * gives its own source a smaller advantage, until a more precise cue wins. */
export function recollect(
  prior: readonly Recollection[],
  memory: Memory,
  query: RecollectionQuery,
  at: Time,
  evidence: Id,
): Recollection {
  id(evidence);
  id(query.episode);
  const anchor = memory.episodes.find((e) => e.id === query.episode);
  if (!anchor?.action || !shared(anchor, anchor, query.cue))
    throw new RangeError('Expected a retained action episode with the requested cue');
  const last = prior.find((r) => r.episode === anchor.id);
  if (last && last.at > at) throw new RangeError('Cannot recall before the last account');
  const bonus = last ? decay(0.26 * last.clarity, (at - last.at) / 60000, 7 * 1440) : 0;
  let winner = anchor,
    best = 0.22 + strength(anchor, at) + (last?.retrieved === anchor.id ? bonus : 0);
  if (query.cue !== 'record')
    for (const e of memory.episodes) {
      if (e.at <= anchor.at || e.kind !== anchor.kind || !shared(anchor, e, query.cue)) continue;
      // Two cues that also agree on the action interfere more than an incidental overlap.
      const score =
        strength(e, at) * (e.action === anchor.action ? 0.84 : 0.56) + (last?.retrieved === e.id ? bonus : 0);
      if (score > best) {
        winner = e;
        best = score;
      }
    }
  id(anchor.action);
  id(winner.id);
  unit(winner.valence, -1);
  return {
    episode: anchor.id,
    retrieved: winner.id,
    cue: query.cue,
    action: anchor.action,
    ...(anchor.placeId ? { place: anchor.placeId } : {}),
    ...(anchor.targetId ? { target: anchor.targetId } : {}),
    valence: winner.valence,
    clarity: query.cue === 'record' ? 1 : Math.min(1, best),
    at,
    evidence,
  };
}

export function reviseAccount(prior: readonly Recollection[], entry: Recollection) {
  return [...prior.filter((r) => r.episode !== entry.episode).slice(1 - limit), entry];
}

export function validAccounts(rows: DeepReadonly<readonly Recollection[]>, now: Time, memory?: Memory) {
  if (rows.length > limit || new Set(rows.map((r) => r.episode)).size !== rows.length) return false;
  function allocated(key: string) {
    return (
      /^e(0|[1-9][0-9]*)$/.test(key) &&
      Number(key.slice(1)) < (memory?.nextEpisode ?? Number.MAX_SAFE_INTEGER)
    );
  }
  return rows.every((r, i) => {
    if (
      r.at > now ||
      !Number.isSafeInteger(now - r.at) ||
      (rows[i - 1]?.at ?? r.at) > r.at ||
      !allocated(r.episode) ||
      !allocated(r.retrieved) ||
      !r.clarity ||
      (r.cue === 'record' && (r.retrieved !== r.episode || r.clarity !== 1))
    )
      return false;
    // An episode can fold into a gist after the account was saved.
    const original = memory?.episodes.find((e) => e.id === r.episode);
    const recalled = memory?.episodes.find((e) => e.id === r.retrieved);
    if (
      original &&
      (original.action !== r.action ||
        original.placeId !== r.place ||
        original.targetId !== r.target ||
        original.at > r.at)
    )
      return false;
    if (recalled && (recalled.valence !== r.valence || recalled.at > r.at)) return false;
    return (
      !original ||
      !recalled ||
      (shared(original, recalled, r.cue) &&
        original.kind === recalled.kind &&
        (r.retrieved === r.episode || original.at < recalled.at))
    );
  });
}
export function accountTerm(
  rows: DeepReadonly<readonly Recollection[]>,
  at: Time,
  offer: { actionId: Id; place?: Id; target?: Id },
) {
  let value = 0,
    weight = 0;
  for (const r of rows) {
    if (
      offer.actionId !== r.action ||
      (r.place && r.place !== offer.place) ||
      (r.target && r.target !== offer.target)
    )
      continue;
    const w = decay(r.clarity, (at - r.at) / 60000, 21 * 1440);
    value += r.valence * w;
    weight += w;
  }
  return (0.22 * value) / Math.max(1, weight);
}
