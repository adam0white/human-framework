import { expect, it } from 'vitest';
import type { Availability } from '../src/experience/index.ts';
import { matchAppointments } from '../src/index.ts';

function available(person: string, ranked: string[], from = 0, until = 10): Availability {
  return { person, ranked, from, until };
}
it('reconsiders a displaced applicant and never spends someone else’s time without agreement', () => {
  const proposers = [available('a', ['x', 'y']), available('b', ['x']), available('c', ['z'])];
  const hosts = [available('x', ['b', 'a']), available('y', ['a'], 4), available('z', [])];
  const match = (durationMs: number) => matchAppointments({ durationMs, proposers, hosts });
  const result = match(6);
  expect(result).toEqual({
    pairs: [
      { proposer: 'a', host: 'y', from: 4, until: 10 },
      { proposer: 'b', host: 'x', from: 0, until: 6 },
    ],
    free: ['c', 'z'],
  });
  hosts.reverse();
  proposers.reverse();
  expect(match(6)).toEqual(result);
  expect(match(7).free).toEqual(['a', 'c', 'y', 'z']);
  proposers.push(available('z', []));
  expect(() => match(7)).toThrow();
  proposers.pop();
  hosts[0] = available('z', ['other']);
  expect(() => match(7)).toThrow();
});
it('agrees with an independent search over all assignments when both sides have a choice of stable schedules', () => {
  const p = [available('a', ['x', 'y']), available('b', ['y', 'x']), available('c', ['y', 'x'])];
  const h = [available('x', ['b', 'a', 'c']), available('y', ['a', 'b', 'c'])];
  const stable: string[][] = [];
  // Enumerate the six complete two-seat assignments. No stable assignment can
  // leave a seat open because everyone lists both or all three of their peers.
  for (const first of p)
    for (const second of p) {
      if (first === second) continue;
      const seats = [first.person, second.person];
      const blocks = p.some((person) =>
        h.some((host, i) => {
          const incumbent = seats[i] ?? '';
          const here = h[seats.indexOf(person.person)]?.person;
          return (
            host.ranked.indexOf(person.person) < host.ranked.indexOf(incumbent) &&
            (!here || person.ranked.indexOf(host.person) < person.ranked.indexOf(here))
          );
        }),
      );
      if (!blocks) stable.push(seats);
    }
  expect(stable.length).toBeGreaterThan(1);
  const { pairs } = matchAppointments({ proposers: p, hosts: h, durationMs: 5 });
  const chosen = h.map((host) => pairs.find((o) => o.host === host.person)?.proposer);
  expect(stable).toContainEqual(chosen);
  for (const person of p) {
    const rank = (s: (string | undefined)[]) => {
      const place = h[s.indexOf(person.person)]?.person;
      return place ? person.ranked.indexOf(place) : Infinity;
    };
    expect(rank(chosen)).toBe(Math.min(...stable.map(rank)));
  }
});
