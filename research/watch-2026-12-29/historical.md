# What the December 27 records establish

**Retain ordinary time in Watch.** The original acceptance rule required
maximum absolute error at most 0.05 for every retained skill. One excess is
enough to reject a schedule. The printed Watch and HF records establish
that result without a simulation.

| Seed and person | Ordinary | Trial | Difference | Smallest difference allowing for rounding |
| --- | ---: | ---: | ---: | ---: |
| 3, Idris | 0.68982 | 0.74739 | 0.05757 | 0.05756 |
| 3, Samira | 0.70173 | 0.75894 | 0.05721 | 0.05720 |
| 11, Idris | 0.68830 | 0.74715 | 0.05885 | 0.05884 |

Each five-place reading permits half a unit in the last place. Subtracting
one full unit from each difference still leaves every case above the limit.
The [arithmetic](historical.json) also verifies the reported dawn failures,
the 206 differences among 402 paired resident-days, and the last practice
date as the largest **reported** contribution in all three decompositions.

These checks use the published readings and rounded decompositions. They
cannot repeat all six orders of substituting raw skill fields. The printed
craft and sling gaps omit the other competing scores, so they cannot
independently establish which action would win a new choice. The archived
hashes can check a candidate save if the original inputs become available.

Keep the seed 11 sleep correction separate. Its 78 differences on 135 days
include the recovered observation absent from the original comparison of
82 differences on 134 days. It still missed the skill criterion.

## Sources

- HF `docs/time-passage.md` lines 140–147, 218–223, 256–276 and 280–294
  give the rule, readings, attribution, table and original decision. Lines
  339–368 document the separate sleep correction.
- Games `games/watch/docs/time-passage-2026-12-27.md` lines 15–22, 31–37,
  79–97 and 99–104 give the paired counts, first gaps, rollback, private
  development build and digests.
- The [recipe](README.md) names each input and prints the independent
  [checks](historical.mjs). These are separate from the [December 29
  single-case study](watch-samira.md).
