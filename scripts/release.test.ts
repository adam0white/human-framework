import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('node:child_process', () => ({ execFileSync: vi.fn() }));
vi.mock('node:fs', () => ({
  readFileSync: vi.fn(),
  writeFileSync: vi.fn(),
  mkdtempSync: vi.fn(() => '/tmp/hf-release-mock'),
}));

const commit = 'abc123';
let argv: string[];
let dirty: string;
let mutateOnPack: boolean;
let conclusion: string;
let pushedTag: string;
let lostResponse: boolean;
let published: boolean;
const calls = () => vi.mocked(execFileSync).mock.calls.map(([cmd, args]) => [cmd, args]);
const run = async () => {
  process.argv = ['node', 'scripts/release.ts'];
  await import('./release.ts');
};

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  argv = process.argv;
  dirty = '';
  mutateOnPack = false;
  conclusion = 'success';
  pushedTag = '';
  lostResponse = false;
  published = false;
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.mocked(readFileSync).mockImplementation((path) => {
    const name = String(path);
    if (name.endsWith('.node-version')) return process.versions.node;
    if (name.endsWith('.tgz')) return 'fixture';
    if (name.endsWith('package.json')) return '{"version":"4.16.0"}';
    if (name.endsWith('run-engine.ts')) return "package: '@adam0white/human-framework@4.16.0'";
    if (name.endsWith('CHANGELOG.md')) return '## [4.16.0]\nEngine: 4.16.0.\nControl.\n';
    throw new Error(`Unexpected read: ${name}`);
  });
  // Every child call is intercepted, including auth and all publication effects.
  vi.mocked(execFileSync).mockImplementation((cmd, args) => {
    const words = args as string[];
    if (cmd === 'git') {
      if (words[0] === 'status') return dirty;
      if (words[0] === 'rev-parse') {
        if (words.includes('--abbrev-ref')) return 'main';
        if (words.includes('--symbolic-full-name')) return 'refs/heads/main';
        return commit;
      }
      if (words[0] === 'ls-remote' && pushedTag)
        return `tag-id\trefs/tags/v4.16.0\n${pushedTag}\trefs/tags/v4.16.0^{}\n`;
      if (words[0] === 'push') pushedTag = commit;
      if (['fetch', 'tag', 'ls-remote', 'push'].includes(words[0] ?? '')) return '';
    }
    if (cmd === 'gh' && words[0] === 'api')
      return JSON.stringify([
        words.at(-1)?.includes('actions/runs?')
          ? {
              workflow_runs: [
                {
                  id: 7,
                  name: 'CI',
                  head_sha: commit,
                  head_branch: 'main',
                  event: 'push',
                  status: 'completed',
                  conclusion,
                  check_suite_id: 1,
                },
              ],
            }
          : {
              check_runs: [
                {
                  id: 8,
                  name: 'ci',
                  head_sha: commit,
                  check_suite: { id: 1 },
                  status: 'completed',
                  conclusion: 'success',
                  html_url: 'https://example.test/ci',
                },
              ],
            },
      ]);
    if (cmd === 'gh' && words[0] === 'release') {
      if (words[1] === 'list')
        return JSON.stringify(published ? [{ tagName: 'v4.16.0', isDraft: false }] : []);
      if (words[1] === 'create') {
        published = true;
        if (lostResponse) throw new Error('connection closed');
      }
      if (words[1] === 'view')
        return JSON.stringify({
          assets: [
            {
              name: 'human-framework-4.16.0.tgz',
              state: 'uploaded',
              digest: `sha256:${createHash('sha256').update('fixture').digest('hex')}`,
            },
          ],
        });
    }
    if (cmd === 'gh' && (words[0] === 'auth' || words[0] === 'release')) return '';
    if (cmd === 'node') return '';
    if (cmd === 'npm' && words[0] === 'run' && words[1] === 'check') return '';
    if (cmd === 'npm' && words[0] === 'pack') {
      if (mutateOnPack) dirty = ' M packages/human/src/run-engine.ts';
      return '[{"filename":"human-framework-4.16.0.tgz"}]';
    }
    throw new Error(`Unexpected child: ${cmd} ${words.join(' ')}`);
  });
});

afterEach(() => {
  process.argv = argv;
  vi.restoreAllMocks();
});

it('refuses prepack source drift before any publication effect', async () => {
  mutateOnPack = true;
  await expect(run()).rejects.toThrow('working tree changed during check or pack; publication refused');
  expect(calls()).toContainEqual(['npm', ['run', 'check']]);
  expect(calls().some(([cmd, args]) => cmd === 'npm' && (args as string[])[0] === 'pack')).toBe(true);
  expect(
    calls().some(([cmd, args]) => {
      const words = args as string[];
      return (
        (cmd === 'git' && (words[0] === 'push' || (words[0] === 'tag' && words[1] === '-a'))) ||
        (cmd === 'gh' && words[0] === 'release')
      );
    }),
  ).toBe(false);
});

it('publishes the unchanged admitted source through the ordinary commands', async () => {
  await run();
  expect(calls()).toContainEqual([
    'git',
    ['tag', '-a', 'v4.16.0', '-m', 'HF 4.16.0 (engine 4.16.0)', commit],
  ]);
  expect(calls()).toContainEqual(['git', ['push', 'origin', 'v4.16.0']]);
  expect(calls().some(([cmd, args]) => cmd === 'gh' && (args as string[])[0] === 'release')).toBe(true);
});

it('refuses a failed main run even after a successful local pack', async () => {
  conclusion = 'failure';
  await expect(run()).rejects.toThrow('finished with failure');
  expect(pushedTag).toBe('');
  expect(published).toBe(false);
});
it('reconciles a lost release response and the next retry without a second push or upload', async () => {
  pushedTag = commit;
  lostResponse = true;
  await run();
  vi.resetModules();
  await run();
  expect(calls().filter(([cmd, args]) => cmd === 'gh' && (args as string[])[1] === 'create')).toHaveLength(1);
  expect(calls().some(([cmd, args]) => cmd === 'git' && (args as string[])[0] === 'push')).toBe(false);
});
it('refuses a pre-existing tag for another commit', async () => {
  pushedTag = 'other';
  await expect(run()).rejects.toThrow('does not point to HEAD');
  expect(published).toBe(false);
});
