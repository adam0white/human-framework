# Does sharing HF forecast samples reduce the cost of an Exile day?

Human Framework (HF) evaluates hunger, thirst, fatigue and sleepiness while
a resident weighs possible journeys. When those evaluations need the same
instant in a forecast, can they share the calculation? We compare two HF
builds on an early Exile 2.2 simulation. The primary measurement is **main
thread CPU time for a full day after opening deliberation, with six seats**.

| Build | Forecast calculation | Browser bundle, bytes |
| --- | --- | ---: |
| A | HF 5.1.3 as used by Exile | 892,024 |
| B | Share coincident samples across four readings | 892,534 |

Both builds integrate the full body model. Each reading keeps its own error
test, subdivisions and work limit. Observer forecasts still charge reads and
fits in field order. We kept the HF 5.1.3 run stamp in both research builds
to compare state byte for byte. Do not deploy either research build. This
experiment cannot establish save compatibility between released HF versions.

## Decision on 29 December 2026

Keep the existing forecasts. With six seats, sharing coincident samples
cut opening CPU by 18 ms. The next 6,000 ticks cost 86 ms more per day.
The increase appeared in both process orders and on all three seeds.
Omitting any one seed left the candidate between 1.79% and 2.49% slower.

| Seats and interval | Reference ms | Shared samples ms | Change in time |
| --- | ---: | ---: | ---: |
| Six, opening | 116.65 | 98.30 | −15.73% |
| Six, full day after opening | 4,201.54 | 4,287.77 | +2.05% |
| One, opening | 123.46 | 96.11 | −22.15% |
| One, full day after opening | 3,617.71 | 3,596.31 | −0.59% |

We used Node 26.12.0 on an Apple M4. Entries are mean main-thread CPU
times across twelve days per build for each seat count. The solo result
changed direction between the two blocks. For six seats, reference and
candidate had 39 and 27 ticks over 50 ms respectively, out of 72,000 per
build. At one seat the worst tick grew from 80.6 to 187.5 ms. The first
group of six-seat processes began at 17:02 UTC. The second began at
21:56 UTC. The same process positions gave mixed results across blocks.
Those differences limit what we can infer about small timing changes.

The runs agreed on all checked world and seat digests. This comparison
uses a research variant of HF 5.1.3. It does not measure HF 5.2.0, a live
Cloudflare room or an actual network. The [record digests](data/digests.json)
and checker below preserve both orders.

## Check the measurements

Use Node 26.12.0 and a [games checkout](https://github.com/adam0white/games/blob/1b46e130e59033736754845731ef50350af5b3b1/docs/research/exile-hf-2026-12-29/README.md) at
`1b46e130e59033736754845731ef50350af5b3b1`. From the human-framework root,
run these commands in the same shell. [stage.mjs](stage.mjs) checks the four
game inputs and copies them and the HF study to a fresh temporary directory.
Keep that directory outside both checkouts.

```sh
set -eu
hf=$(pwd -P)
games=/path/to/games
study=$(node research/exile-forecast-2026-12-29/stage.mjs "$games")
node "$study/results.mjs"
```

The [checker](results.mjs) uses only Node built-ins. It reads the four
original NDJSON files under `data/` and verifies their hashes, UTC windows,
process order, cases, totals and consistency between percentile ranks
and threshold counts. It also checks the [timing harness](https://github.com/adam0white/games/blob/1b46e130e59033736754845731ef50350af5b3b1/docs/research/exile-hf-2026-12-29/paired.mjs)
and six pairs of end-state hashes against [the receipt](data/digests.json).
It prints Markdown tables for each seat count.

Each row represents one simulated day, including all 6,000 ticks.
The host runs at 20 Hz in play. The benchmark advances as fast as possible.
Each seat receives scripted movement and periodic sprints. Each fresh Node
process warms up on seeds 4040, 4041 and 4042 for 155 ticks apiece, then
measures Road seeds 87201, 1 and 11 in that order.

| Block | Seats | Processes in time order | Days per build | File |
| --- | ---: | --- | ---: | --- |
| First | 6 | A B B A | 6 | `data/first/6.ndjson` |
| First | 1 | B A A B | 6 | `data/first/1.ndjson` |
| Reverse | 6 | B A A B | 6 | `data/reverse/6.ndjson` |
| Reverse | 1 | A B B A | 6 | `data/reverse/1.ndjson` |

Across both builds and both seat counts that gives 48 measured days and
288,000 ticks. Each block’s `utc.tsv` comes from the job log. It records the
start of each seat batch and the end of the block with whole-second precision.
The harness does not date individual rows. Hashes cover the original files.
New measurements may differ in elapsed time.

## Read the tables

* **Day CPU** measures the loop on Node’s main thread. It includes input
  generation and timing overhead. The saving is
  `100 × (1 − sum(B) / sum(A))` within each comparison. Positive means
  less CPU time. The table gives means in milliseconds per day.
* **Prime** measures one call to `prime()` per world. World creation and
  adding players precede it. The second table reports opening CPU and wall
  time separately from the loop. A cheaper opening alone says little about
  the rest of the day.
* **Tick latency** measures only `tick(w, inputs)` on the wall clock. Each
  percentile column gives the range of daily nearest-rank estimates, in ms.
  The maximum is the slowest observed tick in the group. The last three
  columns count ticks strictly above each threshold across the group.
  The recorded data cannot recover a pooled percentile or a tick index.
* **State** uses SHA-256 over the JSON serialization of the host snapshot
  and, separately, all seat views at day’s end. The snapshot includes the
  world, residents, ensemble and private traveller runs. All repetitions of
  the same seat count and seed must agree. Intermediate ticks could still
  differ. Snapshot and view creation follow the timed loop.

We specified the workload at 10:50 UTC on December 29, 2026, after shorter
pilots. At 14:08 we chose six-seat day CPU as the primary measure. At 15:22,
before any full-day rows, we added a second block in a separate Lab lock
window. In ABBA a faster middle pair of processes can favor B even when
both adjacent comparisons agree. Reversing the order at **each** seat count
puts both builds in each process position.

Read the blocks separately before the combined estimate. The checker also
shows each seed, each omitted seed, the adjacent AB and BA pairs and each
process slot matched across blocks. It retains every day. A change of sign
between blocks, or an effect driven by one seed, weakens the evidence.
The seeds have fixed positions within a process. These repeats measure
three fixed worlds. They give no estimate for the player population.

The timed host excludes rendering, packet encoding, networking and storage.
The harness does not sample process resident set size (RSS). Standalone HF route and
resident benchmarks answer separate questions. For work that includes
packets and checkpoints, see the [room study](https://github.com/adam0white/games/blob/1b46e130e59033736754845731ef50350af5b3b1/docs/research/exile-2.2/README.md).

## Repeat both blocks

Install the frozen pnpm dependencies in human-framework. Use Git, tar and
a POSIX shell. The build checks for TypeScript 7.1.2 and esbuild 0.28.2.
The HF checkout must include `v5.1.3`.
Continue in the same shell on the same machine.

```sh
run="$study/run"
node "$study/fixture.mjs" prepare "$games" "$run"
node "$study/bundle.mjs" prepare "$hf" "$run"
(cd "$games" && node lab/scripts/suite-lock.ts -- sh "$study/repeat.sh" "$run" first)
(cd "$games" && node lab/scripts/suite-lock.ts -- sh "$study/repeat.sh" "$run" reverse)
node "$study/results.mjs" "$run"
```

[repeat.sh](repeat.sh) checks the fixture and bundles before and after each
block. The second command checks the first block’s end states before it
starts measuring. Both blocks must reproduce every published end state.
Rerun an interrupted study in a fresh directory. The original harness
header mentions an earlier warm-up script. Use the commands above.

## Build identity

[fixture.mjs](https://github.com/adam0white/games/blob/1b46e130e59033736754845731ef50350af5b3b1/docs/research/exile-hf-2026-12-29/fixture.mjs) checks the game files in [fixture.json](https://github.com/adam0white/games/blob/1b46e130e59033736754845731ef50350af5b3b1/docs/research/exile-hf-2026-12-29/fixture.json),
then applies [fixture.patch](https://github.com/adam0white/games/blob/1b46e130e59033736754845731ef50350af5b3b1/docs/research/exile-hf-2026-12-29/fixture.patch) to copies in the run directory.
The import graph has 115 JavaScript modules, including the game vendor and
three shared kit modules. The manifest lists both the release and measured
digests relative to `experiments/`. The game does not load this study.

[bundle.mjs](bundle.mjs) extracts two copies of HF v5.1.3 at
`a2d32637a59179e8c6cfdc8d69c022f95cf7f671`. Build B applies [the candidate patch](samples.patch)
to the second copy. Both use A’s
package manifest, compiler configuration and run stamp. Only the body
source differs after this substitution. The source digest covers the JSON
array of 124 pairs of relative path and SHA-256, sorted by path. The build
checks the source bytes and both final bundles. A matches the original game
vendor byte for byte. A different source tree requires a new comparison.

| SHA-256 | A | B |
| --- | --- | --- |
| Body source | `f9ad6b79659010b7e1bf356362c4f031cf16e7d2acb7828e5d29c826fe4b4ac2` | `1468556f9fd2585fb06926727bdb752fe9ce1accdfffe0b6274e573ce5bb2090` |
| HF source | `c1fc568f47b675e6a926e041425ff9ec91a0c34d6201a8ef22f615c1f493c4d0` | `b665ade9089a240830210a7b4291d018ddb0bb594e58bcd0ff94f527daed89fa` |
| Bundle | `c725292d56daac00dd2b22610e3e174c60c61f0aace630f384da4639f655d181` | `faba2b0d39d34ae4d5445342b745ca3d117ca3d03e4cd5c34d1407783ead85bb` |
