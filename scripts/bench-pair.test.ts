/** No Git refs or real simulations in the suite. Run both staged scripts
 * in fresh Node processes and verify the actual pooled comparison. */
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { expect, test } from 'vitest';
import { benchmarkPair } from './bench-pair.ts';

test('runs both pairs in reverse order and removes temporary extracts on success and failure', () => {
  const scripts = mkdtempSync(join(tmpdir(), 'hf-pair-fixture-'));
  const log = join(scripts, 'order.txt');
  const directories = new Set<string>();
  const stage = (ref: string, dir: string) => {
    directories.add(dirname(dir));
    mkdirSync(join(dir, 'scripts'));
    writeFileSync(join(dir, 'scripts/bench-g7-child-host.ts'), ref === 'changed' ? 'other' : 'same');
    return ref;
  };
  try {
    for (const script of ['bench-timing.ts', 'bench-compare.ts'])
      copyFileSync(join(import.meta.dirname, script), join(scripts, script));
    writeFileSync(
      join(scripts, 'bench-frontier.ts'),
      `
        import { appendFileSync } from 'node:fs';
        import { basename } from 'node:path';
        if (process.env.HF_BENCH_SAMPLES !== '1') throw Error('no pooled samples');
        const arm = basename(process.cwd());
        appendFileSync(${JSON.stringify(log)}, arm + '\\n');
        const wall = arm === 'before' ? 2 : 1;
        const samples = Array.from({ length: Number(process.argv[3]) }, () => ({ wall, cpu: wall }));
        console.log(JSON.stringify({
          mode: process.argv[2], node: process.version, cpu: 'same', load: [1], maxRSSKiB: 32,
          ms: { frames: { n: samples.length, samples } }, result: { reached: 100, digest: 'same' },
        }));
      `,
    );
    const result = benchmarkPair(['--exact', 'old', 'new', 'frames', '3'], stage, scripts);
    expect(readFileSync(log, 'utf8')).toBe('before\nafter\nafter\nbefore\n');
    expect(result).toContain('| frames | 6 | 2.000 / 2.000 | 1.000 / 1.000 | 2.00× |');
    expect(result).toContain('"before":"old","after":"new"');
    expect(() => benchmarkPair(['old', 'changed'], stage, scripts)).toThrow('different Child host');
    expect(readFileSync(log, 'utf8')).toBe('before\nafter\nafter\nbefore\n');
    expect(directories.size).toBe(2);
    for (const dir of directories) expect(existsSync(dir)).toBe(false);
  } finally {
    rmSync(scripts, { recursive: true, force: true });
  }
});
