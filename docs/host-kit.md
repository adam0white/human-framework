# Host kit for HF 5

A player offers advice. A person chooses. The world can still refuse a request or report a failure.
Keep the three records distinct. The [workshop](../packages/human/examples/host-loop.ts) uses the
[transactional driver](host-starter.md). The [minimal host](../packages/human/examples/minimal.ts)
handles the boundaries itself. Run `npm run examples` to try both.

This guide replaces the [earlier person-loop recipes](https://github.com/adam0white/human-framework/blob/5cea4c3325198f6ea936d8f636fd53d4bd8c3a8a/docs/host-kit.md).
Import from [public entry points](api.md). Use integer milliseconds throughout.

## Declare travel and setup cost

Place names have no inherent distance. A host measures the route, decides whether it is open,
and includes time and physical demands in the offer. If changing conditions matter en route,
make travel its own choice. Offer the next leg from the actual landing.

```ts
import type { Offer } from '@adam0white/human-framework';

function trip(base: Offer, place: string, minutes: number, effort: number): Offer {
  return {
    ...base,
    id: 'water-' + place,
    place,
    durationMs: minutes * 60_000,
    demands: { ...base.demands, effort },
    expected: { ...base.expected, needs: { water: 0.6 } },
  };
}
```

The [water control](../packages/human/test/host-kit.test.ts) starts with identical destinations
apart from their names. Their scores tie. The costly route takes 150 minutes at 0.5 effort.
The shorter one takes 30 minutes at 0.1. Its lower effort raises its relative utility.

## Charge for a longer stint

Effort is intensity. Duration controls the length of exposure, the end time and which commitments
a person can still meet. Charging five times the physical effort also changes the body. If a longer
job instead costs the person an outside earning opportunity, put the rate in
`expected.forgonePerHour`. Use the same material units as `expected.material`.
Time spent waiting on a contingent route counts only when the route reaches that wait.
The [seven route choices](../research/opportunity-cost.md) include uncertain permission.

## Measure work against needs

Follow the `decision` event's `decision.considered` list. Each item holds a utility,
a possible veto, and the signed terms that contributed to the score. Group the terms by source.
A specific need, the material forecast and progress toward a goal can all support one option.
Goal credit arrives only through a real receipt. A wage forecast never changes a balance.

To ask whether the wage changed the proposal, replay the decision at its zero-based index.
The returned `boundary` gives the actual choice, the alternatives, scores, vetoes and random cursors.
The second scoring pass keeps the alternatives, eligibility, draw and all other terms.

```ts
import { probeChoice } from '@adam0white/human-framework';

const check = probeChoice(archive, 0, { sources: ['material'] });
if (check.ok) {
  const { boundary, without, changedProposal, removedTerms } = check.value;
  console.log(boundary.selection.proposed, without.proposed, changedProposal, removedTerms);
}
```

`decidedBy` explains the largest separating contribution or the role of inertia. Several terms
may be necessary together. Remove a group of up to 32 sources in a single call.
Use `{sources: [], inertia: true}` to test the switching bonus alone. The command and
insistence rules apply after the proposal. To compare actual decisions after a change
to the inputs, fork before the decision, drive both branches, then use
[`compareChoices`](decision-evidence.md). These results can contain private information.

## Write community bookkeeping back

Use the same opaque run through successive calls. On `world-required`, stage changes against
a private copy of the host ledger. Resolve every request at its `boundaryAt`. Echo its id and hash.
Check the world revision. Only publish after HF admits the whole receipt batch. Continue until
the target clock has been reached with no outstanding requests. A refusal leaves the previous
world and the live run available for retry. Keep host effects idempotent by request id.
The [failure control](../packages/human/test/host-loop.test.ts) interrupts a job and fails the
second half of a turn before retrying.

A complete save needs the matching world and HF state. A host can record its JSON in
`worldChange.hostState` or atomically commit its own versioned state beside an HF archive
or journal head. Persist the matching pending orders, delivery queue and inventory reservations.
Keep a journal's opening and all chunks. The archive's recent receipt lists alone cannot
reconstruct old orders. For a trusted local save, read [copy and audit](../packages/human/README.md#verify-a-whole-copy).

On a change of engine, open old evidence with its own build. Project only the people whose
next chapter has a declared mapping. Check the cast, action, place, clock and norm mappings
before opening the next world. The receiving host owns the new community and its inventory.
Keep the source chapter available after any refusal.

## Feed residents during a week

Advertise available food and water through `expected.needs`. Once the person chooses, reserve
real stock at start. At a terminal receipt send only measured consumption through
`outcome.actual.consumed`. To supply an independent meal send a `body.received` input with
a unique `evidenceId` and a `consumed` receipt naming the actual `actionReceipt`.
Use one route per meal. Clamp the inventory before settling the receipt. Never infer consumption
from an advertisement, an intention, or the passage of time. Send the next offers with a new
revision after a shortage changes availability.

When a whole group followed a known routine with stable daily supplies, the host can declare
[whole days](time-passage.md). A shortage, a decision, uncertain work or an emergency requires
ordinary time. Always retain the last committed world for a retry if the declaration fails.

## Resolve a chosen gift in the host

The [gift control](../packages/human/test/host-gifts-and-work.test.ts) checks conservation,
a partial handover, empty stock and an interruption. Reserve against actual current stock.
On completion recheck the recipient and the quantity. Debit and credit exactly the amount
that moved. Issue observations separately for each person who could receive them.
Only an attended observation can establish the recipient's knowledge. Pass a stable `deedId`
when witnesses later describe the same act.

For a meeting, use mutually available times from `matchAppointments`. A host can use
`speak` and `heardSpeech` to keep receipt and consent distinct. Keep the complete negotiation
in the host's private save. Recheck terms, escrow and physical availability at settlement.
[Schedule two people and record their promises](../packages/human/examples/host-projections.ts).

## Adopt a bounded goal from perceived damage

Attach the `prospect` to a percept received by the person. Match the person's sight, the readability
of a sign and their knowledge of its language. Wait for `observation-attended`. If the actor accepts
the task, use `agenda.requested` with `adopt-task`. On each completed step report progress through
`actual.observedProgress`. If someone else repairs the bench, the host may send `abandon-goal`.
A failed action alone earns no work credit.

### Prospect identity when a world resets

Retain the prospect id for the same undertaking through a setback. Restoring an earlier high
does not earn fresh progress. A new undertaking needs a fresh id even if it has the same action
and place. Identity alone does not keep an abandoned goal active. The
[reset controls](../packages/human/test/reset-prospect-recipe.test.ts) cover a repeated high,
a genuine new high, another undertaking, staleness and a completed task after restore.
