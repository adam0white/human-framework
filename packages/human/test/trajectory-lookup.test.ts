/** SCOPE: ordered trajectory lookup preserves shared endpoints and rejects gaps in logarithmic work. */
import { expect, it } from 'vitest';
import { boundaryReader, nextPathBoundary, scalarAt, scalarReader } from '../src/body/span.ts';
import type { ScalarTrajectory } from '../src/run-schema.ts';

it('finds ordered cells at endpoints and gaps without scanning the trajectory', () => {
  const cells: ScalarTrajectory['segments'] = Array.from({ length: 1024 }, (_, i) => ({
    kind: 'constant' as const,
    from: i * 2,
    to: i * 2 + 2,
    value: i,
  }));
  let reads = 0;
  const segments = new Proxy(cells, {
    get(target, key, receiver) {
      if (typeof key === 'string' && /^\d+$/.test(key)) reads++;
      return Reflect.get(target, key, receiver);
    },
  });
  const path = { from: 0, to: 2048, segments };
  expect(scalarAt(path, 1800)).toBe(899);
  expect(nextPathBoundary(1800, [path])).toBe(1802);
  expect(reads).toBeLessThan(100);
  const sample = scalarReader(path);
  const boundary = boundaryReader([path]);
  // Adaptive cells may repeat an endpoint or retry earlier in the interval.
  // Check with explicit step functions independent of the search algorithm.
  for (const t of [0, 0.25, 1.9, 2, 2, 2.1, 4, 7, 1800, 1800.5, 42, 2, 2047.9, 0]) {
    expect(sample(t)).toBe(Math.max(0, Math.ceil(t / 2) - 1));
    expect(boundary(t)).toBe(2 * Math.floor(t / 2) + 2);
  }
  expect(sample(2048)).toBe(1023);
  expect(() => boundary(2048)).toThrow();
  expect(() => boundary(Number.NaN)).toThrow();
  expect(() => sample(-1)).toThrow();
  reads = 0;
  for (let i = 0; i < 100; i++) {
    sample(32 + i / 100);
    boundary(32 + i / 100);
  }
  // The sequential reads need a single search and at most one read per next boundary.
  expect(reads).toBeLessThan(140);
  const gap: ScalarTrajectory = {
    from: 0,
    to: 5,
    segments: [
      { kind: 'constant', from: 0, to: 1, value: 1 },
      { kind: 'constant', from: 3, to: 5, value: 2 },
    ],
  };
  expect(() => scalarAt(gap, 2)).toThrow('trajectory does not cover numerical dependency');
  expect(() => nextPathBoundary(2, [gap])).toThrow('trajectory lacks next canonical forcing cell');
  expect(scalarAt(gap, 1)).toBe(1);
  expect(() => nextPathBoundary(1, [gap])).toThrow();
  const gapped = scalarReader(gap);
  const both = boundaryReader([path, gap]);
  expect(gapped(0)).toBe(1);
  expect(both(0)).toBe(1);
  expect(() => gapped(2)).toThrow();
  expect(() => both(1)).toThrow();
  expect(gapped(3)).toBe(2);
  expect(both(3)).toBe(4);
  expect(both(4)).toBe(5);
  expect(both(0)).toBe(1);
});
