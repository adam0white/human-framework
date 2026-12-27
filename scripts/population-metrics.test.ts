import { expect, it } from 'vitest';
import { decay } from '../packages/human/src/core/math.ts';
import { ageSocialTies, defaultRelationship, SOCIAL_DEFAULTS } from '../packages/human/src/social/social.ts';
import { networkAt, persistent } from './population-metrics.ts';

function census(groups: string[][], leader?: string) {
  const people = Array.from({ length: 24 }, (_, i) => String.fromCharCode(65 + i));
  return people.map((id, i) => ({
    id,
    age: i < 2 ? 60 : 59,
    ties: people
      .filter((other) => id !== other)
      .map((otherId) => {
        const member = groups.some((one) => one.includes(id) && one.includes(otherId));
        const enemy = (id === 'W' && otherId === 'X') || (id === 'X' && otherId === 'W');
        return {
          otherId,
          affection: member ? 0.35 : enemy ? -0.3 : 0,
          trust: member ? 0.6 : otherId === leader && i >= 4 ? 0.7 : enemy ? 0.3 : 0,
        };
      }),
  }));
}
it('excludes a four-person clique, counts only maximal disjoint triples with the same six directed edges at both readings', () => {
  const groups = ['ABC', 'CDE', 'FGHI'].map((s) => [...s]);
  const a = networkAt(census(groups, 'A'));
  expect(persistent(a, a)).toEqual({ triangles: 2, disjoint: false, elders: 1, feuds: 1 });
  const more = census([...groups, [...'JKL']], 'B');
  const b = networkAt([...more].reverse());
  expect(persistent(a, b)).toEqual({ triangles: 2, disjoint: false, elders: 0, feuds: 1 });
  expect(persistent(b, b)).toMatchObject({ triangles: 3, disjoint: true });
  for (const p of more)
    for (const t of p.ties) {
      if (p.id === 'B' && t.otherId === 'C') t.trust = 0.5999;
      if (p.id === 'W' && t.otherId === 'X') t.affection = -0.2999;
    }
  expect(persistent(a, networkAt(more))).toEqual({ triangles: 1, disjoint: false, elders: 0, feuds: 0 });
});
it('shared elapsed factors preserve scalar decay exactly for lost, close, distant and family ties', () => {
  const d = SOCIAL_DEFAULTS;
  for (const elapsed of [0, 1 / 60000, 1439, 1440, 525600, 1e12]) {
    const ties = Array.from({ length: 80 }, (_, i) => ({
      ...defaultRelationship(`p${i}`, 0),
      roles: [[], ['spouse'], ['friend'], ['deceased']][i % 4] ?? [],
      affection: (i - 40) / 40,
      familiarity: i / 80,
    }));
    const reference = structuredClone(ties);
    for (const rel of reference) {
      if (!rel.roles.includes('spouse') && !rel.roles.includes('deceased'))
        rel.familiarity = decay(rel.familiarity, elapsed, d.familiarityHalfLife);
      if (rel.roles.length === 0) rel.affection = decay(rel.affection, elapsed, d.affectionHalfLife);
    }
    ageSocialTies(ties, elapsed, d);
    expect(ties).toStrictEqual(reference);
  }
});

it('matches an independent subset census on every five-person graph', () => {
  // Enumerate all 2^10 undirected graphs. A triple qualifies if all its
  // pairs are edges and it has no strict superset whose pairs are all edges.
  const ids = [...'ABCDE'];
  const edges = ids.flatMap((a, i) => ids.slice(i + 1).map((b) => a + b));
  const subsets = Array.from({ length: 1 << ids.length }, (_, mask) => ids.filter((_, i) => mask & (1 << i)));
  const errors: number[] = [];
  for (let mask = 0; mask < 1 << edges.length; mask++) {
    const active = new Set(edges.filter((_, i) => mask & (1 << i)));
    const cliques = subsets.filter(
      (members) =>
        members.length >= 3 && members.every((a) => members.every((b) => a >= b || active.has(a + b))),
    );
    const expected = cliques.filter(
      (members) =>
        members.length === 3 &&
        !cliques.some((larger) => larger.length > 3 && members.every((id) => larger.includes(id))),
    );
    const rows = ids.map((id) => ({
      id,
      age: 30,
      ties: ids
        .filter((other) => active.has(id + other) || active.has(other + id))
        .map((otherId) => ({ otherId, affection: 0.5, trust: 0.8 })),
    }));
    const { triangles } = networkAt(rows);
    if (triangles.size !== expected.length || !expected.every((t) => triangles.has(JSON.stringify(t))))
      errors.push(mask);
  }
  expect(errors).toEqual([]);
});
