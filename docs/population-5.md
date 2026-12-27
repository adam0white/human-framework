# A year of work partners

## Registration, 2026-12-27

This is a new paired test of two parts of HF 5. The [full-body village](https://github.com/adam0white/games/blob/main/lab/docs/lab/experiments/ant-farm-of-people-2026-10-25.md) took almost 499 seconds for one seed in October. Its 60-second result stands. The next engineering question is whether holding real relationships affects who meets and whether a persistent structure appears under a cheap matching policy.

Before the first population run, fix seeds 7, 19 and 43. Give 200 adults a year of 365 daily opportunities each. Nobody starts with a tie or special role. Ages are independent uniform integers 20–79. Each day shuffle everyone. Half ask for help and half offer it. Each can name four people on the other side, using opposite circular offsets so that opportunities are mutual. Rank by the social terms for helping or taking part, plus a fresh preference in [0, 0.12) per directed opportunity. Decline negative totals. Use `matchAppointments` for one mutually acceptable partner at most. Score rankings before resolving any meetings.

Each partnership exchanges one hour of shared work. With 90% probability the effort succeeds and each helps the other. Otherwise, both experience a conflict. The uniform is fixed by seed, day and the applicant's identity before matching. Use the social owner's effects, active capacity of 80 and daily relationship decay. In the control arm omit the social term from **rankings**. Both arms learn from the interactions they actually have. A control that erased the measured ties would guarantee zero detections. Reverse which arm starts on seed 19. Hash the exogenous calendar and outcomes separately. An exogenous mismatch invalidates the pair.

Retain only role-free social state and the two graph readings. This test fixes the population. It exercises neither individual work physiology nor survival, family, free speech or a whole run's decisions. The assignment rule is authored by the host. A planned appointment does not settle any real-world work. This is a mechanism experiment.

Preserve the earlier social thresholds exactly. At days 335 and 365 find maximal triangles (no fourth common neighbour) with affection ≥0.35 and trust ≥0.60 in all six directions. Require at least two disjoint persistent triangles and a margin of at least two persistent triangles over control. Alternatively, count elders aged ≥60 with incoming trust ≥0.70 from at least 20 people, or mutual feuds with affection ≤−0.30 and trust ≤0.30. For either alternative require at least one additional persistent identity over control. A person, pair or triangle must pass at both readings. Require the same criterion on two seeds. Check the classifier on overlapping triangles, four-person cliques, thresholds, asymmetries and changing identities before interpreting its output.

Stop on any incomplete arm at 60 seconds, checked after each day. No time exclusion for setup or graph measurement. Validate timing and the social result separately. Report negative results with positive ones. Neither result can replace a whole-body run or predict real people.

## Paired result

HF 5.0.0 build `e26d24ee`, Node 26.12.0, Apple M4. Run
`node scripts/bench-population.ts` once under the shared suite lock. Each pair
had matching calendar digests and distinct outcome digests. Counts below
show ranking by social history followed by the control.

| Seed | Work pairs      | Conflicts     | Persistent maximal triangles | Trusted elders | Time (ms) |
| ---- | --------------- | ------------- | ---------------------------- | -------------- | --------- |
| 7    | 33,507 / 34,352 | 3,356 / 3,433 | 536 / 5                      | 4 / 0          | 434 / 487 |
| 19   | 33,618 / 34,381 | 3,412 / 3,446 | 570 / 8                      | 5 / 0          | 367 / 442 |
| 43   | 33,560 / 34,377 | 3,355 / 3,454 | 590 / 1                      | 4 / 0          | 353 / 434 |

All three pairs passed both the triangle and trusted elder criteria. Both
arms had zero persistent feuds. Each history arm had at least two disjoint
triangles. Other triangles can share members. A triangle means the same
three people qualified at both readings. Their membership on intervening
days is unknown. Age never affects the rankings. These counts cannot
establish a preference for older people.

The control made 103,110 appointments. Learning made 100,685, down 2,425
(2.35%). Across both arms about one appointment in ten produced a conflict,
as expected given the supplied outcome draw. Under this matching rule,
ranking by social history increased repeated strong ties at a cost in
accepted work. Each final JSON social state for the 200 adults occupied
3.01–3.05 MB. A single repetition per arm supports a budget check.
It cannot resolve small differences in speed.

[Scoring](../scripts/population-metrics.ts) and
[controls](../scripts/population-metrics.test.ts) keep identity and
direction across the two readings. The other full-year experiment used
ordinary decisions and a different social intervention. Its runtime and
social results stand separately.

## Annual workshop registration, 2026-12-27

For a separate capacity check use 200 full actors in one run, seed 7.
Give them 365 provisioned days of sleep, work and pottery practice in
twelve blocks. Between blocks deliver actual, paired evidence of work
together to each living person with a partner. Use one ordinary second
per meeting for delivery, twelve in total. Preserve mortality. On a
death omit the deceased person from subsequent meetings and routines.
Require at least 190 survivors, correct practice and clock for every
survivor and exact replay. Include creation of all people, meetings,
every step and inspection in the 60-second simulation budget. Stop at
the first over-budget block. Measure save and replay separately.
This tests the cost of a host-specified routine and social evidence in a
complete actor. It leaves food choices, partner choice and free time
outside the intervention. It cannot establish ordinary-time performance.

## Annual workshop result

On the same Apple M4 and build, the
[annual workshop](../scripts/bench-workshop.ts) finished in **30.895 s**.
All 199 survivors reached 31,561,212,000 ms with 365 days accounted for
and exactly 365 hours of pottery practice each. The host received 150,112
events. All 2,378 social reports applied exactly once. One actor died.
The remaining unpaired worker rotates when the number of workers is odd.
Every survivor retained a tie to every assigned partner. The [measurements](population-5-results.json) include raw digests and CPU times.

| Part                          | Wall seconds |
| ----------------------------- | -----------: |
| Admit people                  |        0.042 |
| Twelve blocks of routine work |       29.817 |
| Twelve ordinary exchanges     |        0.866 |
| Final inspection              |        0.156 |
| Export                        |        0.665 |
| JSON encode                   |        0.031 |
| Verify by replay              |       34.460 |

The archive occupied 15,796,048 bytes. Replay reproduced the full digest
`accf2542e221b67ddb30c8ca93b85bd4c6ec155dc4b75f82affa8b5dcccc41bd`.
Peak RSS for this process including verification reached 2,780,528 KiB.
All measured phases together took 66.04 s. Keep this workload on
a machine with room for that peak. The Exile room uses a much smaller
[resident workload](performance-5.md) and measures its own turn times.

From the HF checkout, run the following on the shared host. Add
`--smoke` after the script for the four-person one-block fixture.

```sh
node ../games/lab/scripts/suite-lock.ts -- node scripts/bench-workshop.ts
```
