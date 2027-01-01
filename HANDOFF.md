# HF 5.3.1 · 2026-12-31

**Current goal.** Improve fidelity and continuous time for humans in existing
games. Measure actual host workloads, preserve deterministic continuation
and stop at diminishing returns. The [roadmap](docs/roadmap.md) gives the
next directions. [AGENTS.md](AGENTS.md) gives release acceptance and owner
decisions.

## Current contract

- The published package is `@adam0white/human-framework@5.3.1`. The
  [release receipt](docs/releases.md#hf-531--2026-12-30) records the signed
  source, matching archives, installed consumer and replay evidence.
- Start new runs on 5.3.1. Use the exact engine build for existing native
  archives and copies. A portable person can start a new chapter with explicit
  bindings. See [the guide](packages/human/README.md#retained-portable-people),
  [the API](docs/api.md) and [host ownership](docs/host-kit.md).
- The [two-person trim control](packages/human/test/run-recent.test.ts)
  exercises overlapping episode IDs. HF 5.3.1 keeps each person's own
  allocation witnesses when trimming from a live run or a restored copy.
  The [independent package comparison](docs/releases.md#hf-531--2026-12-30)
  recorded identical recent copies at 256, 257 and 258 observations. The
  patch kept the schema unchanged.

## Exile 2.4

New solo households and parties run residents and travellers on HF 5.3.1.
Exile keeps 2.3 worlds on 5.2.0 and earlier full worlds on 5.1.3.
The shared experience projection stays on 5.2.0. The browser uses 5.3.0 for
price appraisal. Exile owns the world, clock, economy, reach and receipts.

[Household rules](https://github.com/adam0white/games/blob/ad3907dd69d7470f94d537cd69580561bc7d6967/experiments/exile/frontier/rules.js) · [Host and save formats](https://github.com/adam0white/games/blob/ad3907dd69d7470f94d537cd69580561bc7d6967/experiments/exile/hf/host.js) · [Actor host](https://github.com/adam0white/games/blob/main/experiments/exile/hf/KERNEL.md).

The recent [forge lessons](research/exile-forge-2026-12-30/) and
[baker study](research/exile-practice-2026-12-29/) describe earlier Exile
editions. The game keeps the original practice and settlement times. See the
[learning contract](packages/human/README.md#what-changed-in-this-lesson)
and [attention example](packages/human/examples/README.md#did-rowan-see-the-cut).

## Home and ownership

On December 31 the live home reported `2d62e89e`, with workspace library
5.3.1 and legacy dependency 4.17.0. Adam chose The crossing as the opening example.
The crossing and The kiln ([source](apps/site/src/home/questions.ts)) share
the package's public functions. See the [home manifest](https://human.adamwhite.work/release.json)
and [release receipts](docs/releases.md).

The game lab moved to [adam0white/games](https://github.com/adam0white/games)
on December 15, including the lab Worker and game routes. This repository
serves the static home through `hf-home`. Keep evidence of game delivery
and player acceptance in the owning repo.

## Remaining evidence

- Reconsider the actual workload before another optimization. The
  [continuous-time control](docs/continuous-5.md) records the earlier three-year
  comparison. [Resident throughput](docs/resident-throughput.md),
  [route forecasts](docs/forecast-reuse.md) and [the rejected sample-sharing
variant](research/exile-forecast-2026-12-29/) bound the speed evidence.
- Keep Watch on ordinary time. At the January 10 review of lab-x301, distinguish
  the time a teacher and learner shared from permission to learn. Retain
  scenario 32 as the control ([counterexample](research/watch-lesson-2026-12-30/)).
  [The Watch continuation](research/watch-2026-12-29/watch-samira.md) still
  missed the skill criterion.
- Revisit host-only and physical-device checks through the games ledger.
  See [the roadmap evidence dates](docs/roadmap.md#evidence-still-needed).

## npm

Release through `npm run release` from a clean checkout of pushed main. The
[publication workflow](.github/workflows/publish.yml) uses OIDC provenance.
Check a fresh installation and compare the npm and GitHub archives. The
registry can list the version before serving its tarball.
See [setup history](docs/releases.md#npm-setup-2026-10-07).

## Cloudflare

- The October 4 zone decision sets HSTS on `adamwhite.work` to six months
  without subdomains or preload, enables nosniff and sets minimum TLS 1.2.
- The November 25 WAF rule `lab_scanner_probe_paths` blocks scanner probe
  paths (dotfiles except `/.well-known/`, `.php`, `.sql` and similar) on
  `play.adamwhite.work` and `human.adamwhite.work`. A new site file must
  avoid those paths. The games repository holds the rule body and evidence
  in `workers/observability/scanner-probe-rule.json` and
  `workers/OBSERVABILITY.md`. The other two zone rules belong to other services.
- The October 10 configuration rule `7cc299cfa7bf41bd9e4d0a86746015a3`,
  ruleset `c719d70599d249c789cef3d7155553ab`, phase `http_config_settings`,
  ref `repair_game_disable_rum`, disabled injected Web Analytics on the
  repair host. On October 27 the Small Works deployment at `5896db8`
  supplied the required CSP. The rule was disabled and kept for rollback.
  Live checks saw RUM beacons and no CSP violations on repair and warren.
- Adam directed Web Analytics on all hosts on October 27. RUM site
  `9b253d93ced243a49210e3c944e67c25` auto-installs the beacon on every
  `adamwhite.work` host and posts to same-origin `/cdn-cgi/rum`. Site CSP
  allows `https://static.cloudflareinsights.com` in `script-src`
  and both `'self'` and `https://cloudflareinsights.com` in `connect-src`.
- Cloudflare Standard caching (`aggressive`) keeps distinct cache keys for
  URL parameters. Static HTML, `release.json` and `sw.js` use `no-cache`.
  Hashed bundles use `immutable`. Rocket Loader and Cloudflare Fonts
  remain on. The `zero.adamwhite.work` rules remain as recorded.

## Central public gameplay delivered 2026-10-27

[Historical delivery receipt](https://github.com/adam0white/human-framework/blob/2d62e89eefc48d4ad50ef0b440edd64e92918ed0/HANDOFF.md#central-public-gameplay-delivered-2026-10-27).
This records earlier Central and SDK delivery. Follow current game adoption
in the games repository.

## Earlier checkpoints

[The full December 31 handoff before consolidation](https://github.com/adam0white/human-framework/blob/2d62e89eefc48d4ad50ef0b440edd64e92918ed0/HANDOFF.md)
preserves the dated coordination records, source and delivery links, negative
findings and earlier instructions. For framework releases use
[release receipts](docs/releases.md) and the [changelog](CHANGELOG.md).
See [owner directions](docs/owner-directions-2026-10-18.md),
[history](docs/history.md) and [negative findings](docs/findings.md).
