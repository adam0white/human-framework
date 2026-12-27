/** Exercise the same command used to pool measurements for release notes. */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';

const script = fileURLToPath(new URL('./bench-compare.ts', import.meta.url));
function sample(wall: number, digest: string, last = wall) {
  const samples = Array.from({ length: 10 }, (_, i) => ({ wall: i === 9 ? last : wall, cpu: wall }));
  return {
    mode: 'frames',
    cpu: 'same processor',
    node: process.version,
    ms: { frames: { n: samples.length, samples } },
    result: { reached: 1000, transactions: 1, digest },
  };
}
function compare(exact: boolean, ...rows: ReturnType<typeof sample>[]) {
  const directory = mkdtempSync(join(tmpdir(), 'hf-compare-'));
  try {
    const paths = rows.map((row, i) => {
      const path = join(directory, `${i}.jsonl`);
      writeFileSync(path, JSON.stringify(row));
      return path;
    });
    return spawnSync(process.execPath, [script, ...(exact ? ['--exact'] : []), ...paths], {
      encoding: 'utf8',
    });
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

test('pooled p95 excludes a single slow call out of twenty', () => {
  const result = compare(false, sample(10, 'old', 99), sample(5, 'new'), sample(10, 'old'), sample(5, 'new'));
  expect(result.status).toBe(0);
  expect(result.stdout).toContain('| frames | 20 | 10.000 / 10.000 | 5.000 / 5.000 | 2.00× |');
});

test('rejects a changed workload, execution platform, repeated digest and exact comparison mismatch', () => {
  const before = sample(10, 'old'),
    after = sample(5, 'new');
  const shorter = structuredClone(after);
  shorter.result.reached--;
  expect(compare(false, before, shorter).stderr).toContain('workload differs');
  expect(compare(false, before, { ...after, cpu: 'elsewhere' }).stderr).toContain('different Node or CPU');
  expect(compare(false, before, after, before, sample(5, 'stale')).stderr).toContain(
    'changed between repetitions',
  );
  expect(compare(true, before, after).stderr).toContain('frames differs');
});

test('rejects missing samples and negative elapsed or CPU time', () => {
  const control = sample(12, 'a');
  const shortened = sample(6, 'b');
  shortened.ms.frames.samples.pop();
  expect(compare(false, control, shortened).stderr).toContain('HF_BENCH_SAMPLES=1');
  for (const key of ['wall', 'cpu'] as const) {
    const changed = sample(6, 'b');
    const first = changed.ms.frames.samples[0];
    if (!first) throw new Error('missing test sample');
    first[key] = -1;
    expect(compare(false, control, changed).stderr).toContain('invalid duration');
  }
});

test('two matching but incomplete repeats cannot hide missing work', () => {
  const before = sample(12, 'a');
  const after = sample(6, 'b');
  const truncate = (row: typeof before) => {
    const partial = structuredClone(row);
    partial.ms.frames.n--;
    partial.ms.frames.samples.pop();
    return partial;
  };
  expect(compare(false, before, after, truncate(before), truncate(after)).stderr).toContain(
    'measurements changed between repetitions',
  );
  expect(compare(false, sample(1, 'a'), sample(0, 'b')).stdout).toContain('| n/a |');
});
