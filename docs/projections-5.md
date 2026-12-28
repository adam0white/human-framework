# HF 5 live reads and forecasts

In a local Twice at the Well run with six people, advancing 2,880 minutes took **9.14 seconds**, down from 11.84. Both run orders agreed. The game frame, HF state, prediction and two host readings matched at every checkpoint. The comparison isolated six source files on HF 5.0.1. The game source pinned HF 4.17.0.

## Work avoided

- A host that asks for new events usually names a recent cursor. Inspection now searches backward. The host sees each event exactly once in journal order, so the projection can associate it with its owner directly. A person still needs permission to see the cursor. An older communication request can still determine whether the listener heard a claim.
- A forecast renders only events from its hypothetical step. A self forecast copies just the observer from the people table. Ordinary forks still copy all actors. Forecasts retain the indexes and receipts needed to admit inputs, so their cost can still grow with history.
- Step results, accepted transactions and readings freeze copied containers as they finish. Hosts can mutate their own inputs without changing earlier evidence. Duplicate forecast selections are checked against the admitted copy even if the host gives inconsistent answers on later reads.

All faculties and the complete journal stayed active. The acceptance criterion was unchanged evidence and a repeatable gain on current game workloads.

## Local host measurements on 28 December 2026

The [measurement file](projections-5-results.json) records the source, machine, output digests, timings and trial order. On an Apple M4 with Node 26.12.0, two fresh processes per revision ran in baseline, candidate, candidate, baseline order under the shared suite lock. Both private archives started at `9560d76f3bdeb1c3676f3ecb308d95b074ea7c70`. The candidate changed only the six source files listed in the measurement file. Keeping the same build identity allowed exact archive comparisons. Release builds need their own stamp.

We ran the unmodified host sources from games `f854991c3919a2cd92de678cb6e2d443cb2eb861` locally. A Node import hook resolved the host's HF entry to each private archive. Timing excluded creation, verification and display.

| Well operation                          | Baseline wall | Candidate wall | Baseline thread CPU | Candidate thread CPU |
| --------------------------------------- | ------------: | -------------: | ------------------: | -------------------: |
| All 2,880 calls to advance one minute   |      11.839 s |        9.137 s |            11.773 s |              9.088 s |
| Advance one minute during the final 720 |      5.228 ms |       3.544 ms |            5.209 ms |             3.525 ms |
| Read the last eight of 24,513 events    |      1.144 ms |       0.084 ms |            1.132 ms |             0.084 ms |
| Read after the last event               |      0.233 ms |       0.071 ms |            0.233 ms |             0.071 ms |
| Predict an order at minute 2,880        |      4.403 ms |       1.967 ms |            4.376 ms |             1.955 ms |

Each cell is the median of two process totals or per-call means. In `lab/apps/site/src/colony/sim`, we started `ColonyGame(DEFAULT_SEED, createFrameworkHumanSide)`, issued one site order to the second villager, and called `advance(1)`. At minutes 30, 720, 1,440, 2,160 and 2,880, we predicted a site order for the fourth villager 60 times. Using the same seven selections as `hf4.ts` refresh, we also read from nine events before the end 240 times and from the final cursor 600 times. Each operation had 20, 40 or 150 warm-ups respectively. The checks digest the frame and live run state before and after those probes, plus the three answers.

The Night Watch reproduced its end state, rule hash and saved text over 360 steps from seed 7. Warm times overlapped. Exile's separate experience entry also reproduced its residents and market on a scripted six-player economy loop. That control advanced 1,400 market days and sampled responses and encounters. It excluded physics, networking and rendering. Neither control establishes an in-game speedup.

## Repeating the public control

Run [bench-projections.ts](../scripts/bench-projections.ts) in each isolated source tree. Keep the harness, host fixture and build identity fixed. Under one suite lock, set `HF_BENCH_SAMPLES=1`, run `node scripts/bench-projections.ts 80` in the order above, and save each process's JSON output. Compare the paired files with `node scripts/bench-compare.ts --exact a1.jsonl b1.jsonl a2.jsonl b2.jsonl`. A deliberately changed digest failed this comparison.

Six people each receive observations through public steps. The table pools 160 calls per revision at each checkpoint. It gives wall p50 and p95 in milliseconds. The repeated observations make this a stress test.

| Events | Read eight before | Read eight after | Forecast before | Forecast after |
| -----: | ----------------: | ---------------: | --------------: | -------------: |
|    192 |     0.081 / 0.105 |    0.047 / 0.062 |   0.642 / 0.830 |  0.599 / 0.822 |
| 12,288 |     0.482 / 0.556 |    0.042 / 0.047 |   1.404 / 1.830 |  0.492 / 0.787 |
| 49,152 |     2.297 / 3.238 |    0.041 / 0.045 |   6.230 / 7.391 |  0.769 / 1.170 |

All three broader [frontier](../scripts/bench-frontier.ts) comparisons, including passage, matched exact results. The first three-round scan flagged decide, choices, nativeLoad and passage under the [existing timing rule](continuous-5.md#host-operations). The one-minute system load rose from 2.20 to 4.87 and even the baseline choice median moved from 46.8 to 59.8 ms. Neither six-round repeat reproduced the flags. The first repeat reversed the order and the second alternated by case. The source of the initial variation remains unresolved. The measurement file includes all three scans. We make no general speed claim for the remaining operations. A separate change to native archive export showed no consistent benefit and was left out.

## Moving current games to HF 5

**Keep existing pins and replay editions until each game has its own migration.** This second comparison used the installed 4.17.0 packages, including the games workspace patch for Watch, and the private 5.0.1 candidate. It did not exercise a published 5.1 package. These timings include changes in the work chosen by simulated people.

| Game and workload                                                  | Installed CPU | Trial CPU | Observed difference                                                                                                                                    |
| ------------------------------------------------------------------ | ------------: | --------: | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Well, default seed, one site order, 720 minutes                    |        5.99 s |    2.82 s | One building event became four by minute 360. At minute 720 meal stock fell from 21 to 7. Both runs had six survivors and a house at stage 7 of 10.    |
| Watch, seed 7, start and begin, 360 steps                          |        2.03 s |    1.33 s | Three villagers began guarding the wall earlier. The keeper's impressions changed. Both ended at minute 1,440 with 20 grain and different rule hashes. |
| Voice, seed 7, automatic pauses off, 360 recorded one-minute steps |        1.43 s |    0.79 s | The trial added a line at 07:14 before the 08:00 wake event.                                                                                           |

Each game repeated its projection in both process orders. All six game and engine combinations replayed their own logs. Watch also resumed its own snapshot with the same rule hash. This small sample identifies edition changes. It does not establish balance, browser performance or compatibility of old saves.

### Release sequence

1. Publish the intended HF version and repeat these controls against the exact package. Keep the current games' original files on the player's device. Give unsupported editions a clear start-fresh response.
2. Upgrade the Lab Client and Kit together. Simulation-only TypeScript checks against installed 4.17 passed. Published 5.0.0 and the trial both produced TS2345 at Well `portable.ts:50`, Voice `hf4-portable.ts:44` and Watch `cast.ts:40`. Client 0.5.22's HF 4 mapping lacks skill references. Its portable validator rejects 5.x engine identifiers. Synthetic retained projections passed the HF 5 reader from both eras. The old reader rejected the new ones even with an empty skills array. Keep outbound transfers read-only wherever a peer lacks support. All six Well roles already had write blockers. Two roles each in Watch and Voice could still write under the installed rules.
3. Follow the games repository's `lab/README.md` release procedure. Verify Lab CI, pack the unchanged client and kit source trees with their manifests, publish immutable archives in order, and update URLs, lockfile and artifact tests. The Lab site's Vite resolution covers Well, Voice and shared cast checks. Review these together, including the site's exact published HF pin and the client's portable subpath. Bump `colony-scenario@10` and `voice-4` to new editions. Check resource balance, the timeline, save refusal, replay and peer transfers before deploying the Lab.
4. Treat Watch as a separate games workspace migration. Its current scenario is 32 and its actor edition is `watch-hf4-1`. The root override, 4.17 patch, `games.json` and `scripts/game.mjs` enforce one exact engine across six games and the client. Move the group together, or first design and test per-game exact resolution. The current checks reject engine aliases. Review each game's replay edition, run the root lane and all affected game checks, and verify each deployed manifest after successful CI.
