/** The thresholds and two observation dates are fixed in docs/population-5.md. */
export type Network = readonly {
  id: string;
  age: number;
  ties: readonly { otherId: string; affection: number; trust: number }[];
}[];
export function networkAt(rows: Network) {
  const ties = rows.map((p) => new Map(p.ties.map((t) => [t.otherId, t])));
  const graph = rows.map(() => new Set<number>());
  const elders = new Set<string>(),
    feuds = new Set<string>(),
    triangles = new Set<string>();
  const key = (...ids: number[]) => JSON.stringify(ids.map((n) => rows[n]?.id).sort());
  for (const [i, p] of rows.entries()) {
    let trusted = 0;
    for (const [j, q] of rows.entries()) {
      if (i === j) continue;
      const a = ties[i]?.get(q.id),
        b = ties[j]?.get(p.id);
      if (b && b.trust >= 0.7) trusted++;
      if (!a || !b || j <= i) continue;
      if (a.affection >= 0.35 && b.affection >= 0.35 && a.trust >= 0.6 && b.trust >= 0.6) {
        graph[i]?.add(j);
        graph[j]?.add(i);
      }
      if (a.affection <= -0.3 && b.affection <= -0.3 && a.trust <= 0.3 && b.trust <= 0.3)
        feuds.add(key(i, j));
    }
    if (p.age >= 60 && trusted >= 20) elders.add(p.id);
  }
  for (const [i, near] of graph.entries())
    for (const j of near) {
      if (j <= i) continue;
      const shared = [...near].filter((n) => graph[j]?.has(n));
      for (const k of shared) if (k > j && !shared.some((n) => graph[k]?.has(n))) triangles.add(key(i, j, k));
    }
  return { triangles, elders, feuds };
}
type Reading = ReturnType<typeof networkAt>;
export function persistent(first: Reading, last: Reading) {
  const overlap = (k: keyof Reading) => [...first[k]].filter((id) => last[k].has(id));
  const triples = overlap('triangles').map((s) => JSON.parse(s) as string[]);
  const disjoint = triples.some((a) => triples.some((b) => a.every((id) => !b.includes(id))));
  return {
    triangles: triples.length,
    disjoint,
    elders: overlap('elders').length,
    feuds: overlap('feuds').length,
  };
}
