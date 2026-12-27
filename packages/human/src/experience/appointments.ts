/**
 * Scope: one round of two-sided scheduling with strict, incomplete preferences.
 * Each person has one interval and may attend at most one meeting. The proposer
 * side gets its best stable assignment for the stated lists. Omitting a name
 * declines that pairing. The host owns travel, identity, changing availability
 * and settlement. A scheduled pair cannot establish consent to any other act.
 */
import { cmpStr } from '../core/math.ts';
import type { Id, Time } from '../run-schema.ts';
import { id } from './guard.ts';

export type Availability = {
  person: Id;
  from: Time;
  until: Time;
  /** In descending preference order, above the value of staying free. */
  ranked: readonly Id[];
};
export type Appointments = {
  pairs: readonly { proposer: Id; host: Id; from: Time; until: Time }[];
  free: readonly Id[];
};
type Participant = { row: Availability; rank: Map<Id, number>; next: number };
function admit(rows: readonly Availability[], all: Set<Id>) {
  if (!Array.isArray(rows) || rows.length > 512) throw new RangeError('Too many people on one side');
  const people = new Map<Id, Participant>();
  for (const row of rows) {
    id(row.person);
    if (
      row.person.length > 256 ||
      all.has(row.person) ||
      !Number.isSafeInteger(row.from) ||
      !Number.isSafeInteger(row.until) ||
      !Number.isSafeInteger(row.until - row.from) ||
      row.until <= row.from
    )
      throw new RangeError('Invalid, repeated or unavailable participant');
    if (!Array.isArray(row.ranked) || row.ranked.length > 32) throw new RangeError('At most 32 preferences');
    const rank = new Map<Id, number>();
    for (const name of row.ranked) {
      id(name);
      if (name.length > 256 || rank.has(name)) throw new RangeError('Invalid or repeated preference');
      rank.set(name, rank.size);
    }
    all.add(row.person);
    people.set(row.person, { row, rank, next: 0 });
  }
  return people;
}
export function matchAppointments(input: {
  durationMs: number;
  proposers: readonly Availability[];
  hosts: readonly Availability[];
}): Appointments {
  const { durationMs } = input;
  if (!Number.isSafeInteger(durationMs) || durationMs <= 0)
    throw new RangeError('Expected a positive exact duration');
  const free = new Set<Id>();
  const proposers = admit(input.proposers, free);
  const hosts = admit(input.hosts, free);
  for (const p of proposers.values())
    for (const name of p.row.ranked) if (!hosts.has(name)) throw new RangeError('Unknown host');
  for (const h of hosts.values())
    for (const name of h.row.ranked) if (!proposers.has(name)) throw new RangeError('Unknown proposer');
  const queue = [...proposers.values()];
  const held = new Map<Id, { p: Participant; rank: number; from: Time }>();
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i];
    if (!p) continue;
    while (p.next < p.row.ranked.length) {
      const name = p.row.ranked[p.next++];
      if (!name) break;
      const h = hosts.get(name);
      const rank = h?.rank.get(p.row.person);
      if (!h || rank === undefined) continue;
      const from = Math.max(p.row.from, h.row.from);
      const until = from + durationMs;
      if (!Number.isSafeInteger(until) || until > Math.min(h.row.until, p.row.until)) continue;
      const previous = held.get(name);
      if (previous && rank >= previous.rank) continue;
      if (previous) queue.push(previous.p);
      held.set(name, { p, rank, from });
      break;
    }
  }
  const pairs = [...held]
    .map(([host, { p, from }]) => {
      free.delete(host);
      free.delete(p.row.person);
      return { proposer: p.row.person, host, from, until: from + durationMs };
    })
    .sort((a, b) => cmpStr(a.proposer, b.proposer));
  return { pairs, free: [...free].sort(cmpStr) };
}
