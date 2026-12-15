# Cloud readiness audit

This is an audit and a set of proposed changes, not a record of a cloud cutover. Human Framework's CI runs on Linux, but a few interactive workflows still assume the owner's Mac.

The game lab moved to adam0white/games (folder `lab/`) on 2026-12-15. The lab parts of this audit moved with it: the daily Workers AI scheduler and its budget state, the lab scripts, the playtester adapters, the lab kit tests, the lab Worker, its R2 data and the identity service. The full audit as it stood before the move is [lab/docs/cloud-readiness.md](https://github.com/adam0white/games/tree/main/lab/docs/cloud-readiness.md) in that repository, with the [exit runbook](https://github.com/adam0white/games/tree/main/lab/docs/lab/machine-exit-2026-11-12.md).

| Current location            | Local assumption                                                          | Proposed cloud replacement                                                                                    |
| --------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `scripts/agent-worktree.sh` | Homebrew PATH and worktrees under `$HOME/code/.lab-scratch/wt`            | Use a configurable session workspace and Git worktrees.                                                       |
| `scripts/suite-lock.ts`     | Default local full-suite lock under home/code; CI bypasses the local lock | Support one configurable shared cloud-session lock path for interactive runs; keep scheduled work serialized. |
| Root `AGENTS.md` and README | Mac checkout, scratch and Homebrew conventions                            | Document portable pinned Node and pnpm setup alongside optional Mac tools.                                    |

Human Framework's production deployment of the home page uses the guarded CLI in `scripts/deploy.ts`, not a verified cloud deployment workflow. It builds in a temporary Git worktree, requires current main and successful CI, and needs authenticated GitHub access and privately supplied Cloudflare authorization. Verify a replacement's source, environment and live release before treating it as operational. Do not put credentials in source or logs.

Cloud signing must satisfy repository policy without depending on Mac key paths. Historical local links in curated research records are provenance, not proof that their files have been transferred. Preserve the originals and verify any replacement archive.
