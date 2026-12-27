/**
 * Release workflow: require HEAD to equal fetched origin/main, regardless of local branch,
 * and a successful `ci` check belonging to
 * the CI workflow's push run on main for that SHA. Wait up to 30 minutes for pending CI;
 * fail closed on missing/failed/unavailable CI except in local --dry-run --full-check rehearsals.
 * Build and deploy only from a fresh detached temporary worktree of that exact SHA,
 * installed with pnpm install --frozen-lockfile; always remove it afterwards. Local checkout edits are excluded.
 * --dry-run uses the same guards, install, build and cleanup; --trust-ci is a legacy alias.
 * Stamp release.json with that SHA and verify the live manifest after a real upload.
 * Upload path (owner, 2026-11-13): Vite bundles the `hf-home` Worker (the home page of human.adamwhite.work,
 * static assets only) and copies the stamped site into .cloudflare/output, then `cf deploy --prebuilt` uploads
 * exactly that. After a cf upload the live response must also carry the `_headers` policy. --wrangler is the
 * one-command rollback: it uploads with `wrangler deploy` from wrangler.jsonc, which stays until cf has run clean
 * (HANDOFF.md).
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { checkNode, requireMainCI } from './delivery.ts';

const root = join(import.meta.dirname, '..');
const run = (cmd: string, args: string[], quiet = false, timeout?: number, cwd = root): string =>
  execFileSync(cmd, args, {
    cwd,
    encoding: 'utf8',
    stdio: quiet ? ['ignore', 'pipe', 'inherit'] : 'inherit',
    timeout,
  }) ?? '';
const git = (...args: string[]) => run('git', args, true).trim();

checkNode(root);
const dryRun = process.argv.includes('--dry-run');
const fullCheck = process.argv.includes('--full-check');
const legacyWrangler = process.argv.includes('--wrangler');
const commit = git('rev-parse', 'HEAD');
git('fetch', 'origin', 'main');
const pushed = git('rev-parse', 'origin/main');
if (commit !== pushed) throw new Error(`HEAD ${commit} is not origin/main ${pushed}: push it first`);

let trustedCiUrl: string | undefined;
try {
  trustedCiUrl = await requireMainCI(commit, run);
} catch (error) {
  if (!dryRun || !fullCheck) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Cannot deploy without successful CI: ${reason}. Only --dry-run --full-check permits a local rehearsal.`,
      {
        cause: error,
      },
    );
  }
  console.warn('Could not trust CI; --full-check enabled local checks.', error);
}
if (trustedCiUrl) console.log(`Trusting successful CI: ${trustedCiUrl}`);

const temporary = mkdtempSync(join(tmpdir(), 'hf-deploy-'));
const checkout = join(temporary, 'source');
let added = false;
try {
  git('worktree', 'add', '--detach', checkout, commit);
  added = true;
  const isolated = (cmd: string, args: string[]) => run(cmd, args, false, undefined, checkout);
  isolated('pnpm', ['install', '--frozen-lockfile']);
  if (!trustedCiUrl) isolated('npm', ['run', 'check']);
  isolated('npm', ['run', 'build']);
  const pkg = (path: string) => JSON.parse(readFileSync(join(checkout, path), 'utf8')) as { version: string };
  // Execute the resolver from the detached checkout too: local helper edits must not stamp a release.
  const framework = JSON.parse(
    run(
      process.execPath,
      [
        '--input-type=module',
        '--eval',
        "import { resolveSiteFramework } from './apps/site/hf-resolution.ts'; process.stdout.write(JSON.stringify(resolveSiteFramework('./apps/site')))",
      ],
      true,
      30_000,
      checkout,
    ),
  ) as { framework: string; frameworkLibrary: string };
  const release = {
    app: pkg('package.json').version,
    framework: framework.framework,
    frameworkLibrary: framework.frameworkLibrary,
    commit,
    dirty: false,
  };
  writeFileSync(join(checkout, 'apps/site/dist/release.json'), `${JSON.stringify(release, null, 2)}\n`);
  console.log('release', release);
  const dry = dryRun ? ['--dry-run'] : [];
  if (legacyWrangler) isolated('npx', ['wrangler', 'deploy', ...dry]);
  else {
    isolated('pnpm', ['exec', 'vite', 'build']);
    isolated('pnpm', ['exec', 'cf', 'deploy', '--prebuilt', '--mode', 'production', ...dry]);
  }
  if (!dryRun) {
    // The edge can serve the previous release for a few seconds after upload.
    let live = '';
    let frameOptions: string | null = null;
    for (let attempt = 0; attempt < 10 && live !== commit; attempt++) {
      if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 3000));
      try {
        const response = await fetch('https://human.adamwhite.work/release.json', {
          cache: 'no-store',
          signal: AbortSignal.timeout(8_000),
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const manifest: unknown = await response.json();
        if (
          !manifest ||
          typeof manifest !== 'object' ||
          !('commit' in manifest) ||
          typeof manifest.commit !== 'string'
        )
          throw new Error('Missing release commit');
        live = manifest.commit;
        frameOptions = response.headers.get('x-frame-options');
      } catch (error) {
        console.warn('Release verification attempt failed', attempt + 1, error);
      }
    }
    if (live !== commit) throw new Error(`Live commit ${live} != ${commit}`);
    // apps/site/public/_headers sets this on every path. Its absence means the upload dropped the header rules.
    if (frameOptions !== 'DENY')
      throw new Error(
        `Live site lost its _headers policy (X-Frame-Options: ${frameOptions}). Roll back: npm run deploy -- --wrangler`,
      );
    console.log('Verified live release at', commit);
  }
} finally {
  try {
    if (added) git('worktree', 'remove', '--force', checkout);
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}
