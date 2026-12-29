# Which lesson settled after the builder stopped?

Cancelling the field job one tick before completion earned **zero Building practice**. The traveller still saw **1 minute of Craft**. A paid bake used the freed tick. HF 5.2.0 reported 14,399 ms of completed Craft practice. Exile displays at least one minute for any positive duration.

On Hearth, seed 1, one traveller chose Mara’s grain at tick 0. At tick 69 the traveller baked once and started fitting three wood to a field. Both branches began with the same tick-124 save. One finished the job. The other stopped it, advanced one tick and started it again.

| At tick 125 | Finish | Stop |
| --- | ---: | ---: |
| Wood in pack | 1 | 4 |
| Wood fitted | 3 | 0 |
| XP | 19 | 11 |
| Building practice, ms | 806,399 | 0 |
| Craft practice, ms | 0 | 14,399 |
| Craft ticks still queued | 36 | 35 |

The retry fitted the wood at tick 181. Building practice was still pending then. By tick 250 both branches showed 13 minutes of Building and 9 of Craft. Exact totals differed. The first span reserves 1 ms to close. Later spans reserve another 1 ms to open. Splitting the bake across windows added a span.

| Through tick 250 | Finish | Stop and retry |
| --- | ---: | ---: |
| Building practice, ms | 806,399 | 806,398 |
| Craft practice, ms | 518,398 | 518,397 |
| HF 5.2.0 learning receipts | 2 | 3 |

**Keep each receipt with its own run and accepted step.** The first work outcome had the same person and evidence ID in both branches. Its skill changed. Substituting the other branch’s receipt failed the comparison with the accepted outcome. Substituting both the outcome and receipt failed the comparison with inspected skill time.

Keep Exile’s tick for the player’s chronology. Both commands occurred at 29,793,600 ms on the world clock. The first HF receipts ended at 29,606,399 ms for Building and 28,814,399 ms for Craft. Exile packs work at the start of the half-hour window in `hf/travellers.js` (`finish`) and `hf/traveller-clock.js` (`reflect`). These timestamps describe allocated practice time.

The [measured results](interrupted.json) match on HF 5.1.3 and 5.2.0 for the owner’s projection and all nine practice counters. HF 5.1.3 emitted no learning rows. Each branch matched its own uninterrupted run on final snapshot hash, observed outcomes and receipts. This tests a local Exile cancellation before HF receives any Building outcome. The [HF unit tests](../../packages/human/test/learning-receipts.test.ts) cover failures and interruptions inside HF. This study did not use live clients or open a save in another engine.

Use the [baker study’s prerequisites](README.md#reproduce) and run from this directory. The driver checks the same module hashes. Only the report goes to stdout.

```sh
node interrupted.mjs "$GAMES" "$HF/packages/human/dist" | cmp - interrupted.json
```
