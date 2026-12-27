# Continuous stepping · comparison with 5.0.0

The prespecified timing test **passed**. The host and numerical controls reproduced all required work. The comparison used a private fixed identity to isolate the numerical changes. Both sides ran on one Apple M4 under Node 26.12.0. Baseline commit `7a7702901a0af2214b3747b5f4a2a03b4ac993b9` supplied the build identity. The clean comparison used the source from patch `f5e0c505591c19509cd22e91fae3ed5a8529dbc148603518b04e4dd812bb21ae`. The timing identity never went into a release. A separate local build tested package identity and recovery.

| Order | Engine    | Step, s | Cold restore, s | Replay, s | Export, ms | Process CPU, s |
| ----- | --------- | ------: | --------------: | --------: | ---------: | -------------: |
| 1     | 5.0.0     |  27.262 |          32.943 |    31.101 |      280.9 |         111.36 |
| 2     | Candidate |  20.274 |          23.910 |    22.977 |      313.3 |          81.39 |
| 3     | Candidate |  20.038 |          23.544 |    22.524 |      307.4 |          80.04 |
| 4     | 5.0.0     |  27.786 |          31.418 |    30.473 |      287.7 |         109.90 |

Each fresh process advanced six people through 1,096 ordinary days with 26,304 timed receipts. The logs record day counts and elapsed time at 36 scheduled transaction boundaries. Intermediate states were not compared separately. Each final archive, including the accepted history, matched the 5.0.0 control byte for byte. Each cold restore reproduced the export and each replay verified. Cold restore means executing full native history against a parsed archive, after stepping in that same process. Process CPU includes setup, validation and all measured phases. The two-second budget applies separately to stepping and restore.

- Pair 1 used 74.37% of baseline stepping time, 72.58% of restore, 73.88% of replay and 73.09% of process CPU. The full workload criterion passed.
- Pair 2 used 72.11% of baseline stepping time, 74.94% of restore, 73.91% of replay and 72.83% of process CPU. The full workload criterion passed.

## Host operations

Each row pools the individual samples from two fresh processes per revision. Wall percentiles use nearest ranks. The four short-step cases follow three people through partial days, switches between fine and daily fidelity, an existing arm injury and an eighteenth birthday by the life-course clock. Units are milliseconds per call. The rightmost column flags the predeclared rejection rule. Both median wall and mean thread CPU must rise by over 10% in both orders to reject a host case.

| Operation       | Samples per revision |    5.0.0 p50 / p95 |    Trial p50 / p95 | 5.0.0 mean wall / CPU | Trial mean wall / CPU | Reject |
| --------------- | -------------------: | -----------------: | -----------------: | --------------------: | --------------------: | ------ |
| frames          |                4,800 |    0.2833 / 0.4548 |    0.2860 / 0.4799 |       0.3174 / 0.3157 |       0.3241 / 0.3222 | No     |
| minutes         |                1,200 |    3.3616 / 4.5550 |    3.2099 / 4.3118 |       3.4441 / 3.4068 |       3.3043 / 3.2751 | No     |
| batch           |                   20 | 87.5047 / 115.7848 | 84.8866 / 110.0642 |     92.7814 / 91.7441 |     89.7772 / 88.8017 | No     |
| day             |                   20 |  19.8732 / 24.5892 |  15.8572 / 22.7153 |     21.1570 / 20.8854 |     17.0103 / 16.7654 | No     |
| crowd           |                   20 |  40.6374 / 44.3614 |  35.2834 / 49.3464 |     41.7905 / 41.2722 |     37.5107 / 37.1163 | No     |
| decide          |                   20 |    1.3326 / 2.2805 |    1.4540 / 1.9595 |       1.4764 / 1.4588 |       1.5425 / 1.5121 | No     |
| decisionStep    |                  940 |    1.0960 / 1.7924 |    1.0447 / 1.6849 |       1.1901 / 1.1769 |       1.1261 / 1.1149 | No     |
| choices         |                   20 |  54.2450 / 73.0458 |  51.3963 / 63.3221 |     57.8254 / 57.0196 |     54.8886 / 54.1627 | No     |
| nativeSave      |                   20 |  11.1065 / 11.8453 |  10.5879 / 11.6140 |     11.1304 / 10.8874 |     10.6942 / 10.5505 | No     |
| copy            |                   20 |    5.3328 / 6.7865 |    5.1631 / 6.3150 |       5.6155 / 5.5580 |       5.4209 / 5.3643 | No     |
| fork            |                   20 |    0.3995 / 0.5882 |    0.3963 / 0.4905 |       0.4221 / 0.4228 |       0.4499 / 0.4404 | No     |
| restoreCopy     |                   20 |    3.1867 / 4.5797 |    3.1993 / 4.4212 |       3.3763 / 3.3462 |       3.3250 / 3.3153 | No     |
| replay          |                   20 | 90.3912 / 101.1999 | 86.4458 / 137.8079 |     92.9789 / 91.0892 |     97.8371 / 93.9258 | No     |
| nativeLoad      |                   20 | 91.6937 / 123.8825 |  86.5281 / 97.2644 |     94.3953 / 92.2261 |     88.9073 / 87.0349 | No     |
| restoreStepCopy |                   20 |    5.9109 / 6.7446 |    5.9603 / 6.6410 |       6.0606 / 5.9799 |       6.0696 / 5.9767 | No     |
| appendCopy      |                   20 |    2.1042 / 2.5210 |    2.0929 / 2.2560 |       2.1278 / 2.1184 |       2.0916 / 2.0869 | No     |
| agedFork        |                   20 |    0.6830 / 1.0296 |    0.6865 / 2.5994 |       0.8070 / 0.7319 |       0.9035 / 0.7402 | No     |
| agedRestore     |                   20 |  12.0180 / 14.5642 |  12.0353 / 14.7719 |     12.5631 / 12.3095 |     12.4611 / 12.3422 | No     |
| agedStep        |                   20 |    1.3055 / 1.5740 |    1.2981 / 2.0258 |       1.4217 / 1.4194 |       1.4659 / 1.4263 | No     |
| agedSave        |                   20 |   9.2521 / 11.3753 |   9.0143 / 11.6064 |       9.5998 / 9.5346 |       9.6389 / 9.5267 | No     |
| agedResume      |                   20 |  23.7772 / 25.1059 |  23.8067 / 25.2821 |     23.6352 / 23.2953 |     23.6177 / 23.3283 | No     |
| recentRestore   |                   20 |    2.7524 / 3.0077 |    2.7819 / 2.9421 |       2.8409 / 2.8337 |       2.7700 / 2.7584 | No     |
| recentStep      |                   20 |    1.2205 / 1.5631 |    1.1915 / 1.5913 |       1.2748 / 1.2680 |       1.2860 / 1.2833 | No     |
| recentSave      |                   20 |    4.0705 / 5.7217 |    4.0085 / 5.5502 |       4.4585 / 4.3952 |       4.5881 / 4.5387 | No     |
| recentResume    |                   20 |    8.2491 / 9.4415 |   8.1136 / 10.2947 |       8.6095 / 8.5182 |       8.6761 / 8.5997 | No     |
| partialDaily    |                  864 |    0.1768 / 0.5076 |    0.1800 / 0.4806 |       0.2430 / 0.2424 |       0.2404 / 0.2396 | No     |
| switchFine      |                  288 |    0.4061 / 0.6673 |    0.3874 / 0.6425 |       0.4116 / 0.4094 |       0.3944 / 0.3905 | No     |
| backDaily       |                  216 |    0.2545 / 0.5938 |    0.2563 / 0.6412 |       0.3057 / 0.3031 |       0.3102 / 0.3076 | No     |
| ageCrossed      |                  120 |    0.1921 / 0.4626 |    0.1807 / 0.4968 |       0.2542 / 0.2513 |       0.2497 / 0.2471 | No     |

## Regressions

- For median, 10 pooled readings increased. frames (+0.97%), decide (+9.11%), restoreCopy (+0.40%), restoreStepCopy (+0.84%), agedFork (+0.51%), agedRestore (+0.14%), agedResume (+0.12%), recentRestore (+1.07%), partialDaily (+1.77%), backDaily (+0.70%).
- For 95th percentile, 12 pooled readings increased. frames (+5.52%), crowd (+11.24%), replay (+36.17%), agedFork (+152.46%), agedRestore (+1.43%), agedStep (+28.70%), agedSave (+2.03%), agedResume (+0.70%), recentStep (+1.80%), recentResume (+9.04%), backDaily (+7.99%), ageCrossed (+7.40%).
- For mean wall time, 12 pooled readings increased. frames (+2.13%), decide (+4.48%), fork (+6.59%), replay (+5.23%), restoreStepCopy (+0.15%), agedFork (+11.96%), agedStep (+3.11%), agedSave (+0.41%), recentStep (+0.88%), recentSave (+2.91%), recentResume (+0.77%), backDaily (+1.47%).
- For mean thread CPU, 12 pooled readings increased. frames (+2.05%), decide (+3.65%), fork (+4.18%), replay (+3.11%), agedFork (+1.13%), agedRestore (+0.27%), agedStep (+0.49%), agedResume (+0.14%), recentStep (+1.21%), recentSave (+3.26%), recentResume (+0.96%), backDaily (+1.48%).

## Per-order sensitivity

Pair 1 compares runs 1 and 2. Pair 2 compares runs 4 and 3. Read each cell as the candidate’s percentage change from the baseline for median wall, p95 wall, mean wall and mean thread CPU in that order. Positive values indicate slower calls.

| Operation       |                                 Pair 1 |                                Pair 2 |
| --------------- | -------------------------------------: | ------------------------------------: |
| frames          |      +1.27% / +0.82% / +0.86% / +0.92% |    +0.76% / +10.48% / +3.40% / +3.19% |
| minutes         |      -3.29% / -3.95% / -3.19% / -2.97% |     -5.92% / -5.79% / -4.91% / -4.75% |
| batch           |      -3.01% / -5.03% / -3.87% / -3.68% |    -1.58% / -17.99% / -2.61% / -2.74% |
| day             |  -18.65% / +19.60% / -12.82% / -12.99% | -27.98% / -27.57% / -26.17% / -26.24% |
| crowd           |  -15.91% / -21.35% / -16.05% / -15.75% |    -7.67% / +25.97% / -3.88% / -3.87% |
| decide          |     -0.98% / +36.88% / +6.82% / +7.46% |    +6.03% / -14.48% / +2.23% / +0.03% |
| decisionStep    |      -7.04% / -6.14% / -7.36% / -7.12% |     -1.81% / -5.45% / -3.41% / -3.43% |
| choices         |     -6.46% / -13.31% / -6.95% / -6.73% |    -0.14% / -13.92% / -3.23% / -3.32% |
| nativeSave      |     -0.52% / -18.04% / -2.56% / -0.96% |     -6.16% / -5.11% / -5.26% / -5.15% |
| copy            |      -5.39% / -6.95% / -6.22% / -5.33% |    +0.75% / -11.31% / -0.68% / -1.62% |
| fork            |     -0.80% / -16.62% / -3.66% / -4.39% | -2.93% / +134.47% / +16.95% / +12.78% |
| restoreCopy     |      -1.81% / -7.52% / -2.07% / -0.98% |     +0.40% / -1.70% / -0.97% / -0.87% |
| replay          |      -4.36% / +1.13% / +1.81% / +1.39% |    -4.08% / +64.80% / +8.71% / +4.88% |
| nativeLoad      |     -5.62% / -21.49% / -7.32% / -7.50% |     -3.98% / -6.69% / -4.29% / -3.73% |
| restoreStepCopy |      +0.84% / +4.93% / +3.37% / +2.37% |    +1.70% / -17.11% / -2.96% / -2.41% |
| appendCopy      |     -3.53% / -11.17% / -7.30% / -6.95% |     +3.74% / +4.82% / +4.47% / +4.47% |
| agedFork        | +20.11% / +253.39% / +64.45% / +15.47% |  -5.77% / -68.70% / -26.88% / -11.73% |
| agedRestore     |     -1.75% / +10.07% / +2.89% / +3.30% |     -0.52% / -5.10% / -4.25% / -2.59% |
| agedStep        |     -3.57% / +28.70% / -0.84% / -0.98% |   +12.26% / +10.88% / +6.69% / +1.81% |
| agedSave        |      -3.75% / +0.23% / -0.01% / -0.48% |     -3.32% / +0.68% / +0.85% / +0.34% |
| agedResume      |      +2.29% / +4.63% / +1.46% / +1.45% |     -1.24% / -2.36% / -1.57% / -1.15% |
| recentRestore   |      +2.74% / +0.38% / +1.22% / +0.96% |    -5.18% / -24.14% / -6.02% / -6.09% |
| recentStep      |      -3.65% / +1.80% / +0.47% / +1.02% |    -3.37% / +16.44% / +1.29% / +1.39% |
| recentSave      |    -2.72% / -28.38% / -11.18% / -9.93% | +2.32% / +112.42% / +18.28% / +17.54% |
| recentResume    |     -1.51% / -17.02% / -5.59% / -4.86% |    -1.79% / +54.93% / +7.32% / +6.90% |
| partialDaily    |      +1.10% / -5.10% / -1.48% / -1.70% |     +1.78% / -7.19% / -0.67% / -0.61% |
| switchFine      |     -6.04% / -12.33% / -8.08% / -7.90% |     -1.58% / -1.21% / -0.09% / -1.21% |
| backDaily       |      -1.50% / +3.65% / -0.67% / -0.27% |     +3.71% / +4.77% / +3.51% / +3.15% |
| ageCrossed      |   -12.15% / -0.69% / -13.11% / -11.65% |   -2.87% / +31.35% / +10.93% / +9.30% |

The prespecified host criterion rejected no case. No statistical confidence intervals were estimated. These rows measure the isolated solver change. The stamped builds have separate runtime checks.

The criteria manifest was `95e5c77c9888adc18b4101e49c8077dd781b4c9c2a6b32d06ed7f365da3b61a2`. The raw evaluation digest was `5683fd38b2b5964fb973b7a9e8b37ac5c74a005fadc0028c9fd5c9e575f586e8`.

## Repeating this comparison

Use the [performance protocol](performance-5.md) and one shared Lab lease.
Run each arm in a fresh Node process with `HF_BENCH_SAMPLES=1`. Alternate
baseline, trial, trial, baseline for each command. Keep both source trees
unchanged during the comparison. Run the same drivers on both sides.

```sh
node scripts/bench-g7.ts child --mode full --archive "$out"
node scripts/bench-frontier.ts all 10
node scripts/bench-frontier.ts aged 10
node scripts/bench-transitions.ts
```

Use a different output file for every operation. For the three host
drivers, compare JSONL with [bench-compare](../scripts/bench-compare.ts)
in order 1, 2, 4, 3. The last driver uses the same four phases and six
scenarios as the private trial. It also checks two independent runs of
the warm-up scenario.

For exact comparisons in the experiment, both isolated source copies
retained the baseline identity. None of those runs are distributable.
Compare each archive with its own release when evaluating public builds.
A release stamp changes the hashes by design. Keep existing worlds
routed to their original engine. A host can roll back creation of new
worlds independently of that routing.

Before timing we required at least ten percent faster stepping in both
orders and lower cold restore, replay and total CPU in each. We rejected
any different recorded fixture result. A host operation failed if its
median wall time and mean thread CPU both rose by over ten percent in
both orders. The 8,868 timed calls per revision produced the same fixture
results. A short case records the final state hashes after the series of
steps. It does not compare a full intermediate state at every call.

## What changed

A numerical fit can share a sample of a moving body across many outputs.
Each output keeps its own tolerance, subdivision and work limit. The
needs solver still reads the earlier segment at a shared boundary.
A shallow freeze cannot establish a stable identity for a quartic with
mutable coefficients. Changing such a coefficient previously left the
old lookup valid. The [body](../packages/human/test/daily-body-projection.test.ts)
and [needs](../packages/human/test/daily-need-projection.test.ts)
controls include published fingerprints, work limits, a reference
calculation and mutation of the polynomial.

The three-year target is still open. Export alone rose 6.8–11.5%.
The p95 for forking an aged world went from 1.030 to 2.599 ms on
20 samples per revision, with opposite directions in the two orders.
Pin a latency-sensitive consumer to its tested runtime until it has a
paired measurement for its own workload.

## Local runtime and recovery

On build `110048a685684b2ecfc7b512243c948c2d9e5b2ebf638b5de78f75b9d59176f6`,
the source and packed runtimes matched on Node 26.12.0, Chromium
160.0.8195.19, WebKit 27.2 and local workerd with and without
`nodejs_compat`. The two browsers verified a module worker result,
refused damage and stopped a cancelled job. This checks local runtimes.
It does not measure Cloudflare CPU in production.

A private in-memory host restored four worlds at their own builds.
Eight incorrect routes failed. Removing a runtime left its checkpoint
intact. Putting it back recovered the world. Dropping the first write
and retrying reproduced the discarded continuation in all four cases.
A separate portable-person rehearsal preserved the hour of practice
in each of four admissions across the version boundary. Eight malformed
admissions left the destination unchanged. None of these tests requires
access to a player's save.

## Installed releases at each monthly boundary

The timing comparison above held the engine identity fixed. A second check used
**the installed modules with their own stamps**. Each process completed the same
six-person workload. It exported after every step. Each export recorded separate
SHA-256 digests of JSON for `initial`, `current` and the decoded `readRunHistory`
result. The writer line gives the version and build separately. Each writer must
restore its own final archive byte for byte and replay its own final full hash.

The complete 36-line evidence streams matched for both npm packages and the
5.0.1 GitHub release. The last line covered 1,096 days and 26,304 inputs.
The SHA-256 of each stream was
`461b53fbe782ed66d37c2a3d9275d79426b67bfa5eb7645e1ff18589094856be`.
A one-day control changed Yusuf's fourth meal from 0.5 food to 0.125.
The input count and initial digest stayed equal. The current and history
digests both changed. A consumer without a local installation failed before
stepping. Only the two sampled releases and this workload are covered.
The extra exports change runtime costs. The instrumented run reports
`acceptanceRun: false` and does not contribute to the speed measurement.

From the HF checkout with its pinned Node, run this in Bash. The [driver](../scripts/bench-g7.ts)
loads the installed entry and rejects fallback to an ancestor installation.

```bash
node scripts/suite-lock.ts -- bash -eu <<'CHECK'
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
for version in 5.0.0 5.0.1
do
  dir="$out/$version"
  mkdir "$dir"
  npm install --prefix "$dir" --no-fund --no-audit --ignore-scripts \
    --save-exact "@adam0white/human-framework@$version"
  node scripts/bench-g7.ts child --mode full --verify-consumer "$dir" >"$dir/check"
  grep -F "\"package\":\"@adam0white/human-framework@$version\"" "$dir/check"
  grep -F '"stage":"evidence"' "$dir/check" >"$dir/months"
  test "$(wc -l <"$dir/months")" -eq 36
done
cmp "$out/5.0.0/months" "$out/5.0.1/months"
shasum -a 256 "$out/5.0.1/months"
CHECK
```

## Supplemental body reuse and readout ordering

Keep the first solver. We tested per-cell body reuse and readout ordering together against that solver in four fresh processes (A, B, B, A). The reduced Child workload advanced six people over 1,096 days with 26,304 timed receipts per run. Each run logged 36 transaction boundaries. We checked initial data, final state and history, and matched one complete final archive per run byte for byte to HF 5.0.0 under the private comparison identity. We did not compare intermediate snapshots. Cold restore and replay were exact.

| Pair       |   Step | Cold restore | Replay | Export | Process CPU |
| ---------- | -----: | -----------: | -----: | -----: | ----------: |
| Run 2 vs 1 | -6.39% |       -4.56% | -7.68% | +2.13% |      -4.88% |
| Run 3 vs 4 | -3.52% |       -2.22% | +2.58% | -2.54% |      -0.60% |

Positive values indicate slower results. Run 2 vs 1 missed the 10% step reduction requirement (-6.39%). Run 3 vs 4 missed the 10% step reduction requirement (-3.52%). Run 3 vs 4 did not lower replay time (+2.58%). Export was diagnostic. Both solvers exceeded two seconds each for full stepping and cold restore.

All 29 shorter operations matched work and results. No operation exceeded +10% for both p50 and mean thread CPU in both orders. Pooled results included 13 p50 increases (largest `nativeSave` +3.94%, n = 20 per solver), 10 p95 increases (largest `restoreCopy` +16.36%, n = 20 per solver), 13 mean wall increases (largest `agedFork` +17.48%, n = 20 per solver), 13 mean thread CPU increases (largest `agedFork` +7.31%, n = 20 per solver). These pairs describe one Apple M4 running Node 26.12.0. No significance test was planned.
