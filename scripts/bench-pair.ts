/**
 * Use trusted local commits. From the HF root under the Lab suite lock:
 *   node scripts/bench-pair.ts [--exact] BEFORE AFTER [all|aged|case] [rounds]
 * Both arms get the same current harness. No checkout, install or build.
 */
import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const host = 'scripts/bench-g7-child-host.ts';
const harness = ['bench-frontier.ts', 'bench-timing.ts', 'bench-compare.ts'];
const root = join(import.meta.dirname, '..');
const digest = (bytes: string | Buffer) => createHash('sha256').update(bytes).digest('hex');
function describe(path: string) {
  type Row = { cpu: string; result: unknown; maxRSSKiB: number; load: number[] };
  const rows: Row[] = readFileSync(path, 'utf8')
    .trim()
    .split(/\r?\n/)
    .map((line) => JSON.parse(line));
  return {
    cpu: rows[0]?.cpu,
    maxRSSKiB: Math.max(...rows.map((row) => row.maxRSSKiB)),
    load: rows.map((row) => row.load[0]),
    evidence: digest(JSON.stringify(rows.map((row) => row.result))),
  };
}
function extract(reference: string, directory: string): string {
  const commit = execFileSync('git', ['rev-parse', '--verify', '--end-of-options', `${reference}^{commit}`], {
    cwd: root,
    encoding: 'utf8',
  }).trim();
  const paths = ['package.json', 'packages/human/package.json', 'packages/human/src', host];
  const archive = execFileSync('git', ['archive', '--format=tar', commit, '--', ...paths], {
    cwd: root,
    maxBuffer: 64 * 1024 * 1024,
  });
  execFileSync('tar', ['-xf', '-', '-C', directory], { input: archive });
  return commit;
}

export function benchmarkPair(args: string[], archive = extract, scripts = import.meta.dirname): string {
  const exact = args[0] === '--exact';
  const [a, b, mode = 'all', rounds = '10', ...extra] = args.slice(exact ? 1 : 0);
  if (!a || !b || extra.length || !Number.isSafeInteger(Number(rounds)) || Number(rounds) < 1)
    throw new Error('Usage: node scripts/bench-pair.ts [--exact] BEFORE AFTER [case] [positive rounds]');
  const work = mkdtempSync(join(tmpdir(), 'hf-pair-'));
  try {
    // Read each harness file once, even if the working tree is changing.
    const files = harness.map((name) => ({ name, bytes: readFileSync(join(scripts, name)) }));
    const prepare = (name: string, ref: string) => {
      const directory = join(work, name);
      mkdirSync(directory);
      const commit = archive(ref, directory);
      for (const file of files) writeFileSync(join(directory, 'scripts', file.name), file.bytes);
      return { directory, commit, host: digest(readFileSync(join(directory, host))) };
    };
    const before = prepare('before', a);
    const after = prepare('after', b);
    assert(before.host === after.host, 'the two revisions have different Child host fixtures');
    const run = (arm: typeof before, index: number) => {
      const path = join(arm.directory, `run-${index}.jsonl`);
      const rows = execFileSync(process.execPath, ['scripts/bench-frontier.ts', mode, rounds], {
        cwd: arm.directory,
        env: { ...process.env, HF_BENCH_SAMPLES: '1' },
        maxBuffer: 64 * 1024 * 1024,
      });
      writeFileSync(path, rows);
      return path;
    };
    // Alternate the first engine of each pair. Only pool individual samples
    // after bench-compare has checked the host work and both repetitions.
    const firstA = run(before, 1);
    const firstB = run(after, 1);
    const secondB = run(after, 2);
    const secondA = run(before, 2);
    const table = execFileSync(
      process.execPath,
      ['scripts/bench-compare.ts', ...(exact ? ['--exact'] : []), firstA, firstB, secondA, secondB],
      { cwd: after.directory, encoding: 'utf8' },
    );
    const identity = {
      before: before.commit,
      after: after.commit,
      node: process.version,
      mode,
      rounds: Number(rounds),
      exact,
      host: before.host,
      scripts: Object.fromEntries(files.map(({ name, bytes }) => [name, digest(bytes)])),
      runs: [firstA, firstB, secondB, secondA].map(describe),
    };
    return `${JSON.stringify(identity)}\n\n${table}`;
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  process.stdout.write(benchmarkPair(process.argv.slice(2)));
