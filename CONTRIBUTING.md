# Contributing

HF is maintained by one person. Issues (bugs, questions, ideas) are welcome. For a pull request, please open
an issue first so we can agree on the change before you spend time on it; unsolicited PRs may be closed.
Report security problems privately, as described in [SECURITY.md](SECURITY.md).

## Setup

- Node 26.12.0 exactly (`.node-version`; `pnpm install` refuses other versions). With
  [fnm](https://github.com/Schniz/fnm), `fnm install && fnm use` in the repository root selects it. The published
  package itself runs on Node 24 or later.
- pnpm 12.16.1 (`packageManager` in `package.json`) discovers workspaces through `packages/*` and `apps/*`.
  These are the framework and the home page site. The games and the game lab live in
  [adam0white/games](https://github.com/adam0white/games).
- TypeScript 7.1.2 (strict, `noUncheckedIndexedAccess`), Vite 8.4.6, Vitest 5.1.2, Biome 2.6.12, React 19.3.1 for the
  home page.
- `pnpm install --frozen-lockfile`, then `npm run dev` for the home page.

## Rules

- Before a commit, `npm run check:lane` runs the checks for the files you changed (the full `npm run check` for
  the framework, manifests, CI and deploy configuration). CI runs lint, typecheck, the build and the full suite; its `ci` check
  gates `main`.
- **Determinism.** The simulation is deterministic and independent of LLMs and UI. Person state is plain JSON,
  and all randomness comes from the seeded RNG held in state. Do not use `Math.random`, `Date`,
  `performance.now` or other wall-clock or ambient inputs in simulation code; time comes from the host's
  simulated clock.
- **Framework and games stay separate.** No game-specific code in `packages/human`; no framework logic in the
  games. When a game needs something new from the framework, build it as a general framework feature with its
  own tests.
- One module owns each slice of person state; see [docs/framework.md](docs/framework.md).
- A new faculty lands with focused tests that pin its own behaviour (no exhaustive matrices), a headless scenario, and a scope paragraph in its module doc comment saying
  what it covers and what it doesn't.
- Norms with religious content are sourced from `research/`, never invented; see
  [research/decisions.md](research/decisions.md).

[AGENTS.md](AGENTS.md) holds the full project rules.

## License

By contributing, you agree that your contributions are licensed under the repository's terms: MIT for code,
CC BY 4.0 for `docs/` and `research/` (see the [README](README.md#license)).
