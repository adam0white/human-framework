import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export function checkNode(root: string) {
  const pinned = readFileSync(join(root, '.node-version'), 'utf8').trim();
  if (process.versions.node !== pinned)
    throw new Error(`Delivery needs Node ${pinned}, got ${process.versions.node}`);
}

type WorkflowRun = {
  id: number;
  name: string;
  head_sha: string;
  head_branch: string;
  event: string;
  status: string;
  conclusion: string | null;
  check_suite_id: number;
};
type Check = {
  id: number;
  name: string;
  head_sha: string;
  status: string;
  conclusion: string | null;
  html_url: string;
  check_suite?: { id: number };
};
/** A tagged release and a site upload require the same successful main push.
 * Keep the newest workflow and its own newest aggregate check together. */
export async function requireMainCI(
  commit: string,
  run: (cmd: string, args: string[], quiet: boolean, timeout: number) => string,
): Promise<string> {
  const apiPages = (endpoint: string): Record<string, unknown>[] => {
    const pages: unknown = JSON.parse(run('gh', ['api', '--paginate', '--slurp', endpoint], true, 30_000));
    if (!Array.isArray(pages) || pages.some((page) => !page || typeof page !== 'object'))
      throw new Error('Unexpected GitHub API response');
    return pages;
  };
  const pending = new Set(['queued', 'in_progress', 'waiting', 'requested', 'pending']);
  const deadline = Date.now() + 30 * 60_000;
  for (;;) {
    const runs = apiPages(
      `repos/adam0white/human-framework/actions/runs?head_sha=${commit}&per_page=100`,
    ).flatMap((page) => {
      if (!Array.isArray(page.workflow_runs)) throw new Error('Unexpected workflow-runs page');
      return page.workflow_runs as WorkflowRun[];
    });
    const workflow = runs
      .filter(
        (run) =>
          run.name === 'CI' && run.head_sha === commit && run.head_branch === 'main' && run.event === 'push',
      )
      .sort((a, b) => b.id - a.id)[0];
    if (!workflow) throw new Error(`Missing CI push workflow on main for ${commit}`);
    if (workflow.status === 'completed' && workflow.conclusion !== 'success')
      throw new Error(`CI workflow for ${commit} finished with ${workflow.conclusion ?? 'no conclusion'}`);
    const checks = apiPages(
      `repos/adam0white/human-framework/commits/${commit}/check-runs?filter=all&per_page=100`,
    ).flatMap((page) => {
      if (!Array.isArray(page.check_runs)) throw new Error('Unexpected check-runs page');
      return page.check_runs as Check[];
    });
    const latestCi = checks
      .filter(
        (check) =>
          check.name === 'ci' &&
          check.head_sha === commit &&
          typeof workflow.check_suite_id === 'number' &&
          check.check_suite?.id === workflow.check_suite_id,
      )
      .sort((a, b) => b.id - a.id)[0];
    if (latestCi?.status === 'completed' && latestCi.conclusion !== 'success')
      throw new Error(`CI for ${commit} finished with ${latestCi.conclusion ?? 'no conclusion'}`);
    if (workflow.status === 'completed' && latestCi?.status === 'completed') {
      if (typeof latestCi.html_url !== 'string' || !latestCi.html_url)
        throw new Error('CI check is missing its URL');
      return latestCi.html_url;
    }
    if (!pending.has(workflow.status) && !pending.has(latestCi?.status ?? ''))
      throw new Error(`Missing or invalid ci check for CI workflow on ${commit}`);
    console.log(`Waiting for CI for ${commit}: ${latestCi?.status ?? workflow.status}`);
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new Error(`Timed out after 30 minutes waiting for CI for ${commit}`);
    await new Promise((resolve) => setTimeout(resolve, Math.min(15_000, remaining)));
  }
}
