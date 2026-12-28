# Comparing several routes at one decision

On 28 December 2026, a full-resolution Exile comparison measured 48,000 game
ticks per build. With the [5.1.1 engine](resident-throughput.md), 66 ticks
took more than 50 ms. With the change below, 22 did. Every HF input and
result, the world and the private actor checkpoints matched at each dawn.

## What took time

A trader can weigh three jobs that begin with the same work. In this
example loading takes 15 minutes. The walks require the same effort and
attention, but finish at different times. HF forecasts the physical cost of
each option before choosing. The offers can differ in pay, risk, destination
and other consequences.

An instrumented baseline attributed 701 of 753 ms of opening HF time to
these forecasts. All six subsequent HF calls over 100 ms included them,
with 677 of 790 ms in forecasts. A tick can include several HF calls. The
timings below come from separate runs without the profiling hooks.

## What can be shared

The [decision](../packages/human/src/cognition/cognition.ts) owns a
[comparison](../packages/human/src/prospection/forecast.ts) for one person
at one clock. The [body solver](../packages/human/src/body/body.ts) checks
the exact effort, attention and sleep mode on every leg, and the duration
of each preceding leg. Only the last duration may vary. A different load
discards the previous checkpoints. Each alternative keeps its own labels,
endpoint, extrema and price in the decision.

The solver records at most 64 temporary checkpoints, one per 24 complete
cells of the final leg. A physical change can stop a cell early. Both
routes must include the full interval searched for that change. A search
clipped by the earlier endpoint cannot supply a checkpoint. The solver
recomputes the last cell at the requested horizon and counts the work
already done, including rejected numerical trials. These checkpoints
expire after the decision. They never enter a person's history or a save.

The [regressions](../packages/human/test/forecast-reuse.test.ts) shorten,
extend and relabel the same route array, change the preceding work, cross a
physical boundary, switch sleep mode and check both sides of the numerical
limit. Deliberately omitting the earlier work count made the refusal test
fail. A separate reference comparison against the original solver covered
522 queries on 18 initial bodies. All 954 reported spans and 54 refusals
matched, including which of hunger, thirst, fatigue or sleepiness peaked.

## Reproduce the public API workload

Run these from the repository root under the local suite lock. For a
comparison, use the same [benchmark](../scripts/bench-frontier.ts) with both
engine sources.

```sh
node scripts/bench-frontier.ts routes 4
node scripts/bench-frontier.ts residents 3
```

Six adults each consider three bookings and a break. The stated walks
last 6, 7½ and 9 hours. The host settles the chosen 15-minute actions
and offers the next decision. The predicted walks remain forecasts.
Each run checks 12 starts, 6 completed actions and a full archive replay.
The resident control has 14 people and different initial effort on every
work option. Construction, warm-up and replay fall outside measured calls.

## Game measurements

Node 26.12.0 on an Apple M4 ran two frozen Exile host fixtures, each from
a fresh process for two days at 6,000 ticks per day. Hearth seed 11 had
21 active people and six player seats. Road seed 1 had 27 active people
and one seat. Both included the same six travelling workshops. The order
was baseline, candidate, candidate, baseline. Each build therefore ran
eight days, including four cold openings.

| Measurement                            |  5.1.1 | Candidate |
| -------------------------------------- | -----: | --------: |
| Mean first deliberation, wall ms       |  312.3 |     171.0 |
| Total thread CPU including openings, s | 37.648 |    34.268 |
| Total thread CPU after openings, s     | 36.418 |    33.596 |
| Wall time including openings, s        | 38.043 |    34.628 |
| Ticks over 20 ms                       |    377 |       362 |
| Ticks over 50 ms                       |     66 |        22 |
| Ticks over 100 ms                      |     18 |         1 |
| Mean of daily maxima, ms               |  140.0 |      89.5 |
| Longest tick, ms                       |    172 |       112 |

Opening deliberation follows actor construction and precedes the first
tick. Timed work includes digesting HF calls. Dawn checkpoint comparisons,
rendering, network and storage lie outside the measurements. A 20 Hz host
has 50 ms per tick. Some ticks still exceeded that budget. The results
describe these two local fixtures and give no server or phone capacity
guarantee.

Each build made 7,390 HF calls and 9,292 decisions. The table shows one of
the two repetitions. All four runs matched the full SHA-256 digests. Each
column below shows 12 hex digits. Calls cover ordered inputs and complete
results. Copies include the outstanding host requests and private runs.

| People | Day | Calls | Decisions | HF stream      | World          | Copies         |
| -----: | --: | ----: | --------: | -------------- | -------------- | -------------- |
|     21 |   1 |   825 |     1,068 | `e1877b039c0f` | `0ba4c991ae8c` | `5837052b11cb` |
|     21 |   2 |   812 |       979 | `d0f660049699` | `00fb71c36cbb` | `8db5f9c4946d` |
|     27 |   1 |   959 |     1,331 | `9422431efea4` | `321d53001901` | `6f8876f183f5` |
|     27 |   2 | 1,099 |     1,268 | `f77da5abcf32` | `adedaef6db36` | `766ca13c0996` |

The baseline uses source from `a22e4b4e`. The comparison held the generated
engine identity fixed in both source trees. Published packages identify
themselves separately. This test does not establish cross-release save
compatibility. Exile's own host and content can also change independently.
