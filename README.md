# HF (Human Framework)

[![CI](https://github.com/adam0white/human-framework/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/adam0white/human-framework/actions/workflows/ci.yml) [![npm](https://img.shields.io/npm/v/@adam0white/human-framework)](https://www.npmjs.com/package/@adam0white/human-framework)

A TypeScript library for game characters who decide for themselves: you suggest, and each person weighs it against their body, needs, habits, duties and trust, then answers yes, not now, or no.

**Play now: [human.adamwhite.work](https://human.adamwhite.work)**

Try **The crossing**. Remove a ferry ticket, change the river level or raise the value of staying at the mill. Open the route comparison to see which alternatives remain and what each costs. Switch to **The kiln** and record one exception to a pattern the potter has learned. Both use the published interfaces in the browser.

The game lab moved to [adam0white/games](https://github.com/adam0white/games) (folder `lab/`) on 2026-12-15 with its history. This repository holds the framework and the home page of human.adamwhite.work.

![The Human Framework home page](docs/screenshots/home.webp)

HF is a deterministic, explainable model of a simulated person (`@adam0white/human-framework`). A person has a body, needs, emotions, memory, beliefs, habits, relationships, values, a conscience and a will, and faculties for learning, aging, marriage, upbringing and death over decades, all always on. At each decision they weigh many urges, including suggestions from outside voices such as a player, and choose an action. Decision records expose scored terms and template narration, and a person may refuse a suggestion. Runs are seeded and replay exactly from their saves.

## Games built on HF

The games and the game lab live in the [games repository](https://github.com/adam0white/games). The story games are listed on [pocketpicnic.party](https://pocketpicnic.party/?who=story). The Day You Say Nothing and Twice at the Well have not moved to pocketpicnic.party yet; the game lab serves them on human.adamwhite.work.

| Game                                                           | What you do                                                                                           | Source |
| -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------ |
| [The Two Voices](https://pocketpicnic.party/murmur/)           | Spend a week as one of two voices in a woman's head; each evening she reflects on her choices.        | games  |
| [The Stairwell](https://pocketpicnic.party/stairwell/)         | Be the caretaker of a seven-flat building and decide what to share about the residents.               | games  |
| [The Pass](https://pocketpicnic.party/pass/)                   | Run a small kitchen for four weeks; your staff can disagree with you.                                 | games  |
| [The Glance](https://pocketpicnic.party/glance/)               | Run the night desk at a dam during a stormy week while tired keepers read the gauges.                 | games  |
| [The Night Watch](https://pocketpicnic.party/watch/)           | Guide a walled village's watch through many winters as its people grow old and raise new generations. | games  |
| [The Day You Say Nothing](https://human.adamwhite.work/voice/) | Be a voice in a widower's head during Ramadan; he may refuse you.                                     | games  |
| [Twice at the Well](https://human.adamwhite.work/colony/)      | Guide two copies of one village side by side: one obeys, one decides.                                 | games  |
| [The Warren](https://pocketpicnic.party/warren/)               | Mark where a village digs its refuge; the villagers decide when to come.                              | games  |
| [The Rope](https://pocketpicnic.party/rope/)                   | Lead five people up a mountain and back. Every one of them can say no.                                | games  |
| [His Word](https://pocketpicnic.party/word/)                   | Settle a tailor's conflicting promises by asking what each person needs.                              | games  |
| [The Left Hand](https://pocketpicnic.party/lefthand/)          | Carry help through a snowy village over three nights.                                                 | games  |

<img src="docs/screenshots/watch.webp" width="560" alt="The Night Watch"> <img src="docs/screenshots/home-phone.webp" width="200" alt="The home page on a phone">

The [games repository](https://github.com/adam0white/games) also holds games that do not use HF, at [pocketpicnic.party](https://pocketpicnic.party/).

## Quick start

The package requires TypeScript 7 or later and Node 24 or later. The source is public on GitHub (code MIT, docs CC BY 4.0). Install from [npm](https://www.npmjs.com/package/@adam0white/human-framework):

```sh
npm install @adam0white/human-framework
```

Each [GitHub release](https://github.com/adam0white/human-framework/releases) also has the tarball attached, which installs by URL.

Or build one from a checkout:

```sh
npm pack -w packages/human   # writes adam0white-human-framework-<version>.tgz
npm install ./adam0white-human-framework-<version>.tgz
```

```ts
import {
  createPerson,
  createRun,
  exportRun,
  inspect,
  replay,
  restoreRun,
  step,
} from '@adam0white/human-framework';

// Outline: spec, ada, offers, morningNote, until, world and resolve are host-authored.
// need() is a three-line host helper (see examples/minimal.ts) that unwraps { ok, value } or throws on refusal.
const run = need(createRun(spec)); // seed, start, definitions, lifecycle, world
need(createPerson(run, ada)); // authored state: body, character, agenda, habits, norms...
let result = need(step(run, { until, inputs: [offers, morningNote] }));
while (result.boundary.type === 'world-required') {
  // Ada chose an action. The host decides what actually happened and says so.
  const resolutions = result.boundary.requests.map((request) => resolve(request, world));
  result = need(step(run, { until, inputs: resolutions }));
}
const view = need(
  inspect(run, {
    perspective: { kind: 'person', observer: 'ada' },
    people: ['ada'],
    select: ['summary', 'events'],
  }),
);
const save = exportRun(run); // JSON; restoreRun(save) continues it, replay(save) verifies it
```

The [package README](packages/human/README.md) covers the host contract (your `World` offers actions, HF chooses, your world resolves outcomes), saves, versions and runnable [examples](packages/human/examples).

## Norms and faith

A person's conscience weighs norms from a catalog the host supplies. The bundled catalog (`DEFAULT_NORMS`) is Islam-guided, and a host can replace it with its own. HF models a person's _understanding_ of a norm, held with some conviction, not a ruling, and it never computes divine acceptance. The sources behind each norm and the decisions taken where schools differ are recorded in [research/](research), notably [norm-sources.md](research/norm-sources.md) and [decisions.md](research/decisions.md). In the games, prayer and fasting appear as quiet parts of a character's life, not as the theme.

## Docs

- [Host starter](docs/host-starter.md) and [host guide](docs/host-kit.md) cover installation, a playable turn, receipts and recovery.
- [Performance measurements](docs/performance-5.md) compare the costs of live decisions, whole runs and replay. [Time between visits](docs/time-passage.md) describes the limits of advancing quiet days.
- [Decision evidence](docs/decision-evidence.md) compares two branches with a third run from a saved checkpoint.
- [docs/framework.md](docs/framework.md): architecture, modules and the state each owns, the utility terms, host protocols, determinism and saves.
- [docs/api.md](docs/api.md): every export (generated: `npm run api-doc`).
- [docs/faculty-inventory.md](docs/faculty-inventory.md): every human faculty HF aims to model, marked Done, Partial, Missing or Excluded against the code.
- [docs/roadmap.md](docs/roadmap.md): deferred framework work, missing faculties and the games' deferred lists, each with a target.
- [docs/findings.md](docs/findings.md): results that cut against expectations.
- The game lab's working records (experiments, playtest evidence) and the game design docs moved with the lab: [lab/docs/lab](https://github.com/adam0white/games/tree/main/lab/docs/lab/README.md) and [lab/docs/games](https://github.com/adam0white/games/tree/main/lab/docs/games) in the games repository.
- [research/](research): source records behind the norms and formulas, and [decisions on contested religious points](research/decisions.md).
- [CHANGELOG.md](CHANGELOG.md), [HANDOFF.md](HANDOFF.md) (maintainers' working state), [docs/releases.md](docs/releases.md) (release receipts), [docs/history.md](docs/history.md), [AGENTS.md](AGENTS.md) (contributor rules, written for people and AI coding agents).

## How it is built and repository layout

The engine is plain TypeScript with no runtime dependencies on a model, a UI or a server: person state is plain JSON and all randomness is seeded RNG held in state, so a save replays exactly. The home page is React 19, built with Vite and served by a static-assets-only Cloudflare Worker (`hf-home`).

| Path               | What                                                                                                 |
| ------------------ | ---------------------------------------------------------------------------------------------------- |
| `packages/human`   | the framework (`@adam0white/human-framework` on npm): `src/`, `test/`, `examples/`                   |
| `apps/site`        | the home page of human.adamwhite.work and its list of games                                          |
| `scripts`          | release, deploy, API doc and bench scripts                                                           |
| `docs`, `research` | documentation and sources                                                                            |
| `archive`          | the earlier v0 codebase (tag `v0.16-final`) and v0-era research; provenance, not built or maintained |

## Run it locally

You need Node 26.12.0 exactly (`.node-version`; `pnpm install` refuses other versions) and pnpm 12.16.1. With [fnm](https://github.com/Schniz/fnm):

```sh
fnm install && fnm use      # reads .node-version
npm install -g pnpm@12.16.1 # if pnpm is missing
pnpm install --frozen-lockfile
npm run dev                 # the home page
npm run examples            # builds the package and runs the headless examples
npm run check:lane          # the checks for the files you changed
```

## All commands

- `npm run check`: lint (Biome), typecheck and tests, with no wall-clock assertions. `npm run check:lane` runs the checks for the files you changed; run it before every commit.
- `npm run bench`: the timing budgets (`*.timing.ts`), one file at a time, printing each measurement; run it alone on a quiet machine (`BENCH_SCALE=3` multiplies every budget). `npm run bench:hyperfine` times `node scripts/bench-run.ts` with [hyperfine](https://github.com/sharkdp/hyperfine): a headless run of 6 fixture people for 6 hours in one-minute steps with no inputs, process startup included.
- `npm run build`: the package and the home page. `npm run dev`: the home page locally.
- `npm run deploy`: deploys the home page build to https://human.adamwhite.work (the `hf-home` Worker; the game lab's Worker answers its own paths on that address by route). It bundles with Vite and uploads with the Cloudflare `cf` CLI, configured by `cloudflare.config.ts` ([switch record](docs/roadmap.md#cf-cli-switch--2026-11-13)). `npm run deploy -- --wrangler` is the rollback path through the pinned Wrangler and `wrangler.jsonc`. After a deploy, check that the live `/release.json` names the commit you deployed. AGENTS.md, section Delivery, has the full procedure.
- `npm run release`: from a clean checkout of pushed `origin/main`, checks versions and the changelog, runs `npm run check`, tags `vX.Y.Z` and creates the GitHub release with the tarball (`-- --dry-run` stops after packing). Versions follow [the version policy](packages/human/README.md#versions).

CI ([.github/workflows/ci.yml](.github/workflows/ci.yml)) runs the pieces of check and build in parallel (lint, typecheck and build in one job, the tests in shards) as the gate on pushes and pull requests to `main`; its `ci` job is the single check that passes when all of them pass. [bench.yml](.github/workflows/bench.yml) runs the bench at 3× budgets and hyperfine as information, skipped for prose-only changes. CI uses the Node version in `.node-version`.

## Contributing and security

See [CONTRIBUTING.md](CONTRIBUTING.md). Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md).

## License

- **Code** (everything outside the documentation directories, including `packages/human`, `apps/site`, `scripts` and the archived v0 code): [MIT](LICENSE).
- **Documentation and research** (`docs/`, `research/`, and the archived prose in `archive/research/` and `archive/v0/docs/`): [CC BY 4.0](docs/LICENSE). Quotations from third-party sources keep their own terms.
- **Third-party data**: the archived learning-pilot dataset under `archive/v0/artifacts/learning-pilot/data-access/` mirrors [OSF project xzm5c](https://osf.io/xzm5c/), which its authors released under [CC0 1.0](archive/v0/artifacts/learning-pilot/data-access/LICENSE-OSF-CC0.txt); credit Zhang, McDougle and Leonard (2025).
