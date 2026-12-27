/**
 * Pool individual samples from paired runs, preserving p95 across processes.
 * node scripts/bench-compare.ts [--exact] before.jsonl after.jsonl [before2.jsonl after2.jsonl ...]
 * All files must be from the same harness with HF_BENCH_SAMPLES=1.
 */
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { stats, type Timing } from './bench-timing.ts';

type Row = {
  mode: string;
  cpu: string;
  node: string;
  ms: Record<string, { n: number; samples: Timing[] }>;
  result: unknown;
};

const files = process.argv.slice(2);
const exact = files[0] === '--exact';
if (exact) files.shift();
assert(files.length && files.length % 2 === 0, 'provide before and after files in pairs');
const pool = new Map<string, [Timing[], Timing[]]>();
const controls = new Map<string, [unknown, unknown]>();
let machine: string | undefined;
const read = (path: string) =>
  readFileSync(path, 'utf8')
    .trim()
    .split(/\r?\n/)
    .map((line): Row => JSON.parse(line));
const layout = (rows: Row[]) => {
  const operations = rows.flatMap((row) => Object.keys(row.ms));
  assert(
    operations.length && new Set(operations).size === operations.length,
    'missing or repeated operation',
  );
  assert(new Set(rows.map((row) => row.mode)).size === rows.length, 'repeated case');
  return rows.map((row) => ({
    mode: row.mode,
    counts: Object.entries(row.ms).map(([key, entry]) => [key, entry.n]),
  }));
};
let expected: ReturnType<typeof layout> | undefined;

// A major release can intentionally change stored fields. Always compare the
// completed work. Within one engine or with --exact compare every digest too.
const workload = (result: unknown) =>
  JSON.parse(
    JSON.stringify(result, (key, value) =>
      ['bytes', 'history', 'current', 'digest'].includes(key) ? undefined : value,
    ),
  );
for (let pair = 0; pair < files.length; pair += 2) {
  const left = read(files[pair] ?? ''),
    right = read(files[pair + 1] ?? '');
  // A matching pair of truncated logs must not silently contribute fewer
  // samples than the other pair, or collapse two cases into one statistic.
  const cases = layout(left);
  expected ??= cases;
  assert.deepEqual(cases, expected, 'measurements changed between repetitions');
  assert.deepEqual(
    left.map((r) => r.mode),
    right.map((r) => r.mode),
    'mismatched cases',
  );
  for (const [index, before] of left.entries()) {
    const after = right[index];
    assert(after);
    const mode = before.mode;
    assert(before.node && before.cpu, 'missing Node or CPU');
    machine ??= JSON.stringify([before.node, before.cpu]);
    for (const run of [before, after])
      assert.equal(JSON.stringify([run.node, run.cpu]), machine, 'different Node or CPU');
    const results: [unknown, unknown] = [before.result, after.result];
    if (controls.has(mode))
      assert.deepEqual(results, controls.get(mode), `${mode} changed between repetitions`);
    else controls.set(mode, results);
    if (exact) assert.deepEqual(before.result, after.result, `${mode} differs`);
    else assert.deepEqual(workload(before.result), workload(after.result), `${mode} workload differs`);
    assert.deepEqual(Object.keys(before.ms), Object.keys(after.ms), 'different measurements');
    for (const [key, a] of Object.entries(before.ms)) {
      const b: Row['ms'][string] | undefined = after.ms[key];
      assert(b);
      assert.equal(a.n, b.n, 'different sample counts');
      for (const entry of [a, b]) {
        assert(entry.samples?.length === entry.n && entry.n > 0, 'run with HF_BENCH_SAMPLES=1');
        assert(
          entry.samples.every(
            (x) => Number.isFinite(x.cpu) && x.cpu >= 0 && Number.isFinite(x.wall) && x.wall >= 0,
          ),
          'invalid duration',
        );
      }
      const samples: [Timing[], Timing[]] = pool.get(key) ?? [[], []];
      for (const sample of a.samples) samples[0].push(sample);
      for (const sample of b.samples) samples[1].push(sample);
      pool.set(key, samples);
    }
  }
}

console.log(
  '| Operation | Samples per revision | Before p50 / p95 ms | After p50 / p95 ms | Median speedup | Mean thread CPU ms before / after |',
);
console.log('| --- | ---: | ---: | ---: | ---: | ---: |');
const number = (x: number) => x.toFixed(3);
for (const [key, [before, after]] of pool) {
  const a = stats(before),
    b = stats(after);
  const wall = (v: typeof a) => `${number(v.p50)} / ${number(v.p95)}`;
  const speedup = b.p50 === 0 ? 'n/a' : `${(a.p50 / b.p50).toFixed(2)}×`;
  console.log(
    `| ${key} | ${a.n} | ${wall(a)} | ${wall(b)} | ${speedup} | ${number(a.cpuMs / a.n)} / ${number(b.cpuMs / b.n)} |`,
  );
}
