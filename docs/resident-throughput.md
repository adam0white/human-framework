# Active residents in HF 5.1.1

The candidate preserved all 5,222 decisions in six simulated Exile days.
The check compared entire HF input and result streams, the game world and
the private recent copies at each dawn. It covered ordinary, fine-resolution
steps with actual jobs and interruptions. No host declared a routine on a
person's behalf.

## What changed

- [Body](../packages/human/src/body/body.ts) reuses an immutable fit when a
  later probe visits the same partial cell. A complete cell has no remaining
  interval. The solver can release its new readouts after the proposal. In one
  14-person day, a second table serialized about 41 MB of coefficients and
  anchors for 12,735 lookups without a hit. Identity lookups already covered
  13,973 repeated visits. The second table is gone.
- [Needs](../packages/human/src/needs/needs.ts) still samples every relevant
  body path and respects every breakpoint. Only fully frozen segments can
  supply identities for shared fits. The [control](../packages/human/test/daily-need-projection.test.ts)
  changes a coefficient beneath a shallow freeze.
- At a clock that has already been reached, the [scheduler](../packages/human/src/run-advance.ts)
  can check crisis pressure using the actual decayed emotion anchors. It still
  examines elapsed onsets, thresholds and sleep transitions. A deliberate
  change to use mood alone failed the [distress control](../packages/human/test/run-hazard-cache.test.ts).
- A [body forecast](../packages/human/test/body-forecast.test.ts) keeps its
  detached endpoint between numerical cells and reads a shared, immutable
  context. The solver retains the same sample counts, limits and refusal paths.

## How to reproduce the framework test

From a checkout with Node 26, run these commands under the shared suite lock
on the lab machine. Use the same benchmark scripts in both checkouts.

```sh
node scripts/bench-frontier.ts residents 4
node scripts/bench-frontier.ts all 3
```

The [resident workload](../scripts/bench-frontier.ts) gives 14 people
different bodies and traits, a named emotion and twelve choices each.
The four work options include the expected walk home. The host accepts
and resolves their chosen actions until minute 29. Each run starts 84
actions, completes 70 and leaves one open per person. It also replays the
full archive outside the timed interval. The separate
[experience benchmark](../scripts/bench-residents.ts) exercises the smaller
stateless entry point.

## Measurements on 28 December 2026

Node 26.12.0 on an Apple M4 ran the baseline, candidate, candidate and
baseline in that order. Each invocation used a fresh process. Every control
and sample matched, including accepted history and current-state digests,
across residents and the seven existing `all` workloads.

| Workload               | Samples per version | 5.1.0 mean thread CPU (ms) | Candidate (ms) | Change |
| ---------------------- | ------------------: | -------------------------: | -------------: | -----: |
| Residents              |                   8 |                    238.115 |        187.761 | −21.1% |
| Frames                 |               1,440 |                      0.315 |          0.309 |  −1.9% |
| Minutes                |                 360 |                      3.079 |          3.059 |  −0.6% |
| Batch                  |                   6 |                     78.969 |         68.178 | −13.7% |
| Day                    |                   6 |                     18.559 |         15.760 | −15.1% |
| Crowd                  |                   6 |                     34.724 |         25.322 | −27.1% |
| Choices                |                   6 |                     50.274 |         48.909 |  −2.7% |
| Restore, step and copy |                   6 |                      5.577 |          5.849 |  +4.9% |

Resident CPU fell by 18.7% and 23.6% in the two orders. Mean elapsed time
fell from 239.749 to 188.780 ms. These resident timings exclude construction,
archive export and replay. The small `restoreStepCopy` regression also
appeared in both orders. The minutes result changed direction between pairs.

## Exile comparison

A frozen development host ran 6,000 ticks per day. Hearth seed 11 with
six seats exercised the eight work posts and six travelling workshops.
Road seed 1 with one seat exercised seven civilians and six guards in
separate runs, then all 27 people together. The thirteen-person case isolates
the additional groups for measurement. The full Road host runs all three
groups on the same valley clock.

Repeating day one in the same order gave these means over two processes per
version. The measurements include the host and digest instrumentation.
The largest tick still exceeded a 50 ms frame in both larger groups.

| Actors | 5.1.0 thread CPU (ms) | Candidate (ms) | Change | Mean peak tick elapsed (ms) |
| ------ | --------------------: | -------------: | -----: | --------------------------: |
| 14     |               3,697.5 |        2,992.5 | −19.1% |               340.0 → 323.0 |
| 7 + 6  |               2,223.5 |        1,769.0 | −20.4% |                 37.5 → 37.0 |
| 27     |               5,769.0 |        4,579.5 | −20.6% |               334.5 → 290.5 |

Each of the 4,165 calls contributed the JSON encoding of its input batch
and complete public step result to a SHA-256 digest in execution order.
At dawn the host also hashed the world and the paired recent actor images.
All 18 digests matched in full. The table shows the first twelve hex digits.

| Actors | Day | Calls | Events | Decisions | HF stream      | World          | Private copies |
| ------ | --: | ----: | -----: | --------: | -------------- | -------------- | -------------- |
| 14     |   1 |   505 |  3,976 |       704 | `1b2fd27ce0e4` | `32b43a9532b1` | `06bbcb1bdd0d` |
| 14     |   2 |   439 |  2,800 |       616 | `a38747f82847` | `a734a4edfc4c` | `845ed8102bee` |
| 7 + 6  |   1 |   506 |  3,081 |       660 | `e262f7827b17` | `0fa6676c83de` | `b0d3d81c66c4` |
| 7 + 6  |   2 |   657 |  3,190 |       643 | `1e3b0ff21f1b` | `f71e9e9c37b2` | `d92c2da4eeb6` |
| 27     |   1 |   959 |  6,275 |     1,331 | `9422431efea4` | `321d53001901` | `6f8876f183f5` |
| 27     |   2 | 1,099 |  6,064 |     1,268 | `f77da5abcf32` | `adedaef6db36` | `766ca13c0996` |

The baseline was 5.1.0 at `29754a32`. Both private comparisons held the
engine identity fixed so an identity change could not mask a change to
simulation state. The candidate source matches build `891b5a5b4e0e`
except for that generated identity. Released builds carry their own stamps.
Replaying or importing a different release's private copies is outside this
test. The game host can also change independently. Its measurements exclude
network latency, rendering and durable storage.
