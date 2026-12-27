/** Exercise the registry gate as the Actions shell will run it. No network, tag or credentials. */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';

it('only a definite registry miss permits a new publication', () => {
  const job = readFileSync(new URL('../.github/workflows/publish.yml', import.meta.url), 'utf8');
  const block = job.match(/ +id: seen\n +run: \|\n((?: {10}[^\n]*\n)+)/)?.[1];
  if (!block) throw new Error('Missing registry step');
  const script = block.replace(/^ {10}/gm, '');
  const temp = mkdtempSync(join(tmpdir(), 'hf-registry-test-')),
    out = join(temp, 'result');
  try {
    function registry(http: string, exit = 0) {
      writeFileSync(out, '');
      const run = spawnSync(
        'bash',
        [
          '-e',
          '-c',
          ['function curl() { printf "%s" "$MOCK_HTTP"; return "$MOCK_EXIT"; }', script].join('\n'),
        ],
        {
          encoding: 'utf8',
          cwd: temp,
          env: {
            PATH: '/usr/bin:/bin',
            GITHUB_OUTPUT: out,
            VERSION: '5.0.0',
            MOCK_HTTP: http,
            MOCK_EXIT: String(exit),
          },
        },
      );
      if (run.error) throw run.error;
      return { status: run.status, record: readFileSync(out, 'utf8') };
    }
    expect(registry('200')).toEqual({ status: 0, record: 'already=true\n' });
    expect(registry('404')).toEqual({ status: 0, record: '' });
    expect(registry('503')).toEqual({ status: 1, record: '' });
    expect(registry('404', 28)).toEqual({ status: 28, record: '' });
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});
