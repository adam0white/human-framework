# HF 5 performance and replay

For the next solver and its full per-operation trade-offs see
[continuous stepping against 5.0.0](continuous-5.md). The original
comparisons below use the released 5.0.0 engine.

## Measurements on 27 December 2026

HF 5 reduced the median and the 95th percentile in all 25 paired
measurements. Both run orders agreed on the direction of the median
change. Advancing 24 people by a minute took 2.814 ms at the median,
down from 6.609 ms. Resuming a whole copy after 240 starts took
21.345 ms, down from 52.994 ms. The three-year workload still
exceeded its two-second budgets for stepping and cold restore.

We compared HF 4.19.0 at `5cea4c3325198f6ea936d8f636fd53d4bd8c3a8a`
with HF 5.0.0 build
`e26d24ee387fd476a3ca9b9e7e5f9f2d28b37ecae930386860073ecaf54981db`
on one Apple M4 running Node 26.12.0. Both engines finished the same
work. Repeated runs of each version reproduced its result digests.
The [measurement file](performance-5-results.json) records both engine
and schema IDs, script checksums, workloads, timings and CPU profile
summaries. The `resultSha256` for a paired process is the `evidence` field
printed by `bench-pair.ts`.

### Public calls

All times are milliseconds. Each row gives the sample count per revision,
nearest-rank wall percentiles, the 4.19 median divided by the 5.0 median, and mean
thread CPU time. A ratio above one means HF 5 took less time. Each
comparison ran in four fresh processes in order 4.19, 5.0, 5.0, 4.19.
Repeated steps on the same run are correlated. Percentiles describe
these calls on this machine. The second pair ran in reverse order. The measurement file gives the median ratio in
each pair separately as `pairMedianRatio`.

The two revisions matched accepted-history hashes at 78
of 78 checkpoints. Current-state hashes differed at every checkpoint.
This comparison covers all variants and controls in `all` plus the fixed
checkpoint in `aged`. HF 5 stores additional state. We check exact replay
within each revision.

| Operation         |    n |    4.19 p50 / p95 |    5.0 p50 / p95 | Median ratio | Mean CPU 4.19 / 5.0 |
| ----------------- | ---: | ----------------: | ---------------: | -----------: | ------------------: |
| `frames`          | 4800 |     0.660 / 0.811 |    0.268 / 0.368 |        2.46× |       0.692 / 0.288 |
| `minutes`         | 1200 |     6.609 / 8.295 |    2.814 / 3.657 |        2.35× |       6.630 / 2.902 |
| `batch`           |   20 | 201.159 / 223.728 |  77.490 / 97.693 |        2.60× |    204.718 / 80.687 |
| `day`             |   20 |   37.617 / 43.779 |  17.308 / 21.802 |        2.17× |     38.529 / 17.682 |
| `crowd`           |   20 | 192.116 / 204.841 |  37.172 / 50.022 |        5.17× |    193.585 / 38.571 |
| `decide`          |   20 |     1.998 / 2.378 |    1.085 / 1.584 |        1.84× |       2.045 / 1.171 |
| `decisionStep`    |  940 |     2.110 / 2.789 |    0.926 / 1.417 |        2.28× |       2.145 / 0.966 |
| `choices`         |   20 | 100.816 / 116.009 |  44.572 / 57.408 |        2.26× |    103.065 / 46.739 |
| `nativeSave`      |   20 |   15.053 / 15.956 |   9.524 / 10.152 |        1.58× |      15.245 / 9.587 |
| `nativeLoad`      |   20 | 201.985 / 253.878 | 76.714 / 104.000 |        2.63× |    206.907 / 79.056 |
| `replay`          |   20 | 217.647 / 258.629 |  75.593 / 81.256 |        2.88× |    221.560 / 77.229 |
| `copy`            |   20 |     9.337 / 9.882 |    4.700 / 6.015 |        1.99× |       9.224 / 4.941 |
| `fork`            |   20 |     0.910 / 0.961 |    0.315 / 0.334 |        2.89× |       0.964 / 0.320 |
| `restoreCopy`     |   20 |     8.401 / 9.497 |    2.950 / 4.032 |        2.85× |       8.568 / 3.095 |
| `restoreStepCopy` |   20 |   13.500 / 15.552 |    5.324 / 5.820 |        2.54× |      14.061 / 5.400 |
| `appendCopy`      |   20 |     4.302 / 4.677 |    1.965 / 2.045 |        2.19× |       4.398 / 1.979 |

With no new inputs for one simulated hour, 24 people in HF 5 took
171.618 / 187.608 ms p50 / p95 when the host called once a minute.
One call covering that hour took 77.490 / 97.693 ms.
The first measurement sums 60 consecutive call durations per run, then
computes percentiles over 20 such sums. HF 4.19 took
395.948 / 416.000 ms for the 60 calls and 201.159 / 223.728 ms for one.
The step counts and accepted histories differ.

### Resume after 240 activity starts

| Operation       |   n |  4.19 p50 / p95 |   5.0 p50 / p95 | Median ratio | Mean CPU 4.19 / 5.0 |
| --------------- | --: | --------------: | --------------: | -----------: | ------------------: |
| `agedFork`      |  30 |   3.846 / 5.118 |   0.637 / 2.480 |        6.04× |       4.026 / 0.678 |
| `agedRestore`   |  30 | 33.771 / 35.631 | 10.664 / 12.671 |        3.17× |     34.135 / 11.003 |
| `agedStep`      |  30 |   2.031 / 4.688 |   0.933 / 1.240 |        2.18× |       2.496 / 1.053 |
| `agedSave`      |  30 | 16.456 / 17.621 |  8.549 / 10.601 |        1.92× |      16.501 / 8.961 |
| `agedResume`    |  30 | 52.994 / 55.780 | 21.345 / 23.128 |        2.48× |     53.159 / 21.039 |
| `recentRestore` |  30 |   6.602 / 7.721 |   2.504 / 2.680 |        2.64× |       6.859 / 2.536 |
| `recentStep`    |  30 |   1.857 / 8.222 |   0.981 / 1.283 |        1.89× |       2.489 / 1.038 |
| `recentSave`    |  30 |   6.337 / 7.138 |   3.501 / 4.500 |        1.81× |       6.640 / 3.840 |
| `recentResume`  |  30 | 15.380 / 22.552 |   7.134 / 8.598 |        2.16× |      16.004 / 7.426 |

Whole copy bodies grew from 3,536,593 to 3,537,137 bytes.
Recent bodies grew from 697,535 to 698,079 bytes.
Only the whole copy keeps enough history to audit the checkpoint.
Peak process RSS in the two `aged` runs reached
593.8 and 580.6 MiB on 4.19 and 512.6 and 526.4 MiB on 5.0.
This includes the live fork, both formats and the comparison work.
Copy size increased. Peak RSS covers the Node process as a whole.

### Three years with timed receipts

Both engines processed 26,304 inputs and verified the entire history on
restore and replay. Each full run was measured once. HF 4.19 ran earlier
on the same machine. The historical budgets were 2,000 ms each for
stepping and cold restore.

| Child operation | 4.19 ms |  5.0 ms | Ratio |
| --------------- | ------: | ------: | ----: |
| 36 steps        | 78618.8 | 23933.9 | 3.28× |
| Native export   |   497.2 |   270.0 | 1.84× |
| Cold restore    | 87047.8 | 28204.9 | 3.09× |
| Replay          | 91797.9 | 26192.2 | 3.50× |

The native archives occupied 4,282,496 and 4,284,188 bytes.
HF 5 exceeded both budgets.
Two shorter 31-day runs in alternating order took 1765.9 and 1764.5 ms
to step on 4.19 and 763.9 and 778.6 ms on 5.0. Each second run matched
its revision's first initial state, accepted history and final state.

On the same HF 5 checkpoint, JSON decode, trusted restore, a one-minute
step and a new JSON save took 290.973 / 377.742 ms p50 / p95 with a whole
copy and 9.692 / 10.680 ms with a recent copy over 10 resumes each.
In a separate run, the host completed that minute and saved again after
295.1 ms while a worker checked the original whole copy. The
worker confirmed all 36 transactions after 28669.2 ms from launch.

In a separate declared routine the host supplied every day's work,
rest and practice directly. One 1,096-day step took 1412.3 ms.
36 monthly steps took 38.033 / 39.578 ms p50 / p95 each.
Cold restore took 1394.9 ms and replay 1416.0 ms. These measurements
do not count toward the timed-receipt budget.

### Stateless residents

The local HF 5 fixture ran 10 repetitions of 90 days. Per
24 residents, dawn planning took 0.065 / 0.119 ms p50 / p95, visitor
responses 0.025 / 0.036 ms and the roster JSON round trip
0.114 / 0.123 ms. Each repetition produced 856 work days, 1,290
rest days, 14 supply trips, 341 agreements and 1,819 declines.
This fixture supplies the stocks and visits. The counts describe the
fixture only. A game's own market and player actions can produce very
different outcomes. The timings omit network and durable storage.

### Remaining cost

A separate 31-day profile of the HF 5 build attributed
67.08% inclusive time to physiology, including
20.95% for need trajectories and 17.88% for
body readouts in `sampledPath`. These percentages overlap.

## Workloads

The run benchmark uses the public engine and the authored host in
[`bench-g7-child-host.ts`](../scripts/bench-g7-child-host.ts). Each run starts at
07:00. The people differ in age, satiety, sleep pressure and extraversion.
The cases in `all` vary initial sleep pressure between repetitions to avoid
reusing the previous run's numerical trajectories. A separate control repeats
the original initial conditions after the timed calls and requires identical
results.

| Measurement       | Work per sample                                                                  |
| ----------------- | -------------------------------------------------------------------------------- |
| `frames`          | One 50 ms step for six people, repeated 240 times                                |
| `minutes`         | One minute for 24 people, repeated 60 times                                      |
| `batch`           | The same 24 people over one hour in one fine step                                |
| `day`             | One daily step for three people with 12 timed food and water receipts            |
| `crowd`           | Six fine hours for three people in a crowded hall with ambient forcing           |
| `choices`         | Two people, 12 offers each, 119 minutes of decisions and host settlements        |
| `decide`          | Admit 24 offers and two choice requests, decide for both, stop for host receipts |
| `decisionStep`    | One subsequent public step within that decision workload                         |
| `nativeSave`      | Export and JSON-encode the complete decision archive                             |
| `nativeLoad`      | Parse that JSON and restore by executing its full history                        |
| `copy`            | First whole copy with completed actions and two open activities                  |
| `fork`            | Independent live branch of the same decision workload                            |
| `restoreCopy`     | Decode that same host-owned copy into a live run                                 |
| `restoreStepCopy` | Restore, advance another 50 ms, export a new whole copy                          |
| `appendCopy`      | Copy after the same step on the uninterrupted run                                |
| `replay`          | Execute and check the complete archive for that decision workload                |

The harness checks that each requested clock was reached. It compares whole
copy contents byte for byte, checks restored archive hashes, verifies replay,
and compares continuing from a copy with uninterrupted execution. Changing the
number of public steps changes accepted history even when the elapsed time is
the same. Compare a case with itself across revisions.

Run `aged` separately for repeated resumes from one fixed checkpoint. Two
people have started 240 activities, completed 238 and have 60,119 ms left
on the last two. Each measured restore starts with those same ten hours of
journals. The `aged` measurements use a whole copy. `recent` keeps the
present and a bounded journal tail, including older entries needed for
pending work. Both continuations must issue the same two requests as an
independent live fork. Each resulting copy must match that branch's
serialization in the same format, byte for byte. `agedResume` and
`recentResume` time each entire restore, step and save, including the timers
for its three component calls. Timings exclude network, storage and worker
costs.

The HF 5 [whole-day workload](time-passage.md) covers a workshop of 12 people
over 30 days. A host declares a daily routine for everyone. It has a distinct
input contract and no HF 4.19 comparison. A separate
[`bench-calendar.ts`](../scripts/bench-calendar.ts) compares one three-year
declaration against 36 monthly declarations for six people. It checks the
event stream, practice time, final simulation state and return to ordinary
time. Its host supplies the schedule. The engine makes no within-day choices.

The [staged Watch experiment](time-passage.md#held-out-seeds) failed its
adoption criteria. The initial seed passed with an ordinary autumn, but
maximum skill differences at dusk reached 0.05757 and 0.05885 on two
held-out seeds, above the 0.05 limit. One ordinary control also needed a
host recovery. Predicting which residents practise a skill, and when,
changed competence after ordinary decisions resumed. Watch keeps its
ordinary simulation.

The [reduced Child benchmark](../scripts/bench-g7.ts) follows a child and
five other people aged 16 through 68. Each person receives food and water
four times per day. Daily fidelity still processes all the dated receipts.
The 31-day profile covers 744 inputs. The full version covers 1,096 days
and 26,304 inputs in 36 steps. Both export a native archive and check cold
restore and replay separately. Neither includes lessons, relationships or
sleep activities. The historical two-second stepping and restore budgets
apply only to the full version.

[`bench-checkpoint.ts`](../scripts/bench-checkpoint.ts) reads that native
Child archive with `restoreRun` once, outside the measured resume calls.
It takes a whole copy and a recent copy of the same checkpoint. Each resume
parses the JSON, restores a live run, advances one minute, exports a new copy
and encodes the JSON. The script alternates which format goes first.
It checks the step result and the exact bytes of the new copy against
an independent live fork. A separate Node worker then verifies the whole
checkpoint while the host repeats that minute. The worker time includes
startup, communication and termination. The native restore budget still
applies to replaying the original archive.

[`bench-residents.ts`](../scripts/bench-residents.ts) separately exercises the
stateless experience and planning functions used by Exile's
`frontier/economy.js`. Three households in each of eight trades face changing
weather, stocks and relationships. Each dawn, residents choose work, a supply
trip or rest. Each noon, they respond to a visitor. The benchmark compares a
daily JSON round trip with uninterrupted in-memory play. The action counts,
agreement counts and final roster digest must match. These local measurements
exclude storage I/O, network, rendering and Cloudflare startup.

## Reproduce

Use one machine, Node 26.12.0 and the same harness for both revisions. From
the HF checkout with the Lab checkout at `../games`, run each batch under the
Lab suite lock. To compare two trusted local commits, use
[`bench-pair.ts`](../scripts/bench-pair.ts). The following command compares
the 4.19 release with the current commit. It ignores uncommitted engine
changes. Substitute the full HF 5 commit for `HEAD` when reproducing a
published result.

```sh
HF=$PWD
(
  cd ../games &&
  node lab/scripts/suite-lock.ts -- node "$HF/scripts/bench-pair.ts" \
    5cea4c3325198f6ea936d8f636fd53d4bd8c3a8a HEAD all 10
)
```

The command extracts both engines with `git archive` and `tar`, checks that
the host fixtures match and copies one set of benchmark scripts into both
temporary directories. Four fresh Node processes measure the two engines
in the order A, B, B, A. It prints the commit IDs, host and harness digests,
platform, result digests and pooled timings. It removes both extracts on
success or failure. Replace `all 10` with `aged 15` for the older checkpoint.

For individual JSON records or an uncommitted engine, run the scripts
directly. Include `HF_BENCH_SAMPLES=1` to pool individual samples later.
The following batch includes the long, reduced Child workload.

```sh
HF=$PWD
(
  cd ../games &&
  node lab/scripts/suite-lock.ts -- env HF="$HF" HF_BENCH_SAMPLES=1 sh -ec '
    cd "$HF"
    node scripts/bench-frontier.ts all 10
    node scripts/bench-frontier.ts aged 15
    node scripts/bench-frontier.ts passage 10
    node scripts/bench-calendar.ts
    node scripts/bench-residents.ts 10 90
    node scripts/bench-g7.ts child --mode profile
    checkpoint=$(mktemp "${TMPDIR:-/tmp}/hf-child.XXXXXXXX")
    removeCheckpoint() { rm -f -- "$checkpoint"; }
    trap removeCheckpoint EXIT
    node scripts/bench-g7.ts child --mode full --archive "$checkpoint"
    node --import ./packages/human/vitest.source.ts scripts/bench-checkpoint.ts "$checkpoint" 10
  '
)
```

For a manual baseline, extract `packages/human/src`, `packages/human/package.json`,
`package.json` and `scripts/bench-g7-child-host.ts` from the reference revision
with `git archive`. Put `bench-frontier.ts`, `bench-g7.ts` and `bench-timing.ts`
beside that reference host. Run the baseline and candidate in alternating
order in fresh processes. Both Child and the common run cases apply to HF
4.19. The new resident functions, passage contract and whole-copy audit
first ship in HF 5. The `--import` hook resolves the example worker's public
package imports to this checkout's source build.

The output reports wall and main-thread CPU milliseconds, nearest-rank
percentiles, sample counts, process peak RSS, load averages and evidence
digests. CPU time excludes waits for scheduling and work on other threads.
Peak RSS covers the process so far. Use a single mode per process for memory
comparisons. Profile separately with Node's `--cpu-prof` option.

### Runtime parity

The normal wire format still uses SHA-256 over canonical UTF-8. A runtime
with a synchronous built-in SHA-256 implementation via
`process.getBuiltinModule` can compute that same digest directly. The
engine checks the standard `abc` vector once. A browser with no such API
uses the existing portable implementation. The
[reference test](../packages/human/test/hash-reference.test.ts) covers both
implementations at every padding length, non-ASCII text, lone surrogates
and a long payload.

Run `node scripts/check-runtime.ts` with the project's Playwright Chromium
and WebKit browsers installed. This opt-in check builds a single browser
and Worker module with Vite and rejects external imports. It then compares
Node, both browsers, and local Wrangler with and without `nodejs_compat`.
[The fixture](../scripts/runtime-probe.ts) combines ordinary time, declared
days, an archive replay, a whole copy audit, a resumed step and a large
Unicode value. All hashes and reached clocks must agree. Each browser starts
a dedicated module worker with the same bundle. The page advances the live
branch before it can receive the report. The worker must return the original
digest, refuse a damaged checkpoint and support cancellation when the host
leaves the save. The script intercepts the test document locally and closes
each browser and local Worker. It does not contact a deployed service.

### Comparing two revisions

Pass the JSON lines from each pair of runs to
[`bench-compare.ts`](../scripts/bench-compare.ts). It pools individual samples
before computing percentiles. Each pair must finish the same work on the same
CPU model and Node version. Repeated runs of a revision must reproduce every
digest and sample count. Use `--exact` for changes expected to preserve all hashes across
revisions. A new archive field changes the stored state even for an actor with
no relevant experience.

```sh
node scripts/bench-compare.ts before-a.jsonl after-a.jsonl before-b.jsonl after-b.jsonl
```

## What the profiles changed

We sampled the complete 31-day Child process with Node 26.12.0 on an Apple
M4. Each profile includes startup, simulation, export, restore and replay.
We used `--cpu-prof --cpu-prof-interval=500` and weighted each sample by its
recorded time delta. A function's inclusive share counts a sample once
when it appears anywhere on the stack. Self time counts only the leaf.
Inclusive shares overlap. We collected timing results in separate processes
with profiling disabled.

On HF 4.19 (`5cea4c3325198f6ea936d8f636fd53d4bd8c3a8a`), physiology took
67.75% of the profile including its callees. Numerical integration took
17.54%. Reading character trajectories and maturing character accounted
for 6.25% and 5.60% of self time. Canonical JSON took 5.97%, data cloning
5.35% and garbage collection 9.09%.

These costs motivated four changes.

1. Read only the requested character trait. Reuse the trajectory segment
   between nearby observations. A reader must also handle a rejected
   integration trial that moves time backwards. The
   [trajectory tests](../packages/human/test/trajectory-lookup.test.ts)
   compare endpoints and out-of-order reads.
2. Fit readouts once when their equations agree over the entire cell.
   Integrate scalar rates that depend only on time without building a
   vector at every stage. Keep the stage order, rejection bounds and
   [one-millisecond error check](../packages/human/test/numerical-cell-exact.test.ts).
3. Reuse a negative, same-clock hazard probe only while the inputs to all
   affected owners are unchanged. On an action resolution, an unaffected
   resident needs no second probe. Both residents in the
   [cache test](../packages/human/test/run-hazard-cache.test.ts) have a named
   emotion that requires a full probe. Disabling cache lookup fails this test.
4. Validate and detach canonical data together. Reuse immutable completed
   records. Index repeated lists in a checkpoint by integer bucket, then
   compare each reference before reusing a list. The
   [collision control](../packages/human/test/run-copy-pack.test.ts)
   forces two different lists into the same bucket.

The later HF 5 development profile still spent 22.63% in
`buildNeedTrajectory` and 20.08% in body readouts, including 16.53% in
`sampledPath`. Character trajectory reads fell to 1.78% of self time.
The separate `choices` profile spent 7.37% of self time canonicalizing and
5.11% cloning. In `aged`, exporting copies accounted for 24.93% including
callees, setup and the correctness checks. A shorter benchmark captures
more startup cost. None of these shares measures a live service.

After this profile we shortened the keys used to reuse intervals in
`buildNeedTrajectory`. Every body readout still contributes to the
interpolation mesh. Once an interval is fixed, only five perceptions
affect its samples. We also accumulated satisfaction in the same order
as the twelve individual need scores. The
[independent checks](../packages/human/test/needs.test.ts) caught a swapped
trait coefficient and a key that omitted pain in deliberate fault trials.
The new owner reproduced 11,640 complete outputs captured from the frame,
day, choice and crowd cases, including repeated contexts.

### Separating speed from changed behaviour

Before comparing the full releases, we applied the performance edits to
an isolated 4.19 tree with its original schema and engine identity. Its
31-day Child initial state, reached state and accepted history matched
the 4.19 archive. Cold restore and replay passed. `bench-compare --exact`
also matched every recorded digest over two runs per revision, with five
repetitions of `all` and twelve of `aged` per process. That control did not
exercise the new faculties or the corrected boundaries. It was never
distributed. Its source fingerprint was
`a24611dae945895cba9973e20f0078c6a82e26e8269c8adf8b0be9f8fa0d7c75`.

We then compared two HF 5 development snapshots differing only in use of
the runtime's synchronous SHA-256. The digest checks still passed with
`--exact`. The 24 paired samples per implementation yielded these wall
times in milliseconds. The isolated step did not consistently benefit.
The measurable gain came from reading and writing copies.

| Operation                     | Portable p50 / p95 | Node built-in p50 / p95 |
| ----------------------------- | -----------------: | ----------------------: |
| Whole restore, step and save  |    44.849 / 48.454 |         25.104 / 31.570 |
| Recent restore, step and save |    12.639 / 16.417 |          8.928 / 11.852 |
| Step after recent restore     |      1.281 / 1.722 |           1.453 / 1.924 |

The later profile and the built-in arm used source fingerprint
`e3c8fb945be7247bcee013cceb46a65029b6de55ee15ce3c98efeeebe5e70918`.
We calculated each source fingerprint from the checkout root with
`find packages/human/src -type f | LC_ALL=C sort | xargs shasum -a 256 | shasum -a 256`.

### Boundary failures found during measurement

A hazard can accumulate a positive integral before a point sample sees
positive pressure. An absolute tolerance on a nearly flat quartic allowed
several sign reversals below `1e-15`. A short probe could then disagree
with the longer one that requested it. The derivative tolerance now scales
with the cell. The [recliner case](../packages/human/test/run-doze-crossing.test.ts)
brackets the old reversal. Both step schedules must allocate the same
single draw and reproduce the same random cursor.

For the package-level reproduction on December 27, use lab-xqg8 and the authoring
helpers in the games checkout at `80a7e2f6`. Call `watchSpec(7, {})` with id
`doze` and seed 7. Create `watchPerson('a', 'A', 'male', 30)`, clear relationships
and voices, set sleep pressure to `0.38363037109375` and choose a reclined posture
with stimulation 0.2. Issue empty steps from `WATCH_START` for fourteen hours.

| Step size  | Games' patched HF 4.17.0 | Registry HF 5.0.0   |
| ---------- | ------------------------ | ------------------- |
| 60 minutes | Throws on step 9         | Completed 14 steps  |
| 15 minutes | Throws on step 36        | Completed 56 steps  |
| 1 minute   | Throws on step 531       | Completed 840 steps |

This forcing differs from an ordinary Watch session. This verifies the public
engine repair. It leaves the existing games' runtime and their archive identities intact.

In a [five-day run without meals](../packages/human/test/run-body-branches.test.ts),
the crisis integral first reached `1.2643e-17` at 203,852,511 ms. A
zero-duration recheck then changed the body's condition ID and lost
the reached prefix. The short probe now carries the same condition ID
and checks the elapsed integral. A real change in conditions still
rebases the integral. Hourly and single-call runs both reached death at
291,138,654 ms in this test.

If successive owners keep shortening a proposal, the engine refuses the
transaction after 64 retries. The cache test injects repeated one-millisecond
shortenings, verifies that the entire export stayed unchanged and retries
the original request successfully after removing the fault.

## When a copy is appropriate

Use `exportRunCopy` and `restoreRunCopy` only with data the host wrote and
kept under its own control. The checksum detects accidental damage. It
cannot authenticate a copy. Use `restoreRun` with a native archive for a file
supplied by a player.

A host can give a worker the same **whole** copy it resumed from and run
`verifyRunCopy(copy)` there. This synchronous function checks the archive by
replay and compares the complete private journals, original offer revisions
and admission flag. The report contains `copyDigest`, `fullHash`, `transactions`,
`hostEdition` and `verified`. Match `copyDigest` to the checkpoint before
accepting a report. It covers only the submitted checkpoint. A recent copy
has discarded part of the history and cannot pass this audit.

The [Node worker example](../packages/human/examples/verify-copy-worker.ts)
starts an audit, continues live play, checks the original checkpoint and
rejects a damaged copy. Run `node packages/human/examples/verify-copy-worker.ts`
after building HF. The [browser example](../packages/human/examples/README.md#checking-a-save-while-play-continues)
shows how to cancel a dedicated worker with an `AbortSignal` and ignore a
reply from a previous session. Keep the last verified pair of host world
and run copy on cancellation, worker failure or refusal.

In [the copy controls](../packages/human/test/run-copy.test.ts), deleting an
old event outside the archive window leaves the public archive hash unchanged.
The audit detects that loss. It also rejects a changed open offer revision
even when a new checksum covers the changed copy.
