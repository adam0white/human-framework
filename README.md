# Human Framework

[![CI](https://github.com/adam0white/human-framework/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/adam0white/human-framework/actions/workflows/ci.yml) [![npm](https://img.shields.io/npm/v/@adam0white/human-framework)](https://www.npmjs.com/package/@adam0white/human-framework)

Human Framework (HF) is a deterministic TypeScript library for game characters.
Offer someone a job. They weigh the pay against fatigue, promises and trust in the person asking.
You can inspect their reasons, change one fact and replay the decision.

**[Try The crossing](https://human.adamwhite.work/)** · **[Play Exile](https://pocketpicnic.party/exile/)** · [Guide](packages/human/README.md) · [API](docs/api.md)

<a href="https://human.adamwhite.work/">
  <picture>
    <source media="(max-width: 575px) and (prefers-color-scheme: dark)" srcset="docs/screenshots/home-phone-dark.webp">
    <source media="(max-width: 575px)" srcset="docs/screenshots/home-phone.webp">
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/home-dark.webp">
    <img src="docs/screenshots/home.webp" alt="The crossing. Ada has a ferry ticket and 90 minutes to deliver bread. With the river high, she waits for the boat.">
  </picture>
</a>

Take away Ada’s ferry ticket. She walks to the bridge. Offer overtime at the mill and she stays.
Open **Compare the routes** to see why.

## Quick start

This example runs on HF 5.3.1 with Node 24 or later.
TypeScript projects need TypeScript 7 or later. HF has no runtime dependencies.

```sh
npm install @adam0white/human-framework
```

Save this as `crossing.mjs` and run `node crossing.mjs`. Keep the river high and the ticket in hand.
Only the mill wage changes.

```js
import { comparePlans } from '@adam0white/human-framework/experience';

const minute = 60_000;
const route = { requires: [], grants: ['delivered'], chance: 1 };
const steps = [
  { ...route, id: 'boat', requires: ['ticket'], opensAt: 45 * minute, durationMs: 15 * minute, cost: 1 },
  { ...route, id: 'bridge', durationMs: 90 * minute, cost: 1.5 },
  { ...route, id: 'ford', durationMs: 20 * minute, chance: 0.3, cost: 0.5, loss: 3 },
];

for (const costPerHour of [1, 6]) {
  const { selected, decision } = comparePlans({
    now: 0,
    deadline: 90 * minute,
    facts: ['ticket'],
    goal: 'delivered',
    reward: 6,
    costPerHour,
    steps,
  });
  console.log(selected?.steps[0]?.id ?? decision);
}
```

The two lines are `boat` and `decline`. At one coin an hour, Ada gains four coins after the fare
and lost wages. At six coins an hour, even the best route loses money.
[Lower the water](https://human.adamwhite.work/) or switch to **The kiln**. One cracked jar changes
what Ada can infer about a glaze. [See both examples in TypeScript](apps/site/src/home/questions.ts).

## Add a character to your game

`comparePlans` compares known routes without changing a person. A full HF run tracks the body,
memory, relationships, skills and commitments as time passes. The game supplies the world.

1. [Start a seeded run](packages/human/examples/minimal.ts) with `createRun`. Add a person with `createPerson`.
2. Give `step` the available actions and any [player suggestion](packages/human/examples/suggestions.ts).
   The person can accept, defer or refuse.
3. When HF requests an action, check the world. Return a receipt for what actually happened.
   An interrupted shift can leave a promise unfulfilled and a shelf empty.
4. Read the reasons with `inspect`. Save the world with its HF archive. Exact replay requires
   the same engine build, inputs and host rules.

The [workshop](packages/human/examples/host-loop.ts) saves two people mid-shift, interrupts them with
rain and checks the restored result.

[Host guide](docs/host-kit.md) · [Short sessions](docs/host-starter.md) · [All examples](packages/human/examples) · [Save and version policy](packages/human/README.md#versions)

In [Fifteen minutes at the ferry](packages/human/examples/README.md#fifteen-minutes-at-the-ferry),
Rowan can watch Senna cut a wooden hinge, take a turn or ask for help. Watching changes
what Rowan knows. Only cutting adds practice time. [Read the result](packages/human/README.md#what-changed-in-this-lesson)
before the next turn, then check how much Rowan remembers at noon.

## Games built on HF

[**Exile**](https://pocketpicnic.party/exile/) is a third-person RPG for one to six players.
Residents share the same stalls and supplies. In [The fifth bundle](https://pocketpicnic.party/exile/?lesson=barley),
buy five barley. Oda takes one for breakfast. Now decide whether to sell one back.

<a href="https://pocketpicnic.party/exile/?lesson=barley">
  <picture>
    <source media="(max-width: 575px)" srcset="docs/screenshots/fifth-bundle-phone.webp">
    <img src="docs/screenshots/fifth-bundle.webp" alt="Exile at 09:00. Dena and Lev need one more barley to finish both shifts. Keep the barley or sell one back for two crowns.">
  </picture>
</a>

Keep it and only Lev finishes. Sell one back and Dena makes three lengths of rope too.
[Trace both mornings](https://github.com/adam0white/games/blob/main/experiments/exile/hf/ENSEMBLE.md)
or [read how Exile runs its residents](https://github.com/adam0white/games/blob/main/experiments/exile/hf/KERNEL.md).
Unity, [Three.js](https://pocketpicnic.party/exile/?renderer=three) and the map share one simulation.

Exile 2.4 starts new households and parties on HF 5.3.1. Earlier worlds keep their original engines.
You choose what your traveller does. HF tracks fatigue, rest and practice.
A job can succeed even if HF credits no practice.
[Open Rowan’s practice record](https://github.com/adam0white/games/blob/main/experiments/exile/README.md#what-changes-with-practice).
After 38 in-game minutes on foot and 36 in the saddle, Rowan walks 2% faster and
rides 3% faster. Both count toward the 90 minutes for Horse whisperer.
Each minute can go to one activity. Sleeping right after a purchase can cost you the trade practice.
[Follow the time from action to receipt](https://github.com/adam0white/games/blob/main/experiments/exile/hf/KERNEL.md#traveller-practice).

At Cinder Mine, Tam can help you make a hammer. Does the lesson improve
the next tool? [Compare the same novice in three Exile 2.3 worlds](research/exile-forge-2026-12-30/).

<details>
<summary>More games with HF characters</summary>

Each game pins its own engine. Find the [story games on Pocket Picnic Party](https://pocketpicnic.party/?who=story)
and the [game sources](https://github.com/adam0white/games).

| Game                                                           | Try this                                                               |
| -------------------------------------------------------------- | ---------------------------------------------------------------------- |
| [The Two Voices](https://pocketpicnic.party/murmur/)           | Give Dilan the same advice twice. What does she remember that evening? |
| [The Stairwell](https://pocketpicnic.party/stairwell/)         | Tell one neighbour a secret. Who else hears it?                        |
| [The Pass](https://pocketpicnic.party/pass/)                   | Offer two cooks the same shift. Compare their reasons.                 |
| [The Glance](https://pocketpicnic.party/glance/)               | Trust tired keepers to read the dam gauges during a storm.             |
| [The Night Watch](https://pocketpicnic.party/watch/)           | Organise a village watch across generations.                           |
| [The Rope](https://pocketpicnic.party/rope/)                   | Lead five climbers up a mountain. Each can say no.                     |
| [The Day You Say Nothing](https://human.adamwhite.work/voice/) | Advise a widower during Ramadan.                                       |
| [Twice at the Well](https://human.adamwhite.work/colony/)      | Compare two copies of a village. In one, people can refuse you.        |

Retired games still have save pages for [The Warren](https://pocketpicnic.party/saves/warren/),
[His Word](https://pocketpicnic.party/saves/word/) and [The Left Hand](https://pocketpicnic.party/saves/lefthand/).

</details>

## Evidence and limits

| Question                                         | What we measured                                                                                                                                                                                              |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Did the advice change the decision?              | In [20 paired runs](docs/decision-evidence.md), changing the advice changed the chosen errand every time. Removing the advice from the scores reproduced the silent run’s ranking in all 40 cases.            |
| Can we speed up decisions without changing them? | In [two Exile scenarios](docs/forecast-reuse.md), HF 5.1.2 matched all 9,292 decisions from 5.1.1. Of 48,000 ticks per build on an Apple M4, 22 exceeded 50 ms, down from 66.                                 |
| Did donating food matter?                        | In [one valley](docs/releases.md#hf-513--2026-12-28), six players donated a total of zero, six or twelve barley on day 81. At dawn on day 97, the three runs had 23, 27 and 27 survivors out of 27 residents. |

These tests cover fictional worlds. We haven’t validated HF for predicting real people’s behaviour.
See [model coverage](docs/faculty-inventory.md), [other benchmarks](docs/performance-5.md),
[time between visits](docs/time-passage.md) and [negative results](docs/findings.md).

## Norms and faith

Characters understand norms with varying conviction. A host can supply its own catalogue or use
`DEFAULT_NORMS`, informed by Islamic teaching. HF never issues religious rulings or computes divine acceptance.
The research notes distinguish [sources](research/norm-sources.md), [interpretations](research/decisions.md)
and [modelling choices](research/reconciliation.md).

In Exile, Safiye treats Eid prayer as recommended. Tam plans to teach the chapel
bell ringers. HF weighs each [appointment](https://github.com/adam0white/games/blob/main/experiments/exile/hf/KERNEL.md#appointments-and-memory)
against other needs. Afterwards, a friend can hear one of two written accounts
depending on attendance. Missing Eid can disappoint Safiye without creating a religious debt.

## Run it locally

This checkout uses Node 26.12.0 and pnpm 12.16.1. Run these commands from the repository root.

```sh
pnpm install --frozen-lockfile
npm run examples
npm run dev
```

`npm run examples` builds the package and runs nine headless scenarios. `npm run dev` starts the interactive site.
Run `npm run check:lane` before each commit. See [Contributing](CONTRIBUTING.md) and
[private security reporting](SECURITY.md).

<details>
<summary>Repository layout and maintainer commands</summary>

| Path                                  | Purpose                                                                                                   |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| [packages/human](packages/human)      | TypeScript engine, tests and examples. See the [architecture](docs/framework.md).                         |
| [apps/site](apps/site)                | React and Vite site for [human.adamwhite.work](https://human.adamwhite.work/).                            |
| [scripts](scripts)                    | Checks, benchmarks, API generation, deployment and release tools.                                         |
| [docs](docs) and [research](research) | [Roadmap](docs/roadmap.md), [release receipts](docs/releases.md), [history](docs/history.md) and sources. |
| [archive](archive)                    | Historical code and research outside the build.                                                           |

The [game lab](https://github.com/adam0white/games/tree/main/lab/docs/lab/README.md)
and [game design notes](https://github.com/adam0white/games/tree/main/lab/docs/games)
live in the games repository.

- `npm run check` runs lint, type checks and tests. [CI](.github/workflows/ci.yml) also builds and checks a packed consumer.
- `npm run build` builds the package and site. `npm run api-doc` updates the API reference.
- `npm run bench` checks timing budgets on a quiet machine. `npm run bench:hyperfine` measures a run including startup. [Benchmark CI](.github/workflows/bench.yml) reports results separately.
- `npm pack -w packages/human` builds a local tarball. [GitHub releases](https://github.com/adam0white/human-framework/releases) also include the package.
- `npm run deploy` publishes the site through `cf`. `npm run deploy -- --wrangler` uses the fallback. Check the live [release record](https://human.adamwhite.work/release.json) against the deployed commit.
- `npm run release` checks a clean checkout of the pushed main branch, tags it and creates the GitHub release. See the [changelog](CHANGELOG.md), [handoff](HANDOFF.md) and [project rules](AGENTS.md).

</details>

## License

- [MIT](LICENSE) covers the code, including the archived v0 code.
- [CC BY 4.0](docs/LICENSE) covers `docs/`, `research/`, `archive/research/` and `archive/v0/docs/`. Third-party quotations retain their own terms.
- The archived learning-pilot data from [Zhang, McDougle and Leonard (2025)](https://osf.io/xzm5c/) carry [CC0 1.0](archive/v0/artifacts/learning-pilot/data-access/LICENSE-OSF-CC0.txt).
