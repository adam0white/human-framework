import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, expect, it } from 'vitest';

// `rm` on a managed worktree whose HEAD is detached. The script works under $HOME/code/.lab-scratch/wt.
const script = resolve('scripts/agent-worktree.sh');
const homes: string[] = [];
afterEach(() => {
  for (const home of homes.splice(0)) rmSync(home, { recursive: true, force: true });
});
function fixture() {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'agent-wt-')));
  homes.push(home);
  const env = {
    ...process.env,
    HOME: home,
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 'Fixture',
    GIT_AUTHOR_EMAIL: 'fixture@example.invalid',
    GIT_COMMITTER_NAME: 'Fixture',
    GIT_COMMITTER_EMAIL: 'fixture@example.invalid',
  };
  const repo = join(home, 'code', 'repo');
  mkdirSync(repo, { recursive: true });
  const git = (cwd: string, ...args: string[]) =>
    execFileSync('git', ['-C', cwd, ...args], { env, encoding: 'utf8' }).trim();
  git(repo, 'init', '-q', '-b', 'main');
  git(repo, 'commit', '-q', '--no-gpg-sign', '--allow-empty', '-m', 'base');
  const worktree = join(home, 'code', '.lab-scratch', 'wt', 'repo', 'probe');
  mkdirSync(join(worktree, '..'), { recursive: true });
  git(repo, 'worktree', 'add', '-q', '--detach', worktree, 'main');
  git(worktree, 'commit', '-q', '--no-gpg-sign', '--allow-empty', '-m', 'only here');
  const tip = git(worktree, 'rev-parse', 'HEAD');
  const rm = (...extra: string[]) =>
    spawnSync('bash', [script, 'rm', repo, 'probe', ...extra], { env, encoding: 'utf8' });
  return { git, repo, worktree, tip, rm };
}

it('refuses to remove a clean detached worktree whose commit no ref holds, and names the commit', () => {
  const f = fixture();
  const out = f.rm();
  expect(out.status).not.toBe(0);
  expect(out.stderr).toContain(f.tip);
  expect(existsSync(f.worktree)).toBe(true);
});

it('removes a detached worktree once a branch holds its commit', () => {
  const f = fixture();
  f.git(f.repo, 'branch', 'keep', f.tip);
  expect(f.rm().status).toBe(0);
  expect(existsSync(f.worktree)).toBe(false);
});

it('drops an unreferenced detached commit only with --force, and prints its id', () => {
  const f = fixture();
  const out = f.rm('--force');
  expect(out.status).toBe(0);
  expect(out.stderr).toContain(f.tip);
  expect(existsSync(f.worktree)).toBe(false);
});
