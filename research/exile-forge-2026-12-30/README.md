# What did Tam’s lesson change?

The axe and hammer were identical. The difference showed up in a knife.
The [homepage comparison](../../apps/site/src/home/Workshop.tsx) uses
three selected pairs of Exile 2.3 runs with HF 5.2.0. Each pair starts
from the same novice, materials, seed and workshop offer. In one run
Tam helps with the hammer. The traveller makes the next two tools alone.

| World seed | Hammer damage | Axe damage | Knife after solo practice | Knife after Tam’s lesson |
| --- | --- | --- | --- | --- |
| 1 | 42 | 25 | 17 | 20 |
| 3 | 42 | 25 | 17 | 17 |
| 11 | 42 | 25 | 20 | 20 |

These examples show three possible outcomes. Counting the changed knives
would give a misleading estimate of how often guidance makes a difference.

## How Exile uses HF

Tam can guide one traveller at a time during a shift at Cinder Mine.
Another can ask when the bench is free. Each traveller can earn the
lesson once. Here the novice spends two timber, three iron and one
charcoal either way. Exile determines the hammer’s quality at payment.
It checks whether the pair stay at the forge for 36 ticks. If either
leaves early, the traveller keeps the hammer. The remaining work can earn
ordinary practice while the traveller is active. The host reports
instruction to HF only after the two finish together.

On both branches the first job yielded 518,399 milliseconds of practice,
displayed as nine game minutes. HF’s skill reading moved from 0.180 to
0.182970 alone or 0.185932 with guidance. The UI shows time and the
benefit, keeping the internal readings private.

The lesson credited Craft at tick 37, when the hammer was ready. The
solo run credited it at tick 125. Both travellers waited until tick 125
before making the axe. Starting the next job immediately would give the
solo novice no Craft bonus yet.

Exile rounds that reading to thousandths. Let `d` be the increase over
180 in those units. For a new recipe without Tempering, the extra term
in the grade calculation is `0.48 × d / (d + 26)`. Under a uniform 32-bit
draw, 213,267,341 values out of 4,294,967,296 yield grade II alone
(4.97%). With guidance 386,547,056 do (9.00%). The draw for a specific
seed and crafting history repeats. In world 1 the knife draw was 0.925228.
Grade II adds three damage.

## Reproduce

In the Games repository at the Exile 2.3 release, run
`node --test scripts/exile-forge.test.mjs` with Node 26.12.0. The “same
hammer” test stages the novice at the mine on Hearth with a kiln and
Bloomery. It forks at tick 1, waits for both practice updates at tick
125 and makes the knife at tick 161. The assertions include time,
materials, XP, coins, the grade and damage of each tool. The same file
checks an interruption on the final tick and a separate journey where
the player earns the lesson.

In `experiments/exile/`, see `hf/forge.js` for the offer, `hf/travellers.js`
for settlement, and `frontier/training.js` and `frontier/progress.js` for
the effect on equipment. For a small standalone host, try
[Rowan and Senna](../../packages/human/examples/README.md#fifteen-minutes-at-the-ferry).
