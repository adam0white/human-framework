# Known prerequisites and the cost of time

Reviewed 2026-12-27. [Issue 6](https://github.com/adam0white/human-framework/issues/6) asks whether a person can take an enabling action and whether the value of time can change the decision independently of benefit and effort.

## Evidence

The [source-pinned Neighbours result](https://github.com/adam0white/concordia/blob/4e0fbf8fa71e2c31dd1a9fb8738ef42a02569815/neighbours/public/experiments/cart-choice-probe.json) is an observation of software. I read the JSON at that revision (SHA-256 `3b42374c276fdfd812ad14bdf73ea0c2f64410db95ab787021f47ac4dc1d399d`). It records HF 2.2.1, seed 42, round 302. Ravi could request access or start immediately. He did the work. Removing the goal changed his choice. Absence from a short list of retained alternatives says nothing about an unrecorded score. The two hypothetical offers with access granted had equal utility (0.5643). That comparison does not measure the value of requesting access. A later archived result carries HF 3.0.0 and a null opportunity. Keep the revision fixed. I did not rerun either town.

[Solway and Botvinick, 2015](https://pmc.ncbi.nlm.nih.gov/articles/PMC4577209/) study how people compare successive choices in reward trees. Their first figure illustrates why the best first reward can belong to an inferior route. [Guitart-Masip et al., 2011](https://pubmed.ncbi.nlm.nih.gov/21736459/) report that the experienced rate of reward explained variation in response times in a human reaction-time task. Access was limited to indexed text, including the first figure caption and the second abstract. Neither experiment estimates willingness to ask, household income or a waiting cost in these games. Sample-level uncertainty, reproduction and transfer remain unchecked. These are motivations for separating outcomes and duration. The coefficients below have no empirical calibration.

## Engineering choices

A person's known or received consequence connects an exact action, target and place to a possible successor. Unknown permission supplies no path. Access depends on successful action, stated chance, confidence and source reliability. An accepted request is still subject to the host's actual decision. The host must offer the successor separately. The goal owner discounts time until completion even when an hour has no known outside use.

An offer can now state `expected.forgonePerHour` in outside material units per hour (zero to one million). The person values this loss with the same scarcity and value weights as a direct material cost. The first attempt always occupies time. On each subsequent step, charge only the change from the previous cumulative cost to the new one, weighted by reach probability and the existing present bias. This includes blocked waiting. It avoids charging the first period twice or increasing the cost by splitting identical work. The host should omit the rate when it has no evidence, when someone can use all the time productively, or when the opportunity cost is already in the material estimate. This simple rate cannot describe partially occupied time or a schedule of outside wages. Forecasts have no financial side effects.

The separate host reader `comparePlans` explores a bounded set of explicit facts, consumable prerequisites, options and time windows. The host supplies a reward, a price of time and an outside option in comparable units. It can say to wait, decline, or ask for more search. It never issues a command. Do not add its scores back to the actor's utility. That would count the same benefits twice.

## Headless comparison

[Public Run test](../packages/human/test/route-cost.test.ts), same Ada, Bea, seed 7, offers, effort, clock and two-hour goal half-life. A five-minute request could enable an hour of work. Direct work takes two hours. Only the claim, opening time or forgone earnings vary.

| Known chance | Opens | Units per hour | Direct utility | Request utility | Actual request |
|---|---|---:|---:|---:|---|
| Unknown | Now | 0 | 0.7407 | 0.3703 | Work |
| 1 | Now | 0 | 0.7407 | 0.8552 | Ask |
| 0 | Now | 0 | 0.7407 | 0.3703 | Work |
| 1 | Next day | 0 | 0.7407 | 0.3703 | Work |
| 0.65 | Now | 0 | 0.7407 | 0.6854 | Work |
| 0.65 | Now | 1 | 0.5594 | 0.6219 | Ask |
| 0.65 | In an hour | 1 | 0.5594 | 0.4775 | Work |

The release test asserts the choices, attendance of costs only when reached, and identical replay. [Planning controls](../packages/human/test/experience.test.ts) remove a prerequisite, delay an opening, and permit refusal. This is a comparison of mechanisms. It supplies no preferred answer for Ravi and no estimate of human behaviour.
