# HF 5.3.1 published · 2026-12-30

An Exile comparison found that trimming after a restore could retain an
extra allocation. The [two-person regression](packages/human/test/run-recent.test.ts)
uses overlapping episode IDs. A direct trim and a trim after restoring a
whole copy now keep the same counter witnesses and produce identical digests.
An older copy still belongs to its original engine. The schema does not
change. [The release receipt](docs/releases.md) records the signed tag,
two matching archives, the installed consumer and the site revision.

## Exile 2.4

[Household rules](https://github.com/adam0white/games/blob/ad3907dd69d7470f94d537cd69580561bc7d6967/experiments/exile/frontier/rules.js) · [Host and save formats](https://github.com/adam0white/games/blob/ad3907dd69d7470f94d537cd69580561bc7d6967/experiments/exile/hf/host.js).

New solo households and parties run residents and travellers on HF 5.3.1.
Exile keeps 2.3 worlds on 5.2.0 and earlier full worlds on 5.1.3.
The shared experience projection stays on 5.2.0. The browser still uses
5.3.0 for price estimates.

## HF 5.3.0 published · 2026-12-30

[Is this a good price for me?](packages/human/README.md#is-this-a-good-price-for-me)
explains how a personal estimate can differ from a market comparison.
[The same offer after two different weeks](packages/human/examples/exchange.ts)
keeps the receipts, price and available stock fixed. The worker who slept
poorly takes an interest in the discount. The rested worker passes.
The host supplies observations for a single person and settles the exchange.
The function reads the inputs without creating a run or modifying anyone.

Exile has used this export for local price estimates since 2.3.
Check the [release receipts](docs/releases.md) for the signed revision
and npm package checks.

## Exile 2.3 and teaching

The homepage still opens The crossing. Expand the question under Exile to
compare [three recorded lessons](research/exile-forge-2026-12-30/)
from Exile 2.3 on HF 5.2.0.
[The crossing and The kiln](apps/site/src/home/questions.ts)
use the 5.3.1 workspace source. The site keeps its 4.17.0 package pin for
the earlier games.

[Watching at the ferry](packages/human/examples/README.md#did-rowan-see-the-cut)
checks attention and sight. For a host where a teacher’s schedule matters,
see [the Watch counterexample](research/watch-lesson-2026-12-30/).
Both controls run without the Exile client.

## HF 5.2.0 published · 2026-12-29

[The release receipt](docs/releases.md#hf-520--2026-12-29) covers the signed commit,
npm package, consumer examples and [live homepage](https://human.adamwhite.work/).
At release the homepage opened The crossing and linked to [Exile 2.2](https://pocketpicnic.party/exile/).
The site retained its 4.17.0 package pin. For future releases, verify a fresh installation with an
empty cache. This time the registry showed the tag before it served the package.

The [joinery comparison](packages/human/examples/README.md#fifteen-minutes-at-the-ferry)
and [host contract](packages/human/README.md#what-changed-in-this-lesson) cover learning
at settlement. In the [Exile baker study](research/exile-practice-2026-12-29/), five batches yield
two periods of Craft practice. No friend gets credit for the baker’s work. [Stopping a field job](research/exile-practice-2026-12-29/INTERRUPTED.md)
frees one tick for the next task. A learning receipt belongs to its own run and accepted step.
A [retention control](docs/findings.md#what-reset-the-woodworking-clock-2026-12-29)
checks that an ineffective transfer leaves another skill alone. [Nora’s refresher](research/skill-retention-2026-12-29/)
keeps an earlier peak for later retention. Update a 5.1.3 portable-person receiver before
sending a retained skill with `peakLevel`. Existing games keep their
replay engines. Exile 2.2 uses HF 5.1.3. Keep ordinary time in Watch. The
[continuation](research/watch-2026-12-29/watch-samira.md) still misses the skill
criterion and covers one selected case.

[Two orders of the same Exile days](research/exile-forecast-2026-12-29/)
put the cost of sharing physical samples above the original in both
six-seat runs. Keep that variant in research. The runtime stays unchanged
on that path.

## HF 5.1.3 published · 2026-12-28

[Exile](https://pocketpicnic.party/exile/) ran 5.1.3 for its human residents at release.
The [home](https://human.adamwhite.work/) opens The crossing and links to
the game, its Three.js version and a short trade lesson. The examples use
5.1.3. Keep older games and archives on their original engines.

The [receipts](docs/releases.md) cover 5.1.1 through 5.1.3 and the live site.
[Resident throughput](docs/resident-throughput.md) and [route forecasts](docs/forecast-reuse.md)
record the speed work. The [patch](CHANGELOG.md) fixed
constant readouts and transitions at the opening instant of a step.

## HF 5.1.0 published · 2026-12-28

The [release receipt](docs/releases.md) records npm and GitHub provenance.
At that release the examples used 5.1.0. Earlier games retained their 4.17.0 pin.
The [paired control](docs/projections-5.md) measures the forecast and read changes against
5.0.1. The [household example](packages/human/examples/host-projections.ts) shows how
a resident protects time and reconsiders a request. Keep older game replay engines pinned.
The [roadmap](docs/roadmap.md#december-28-direction) retires the absolute three-year target.

## HF 5.0.1 published · 2026-12-27

The [paired controls](docs/continuous-5.md) cut three-year stepping by 26–28%
on this host. Export got slower. Leave Watch on ordinary time and all existing
worlds on their original runtimes. The [release receipt](docs/releases.md)
covers the signed commit, package verification and a clean consumer replay.
The home and Exile use 5.0.0. Restoring a native archive requires the build
that wrote it. Use a portable person to start a different chapter.
The [monthly comparison](docs/continuous-5.md#installed-releases-at-each-monthly-boundary)
reproduced the same states and histories in independent package installations.

## HF 5.0.0 published · 2026-12-27

The [release receipt](docs/releases.md) covers the source, npm provenance, cold consumer,
replay and live home at [7a770290](https://github.com/adam0white/human-framework/commit/7a7702901a0af2214b3747b5f4a2a03b4ac993b9).
The [roadmap](docs/roadmap.md) retains the continuous three-year target and outside measurements.
The release is `@adam0white/human-framework@5.0.0`, build `e26d24ee387fd476a3ca9b9e7e5f9f2d28b37ecae930386860073ecaf54981db`.
See [performance](docs/performance-5.md), [the time experiment](docs/time-passage.md) and
[the decision control](docs/decision-evidence.md). Keep Watch on ordinary time. The local
replay comparator returned 0 for a cold copy, 1 for changed advice and 2 for a damaged archive.

On Node 26.12.0 the [paired performance run](docs/performance-5-results.json)
reduced median and p95 in all 25 cases. Three years of ordinary receipts still took
23.934 s. The [workshop](docs/population-5.md) ran 365 provisioned days for 200
people in 30.89 s and verified by replay in 34.46 s. Those are different workloads.
The [paired social test](docs/population-5.md#paired-result) also shows the
opportunity cost of ranking work partners by existing relationships.

The 5.0.0 review added a [private record of vetoes](packages/human/test/choice-comparison.test.ts)
before command arbitration. Reusing an active offer ID for another job, duration, participant
list or destination now asks the host to interrupt the old job. A changed label alone can
continue the job. [Listener cursors](packages/human/test/run-recent.test.ts) keep later claims
from the same exchange. [Reversing offers](packages/human/test/experience.test.ts) preserves
the result of a bounded plan search. Landmark ages use the same 365.25-day year as the body.

[Hosted review of 5.0.0](https://github.com/adam0white/human-framework/pull/241)
identified a second way for a lesson to arrive under a fresh input ID. The negative
control reproduced a duplicate skill credit. A retained evidence ID is now unique
per person. A duplicate rejects the batch before any credit persists. Fresh retries
and distinct recipients still work after cold resume from whole and recent saves.

The local [suite lock](scripts/suite-lock.ts) now admits new contenders in arrival order
across HF, the Lab and Glance. A waiter previously spent over 30 minutes waiting as newer
requests took the lock. [The wake-order control](scripts/suite-lock.test.ts) woke the younger
waiter first and reproduced that inversion. The lock directory, owner record and child process
group still determine exclusion. An older launcher keeps its earlier polling behaviour until
it exits. An interrupted ticket leaves no right to a later slot.

Adam chose **The crossing** as the opening demonstration at 16:59 UTC after comparing it with
**The kiln**. Both keep their state when switching. The browser executes the same public functions
as the package. Chromium and WebKit exercised both demonstrations, all six links to game release
manifests, narrow and wide viewports and the site's content security policy. See the
[desktop](docs/screenshots/home.webp) and [phone](docs/screenshots/home-phone.webp) captures.
The [guardian and Eid decisions](research/decisions.md) came from Adam on December 27.
The separate Well reading-speed control stays local. The games repository holds its checks.

# HF 4.19.0 released — 2026-12-23

Remaining: the site and the six story games stay on 4.17.0; moving them is a separate choice, because older runs and exports must start fresh.

[HF 4.19.0](https://github.com/adam0white/human-framework/releases/tag/v4.19.0) is published to npm from [13051569](https://github.com/adam0white/human-framework/commit/1305156977cb3770f2f2832501247300a9704c3b). It makes five recorded decisions hold in the engine: each spouse's own consent, the five-prayer waiver, a prayer begun inside its window, refused fasting and Eid calendar fields, and prompt recurrence off by default ([changelog](CHANGELOG.md#4190--2026-12-23), [receipt](docs/releases.md)). The owner confirmed two of its choices on 2026-12-23: a daily prayer begun early and still under way when its window closes counts as missed, and the host attests both spouses' consent.

# HF 4.18.0 released — 2026-12-22

[HF 4.18.0](https://github.com/adam0white/human-framework/releases/tag/v4.18.0) is published to npm from [c96a7278](https://github.com/adam0white/human-framework/commit/c96a7278997302a26ceb608550ec72347374a178). It adds host-owned run copies and optional history trimming, and fixes offers, orders, kin scopes, promises, prayer days, skills and action keys ([changelog](CHANGELOG.md#4180--2026-12-22), [receipt](docs/releases.md)).

# Game lab moved to adam0white/games — 2026-12-15

Remaining: review, exact green CI and merge of this cleanup; then deploy the home page as Worker `hf-home` and verify live `/release.json` and its `X-Frame-Options` header (`npm run deploy`). Before that deploy, confirm that the lab Worker from adam0white/games answers `/lab*`, `/games*`, `/watch*`, `/voice*`, `/colony*` and `/well*` on human.adamwhite.work, and that the custom domain can move from the old Worker `human-framework` to `hf-home`. Retiring the old Worker is a separate step after that.

The game lab moved to adam0white/games (folder `lab/`) with its history: the lab client, kit and playtester packages, the lab and game docs, the three site games (Watch, Voice, Well), the lab pages and the lab Worker with its R2 bucket, Durable Object, cron and Workers AI binding. The lab reviews under `docs/lab/reviews/` and `archive/evidence/` moved to the private lab archive. This repository keeps the framework, research, framework docs, benchmarks, `archive/v0` and `archive/research`, and the home page of human.adamwhite.work (owner: the home page and the address belong to the framework). The home page lists the games with links to pocketpicnic.party; Voice and Well still link to human.adamwhite.work until they move. The site still depends on the released lab client and kit tarballs for game navigation and the recording notice. Entries below this one describe work before the move.

# Game lab direction — 2026-11-14

Remaining: the owner sets a spend cap and confirms the bake-off entries; then the bake-off is built in `adam0white/games`. The owner approved the [direction document](https://github.com/adam0white/games/blob/main/docs/game-lab-direction-2026-11-13.md) on 2026-11-14 ([owner directions](docs/owner-directions-2026-10-18.md)). The current goal and the loosened rules are in [AGENTS.md](AGENTS.md) and in games `AGENTS.md`. Nothing has been built or spent under the new direction. Older entries below describe work under the earlier goals.

# Daily Workers AI player moves to games — 2026-11-13

Owner direction, 2026-11-13: this repository and its Worker hold the framework; usage such as the daily Workers AI cron lives in `adam0white/games`. The replacement for the Mac LaunchAgent is Worker `games-wai-daily` in [games `workers/wai-daily`](https://github.com/adam0white/games/tree/main/workers/wai-daily), pending its pull request, deployment and one qualified run. The Mac scheduler is gone (owner, 2026-11-13), so no daily run exists today. Here, the shared daily neuron counter gains a third `cron` field so that Worker and the translator stay under one 12,000-neuron ceiling; the lab Worker needs a deploy with it before the cron's first run. Remaining lab usage that should move to games is not yet inventoried (review 2026-11-27).

# Machine exit cleanup — 2026-11-12

Remaining: private evidence and scheduler-state custody, the documented cloud runner work, and human readiness acceptance. Source cleanup alone does not prove safe deletion; check the exit PR integration and fresh-clone receipts, plus the coordinator’s private custody record, first. [The exit runbook](https://github.com/adam0white/games/tree/main/lab/docs/lab/machine-exit-2026-11-12.md) names the Mac dependencies and proposed cloud replacements. [Durable owner knowledge](https://github.com/adam0white/games/tree/main/lab/docs/lab/exit-knowledge-2026-11-12.md) preserves goals, proposals and operating rules. Historical private archive links below are labeled; public Concordia remains the Neighbours lineage source.

# Central and Games migration — 2026-11-12

Remaining: obtain central exact-head review and CI, merge, run exact-main CI, deploy normally and qualify the live central site. SDK client 0.5.19 and kit 0.5.36 are published; central draft PR #128 adopts them but is not deployed. Games commit `fbdc1eb38699b839fd66341573193679804366c2` passed exact-main CI 43154210056 and normal Deploy 43161462850; the retained artifact and 18 direct manifests were verified. Seventeen wildcard Worker routes and the exact Repair service-worker route retire old workers and redirect to the new paths. Small Works retains its selective archive redirect and all 28 checked archive assets. Old Rope and Hearsay zone redirects were removed only after their Worker routes were live. Central shelf updates use the direct release receipts. Seven returning-worker checks passed. Final privacy and default startup checks each passed for 30 routes. These bounded startup, replay and privacy checks do not establish full campaigns, delivery in every case, or human acceptance. Preserve original source history and the separate historical evidence below.

# One-HF Lab SDK candidate — 2026-11-11

Remaining: signed exact-head hosted review and CI, normal immutable client 0.5.19 / kit 0.5.36 publication; then games and central adoption, exact live verification and final shelf receipts. This candidate removes the client source dependency on HF3 and maps the existing serialized coarse clock to HF4 projection. Historical source test inputs are captured fixtures. The normal Node 26 gated lane passed 393 files and 1,850 tests, with two files and five tests skipped. Focused and packed controls match published client 0.5.18 clock, preparation, admission and pinned-claim outputs within their recorded scope; independent source review found no remaining defect. Existing published site artifacts still depend on HF3, so the root lock retains it until central adoption. No release or deployment is claimed. Coordinator owns delivery.

# UPKEEP integration — 2026-11-05

Remaining: exact final hosted review and green CI; normal merge, deployment and clean release verification. Valley and Child have merged and deployed on HF 4.17 with complete current-version exports. Neighbours has merged its six-resident HF 4.17 edition and release-identity correction; merged-source CI and verified deployment remain. Their original larger workload and performance gates remain unqualified. Island PR2 has merged; its 240-step native and host replay, complete export and all 29 viewer records pass. Central viewer delivery and live verification remain. Repair has resumed public CI after the owner lifted its earlier private-minutes hold. Repair and Neighbours must be verified live on HF 4.17 before central rollout.

This candidate records the November 5 owner direction and GD retirement, resumes the signed central 4.17 adoption, integrates Clarity's action tutorials, and includes MONO's later approval record and path/origin preparation. MONO's source-only full lane passed 388 files and 1,799 tests before this combined dependency update; it is not an exact-head check of this candidate. The existing released client artifacts do not contain the path/origin preparation. Source client 0.5.16 remains under the explicit reader-rollout publication hold: exact central and pending external live reader proofs are required before tagging client16/kit33. It needs its own reviewed immutable release and consumer adoption before a new-origin delivery is claimed.

Dependencies use pnpm 12.16.1, frozen installs, the existing 1,440-minute release-age policy and explicit native build permissions. Worker compatibility is 2026-11-05. Dependabot #12 is folded into this combined candidate; close it as superseded only after merge. Dependabot #11 is declined: requirements.txt is hash-bound by the archived learning-pilot freeze and reproduction runner. Its historical bytes remain unchanged.

Current follow-up checkpoint: 2026-11-12. Reconcile the exact deployed source for the earlier Well/reader/inbox/receiver candidates; verify live engine manifests; inspect the unresolved historical feedback-note cause; check owner readiness separately from automated delivery. These checks are dated because the older receipts cannot establish current source, a human reply or acceptance. Original publication, failed attempts and raw owner/player records below remain historical evidence. Existing 2026-11-10, 11-17 and 11-24 engineering targets remain unless explicitly replaced in the current roadmap.

# Games monorepo authorization — 2026-11-05

Remaining: integrate and verify the games monorepo and path-scoped releases, then independently verify the route and redirects after deployment. The owner authorized `adam0white/games`, `play.adamwhite.work`, and redirects from old game subdomains, and accepted lost saves and progress. Authorization does not establish that the repository, route or redirects exist or are live. No deployment is recorded by this change.

# HF 4.17 publication and central adoption — 2026-11-04

Remaining: central adoption is unfinished until its required local checks, exact signed-commit review and CI, normal deployment and live release metadata are verified. Whole Watch W1/W2, Child/Valley/Neighbours qualification, other open game work and paused player acceptance remain. This library release does not close them.

[HF 4.17.0](https://github.com/adam0white/human-framework/releases/tag/v4.17.0) is published from [3f75eb58](https://github.com/adam0white/human-framework/commit/3f75eb58e2f5af064775351e595e7bd150ac0a51). [PR #121](https://github.com/adam0white/human-framework/pull/121) merged after independent exact-source CLEAR and [source CI 41804442076](https://github.com/adam0white/human-framework/actions/runs/41804442076) succeeded; the merge tree is identical. [Main CI 41808490504](https://github.com/adam0white/human-framework/actions/runs/41808490504) also succeeded. The two source personas independently reviewed knowledge boundaries and numerical behavior.

The normal release repeated 388 passing files and 1,798 passing tests, with two files and five tests skipped, in 545.909 seconds including packing and publication setup. A prior attempt failed the SSH tag lookup before tests; the successful retry used HTTPS with existing GitHub credentials and unchanged release checks. All 9,059 tracked hashes stayed fixed. The suite lock was gone and all 489 sampled exact process identities were absent; sampling is not a universal descendant inventory. The tag signature verified.

[Publisher 41811804571](https://github.com/adam0white/human-framework/actions/runs/41811804571) succeeded. npm integrity and registry-linked provenance payload/source/publisher consistency passed. All 197 package members match the GitHub artifact in contents, type, mode, link and size. The Sigstore certificate/signature chain was not independently audited. The own release lock and normal temporary release directory were cleaned; source trees remain held. Engine build is `31b2e76cda7c85a9429256be6b75d76bfcb346bf0eb9e3d047884bc0f6755894`; schema is `5ccc2e20c0cb082825cb64fd91c7cff7c57c2907e6c93713780f9d0508d27001`.

This adoption updates the site's exact SDK pin and published-client dependency override to 4.17.0. Published client 0.5.15 and kit 0.5.32 artifacts remain unchanged; the legacy 3.x runtime remains separate. The tagged `bodyForecast` migration and exact-engine old-save refusal remain in force. No new forecast UI or target sleep prediction is added. The private body-ownership prototype and its five pending central callers are separate work.

The isolated-candidate checkpoint below is historical; its pending release statements describe preparation before publication.

# HF 4.17.0 isolated observer candidate — 2026-11-04

Remaining: two new independent final source reviews, root full checks, signed commit and exact green CI, normal publication with provenance verification, then separate game adoption. This is an uncommitted local candidate, not a ready or published release. Previous reviews and prototype checks do not qualify this isolated source.

The public candidate adds generic observer bodily forecasts conditional on held fatigue evidence and explicit loads. Two assumed bodies disclose neutral priors; they do not predict the target, clear departure, predict autonomous sleep onset or establish accuracy. Host/self `bodyForecast` now carries `kind: 'conditional-body'`; other-person results carry `kind: 'observer-conditional'`. Callers must narrow the tag and projection status. Older 4.x saves start fresh under the exact-engine policy.

The hand-maintained `DATA_SHAPES` receives only the 418 generic W1 lines; its source hint records the isolated schema's actual SHA-256. The engine stamp is produced by the normal script with public version 4.17.0. The private body prototype and pending central five-caller integration remain outside this candidate. No app pin or numerical fixture changes. Evidence and focused-check results are recorded in `~/code/.lab-scratch/games-deferred/watch-w1-isolated-writer1104/report.md`. Root owns the release lock; the tree remains under the no-delete hold.

The published 4.16.3 checkpoint below remains historical.

# HF 4.16.3 publication checkpoint — 2026-11-03

Remaining: Child's original 36- and 180-month, 2,000 ms, full host save and whole-game qualification gates; Valley's day 12, 881-day and fingerprint gates; and Neighbours' 206/96-round, 30-day and 50 MiB gates and producer prerequisites. Central and Small Works deployments remain held. Watch W1 needs the owner's choice and W2 needs a physical reply. Player rounds remain paused; Adam’s readiness acceptance remains open. The broader open work across the 15 games is not closed by this library patch.

Child and Valley candidates now pin 4.16.3. Their focused contract cases passed: 16 and two respectively. Neither candidate is a merged or deployed game adoption. Child's required full lane was interrupted after lint and types passed during the broad multi-seed 180-month matrix; there is no full-test pass. The historical 777-transaction native checkpoint below is not a 4.16.3 public host save.

[HF 4.16.3](https://github.com/adam0white/human-framework/releases/tag/v4.16.3) was published from signed [180d58c](https://github.com/adam0white/human-framework/commit/180d58caeb5e2f7b5b764a52c3dd38fdfe2d0561) through [PR #118](https://github.com/adam0white/human-framework/pull/118). Exact Codex source review was CLEAR; [source CI 41732194464](https://github.com/adam0white/human-framework/actions/runs/41732194464), CodeQL and Bench were green. The normal release took 530.830 seconds and repeated 388 passing files and 1,797 passing tests, with two files and five tests skipped. [Publisher 41736771219](https://github.com/adam0white/human-framework/actions/runs/41736771219) succeeded. Initial registry 404 checks are historical; the package subsequently became available.

npm integrity and registry-linked SLSA payload, source and publisher consistency checks passed. All 197 package contents and selected header fields matched the GitHub artifact. The Sigstore certificate and signature chain were not independently audited. The release lock, temporary directory and task refs were cleaned; seven trees remain under the explicit no-tree-operation hold. The new engine build is `11f45a5747eb8c8b6f683fe3018600e7252f624f3a685163c9e27a2f72ab091c`; the schema remains `6b51a28671ab680f170f8320d507c86cd36d71baf7c0e0d957ad8b267990e35d`.

The checkpoints below are historical. Their pending publication and adoption statements describe their time. The finite experiment does not establish general speed, save compatibility or game qualification.

# Pass production proof and performance findings — 2026-11-03

- Remaining: HF 4.16.3 is an UNPUBLISHED empty-phase removal candidate. The required local gated lane passed: 388 files and 1,797 tests, with two files and five tests skipped; candidate files stayed unchanged. Exact-commit review, CI, normal release and game adoption remain pending. The existing tree stays under the explicit resume hold.

Remaining: Child, Valley and Neighbours retain their original unqualified gates. Watch W1/W2, Glance engineering, held central/Small Works deployments and paused player acceptance remain. Child uses published 4.16.2. Its corrected crisis has 16 local contract passes; a current 31-day native checkpoint with six people and live Elif replayed 777 transactions. That captured prefix aborts an ongoing arrange and is not a public host save or full game qualification.

[Pass’s evidence record (archived private source)](https://github.com/adam0white/pass/blob/7b903c9534725361079970ab245919e25fe9e4bf/docs/lab/week-two-control-2026-11-03.md) is integrated after two exact CLEAR reviews and green source CI 41644486858. On unchanged ec912438/pass@20/HF 4.12.0, one ordinary Selim oven ask led to assent, selected work and one real week-two portion. Complete host replay and 7,177-transaction native verification passed. F-2510 now records that bounded proof; its historical cause, whole-week success and player acceptance remain open for a 2026-11-10 recheck. The 61 inputs and bounded receipt are archived. No gameplay edit or deployment follows.

[The second private performance experiment](https://github.com/adam0white/games/tree/main/lab/docs/lab/experiments/calendar-index-2026-11-03.md#reference-iterator-experiment--2026-11-03) halved a large synthetic validation batch but left median public 48-hour step time unchanged: 268.065 versus 268.377 ms. It is rejected for release on this evidence. Both the iterator and earlier queue prototypes remain preserved privately and removed from source. HF 4.16.2 remains the published engine. Older checkpoints below are historical.

# Performance findings — 2026-11-03

Remaining: Child, Valley and Neighbours retain their original failed or unqualified gates. Central and Small Works deployment holds, Watch W1's contract choice, W2's physical reply and paused player acceptance remain unchanged.

[The time/phase queue experiment](https://github.com/adam0white/games/tree/main/lab/docs/lab/experiments/calendar-index-2026-11-03.md) passed seven focused Node 26 tests but showed no consistent material speed gain in three paired measurements. The prototype was preserved privately and removed from source. No engine release follows. Child's original failed qualification already used daily fidelity; the roadmap now records that correction and the missing per-person offscreen contract. HF 4.16.2 publication remains the delivery recorded below.

# HF 4.16.2 publication checkpoint — 2026-11-03

Remaining: Child’s original 36- and 180-month, two-second, restore, replay and milestone gates remain open. Its 36-month run took 1,045,165.849 ms against 2,000 ms, including the prior query, then failed yearly action restore. Child’s candidate still pins 4.16.1; Valley and Neighbours remain unqualified. The corrected yearly producer passed a functional regression, but does not repair old archives or qualify long-life performance or adoption.

Central and Small Works deployments remain held under the no-worktree-operation instruction. All seven owned trees remain held. W1’s owner contract choice is pending; W2 has no physical reply. Player rounds, friends and Show HN remain paused.

[HF 4.16.2](https://github.com/adam0white/human-framework/releases/tag/v4.16.2) was published from signed commit `328a262ebea5261e38ff33edcb270ade6816ee20`. Two exact reviews were CLEAR; source CI 41591156870 and Bench 41591156941 passed. Linux controls passed 15 with one expected non-Linux skip. The serialized release took 536.141 seconds and repeated 388 files and 1,797 passing tests, with two files and five tests skipped. Root checked all 540 recorded process identities, found none still live, and verified 9,052 source hashes.

[Publisher run 41594948298](https://github.com/adam0white/human-framework/actions/runs/41594948298) passed. npm integrity and registry-linked SLSA payload, source and publisher binding checks passed; all 197 package file contents and selected headers matched the GitHub artifact. The Sigstore certificate and signature chain were not independently audited. The temporary release directory was removed and the games-deferred release lock was released. Merged task refs were deleted. The worktree was retained.

The earlier checkpoints below are historical context; their pending checks describe their time.

# Yearly chronicle correction — current checkpoint, 2026-11-03

Remaining: two independent reviews and green CI on the final signed head, then the normal serialized 4.16.2 release, publisher and npm/provenance verification. Games-deferred holds its own release lock. The candidate engine build is `3e09080cb2721c73ee5989dd119c2908cee0d63412e5171cb09228527d4466dc`; the schema is unchanged. No publication, game adoption or latency improvement is claimed.

The first candidate, eb60841, passed the local full check and two exact reviews. Source CI then timed out the new yearly replay regression at its custom 15-second limit. That failure is preserved. The test now inherits the human project's existing 120-second functional setting. No global setting, existing test, assertion, fixture, product code or original game performance requirement changed. The focused control passed, then the normal full lane passed 388 files and 1,797 tests, with two files and five tests skipped. Root verified all 535 observed process identities exited, 9,052 source hashes stayed fixed and the normal suite lock was released. Test-only signed commit 6385915 records that correction; the final combined head still needs fresh reviews and CI.

Child's measured 36-month failure and its original two-second, 36/180-month, restore/replay and milestone requirements remain open. Actual Linux supervisor controls passed on the first candidate; that evidence does not qualify a later commit. Central and Small Works deployments remain held under the no-worktree-operation rule. Watch W1's contract choice remains pending; W2 has no qualified physical reply. Player rounds, friends and Show HN remain paused.

Everything below records earlier checkpoints. Their pending checks and the original 15-second regression limit describe the versions when those notes were written.

# Yearly chronicle corrective candidate — 2026-11-03

Remaining: full normal gate, two exact independent Codex reviews, signed/rebased source with green CI, normal serialized4.16.2 release and npm/provenance verification. Games-deferred owns the release lock. No candidate publication, game adoption or speed pass is claimed.

The actual public daily→yearly regression first reached the yearly producer and failed restore on its leaked action field. Three earlier fixture failures are preserved separately: illegal retention, undeclared action and an inclusive-window boundary. The legal control now uses31-day retention and33 real closures. Its new15-second bound covers functional cold replay; existing tests and Child's original2-second criteria are unchanged. After explicit five-field yearly projection, the public JSON restore/full export/same-next control and27 existing tests passed across5 files. Root verified9052 source hashes and all22 observed identities gone. Schema and retention are unchanged; daily action/target and yearly action tallies remain.

The original Child seed21/six-person36-month run reached day1096 in1,045,165.849ms including the entire prior query, then milestone native restore failed on yearly episode.action. Complete native/host archives and all seven artifacts are retained.4.16.1 publication and provenance are verified, but its release notes now disclose this long-life failure. A standalone public restore reproduced it without mutating the caller archive. The36/180-month, restore/replay/milestone and performance gates remain open.

This branch also integrates the private same-directory atomic parent-PID marker publication in the Linux Bench fixture. No production supervisor, assertion, scheduling or timeout changes. Mac controls and exact Linux CI remain to be checked. The Pass ledger adds only the already-delivered ec912438 bathroom drawing route, preserving the original words and caption route; generation and strict1751-row checks remain.

Well source PR112 f05b60a is merged after exact CLEAR and CI41579468023 SUCCESS, with53 existing tests. Its normal central deployment is held by the explicit no-worktree-operation rule. Wider cause and player acceptance remain open. W1's conditional-scenario versus actual-departure contract choice remains pending; W2 has no qualified physical reply. Players/friends/ShowHN remain paused. Older headings below are historical checkpoints.

# Well construction explanation candidate — 2026-11-03

Remaining: exact independent game-design review and CI for the qualitative roof-work explanation. The normal selected fast lane passed lint, typecheck and53 existing tests across8 files in5.244s; no new tests or timeout changes. Normal central deployment remains held because it creates/removes temporary worktrees; no bypass. The candidate changes rendering only and leaves the historical cause, wider causal ask and player acceptance open.

HF4.16.1 is published from signed9b06ddd with two exact CLEAR reviews, source CI41574464886 SUCCESS, full normal release387files/1796tests PASS, publisher41577520481 SUCCESS, npm integrity and registry-linked provenance source/publisher consistency checked. All197 published package files match the GitHub tarball. Main CI41576630668 remains pending. The own release lock is released; no game speedup follows. The earlier headings below are historical checkpoints.

# Voice Skip synchronization checkpoint — 2026-11-03

Remaining: run the normal selected lane for this test-only correction, sign/review its exact commit, verify CI, then run the full normal serialized release again. No package/tag/publication completed. Core4.16.1 source1f2068c is merged with two exact CLEAR reviews, green source CI and an earlier complete full lane. Its repeated release check then failed the Voice initial-disabled assertion. The diagnostic observed retained words before Skip became disabled; historical failed timeout order and real worker click acceptance remain unproven. This patch waits for the actual disabled state and preserves all subsequent assertions and time limits. Product source, version and engine identity are unchanged.

Pass PR24 ec912438 is merged with exact CLEAR and source/main CI green. Normal deployment version4dd7dbc8-190b-405e-a2c2-6e430aa7ea83 and public release.json match ec912438 with dirty:false. Two-size live public import at360×690/1280×800 preserves the complete game/native state and replay, and places the bathroom figure/label at250 versus back-door318, without errors or overflow. Bubble placement is source-verified only; general readability, historical phone-label cause and player acceptance remain open. The earlier paragraph below is a historical checkpoint.

# Previous candidate checkpoint — 2026-11-03

HF4.16.1 is a source candidate, not a published release. Two independent Codex source reviews qualified removal of only the first private transaction clone/freeze. Commit still detaches and freezes retained history, and the public result keeps its own copy. Normal frozen installation, generated stamp/API metadata, the complete normal gated lane, two exact signed-SHA reviews, exact green CI and the serialized normal release remain. No game speedup or original workload gate is proved. Games-deferred owns the release lock and this candidate.

Pass PR23 delivered signed096ede55ffc3365c544b7245551ce63556a40860 after exact Codex CLEAR and source CI41565358312 attempt2 SUCCESS. The first attempt timed out in the existing five-second running-offer-review test; its log is retained and no timeout changed. Main CI41567315713 is green. Normal deployment version3b2a961a-d083-44a1-a67f-5609eff0625d and live release.json match that commit with dirty:false. Public file import at360×690 and1280×800 preserves the complete game/native state and passes native replay; both show “Said at18:24” at current18:34, with zero page errors. The last mobile line is reachable by scrolling its caption pane. Only past-speech wording is fixed. The historical phone-label cause, shared bathroom/back-door drawing and player acceptance remain open; the separate drawing correction is in progress.

A second private Watch W2 proposal added an explicit ordinary answer request. Its unchanged seed2026/eight-tick case passed offer/advice/serialization/resolution/choice prerequisites, then failed because no reply activity started. The actual trace shows reply choice, interruption of watch, then a fresh receipt-caused choice of east-post work and an accepted post start. The consumed request is absent from that fresh choice. This establishes no HF contract violation and no heard reply. The final source has no suspected review-flag start guard; that concern was checked and dismissed. Candidate files and the apply-checked complete patch are preserved at ~/code/.lab-scratch/games-deferred/watch-reply-request-parked1103. Product code/tests returned to the clean f111 scenario26 baseline. No seed, strength, incentive, cap or repeated pressure was added. W2 remains engineering-open, games-deferred checkpoint2026-11-03.

Valley, Child and Neighbours retain their original unqualified migration/performance gates. Valley removed two temporary trace helpers, preserved a separate proof export and passed original lint/typecheck after restoring its needed import; this is not its17-file lane or whole-term proof. Neighbours’ one-URGE case interrupted old work, then started different work. Its separate two-URGE positive is not the original one-input premise. Child’s local-read prefix equivalence stops before arrange. None replaces their full original workloads. Adam accepts game readiness separately. Player rounds, friends and Show HN remain paused.

Central and Small Works normal deployments remain held by the unanswered temporary-worktree clarification. No worktree was created or removed. Earlier entries below are dated history.

# Delivery checkpoint — 2026-11-02

Remaining: normal central deployment and live verification remain held by the unanswered temporary-worktree clarification. Well's source fix is merged; live delivery is unverified. Watch's whole-watch forecast and substantive reply remain open. Valley, Child and Neighbours retain their original unfinished qualification gates. Player rounds, friends and Show HN remain paused; Adam accepts readiness.

Watch's targeted natural relief regression merged in PR108 at signed `55a9da78f312f10668b8f620be63b155b3f6f5d2` after two exact Codex CLEAR reviews and green source CI41540122907. This test/docs change records actual accepted Kian relief and interruption with complete replay, cold restore and same-next continuation. It does not establish a whole-watch forecast, reply, guaranteed sleep or human acceptance. No app redeploy is required for that test/docs change.

Pass's selected meal interval and rush/cover wording merged in PR20 at signed `a201f421a1a23495b54906a84af053d1bb202ad9` after exact Codex CLEAR and green source CI41543412050. Normal deployment reports that commit and dirty:false. Public controls at 360×690 and 1280×800 passed both cooks' interval/rush checks, save/reload, full native replay and export/import replay, with zero page errors. F-2507's wording subpart is technically delivered; its early-meal observation, real accepted-relief witness and player acceptance stay open. The literal tester words and broader return conditions remain unchanged.

Pass PR21 merged signed `ff82356ffca5b7befb366e9b4c72de4c239b0c78` after exact independent CLEAR and source CI41550119414; main CI41551178932 is green. Normal deployment version e53eaa53-bee9-4de0-8d74-fb600df213dc serves that commit with dirty:false. Both live sizes passed early current-crew bill/gap, local Possible reply label, prior interval/rush checks, save/reload, export/import and native replay. Nonzero wages and recorded creditor surcharges have host-only arithmetic controls; no played week-two claim. F-2506 clarity, F-2508 prediction-label and F-2510 money subparts are technically delivered. Historical meal/status causes and player acceptance remain open.

Pass PR22 merged signed32c8f79c8ba307550d01c29d30dadc199f1a5573 after exact independent CLEAR and source CI41554458312. Unchanged normal deployment version `3eef43dd-e4c8-447b-87ec-3b9d997615af` serves32c8f79/dirty:false. Public live controls at360x690 and1280x800 passed the flatbread definition and portions-left-to-prepare label, earlier bill/gap and Possible reply labels, interval/rush checks, save/reload, export/import and native replay with zero page errors. This labels oven ingredient stock, not ready food. No played week-two oven production or player acceptance is claimed.

Watch W2's unqualified scenario27 source candidate is parked at ~/code/.lab-scratch/games-deferred/watch-reply-parked1103/candidate.patch. Types passed. The original fixed2026/eight-tick control reached caution attention and a reply opportunity but no fresh decision. A separately declared observation at the existing native task end considered reply-to-caution and chose hold-post: no speech start, no Keeper reply. The old failure and both traces remain preserved. No incentive, force, seed or cap was changed. Only candidate code/test paths were restored to55a9 for the verified record batch; no worktree was removed. W2 remains engineering-open for2026-11-03; genuine positive speech, physical hearing, negative and replay proof remain required.

The older handoff sections below are historical source checkpoints; they do not supersede this delivery record. Publication, source qualification and player acceptance remain separate.

# Well dismiss and Pass source records — 2026-11-02

Remaining: exact signed-head review and CI for this documentation follow-up, integration, and normal central deployment/live verification. The normal central deployment remains held because its archive step creates/removes temporary worktrees and RESUME forbids that until clarified. Adam accepts readiness. Player rounds, friends and Show HN remain paused.

Well source5ad017c03272dcea8adc77a183cbb88cd5cab9d8 fixes the reported dismiss obstruction without changing its text, utterance identity or handler. Actual native-touch UI controls first reproduced the canvas covering the target after panel closure at360x690 and1280x800. The two-file fix gives the existing control a named paint order and fixed flex size. Both sizes then dismiss with native touch, without keyboard fallback or page errors. The normal lane passes lint, types and53 related Pane controls. The fixture authors one speech line and an already-dismissed notice state. It does not reconstruct the historical native run or qualify every phone control.

Pass sourceb61b555737f71f40acee43d6e55f564c20a17427 is merged at the exact signed commit after two independent Codex CLEAR reviews and green sourceCI41524577038. Its five storage controls cover failed-read/invalid/aborted replacement, failed Resume followed by reload, and actual valid native-prefix replacement with authored notebook routing. Earlier guest/wording and full-night recovery controls retain their stated scope. The learner panel describes a firm request without inventing compliance. MainCI, deployment/live verification and player readiness remain distinct. F-2500, F-2502 and F-2505 record these source fixes. F-2500/F-2502 retain the coordinator's2026-11-03 target correction documented in Pass, rather than the older2026-11-10 ledger targets.

HF4.16.0 is published. The npm registry was checked on2026-11-02. Earlier unpublished publisher checkpoints below are historical. This change adds no framework behavior or package release. The complete Child, Valley and Neighbours original workloads remain unqualified and are not replaced by UI or narrow producer controls.

# Publisher validation — 2026-11-02T08:47:19.671528+00:00

Remaining: exact signed-commit review, green source/target CI and integration, then serialized normal publication/provenance and central adoption/deployment. HF4.16 remains unpublished.

The focused control fails against the old publisher because the source-drift promise resolves; after atomic restoration of the formatted candidate, both focused cases pass. Normal frozen install, ledger generation and required full check:lane passed:1795 tests,5 existing skips,387 passing files and2 skipped files. The bounded controller returned0 in540.412seconds; root freshly verified all478sampled children and its controller absent. Source stayed unchanged after normal generation. The initial ledger run failed because a root-authored semicolon was parsed as another route; punctuation was corrected and the original failed receipt is retained. No check, suite lock or test cap was bypassed.

Canonical F2648/F2657 markers and generated served data record Hearsay’s delivered6d09154 presentation fixes. Original tester words and other asks remain. The normal package release has not run; its reviewed helper still needs a fresh finite publication admission. This validation receipt is a document-only addition after the completed check, with publisher/test/ledger/generated bytes unchanged. Earlier entries below preserve preparation state.

# Publisher integrity prerequisite — 2026-11-02

Remaining: root must establish focused RED/green, the required gated lane, signing, exact independent review/CI/integration, a renewed release reservation, provenance and cleanup. Source-only candidate adds a final clean-source and admitted HEAD/ref gate after check/pack, before tag/push/GitHub release. The discovered prerequisite is that check/prepack may change source after initial admission. The focused publisher control and unchanged path are UNRUN. Private successor `~/code/.lab-scratch/games-deferred/hf416-normal-release1102b/run.py` requires a fresh root admission; its initial admission is false and expired. No helper or publication ran. Earlier source/API review, target attempt1 failure and attempt2 success remain historical evidence, unchanged. See `~/code/.lab-scratch/games-deferred/hf-release-integrity1102.md` for hashes and pending gates.

# HF4.16 control and final Small Works records — 2026-11-01 21:12 UTC

Remaining: signed source, exact-commit Codex CLEAR, green source and target CI, serialized package release and clean normal site delivery. The required full lane passed:1793 tests,5 existing skips,386 passing files and2 skipped files. The guarded run exited0 in594.690seconds;471 observed identities were absent and source was unchanged after allowed formatting. The earlier lane stopped at five formatting errors before tests. Text fences preserve all four original diary prefixes and verbatim continuations; all17 inert snapshots remain exact. No formatter suppression or test-cap change was used. This is a candidate, not a published release. The private branch is based on signed WAI commitf8b2bf57; The coordinator has merged PR103 after exact Codex CLEAR and green CI; final rebase preserves this tested source tree. Its six paths do not overlap this change.

Host inspection's control projection returns existing offers/activity and current world revision without actor or RNG changes. The actual baseline failed at the absent selector after public start requests. Normal build/stamps, API docs and the existing control file then passed under Node26.12.0:3 cases, including independent full-current versus projected receipt construction through partial settlement, stale-revision refusal, cold restore/replay, finish, complete archives/history and the next batch. The differential case took200ms; this is correctness evidence, not game performance. Communication-only consumer adoption and the original Child/Neighbours/Valley port budgets remain unproved. Buildc5b7fca1/schema6b51a286 identify the candidate, not a published artifact.

The same change adopts the independently reviewed, disjoint25-file final Small Works canonical overlay. All17 inert snapshots and historical diary prefixes remain byte-exact; fictional-agent and all14/inherited method limits remain explicit. Normal lab:ledger generation produced1709 rows, preserving the twelve literal F3101–F3112 requests and five conditional returns without bulk prior closure. Generated bytes still require review. The separate game record is signedb2d7b50 and has its own review/CI gates. Two ordinary fixed iterations do not freeze engineering or imply player/owner acceptance.

# Handoff — HF (Human Framework)

Updated 2026-10-30. Read [AGENTS.md](AGENTS.md) for owner directions and done criteria, [architecture](docs/framework.md) for the host contract and [roadmap](docs/roadmap.md) for the work queue. Historical delivery and stopped-worker records are preserved in [history](docs/history.md#handoff-snapshot-before-docs-reconciliation-2026-10-25); publication receipts are in [releases](docs/releases.md).

## What remains

- Well retest 1 combined source candidate (2026-10-31, [adopted scope and remaining gates](https://github.com/adam0white/games/tree/main/lab/docs/lab/central-well-retest1-source-plan-2026-10-31.md)): root adopted A/B/C/E/G/H/I/J and display-only matched context for D in this sole retained host writer. The prior 22-body candidate and its bounded independent CLEAR are preserved externally; the combined body still needs future exact Opus CLEAR. All twenty exact quotes/routes, whole returns and unranked save OBS are recorded as open candidates in [Well Deferred](https://github.com/adam0white/games/tree/main/lab/docs/games/colony.md#well-retest-1--bounded-source-candidates-2026-10-31). F-2739 and story follow-up stay investigative/held. Focused source RED and current archive/same-next-input controls are distinct from actual player/browser proof. Root's actual normal lane completed FAIL (numeric 1; 3 failed / 270 passed / 51 files; no interruption). Correction1 restores source-proven Classic completion and replaces stale separate-food-store assertions with rendered single-store/timing/disclosure controls. Full focused layout file: 6 passed; status/clarity controls: 12 passed. These do not substitute for the normal lane. Old 37-body evidence and independent review stay frozen. New exact bodies require SAME independent Code review, then a new whole normal-lane capacity plan/grant; none was launched during the active parent Word slot. No partial-lane stop, queue or group signal is authorized. Exact correction scope, raw results and complete manifest: `~/code/.lab-scratch/games-deferred/restart-central-combined-lane-correction1.md` and `.json`. Inspection target 2026-11-03; no fixed/finished/acceptance claim, commit or deployment. C2 0/10/4 and offline UNRUN remain.

- Central reader host-app candidate (2026-10-31, [exact plan/deferred scope](https://github.com/adam0white/games/tree/main/lab/docs/lab/central-reader-app-fixes-2026-10-31.md)): uncommitted on clean base fee70f1. Well canonicalizes the five current file-export cast fields after provenance; historical premises and native guards stay. Host notice/cast prose inherit fonts; authored mixed-run decorations use SVG or readable labels. Generated worker and DOM controls are separate from actual qualification. Raw commands, old failures, final lane result and body hashes: `~/code/.lab-scratch/games-deferred/restart-central-reader-app-fixes.md` and `.json`. Reader proof stays FAIL; Q=c4a and strict060x stay immutable. Voice observation gap, actual painting/journeys and future exact Opus CLEAR remain with root (coordination target 2026-11-03). Root retains this dirty tree; no commit, push, deploy or cleanup.

- Inbox lock and Voice fresh-start fixes (2026-10-31, [plan](https://github.com/adam0white/games/tree/main/lab/docs/lab/inbox-lock-voice-fresh-start-plan-2026-10-31.md)): `lab:inbox` now fails closed on any existing `.download-lock` and removes only its own on exit (a failed lock-body write leaves any lock for manual recovery); after a killed writer, delete the file by hand once the owner has stopped. Voice's refused-Continue fresh start no longer reruns a stale ordinary init. Source and focused controls only: uncommitted, full lane, reviews and publication remain with root.

- KIAN-ADA travel candidate (2026-10-30): Watch captures the actual quiet dawn portable-v2/calendar checkpoint and Ada care after ordinary preparation. Central adopts published client 0.5.15 / kit 0.5.32, qualifying Watch through the unchanged peer gate. Candidate browser Watch → shelf → Warren admission preserves Ada's care and Kian's return duty; both downloaded chapters replay. The host source journal admits up to 2 MiB; the export end summary carries the departure archive hash instead of a duplicate archive. The measured native save still holds the departure archive (3.69 MB total), preserving exact restoration. Scenario 26 requires fresh chapters. Finish exact-head re-check, green CI, deployment and un-routed live journey verification. Publication, candidate proof and live delivery are separate. Measure a later-dawn receipt against the storage bounds by 2026-11-03; oversized chapters still refuse before a shelf write.

- The live version audit is current through 2026-10-30. HF 4.11–4.15 are released; their exact source, green CI and successful npm publish workflows are recorded in [release receipts](docs/releases.md). All five GitHub release bodies exactly match their CHANGELOG sections. This audit did not repeat package integrity or provenance verification.
- Seventeen of twenty games report HF 4.x. Watch, Voice and Well report HF 4.15.0, with central library 4.15.0. Every checked live manifest reports `dirty:false`. The [per-game table](docs/hf4-game-needs.md#current-upkeep--2026-11-05) records each live version and commit. The next status audit is due 2026-11-03. Deployment does not establish player acceptance or cross-game carryover.
- Valley remains live on HF 3.0.0 because HF 4 exceeds its simulation and saved-history budgets. Child remains on HF 3.2.0 because HF 4 exceeds its daily simulation and reload budgets. Their workload recheck is scheduled for 2026-11-24; it has not happened. See the [recorded measurements](docs/findings.md#hf-49-g7-perf-exact-simulation-lossless-history-encoding-2026-10-29).
- Neighbours remains live on HF 3.0.0. Its HF 4 port has failing browser checks and a stress-test timeout. Fix and verify the port before deployment; checkpoint 2026-11-03. This is unfinished port work, not owner acceptance of a permanent stay on 3.x.

The following dated entries preserve earlier evidence and work queues. Their version and deployment claims describe their recorded dates, not current status.

- Complete the widened v3 increment: every open horizon, roadmap and game Deferred item must ship, or retain a reason and dated target only when it needs owner/player input or a guardrail excludes it. Roadmap rows belong to the roadmap director. Owner review is 2026-11-03.
- Keep HF releases serialized. HF 4.2.0 is published with provenance ([receipt](docs/releases.md#hf-420--2026-10-27)): reviewed per-person voices extend the single renderer, with unknown voice IDs rejected. Opus findings are fixed and the new-head GitHub Codex review is clear. Exact main CI passed; central deployment is verified at `115abf0`, `dirty:false`, library 4.2.0, games 3.2.0. Game adoption and wording taste review remain separate. HF 4.0.2 was published (2026-10-27, [receipt](docs/releases.md#hf-402--2026-10-27)): crisis refractory expiry is fixed after the 4.0.1 step-cost cuts; current exports restore and replay. Its earlier central deployment was verified at `42b5379`, `dirty:false`, with game framework 3.2.0 and framework library 4.0.2. HF 3.2.0 / engine 3.2.0 stays published for games on 3.x. His Word and Three Days are live on 4.0.0; Smoke and Child were then on 3.2.0 with HF needs in the 4.0.1 receipt; game-specific 4.x HF needs and dated targets remain in the [roadmap](docs/roadmap.md), alongside the 4.1 rows. Later core work belongs to the framework director; candidates and first probes are not releases.
- Preserve the fifteen-game HF 3.0 technical delivery receipts separately from receiver proofs and game readiness. Pass migration is delivered at `453be903`; its later SDK follow-up `6fe7908` has exact CI 40260671307 and a clean live manifest. Current native daytime Pass return remains unproved/refused; same-tester retests and owner readiness remain separate. Central Voice, Well and Watch were verified live on 2026-10-26 at signed `00dcdad`, HF 3.2.0 / engine 3.2.0, library 3.2.0 and `dirty:false`. External games then retained their HF 3.0 / engine 2.23 pins until separately upgraded. Later receiver fixes and game feel are separate work.
- Keep later site delivery separate from package publication and player acceptance. The [3.2 site receipt](docs/releases.md#central-site-32-delivery-2026-10-26) records exact green CI and clean deployment `00dcdad`; consult live [release.json](https://human.adamwhite.work/release.json) for later deployments. Preserve both Sun fdlibm notices. The earlier 3.1 receipt remains dated history.
- Preserve F-491 automatic recording linkage, current-version deterministic replay and exact HF legacy continuation. Keep raw owner records, ledgers and research decisions untouched.
- The playtest director runs the authorized HF 3 lab panel: twelve standing testers and two cold slots. Each game gets a round, fixes and the same testers' retest. A retest with no new blocking ask, or two iterations, ends the cycle; remaining asks keep dated Deferred entries. Claim completion only from actual receipts. Friends' playtests and Show HN stay paused. Owner game readiness remains separate.
- Follow up the unresolved historical feedback-note cause and owner retest on 2026-11-03. Production transport acknowledgments do not identify the cause of the owner's missing note. Reports remain in `~/code/.lab-scratch/notelost/` and `~/code/.lab-scratch/hfroad/`.
- Keep the lab client and kit as immutable GitHub release artifacts. The owner chose no npm migration. Client 0.4.11 / kit 0.5.12 are historical published artifacts, adopted centrally at `00dcdad`. Current source pins the later published kit 0.5.13; its publication and the held central deployment are separate. External host adoption needs separate receipts. New Feedback choices require host opt-in and adoption; artifact publication alone does not deliver them to games.
- Recheck the lane trial on 2026-10-27, Watch's deferred list by 2026-11-05 and the Cloudflare CLI on 2026-11-02. Read the current reports before resuming a worker; historical disk-stop instructions are not current ownership instructions.

## SDK scorer artifact delivered

Lab kit 0.5.13 is [published](https://github.com/adam0white/human-framework/releases/tag/lab-kit-v0.5.13) from signed [cfd4a524](https://github.com/adam0white/human-framework/commit/cfd4a524a542a623c53620bbd587d47ed209e66e), with [exact CI 40303167929](https://github.com/adam0white/human-framework/actions/runs/40303167929). The 33,467-byte tar and manifest downloaded exactly; SHA256 is `9e29dd81e413ca9f38c6e3fa11c3f94b6481f41e66d227dea15dc76ef69fe5ed`. Fresh downloaded-root JavaScript and strict TypeScript 7.0.2 consumers passed without the optional client peer or DOM. Normal gated checks passed 2,547 tests with seven existing skips; independent integration review was clear. HF/engine 3.2.0 and client 0.4.11 remain unchanged. No npm SDK publication or central deployment follows from this artifact release.

The optional frozen-forecast scorer is an instrument. Every report retains `humanEvidenceVerified:false`; public study fixtures and synthetic controls do not establish human predictive validity. Real evidence stays PENDING through the registered 2026-11-03 review. See [release receipts](docs/releases.md).

## Central public gameplay delivered 2026-10-27

Central is live at `cb748f2babffddd5a48db7986830789aa003afb5`, `dirty:false`, after exact green CI [40539919744](https://github.com/adam0white/human-framework/actions/runs/40539919744). PRs #17, #19, #20 and #21 deliver public gameplay controls, automatic carryover, the public people shelf, inline i explanations and collapsed Debug beside Lab privacy. A live headless control confirmed public Voice controls, same-line privacy/Debug, closed Debug on reopening and zero page errors; no playtest or panel was run. The [end-screen offer](https://github.com/adam0white/games/tree/main/lab/docs/lab/experiments/cast-end-offer-2026-10-27.md) is an experiment with no player outcome yet.

[Lab kit 0.5.18](https://github.com/adam0white/human-framework/releases/tag/lab-kit-v0.5.18) is published from merge `11d7928`, exact green CI 40536496775, with four release assets. Tar SHA256: `4697fa83bac310ee4cfb1ac92a3415a9bb8c3429cc92dff983021cfdf71f7d10` (34,575 bytes). External game adoption and owner acceptance remain separate.

## Confirmed checkpoint and evidence limits

HF 3.2.0 / engine 3.2.0 is published from signed `a92081e7f3ba349ba4b9ded12339506145b0fea7`, tag `v3.2.0`, exact CI 40256292123 and trusted publish 40256641024. Registry integrity, signature and exact SLSA source/tag/workflow/run/subject were verified; all 201 package files match the GitHub artifact. Nine downloaded-package controls pass, and raw valid loaded 3.1 continuation matches without normalization when optional selectors are omitted. [Release receipts](docs/releases.md) retain publication proof and the separate historical 3.1 receipt. Site source `00dcdad` includes Voice successor `67ab71d`, with exact site CI 40269580618 and CodeQL 40269580572. The Voice R1 closure sidecar (moved to the private lab archive) closes collection/canonical metadata only. Its `fix_deployed:false` records the earlier closure time, before site delivery. Compound asks, same-tester retests and owner acceptance remain separate.

Client 0.4.11 / kit 0.5.12 artifacts come from signed `569bfeed8042607e3b0357277e280e8bc1af01f5`, exact CI 40241110596. They were released from the separate `all-feedback` branch; their exact source is now integrated into current source. Their immutable manifests, including the client’s nested HF 3.0 declaration, are not republished or rewritten. Their Feedback labels are ordinary note text; selecting one sends nothing. Submit retains the stored-note receipt contract. Linked agent attribution is unsupported; no synthetic production receipt is claimed. [SDK adoption](https://github.com/adam0white/games/tree/main/lab/docs/lab/navigation-journal-adoption-2026-10-25.md) separates artifact availability, workspace installation and host delivery.

Publication, deployment, receiving-stage checks, player lab cycles and owner acceptance are separate outcomes. [The cast registry](https://github.com/adam0white/games/tree/main/lab/docs/lab/cast-registry.md) retains each receiving stage and its limits. Owner readiness review is 2026-11-03.

## Unverified

A real Galaxy S26 (wake lock, fullscreen, safe areas) and iOS; the playtest file download on a device; bench timings on a quiet machine; 50-year save sizes on seeds other than 1. The package requires TypeScript 7 or later; TS 5 consumer support is not planned. The roadmap owns remaining targets.

## Public repository

Public since 2026-10-06: MIT for code, CC BY 4.0 for `docs/`, `research/`, `archive/research/` and `archive/v0/docs/`. `bash scripts/after-public.sh` (safe to re-run) set secret scanning with push protection, private vulnerability reporting, ruleset `main` (id 24627807, [.github/rulesets/main.json](.github/rulesets/main.json): no deletion, no force-push, required check `ci`, admins bypass), SHA-pinned actions, approval for outside fork PRs, and weekly CodeQL (variable `CODEQL_SCHEDULE=true`; clear it if the repository goes private). Do not enable CodeQL default setup.

Dependabot alerts are on; `.github/dependabot.yml` excludes `archive/**` (owner, 2026-10-20). `allowBuilds` permits the installed esbuild and workerd install scripts; fsevents stays denied. Wrangler's miniflare pins a patched sharp, so no override is needed.

## npm

`@adam0white/human-framework` publishes from `packages/human`. After stamping a package version, run `pnpm install --lockfile-only` and stage `pnpm-lock.yaml` with the changed `package.json` before committing. Release with `npm run release` (tag, GitHub release, tarball); the GitHub release starts [.github/workflows/publish.yml](.github/workflows/publish.yml), which checks the tag against the version, runs typecheck and framework tests, and publishes with trusted publishing (OIDC, provenance, no token). A version npm already has is skipped. Rehearse with Actions, "Publish to npm", dry run on. An npm token, if the owner provides one, lives only in `~/.npmrc` or an Actions secret. Setup history: [releases.md](docs/releases.md#npm-setup-2026-10-07).

## Cloudflare

- Zone `adamwhite.work` (2026-10-04): HSTS max-age 6 months (no subdomains, no preload) with nosniff; minimum TLS 1.2.
- WAF (2026-11-25): custom rule `lab_scanner_probe_paths` on zone `adamwhite.work` blocks scanner probe paths (dotfiles except `/.well-known/`, `.php`, `.sql` and similar) on `play.adamwhite.work` and `human.adamwhite.work`. Body and evidence: games `workers/observability/scanner-probe-rule.json` and `workers/OBSERVABILITY.md`. A new site file must not match it. The zone's other two custom rules belong to other services.
- Repair host (2026-10-10): Configuration Rule disables injected Web Analytics only for `repair.adamwhite.work` (ruleset `c719d70599d249c789cef3d7155553ab`, rule `7cc299cfa7bf41bd9e4d0a86746015a3`, phase `http_config_settings`, ref `repair_game_disable_rum`).
- Web Analytics (2026-10-27, owner: "Allow cloudflare analytics everywhere, whitelist or whatever"): RUM site `9b253d93ced243a49210e3c944e67c25` auto-installs the beacon on every `adamwhite.work` host (no host rules); its POST goes to same-origin `/cdn-cgi/rum`. Each site's CSP allows `https://static.cloudflareinsights.com` in `script-src` and keeps `'self'` (plus `https://cloudflareinsights.com`) in `connect-src`. The repair rule above stays enabled until the Small Works CSP fix (757bf47) is live; then set it `enabled:false` (keep it for rollback).
- Lab (2026-10-19; moved to adam0white/games with the lab Worker on 2026-12-15, kept here as history): private R2 bucket `hf-lab`, request logs off. Worker `human-framework` with lab-only routes and ASSETS. Rate-limit namespaces 4101 to 4104 (`RUNS_ALL` 12/minute per location). Cron `*/10 * * * *` advances at most 24 raw batches and one run-index page. Each UTC day is bounded to 1,000 event batches and 200 run reservations; checkpoint tombstones stop cleaned session IDs returning. Workers AI budget: $5 (2026-10-18) plus $5 (2026-10-20), hard caps per experiment.
- Web Analytics (2026-10-27): zone config rule `7cc299cf` (disable RUM on repair.adamwhite.work) disabled, not deleted, after Small Works 5896db8 shipped a CSP allowing `static.cloudflareinsights.com` and `cloudflareinsights.com`. Verified live: RUM beacons post, no CSP violations on repair and warren.
- Cache: Cloudflare Standard caching (`aggressive`) retains distinct cache keys for URL parameters. Static HTML, `release.json` and `sw.js` use `no-cache`; hashed bundles use `immutable`. Rocket Loader and Cloudflare Fonts remain on. The unused `zero.adamwhite.work` rules remain unchanged.

## Workers AI lab and optional free-text prototype (2026-10-23)

Moved with the game lab to adam0white/games on 2026-12-15; kept here as history.

Protocol and budget reference: the playtest director owns authorized HF 3 lab rounds; friends and Show HN stay paused. The existing work describes daily source-unread Workers AI testers and a default-off Voice request translator. No HF package or engine version changes. See [daily testers](https://github.com/adam0white/games/tree/main/lab/docs/lab/wai-playtesters.md) and [40-input experiment](https://github.com/adam0white/games/tree/main/lab/docs/lab/experiments/free-text-2026-10-23.md). Workers AI has 10,000 free neurons/day, reset at 00:00 UTC; Paid overage is $0.011/1,000 neurons. The usage script queries `aiInferenceAdaptiveGroups.sum.totalNeurons`. The combined runner/inbox/translator hard ceiling is 12,000 neurons per UTC day (10,000 free plus 2,000 overage margin), with the 9,500 account and 8,000 unavailable-analytics local stops retained. Shared R2 CAS admission and the private `WAI_BUDGET_KEY` credential protect the combined ceiling; see the daily testers doc. Coverage and timing gaps remain explicit.

The existing $5 experiment envelope is split: $4 local scripts, including $0.207 debited for documented historical experiments, and $1 for the translator. Local durable reservations live outside git; the translator reserves $0.04/pair in one conditional R2 counter, at most 25 pairs ever and ten/day. Never delete either budget to recover capacity. The new AI binding is used only by fixed-model translation. Worker errors circuit-break future admissions; player confirmation supplies only a currently listed canonical mention to Halil now. Normal menu input remains available, and replay does not call a model. Public request logging remains off.

Clef labels on reports and new inbox notes are opt-in suggestions for a person, never automatic routes or ledger writes. Daily run receipts and remaining work: `~/code/.lab-scratch/wai-daily/report.md`; coordinator ledger lines: `~/code/.lab-scratch/sweep/wai-ledger.md`. The owner reviews the experiment afterwards. Synthetic Workers AI players are weaker evidence than Codex, owner and friend play.

## Frictionless recording and feedback — owner, 2026-10-23

The recording rules now apply in the game lab, adam0white/games; kept here as history.

The [new owner direction](docs/owner-directions-2026-10-18.md#2026-10-23-frictionless-recording-and-feedback-adam-verbatim) supersedes earlier separate recording-linkage consent rules. Recording on automatically links continuing play across games on this device, including after identity changes and imports. The first-visit notice covers recording and linkage. DNT/GPC sets the default off only. Turning the single menu recording switch on explicitly opts in. One-page Feedback offers an unticked “Share this run and my play with the lab” checkbox only while recording is off. Submit with it ticked enables recording and linking and sends the run. Unticked sends the note alone, unlinked. Earlier consent state migrates silently. Separate character-analysis opt-in remains.

## Package manager — 2026-10-26

HF development uses pnpm 12.14.0 with the shared Node 26.12.0 runtime pinned in `.node-version`, `.nvmrc` and root `engines`. Published packages keep their Node ≥24 consumer contract. Install with `pnpm install --frozen-lockfile`; `npm ci` no longer applies. The shared store is on the internal drive at `~/Library/pnpm/store` (versioned by pnpm). Worktrees link dependencies from that store. Keep using `npm run` for scripts if preferred. Hoisting is disabled; add real direct dependencies. `pnpm-workspace.yaml` contains the build allowlist and overrides. npm still packs and publishes release tarballs with SLSA provenance through the existing trusted publisher workflows. No package release is needed for this migration. Measurements and stale-worktree conversion instructions: `~/code/.lab-scratch/pkgmgr/report.md`.

## cf CLI trial — 2026-10-26

**Update 2026-11-13:** the owner chose to switch; `npm run deploy` now uploads with `cf`, and `npm run deploy -- --wrangler` is the one-command rollback. No live cf deploy has happened yet. The clean week starts at the first one. Details: [roadmap](docs/roadmap.md#cf-cli-switch--2026-11-13).

**Remaining:** workspace Build Output support and upload equivalence; re-check 2026-11-02 ([roadmap](docs/roadmap.md#cf-cli-migration-trial--2026-10-26)). Retain Wrangler 4.152.0, `wrangler.jsonc`, current deploy/auth/R2 scripts and their tests. `cf@1.0.0-beta.21` migration generates the expected config, but root build/dry-run reject the workspace. An app-directory trial builds Vite assets then fails for missing cf Build Output. No cf deployment, authentication change, telemetry write, secret operation or live browser session occurred. Live `/release.json` still reports `1712fc5aeaacfc7a401c89c8e3e24dfa462fb8e3`, `dirty:false` at trial time. The Voice round 1 hold was in force at trial time; its later collection closure and separate site delivery are recorded above.

Trial configs and command logs: `~/code/.lab-scratch/cfcli/evidence/`; mapping and other-repo instructions: `~/code/.lab-scratch/cfcli/report.md`. Only adopt after pkgmgr's actual switch commit and a successful new equivalence trial. A future live cf switch must retain a one-command Wrangler rollback for a clean week; that period has not started.

## G2/G3/G4 and Stairwell — 2026-10-27

Remaining: complete the Stairwell bridge and phase-clock mapping, retained journeys, game-log replay,
exact green merged CI and a clean game deployment. The owner accepts the cross-game feel separately.
Preserve difficulty and No-flags.

- HF 4.4.0 and its client 0.5.2 / kit 0.5.19 companions are verified; central receiver is live at
  bd8e46b, dirty:false, actor 3.2 / library 4.4. The original failed VM adapter remains historical evidence.
- HF 4.5.0 is published from signed source b293ef3235a56985c14db7fb7bfb76a120b122d0 after
  exact green main CI 40628498340 and trusted npm publication 40628971458. Registry signatures,
  attestation, artifact contents and a strict published consumer were verified. It supplies authored
  reputation vocabulary, host traits and held-norm inspection, and authored source-trust response and
  conversation confidence through existing routes. These cover the confirmed Stairwell subset; broader
  G2, G3 and G4 work and the first integrated G1 game remain open. Client 0.5.2 and kit 0.5.19 are unchanged;
  the client intentionally keeps its exact registry 4.4 bridge dependency.
- The Stairwell bridge and phase-clock mapping are under implementation. The ordinary game is not yet
  wired, merged or deployed on 4.x. Historical dependency isolation and public controls do not prove a
  game port or a live peer journey. Raw historical memory requires checkpoint-matching verified source;
  otherwise refuse and keep the file.

Next: complete and verify the actual game bridge, including pending and active work, retained-person
journeys and complete game-log replay. See `~/code/.lab-scratch/codex/hf-g3g4.md` for receipts.
