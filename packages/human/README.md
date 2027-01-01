# @adam0white/human-framework

HF is a TypeScript library for simulated people in games and headless simulations. Your world offers
possible actions. Each person weighs needs, habits, duties, goals and suggestions, then chooses.
A player can suggest an action. The person can defer or refuse it.

HF 5 uses utility scoring and seeded randomness. The engine has no runtime dependencies.
Each person has the same faculties and can have different premises. The simulation stores plain JSON.
Its parameters describe game behaviour. They have no clinical or predictive validity for real people.

Start new runs in 5.3.1. Open an old archive with the build that wrote it. Use an explicit portable-person
projection to carry bounded knowledge into a new world. Keep the original archive. A portable person
cannot resume an old run or transport the host world. See the
[migration notes](https://github.com/adam0white/human-framework/blob/main/CHANGELOG.md).

## New in HF 5

| When you need to                                                      | Use                                                                                                                             |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Estimate how a resident might respond to work between visits          | The independent [experience projection](#experience-between-visits)                                                             |
| Change a complete actor’s actual evidence and next choice             | A host `experience.received` input, then the usual offer and decision                                                           |
| Weigh waiting against another job                                     | `Offer.expected.forgonePerHour` in the same units as the material forecast                                                      |
| Gate a job by both skill and a current licence                        | `demands.skill` and `requiresCredential` on the offer                                                                           |
| Check the effects of changing an opening or decision                  | [Compare two runs](#compare-two-runs)                                                                                           |
| Read a public reserve, loss or reputation from the simulation         | `inspect` with the host perspective and the `community` selection                                                               |
| Author commitments from a calendar or held norms                      | Pure functions under `@adam0white/human-framework/authoring`                                                                    |
| Keep the world and receipts in a single checked turn                  | [Host loop](https://github.com/adam0white/human-framework/blob/main/docs/host-starter.md) in `@adam0white/human-framework/host` |
| Forecast a partnership, exchange an offer, then release a shared duty | [Working together](#working-together)                                                                                           |
| Learn a technique after seeing a real outcome                         | [Learning from work](#learning-from-work)                                                                                       |
| Inspect private recollections or imagined scenes                      | [A life in retrospect](#a-life-in-retrospect)                                                                                   |

## Experience between visits

A browser, headless host or Worker can project one person directly. Store the returned state after a
change. Reading a preview has no side effects. Time is an exact integer in milliseconds.

```ts
import {
  experienceTerms,
  newExperience,
  readExperience,
  rememberExperience,
} from '@adam0white/human-framework/experience';

const start = newExperience(0);
const learnt = rememberExperience(start, 0, 'oath-1', {
  kind: 'purpose',
  purpose: 'keep-the-ferry',
  actions: ['mend'],
  conflicts: ['sell-ferry'],
  importance: 0.8,
});
const tomorrow = readExperience(learnt, 86_400_000);
const terms = experienceTerms(tomorrow, { actionId: 'mend', effort: 0.6, focus: 0.3 });
// The purpose favours mending. The host still owns the boat and its condition.
```

For a complete run, submit the same evidence through `experience.received` with payload
`{person, evidenceId, experience}` from a host source. Do not write a projection into the actor.
A retained experience receipt identifies one event for one person by `evidenceId`. Reusing that ID
under a new input ID rejects the transaction, even if the content changes. Use a fresh ID for a
new event. Commit the host cursor with the run, especially across a recent cut. Detached
projections require the caller to manage delivery.
Inspect `experience` as the host. Keep these readings private. Ordinary decisions see their own evidence.
`comparePlans` returns alternatives for a supplied set of facts and steps. An incomplete search cannot
establish that a goal is unreachable.

| Evidence     | What changes                                                                                                                                                                                                                        |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `conditions` | A held state of thermal exposure, diet composition, sleep quality, workload, noise, danger, autonomy and companionship. Fast needs and injuries have separate owners.                                                               |
| `practice`   | Confidence, calibration error, familiarity and aversion. A named incompatible technique can interfere with earlier practice.                                                                                                        |
| `purpose`    | Up to eight active commitments. A purpose covers at most twelve distinct actions and conflicts together. Importance zero releases it. A complete run records time in completed work. Changing the action sets starts a new account. |
| `resolution` | A rehearsed response tied to a specific place or tag. Its influence fades.                                                                                                                                                          |
| `example`    | One revisable stance per named source and practice. `practiceConsensus` separates individual, contested and shared views. Credibility zero retracts a stance.                                                                       |
| `credential` | A skill label, issuer and exclusive expiry. Issuing or withdrawing a licence leaves practical competence unchanged. The host validates work at settlement.                                                                          |
| `encounter`  | Goodwill, pressure and unresolved harm toward one person. Repair applies to earlier harm.                                                                                                                                           |
| `appraisal`  | A reported style of reframing setbacks or appreciating benefits. It cannot assign responsibility or turn an unknown benefactor into a known one.                                                                                    |

A person can also notice `modelsPractice` on an external percept. The model must be identifiable.
Repeated reports about a single person still represent one source. Witnesses and the observer do not
supply additional votes. The observer's trust and attention affect credibility. A social precedent
can change a preference without changing a held norm or bypassing a refusal.

### What a person can conclude

Give a carrier a written order and two reports about the river. One witness saw the gate open.
Another reports a flood. The order can be genuine even when the carrier doubts the crossing.
In [the control](https://github.com/adam0white/human-framework/blob/main/packages/human/test/inference.test.ts) this distinction changes the issued request.

1. Record facts through observations, testimony or initial beliefs.
2. Supply the person's held rules through `experience.received`. Give each rule a stable id, one to
   eight distinct premises, one conclusion and a confidence greater than zero. A new version with
   the same id replaces it. Use `forget-rule` to release it. The complete graph must be acyclic
   and contain at most 32 rules.
3. To inspect the reasoning, pass the observer's own `experience` and `beliefs` readings to
   `inferBeliefs`. Keep the support links. Each row names its immediate premises. The first row
   that supports a conclusion need not be the only one.
4. Set `expected.contingent` on an offer to `{prop: 'paid', value: true, material: 24}` if this
   person expects 24 extra units only when that proposition holds. Actual receipts still come
   from the host. This forecast never posts a balance.

A neutral reading yields no evidence. A conflicting conclusion has zero usable strength, even
when one side looks more likely. Rules that depend on it cannot fire. Convergent paths keep
the strongest support, so copies do not increase certainty. A reported `preference` can tilt
a rule's weight within the strength of its weakest premise. Read the base and adjusted values
separately. A preference cannot invent a missing premise. Releasing a rule leaves every original
belief and witness receipt intact.

### Is this a good price for me?

Pass `appraiseExchange` a single person's records for one good. Use milliseconds and
whole currency units. Report the total for the offered quantity. Two sacks might sell
for less than twice the price of one.

- `comparison` uses recent direct observations of the same side and quantity at other
  sites. A new reading replaces that side of a site's board. Send a zero for a withdrawn
  offer. Send all quantities from one reading with the same timestamp. With fewer than
  two comparable sites there is no grade. A fresh price carries four times the weight
  of one a week old. Older prices have no weight.
- `personal` estimates the value of **one** unit. Pass a stable receipt ID for each
  completed acquisition. Recent actual costs matter more. Time spent working counts
  when the host knows the observer's alternative hourly earnings. A gift alone says
  nothing about the cost of replacing it. `reserve` protects goods already promised.
- `label` says which prices attract attention. A 10% difference can earn Good or Bad.
  Best requires a strict new record among recent observations and at least 25%
  improvement over the usual price. Easy supply can mute a bargain. Giving and
  receiving have a personal value and never get a grade.

These cutoffs and the seven-day window are design choices for a fictional economy.
Keep balances, stock and settlement in the host. See [the two weeks](https://github.com/adam0white/human-framework/blob/main/packages/human/examples/exchange.ts)
for a control using the same offer and different working conditions.

### Spending time to find out

An offer with `investigation: {prop: 'sluice-open', importance: 1}` can attract someone uncertain
of the gate. Give them a positive duration and focus demand while awake. The host may supply a
matching `investigated: 'sluice-open'` percept, including a claim on that proposition, to the
investigator on a completed finish. The person must have spent the full interval. The host may
also complete a search with no answer. Ordinary unlabelled incidental observations keep their
own route. [Failed, premature and misdirected results](https://github.com/adam0white/human-framework/blob/main/packages/human/test/inquiry.test.ts) leave the request open.

When a meeting needs a shared opportunity, supply a host-verified `contact: {from, until, evidenceId}`.
Set the other person as `target` and include them in `participants`. The whole activity must fit.
The start is inclusive. Finishing exactly at the end is allowed. For a single speech or retelling
request the utterance must occur before the end. Omission leaves availability to the host.
Only the resolved delivery names who heard what. A contact window conveys no joint consent.

### Remembering, witnessing and correcting

A `recollection` names a retained action episode and a cue (`action`, `place`, `person` or
`record`). A strong later episode that matches the cue can displace a weak earlier one. The run
reinforces the episode actually retrieved. A precise `record` cue requires the host to show the
original. Sixteen revisable associations retain the requested and retrieved ids separately.
Their influence on choices decays with a 21-day half-life and stays specific to action,
place and target. Original descriptions, feelings, beliefs and practical competence stay intact.
[Replay both jobs at the pier](https://github.com/adam0white/human-framework/blob/main/packages/human/test/recollection.test.ts).

For reports about the same act, use distinct percept ids and one stable `deedId`. Match kind,
occurrence time, actor and recipient. Each observer tracks the most recent 64 distinct deeds.
Within that window a second report can be remembered but gives no second social credit or
charge. Extra approval for similar repeated acts falls for one day. Actual help and harm keep
their full amounts. Observing a change in fear or mood through `person.glimpsed` can affect
the observer even if the cause stays private.

To name a learned alarm, give a deed a `threat.cue`. Later, submit direct `threatOutcome`
evidence with the same deed id and `safe`. Only safe resolutions of the matching cue,
source and threatened person reduce alarm. The effect fades over fourteen days. A later
harm clears that benefit. Warnings alone earn no reduction. [Witness controls](https://github.com/adam0white/human-framework/blob/main/packages/human/test/witness.test.ts).

A living person has room for 80 active ties. Continuing bonds can use 32 further places and
any unused active places. One frozen tie retains the roles, ledger, knowledge of loss and
relationship needed for grief. A later, direct `saw` percept with `witnessedAlive: true` and
the named actor can correct a report. The original report remains an experience. See
[capacity](https://github.com/adam0white/human-framework/blob/main/packages/human/test/continuing-bonds.test.ts) and [correction](https://github.com/adam0white/human-framework/blob/main/packages/human/test/tell-death.test.ts).

### What reaches someone

Give each `saw`, `heard` or `told` percept a `signal` when the meaning depends on legibility.
For a written warning a host might supply `{clarity: 0.9, minimum: 0.6, language: 'port'}`.
The person's retained language skill and, for a sight, current sight capacity scale the clarity.
Use a declared skill in the `language` domain. A product of zero or a value below the minimum
hides the percept before it competes for attention. A sleeping person cannot see a new delivery.
A knock can wake someone. Deliver the notice again after they wake.

Omit `signal` for a coarse event the person could already understand. Distinguish hearing a voice
from understanding its words with separate percepts if both matter. Send a testimony as a report.
Seeing a written claim cannot establish the truth of its contents. Known scarcity, fatigue and current
focus compete for the discretionary attention budget. Highly salient evidence retains priority.
The [attention control](https://github.com/adam0white/human-framework/blob/main/packages/human/test/attention.test.ts) also checks that an ill-formed member rejects the
complete delivery and that a corrected retry can use the original id.

### Working together

| Host question                     | Operation                                                                                                                                                                                                             |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Have all expected inputs arrived? | Call `canonicalTickInputs(tick, inputs, expected)` from `/authoring`. It returns `undefined` before the last declared arrival. It rejects extra, repeated or mistimed arrivals. Store pending inputs in the host.     |
| Can these people meet?            | Use `matchAppointments` under `/experience` with two lists and a duration. Each person lists up to 32 acceptable partners in strict order. Up to 512 people on each side can obtain one overlapping appointment each. |
| What did they agree?              | Keep one `Negotiation` per proposed deal. Append actual acts with `speak` and read `negotiationAt`. Give each participant only `heardSpeech` for their own id.                                                        |
| Whose job is it?                  | Set `sharedDutyId` on matching end-completed duties. Preserve each member's own commitment id. Completing the work releases the others' open duties with `coveredBy`.                                                 |

The tick barrier orders up to 256 arrivals by sender and sequence. Sender priority is a host choice.
Payloads stay in the caller's custody. Matchmaking uses deferred acceptance. The proposer side gets
its best stable assignment given those lists. Recheck reachability, availability and consent before
starting work. The host owns settlement, reservations, cancellation and travel.

For a resident outside a full run, call `considerWork(readExperience(worker, now), offer)`
when they hear a proposal and before each new shift. Check both identities, eligibility,
unchanged terms and local time. Include travel in `durationMs`. Set `availableMs` to the
uninterrupted time left. A protected `priority` of `care`, `commitment` or `rest` defers the shift.

If the resident has protected time, `workWindow({ now, until, durationMs, protectedTime })`
checks up to 256 intervals of the form `{ from, until, priority }`. Include travel in each.
The end is exclusive. Spread the result into the offer for that duration. The first overlapping
period supplies the reason for a delay. Longer periods break simultaneous starts. Exact ties
use care, commitment, then rest for the explanation only. Every protected period holds.
`nextAt` gives the earliest start for an uninterrupted shift before the horizon, or `null`.
When that time comes, check actual availability and ask again. The host can keep all reasons
private and disclose only the proposed return time.

Use one 0–1 utility scale for the worker's total `benefit`, fixed `cost` and best `outsideOption`
over that interval. For example, value a repair at 0.4, supplies at 0.1 and another job at 0.3.
That leaves a tie before experience. The worker adds their own experience terms, including
prior treatment by the `requester`. Keep the terms and margin private. A tie never earns assent.

Only `accept` allows this shift. Reserve the time once. A `defer` leaves a standing request
open for reconsideration when time, strain or risk changes. A `decline` ends it. Even without
load or risk the offer lost to the alternative, the relationship or the worker's preferences.
`combined` means the comparison identified no single decisive cause. Record actual workload
and practice only after the person works. In a full run, use the actor's ordinary decision.
The household in `examples/host-projections.ts` shows how practice, recovery and pressure change the answer.

A transcript holds two to eight participants and up to 64 entries. Anyone can ask, warn, praise or
blame. A private confidence or lie reaches only its intended listener as a claim. Record `heard` only
after actual delivery and attention. Each person must hear the current offer before promising or
refusing. Replacing it clears earlier signatures. An agreement never moves goods by itself.
[Try a negotiation](https://github.com/adam0white/human-framework/blob/main/packages/human/examples/host-projections.ts) or inspect the [receipt controls](https://github.com/adam0white/human-framework/blob/main/packages/human/test/negotiation.test.ts).

Shared duties require the same window, ordered action ids, target and recipient. A failed attempt
releases nobody. A recurrence starts a fresh occurrence. A person's own promise remains their own.
A promisee's standing can change once on settlement. Give the commitment a short `reviewLabel` for
evening reflection when its action label sounds wrong in a sentence.

For a watch or shift, call `dutyOutlook(run, { observer, person, duty, spans, observed })`.
The visible cues bound two fatigue scenarios. Supply only shifts the observer witnessed.
At least three comparable starts in 30 days support a range of observed departure frequencies.
Relief and a break in observation leave the outcome unknown. The range has no predictive calibration.

A host can include actual observations with the start resolution of a job, even a refused start.
Validate the recipients and event times before delivery. To examine a request later, give
`traceRequest(archive, query)` the observer, person, time window and the advice or caution id.
Use distinct percept ids for a reply, arrival, handover and departure. The result separates
the private verdict, the activity's requests and receipts, and what the observer actually heard
or saw. Agreement alone establishes none of those later events. See the
[shift controls](https://github.com/adam0white/human-framework/blob/main/packages/human/test/duty-outlook.test.ts).

### Learning from work

Deliver `method.cues` for a visible context. Name the same `methodContext` on the job. After
work the person can compare their last 32 attempts. `inferProcedure` tests one observed cue or
one or two successful steps immediately before the job. Require two examples on each side
and no counterexample. Silence about a condition cannot count as the opposite observation.
Contradictory explanations with opposite implications cancel. Each reading retains the supporting
work ids. One contrary firing can be enough to withdraw advice.

Use `method.demonstrated` only after an identifiable teacher performed the named method and
someone actually watched it. Match the action, conditions and context. Send the observed result
and the attention it received. A failed attempt can discourage the method. A lesson does not award
hours of practice. See [the two boatbuilders](https://github.com/adam0white/human-framework/blob/main/packages/human/examples/traditions.ts) and [the controls](https://github.com/adam0white/human-framework/blob/main/packages/human/test/teaching.test.ts).

### What changed in this lesson

A successful `step` can return `learning`. Each receipt gives one person's competence
before and after the lesson at the **same instant**. An interval between two calls to
`inspect` can also include forgetting. Use a later reading to see what the person retained.

In a [direct loop](#quick-start) collect receipts from **every** accepted step,
including steps that ask the host to settle an action. Keep them private until the enclosing turn commits. With the
short-session driver, read `host.lastLearning()` after `host.play` succeeds. It covers
that turn alone. A rejected command leaves the previous turn in place. Restore recreates
the previous turn, so opening a save should never announce a new lesson.
Keep receipts with the run and accepted step that produced them. Two choices from the
same save can give different lessons the same evidence ID. If you batch practice,
keep the game's original action time for the player's journal.

```ts
// With the short-session driver, sum this player's work across the whole turn.
host.play(until, command);
const own = host.lastLearning().filter((r) => r.person === person && r.skill === skill);
const practicedMs = own.reduce((total, r) => total + r.practicedMsDelta, 0);
```

| Kind                | What the host learned                                                | Practice time          |
| ------------------- | -------------------------------------------------------------------- | ---------------------- |
| `practice`          | A job ended. Check `status` for completion, failure or interruption. | Actual time on the job |
| `recorded-practice` | A full day included practice in its work account.                    | Recorded duration      |
| `witness`           | A demonstration helped the learner.                                  | Zero                   |
| `transfer`          | Practice raised competence in a related skill.                       | Zero                   |

Report a visual demonstration once per learner. If you know a learner watched a
joiner cut a hinge, send `skill.witnessed`. HF trusts that report. If the learner
might miss the cut, send `observation.received` with a `saw` percept, the joiner’s
`actorId` and `demonstrates`. Include competing events in that delivery. Sleep,
sight and attention can keep the learner from seeing the cut. For fine detail,
set a threshold such as `signal: { clarity: 1, minimum: 0.6 }`. Omit `demonstrates`
when someone retells the event. Sending both routes can teach the same cut
twice, even with a shared `evidenceId`. [Run both examples at the ferry](https://github.com/adam0white/human-framework/blob/main/packages/human/examples/README.md#did-rowan-see-the-cut).

Use `method.demonstrated` for the particular way the teacher performed the job.
If the learner did the work with guidance, set
`payload.outcome.actual.practice.instruction` on `action.resolved`. A teacher’s
presence alone does not establish guidance. For solo work omit `instruction`.

After a long break, practice starts from the skill level the learner retains. HF remembers the
earlier peak when calculating how much survives further disuse. With the default parameters,
a learner who reached 0.8 keeps a minimum of 0.5. Compare the same
[woodturning lesson a week later](https://github.com/adam0white/human-framework/tree/main/research/skill-retention-2026-12-29).

A worker can spend time at the skill ceiling. A witness or transfer appears only if
competence increased. A teacher can be outside the cast. A named teacher must differ from the learner and from `self`. An observation of
one's own work can still form a memory. It earns no extra credit for watching.
`guided` records instruction. Measuring its benefit requires a
comparison with the same task done alone, as in the [joinery example](https://github.com/adam0white/human-framework/blob/main/packages/human/examples/README.md#fifteen-minutes-at-the-ferry).

A player can see the minutes and the activity they experienced. Keep other people's
receipts, evidence IDs and internal skill estimates off the shared screen. For a personal
reading use `inspect` with that person's perspective. The host's receipts are transient.
They add no entries to the event history or archive.

### A life in retrospect

As host, `inspect` with `lifeStory` for retained days, folded years, up to twelve dated landmarks
and time spent serving or opposing purposes. The count of routine days excludes unknown days.
A person's `imagination` combines two retained episodes. While awake it offers up to four
untried settings for successful work. After at least thirty minutes asleep it can report a dream
drawn from the evidence available before sleep. Each scene names its sources. These readings
neither advance time nor create memories of something that never happened.

A `humour` reading needs a motif, surprise, understanding, welcome and safety. The listener's
vigilance and strain reduce amusement. Repeating the same motif can wear out its welcome.
An `accounting` review can rehearse an unsuccessful response to a prompting without claiming
the response succeeded. A prompt can conflict with an open abstention commitment.

The host-only `qalb` selection describes evidence, held norms, mood and separate kinds of trust.
Every row links to its sources and the examined records. Missing memories establish only that
nothing was retained. This reading assigns no spiritual score. All of these are private projections
of fictional actors. Return to the person's own perspective for speech or player-facing information.

## Try the games

[Play Exile](https://pocketpicnic.party/exile/) solo or with up to five friends.
Exile 2.4 starts new households and parties on HF 5.3.1. Earlier worlds keep their original engine.
Exile 2.3 uses HF 5.2.0, and earlier full worlds use HF 5.1.3.
Find more [story games](https://pocketpicnic.party/?who=story) or
[try a decision](https://human.adamwhite.work/).

## The run API

A host uses the run calls. Run handles are opaque; data inputs and readings are plain data.
Admission failures return a `Result` with a typed `ContractError`. Operations on an invalid run handle throw.

| Call                                      | What it does                                                                                                                                                             |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `createRun(spec)`                         | Starts a run from a seed, a start time, the host's definitions (actions, norms, skills, methods, calendar), the lifecycle and the world.                                 |
| `createPerson(run, authoring)`            | Adds authored state or a versioned portable person with explicit mappings before the first step.                                                                         |
| `step(run, { until, fidelity?, inputs })` | Advances to `until`, applying the timestamped inputs. It stops early at a `world-required` boundary when people need the host to resolve their actions or communication. |
| `step(run, { until, inputs, passage })`   | Accounts for a declared routine for all living people. Send no inputs. See [Whole days between scenes](#whole-days-between-scenes).                                      |
| `inspect(run, query)`                     | Reads actual state, from the host's view or from one person's own view. It never changes the run.                                                                        |
| `preview(run, query)`                     | Answers "what would happen if": the same step on a detached copy, with its own ids and wording. It never changes the run.                                                |
| `exportRun(run)`                          | Returns the archive: spec, input log, current state and hashes. It is the save and the playtest export.                                                                  |
| `forkRun(run)`                            | Copies an existing live run into an independent opaque branch, retaining its complete history without replaying it.                                                      |
| `exportRunCopy(run, { recent? })`         | Copies a live run whole, as plain JSON with a version and a checksum, for the host to keep. With `recent: true`, only what the run needs to go on.                       |
| `restoreRunCopy(copy)`                    | Returns a live run from that copy without replaying it. Trusted, not verified.                                                                                           |
| `verifyRunCopy(copy)`                     | Replays a whole copy and checks its private journals. See [Verify a whole copy](#verify-a-whole-copy).                                                                   |
| `trimRun(run)`                            | Drops the past of a live run in place, so that its memory stops growing with the time lived.                                                                             |
| `hasFullHistory(run)`                     | Whether the run still holds its past since the first step.                                                                                                               |
| `restoreRun(archive)`                     | Rebuilds a run from an archive after checking it.                                                                                                                        |
| `replay(archive)`                         | Re-runs the input log from the spec and checks every hash.                                                                                                               |
| `compareChoices(left, right)`             | Replays both complete sources and recovers every candidate and the random cursor at the first changed choice or time.                                                    |
| `compareRuns(left, right)`                | Verifies both complete archives or journals. Finds the first changed opening, accepted batch and reached state field.                                                    |

`projectChapterClock(clock, untilWallMs)` is a pure helper for hosts that pace a story by wall time.

Every host change is an `Input` with an id, a time, a source (host, voice, person or shelf) and a kind:
offers, observations, suggestions, orders, agenda and context changes, testimony, conversation, world changes,
and the resolutions of the requests HF issued. Every reading leaves through `inspect` or `preview`. The host is
the only writer of the world.

## Quick start

[`examples/minimal.ts`](https://github.com/adam0white/human-framework/blob/main/packages/human/examples/minimal.ts) is a complete host in one file. Its shape is:

```ts
import {
  createPerson,
  createRun,
  exportRun,
  inspect,
  type Input,
  replay,
  restoreRun,
  step,
} from '@adam0white/human-framework';

const run = need(createRun(spec)); // seed, start, definitions, lifecycle, world
need(createPerson(run, ada)); // authored state: body, character, agenda, habits, norms...
let inputs: readonly Input[] = [offers, morningNote];
let practicedMs = 0;
for (;;) {
  const result = need(step(run, { until, inputs }));
  // A single turn can contain several finished jobs.
  for (const r of result.learning ?? []) {
    if (r.person === ada.id && r.skill === 'joinery') practicedMs += r.practicedMsDelta;
  }
  if (result.boundary.type === 'until') break;
  // Ada chose an action. The host decides what actually happened.
  inputs = result.boundary.requests.map((request) => resolve(request, world));
}
// Show the total only after committing the turn and its world changes.
const view = need(
  inspect(run, {
    perspective: { kind: 'person', observer: 'ada' },
    people: ['ada'],
    select: ['summary', 'events'],
  }),
);
const save = exportRun(run); // JSON; restoreRun(save) continues it, replay(save) verifies it
```

The [examples README](https://github.com/adam0white/human-framework/blob/main/packages/human/examples/README.md) describes the other examples.

## One clock, two fidelities

A batch chooses its fidelity. `{ mode: 'fine' }`, the default, follows every decision and request.
`{ mode: 'daily', dayMs: 86400000, anchor }` is a first-class larger step for long runs (a batch that resolves pending
requests keeps the paused fidelity): the same owners
advance the person a day at a time, with bodily stores integrated in closed form. There is no separate
simulation loop for long runs.

### Whole days between scenes

Use `StepBatch.passage` when the host knows how every living person spent a stable interval.
Declare a positive number of whole days and a daily account for each living person. The clock
must advance by exactly that many 86,400,000 ms days. Omit `fidelity` and send no other inputs.

```ts
import { step, type Run } from '@adam0white/human-framework';

// A workshop with one person and an authored clay skill.
function tenDaysAtWork(run: Run, at: number) {
  const hour = 3_600_000;
  return step(run, {
    until: at + 10 * 24 * hour,
    inputs: [],
    passage: {
      days: 10,
      people: [
        {
          person: 'ada',
          sleepMs: 8 * hour,
          workMs: 7 * hour,
          effort: 0.6,
          practice: { skill: 'clay', durationMs: hour, difficulty: 0.5, quality: 0.7 },
        },
      ],
    },
  });
}
```

Work and sleep must fit one day. Practice is optional and uses part of the work time. The balance
is awake rest. Age, fitness, recovery, mortality, chronic risk, skill retention, memories,
relationships and commitments advance. Daily stores and mood hold their opening phase.
The declaration enters the accepted history and replays with the run.

Finish open work and settle requests first. A queued choice, a delivery due during the interval
or a physical emergency can require ordinary time. A refusal leaves the run unchanged.
Retry with ordinary inputs and receipts. See [the host contract](https://github.com/adam0white/human-framework/blob/main/docs/time-passage.md)
for the exact rules and the limits of this approximation.

## Compare two runs

A running task keeps its progress when the host refreshes a label or a forecast. Reusing its offer ID for a different action, duration, place, target, participant list, joint activity or method context makes it a different task. Choosing it issues an interruption for the current activity. Settle that interruption before starting new work.

`compareChoices` aligns choices in execution order, independently of step boundaries. An unpaired row can mean the second host simply stopped earlier. For each side, `selection.vetoes` lists rejected options and their reasons before arbitration. `selection.ranked` holds the live scores, including inertia. A command that holds may clear a distrust veto from the final `decision.considered`. `selection.proposed` is the result before commands or insistent advice. `decision.chosenAffordanceId` is the actual outcome. A null draw means selection took no sample. Matching actions may still have different reasons. Use the [paired test](https://github.com/adam0white/human-framework/blob/main/docs/decision-evidence.md) before attributing a difference to a particular input.

Use `probeChoice(archive, 0, { sources: ['suggestion:player'] })` to remove a recorded contribution
from the first proposal. The probe holds the vetoes and the random draw fixed. It reports the
terms it removed and whether the proposed action changed. A second execution with different inputs
is necessary to test what the actor eventually did. Treat all these results as private host evidence.

`compareRuns` accepts complete current archives, complete autosave journals, or one of each. The caller must have access to both private runs. Both histories must verify before a difference can be reported. Each answer includes the first difference in authoring, input and state, or null for each part that agrees. The opening is ordinal zero. The first step is ordinal one. Steps match by ordinal even if the host persisted different chunk sizes. One additional step compares to the shorter run’s last state.

For example, if a market price diverges on step two and returns to normal on step three, the comparison shows step two and the exact price field. It compares the substantive world, actor and community snapshots first, then scheduler and receipt details. Host data can be private. Keep the report with the original archives.

From the repository, run `npm run replay:diff -- old.json new.json`. The local tool prints ordinals and paths. Add `--choices` to compare decisions. Add `--values` only for private analysis of the full differences. Exit 0 means agreement, 1 means a difference, and 2 means an input failed to load or verify.

## Determinism and replay

- All randomness comes from seeded RNG held in the run state. The library never calls `Math.random` or
  `Date.now`, and transcendental functions come from a bundled fdlibm port, so results do not depend on the
  platform's math library.
- Replaying the same input log with the same step chunking is byte-exact. Different chunkings of the same
  inputs keep clocks, counters, RNG, the set of events and their order exact; continuous values such as mood
  and needs agree within 1e-9. Fields that count step calls (`counters.nextTransaction`, `cursor.frameOrdinal`,
  `history`), the order of `receipts.inputs` and `queue`, and hashed trajectory condition ids differ by chunking, so
  the archive hashes do too; `replay` of the same log is what is promised.
- The archive can serve as a save or playtest export. It carries the seed, the input log
  and the state, and `replay` reproduces the run. Each accepted step adds about 240 bytes of history.

## What it models

- Bodily and psychological needs, affect, crisis, attention, memory, beliefs, skills, habits and relationships.
- Values, held moral norms, commitments, goals, review of the day, promptings and trust in outside voices.
- Aging, family, upbringing and character change; curiosity, bounded planning, projects and pursuit.

A `family.contact` input may report a factual span that ended before its admission time. Value, norm and voice learning use
the child's age at admission and current caregiver readings. Attachment integrates age over the reported
span. Overlapping contact counts once. A caregiver can pass on vocabulary for unbidden thoughts only
through reported discussion (`discussedPrompts`). The default rules require a child aged 4 to 17, a warm
caregiver, agreement among simultaneous models and no prior held or explicitly sourced interpretation.
The chronicle retains the person's interpretation when the thought occurred.

The host supplies the available actions and their meaning. Projects and planning do not invent actions
or solve arbitrary tasks.

## How a person chooses

At each decision many pulls act on the person at once: bodily and psychological needs, understood duties,
commitments, goals, habits, emotions, learned expectations, relationships, and suggestions from outside
voices (a player, a parent, a manager). These are **urges**. The person scores every offered action as a sum
of named terms (`need:food`, `norm:theft`, `commitment:job`, `habit`, `suggestion:player`, ...). Then the will
**assents** to one option: vetoes come first, then selection (argmax with hysteresis by default, softmax
from the person's own RNG if `will.temperature > 0`). The person **acts**, the host resolves what actually
happened, and the outcome feeds back into body, memory, skills, habits, emotions, relationships, conscience
and trust in the voice that advised it.

A suggestion is one urge among many. Its weight is strength × trust in the voice × how well its appeal
fits the person's motives, and a suggestion alone never overrides a veto. Each one resolves to a typed
verdict (`SuggestionResolution`):

| verdict     | meaning                                                                                                              | `kind`               |
| ----------- | -------------------------------------------------------------------------------------------------------------------- | -------------------- |
| `assented`  | the suggested option won                                                                                             | none                 |
| `deferred`  | the person's own preference won; carries a `counterOffer` ("after I eat lunch")                                      | `notNow`             |
| `modified`  | a near alternative with the same action or aim won; the `counterOffer` names it                                      | `notNow`             |
| `refused`   | cannot (asleep, exhausted, skill far too low, a pressing bodily need) or will not (a firmly held norm, broken trust) | `cannot` / `willNot` |
| `complied`  | the voice insisted on a "not now"; done under protest (`activity.protest`), at a cost to autonomy and trust          | `notNow`             |
| `commanded` | the host gave a direct order (`coercion.received`); the person does the order whatever they would have chosen        | none                 |

Insisting (`insist: true`) turns only a `notNow` into compliance, and not when a bodily need is pressing. It
never overrides `cannot` or `willNot`.
Every resolution also carries a machine-readable `reason` (`need:food`, `norm:theft`, `asleep`, `distrust`,
...), which the renderer turns into a line in the person's voice.

## Run contracts added in 4.6

`RunSpec.tuning` is admitted once and archived with effective values and one provenance entry per supported coefficient. Besides the existing planning, assent, doze, crisis and promptings coefficients, hosts may author `will.temperature` in 0–1, `cognition.needScale` in 2–8 and `cognition.effortScale` in 0.5–2. Defaults remain 0, 4 and 1. Temperature zero means deterministic assent. Every faculty remains active. Effort scores intensity once per decision; duration changes physiology separately. These engineering bounds are not calibrated human measurements.

Use host input `quantity.observed` with `{person,evidenceId,truth,difficulty}` for an actor's scalar reading. `truth` must be finite and nonnegative; `difficulty` is 0–1. Read the `quantity-estimated` event's `value` and `confidence`, also available through self event inspection. Actual sleepiness increases error; perceived sleepiness lowers confidence. Zero truth or difficulty returns exact truth without a draw; other readings take one seeded actor draw. Overflow refuses the whole batch. The existing run admission owner records a dead reader as `inapplicable`/`actor-dead`, with no estimate or draw.

Communication still enters through `communication.resolved`. A host can withdraw a tracked source account with `testimony.withdrawn` and `{person,evidenceId,sourceId,prop}`. This removes that source's retained contribution, including drift, without reversing source trust. If withdrawal clips the remaining balance, retained effects scale together to the bounded posterior; later testimony still uses the ordinary update equation. An authored prior without a recorded contribution refuses withdrawal. Source history is bounded to the existing six-source window. Evicted contributions cannot be withdrawn; a returning source tracks only its newly applied contribution. A retained base keeps repeated withdrawals coherent at the certainty bound. Withdrawal does not reconstruct an unsaturated counterfactual or erase the listener's memory of hearing the account. Actual death interrupts joint work through the existing host settlement route; grief and relationship death knowledge still use `death.heard`. Limit: objective widowhood and the authored mourning interval start at actual death. These already affect marriage admission and the lifecourse mortality multiplier before news; they are not an observer-bounded knowledge projection.

For a non-TypeScript host, call `runWire(run, json)` with `{"format":"hf-run-wire","version":1,"operation":"step","input":{"until":0,"inputs":[]}}`. Use `operation:"inspect"` with an ordinary inspection query. Replies use the same format/version plus `operation` and `result` (`ok/value` or `ok/error`); malformed envelopes have `operation:null`. Unknown fields, foreign versions and duplicate object keys refuse before dispatch. This is transport over the same run, not a second simulation API. Host language and native/WASM parity need their own bridge control.

## Actual voice evidence (4.6)

Send `voice.evidence-received` through `step` from the registered host. Its payload is
`{person, voiceId, evidenceId, evidence}`. Register `voiceId` as a voice source. Use
one stable, recipient-specific outcome identity for input `id`, `evidenceId` and
`evidence.id`; redelivery of that identity is rejected, including after restore.

Every evidence variant includes `{id, occurredAt, action}`. `occurredAt` may precede
delivery but cannot be in its future. Add one of:

- `{kind: 'act', felt}` for an actual voice act experienced by the person.
- `{kind: 'request', granted, felt}` for the outcome of this person's request to the voice.
- `{kind: 'support', effect: 'acknowledged'}` for received care or accompaniment without a claimed effect.
- `{kind: 'support', effect: 'comfort'}` when the host asserts an actual comforting effect was received.

`felt` is the person's experienced valence in [-1, 1]. A grant need not feel good;
a refusal need not feel bad. Will derives trust using the existing assumed
asymmetry and repetition discount; hosts cannot assign a trust target here.
Support changes neither trust nor assent. Actual comfort uses the existing crisis
recovery convention; mere narration cannot assert it. This contract concerns
ordinary host-world acts, never divine acceptance or answered prayer. Read the
structured `voice-evidence` event through `inspect` as host or recipient; other
people do not gain access to it. A voice promise remains separate evidence.

## Authored reputation vocabulary (4.5)

Add character words through the optional `definitions.reputationTraits` array:

```ts
reputationTraits: [
  { id: 'nosy', affection: -0.03, trust: -0.03, respect: -0.03 },
  { id: 'sweet', affection: 0, trust: 0, respect: 0 },
];
```

Each coefficient is finite and between −1 and 1. IDs are nonempty NFC strings without colons or reserved prototype names. Duplicate IDs and replacement of builtin traits refuse run construction. Omit the array when no additional words are needed. Builtin character words always remain active.

This immutable, run-scoped vocabulary is retained in exports and replay. An ordinary claim such as `person:nosy` updates the person's belief through `testimony.received` or `fact.confirmed`. The existing reputation owner applies the actual credence change to affection, trust and respect, damped by familiarity and negative weighting. A correction moves those relationships back toward their prior state; it does not invent a separate social event. Prepared conversation uses the same vocabulary to identify character claims, classify unfavorable speech and offer loyal warnings. Zero coefficients recognize a character word without a relationship effect. Coefficients are authored engineering assumptions about relationships, not measures of moral worth or religious rulings. Within a run, reputation applies only to subjects that name people in that run. Authoring a trait named `open` does not create a relationship with the non-person subject of `door:open`.

## Retelling and newborn context (4.11)

Send ordinary host input `retelling.requested` with `teller` and `listener`. Omit `gistIds` to let the teller select their own salient gists. An explicit `gistIds: []` selects none. Optional `placeIds` filters those memories. Optional `limit` is an integer from 0 through 3 and defaults to 3. The existing communication route issues the selected story; the listener learns it only through actual reception. A retelling request alone does not establish that the listener heard it. Hosts do not need private memory IDs to request a story.

For a two-parent-derived newborn, `NewbornContext` accepts optional `relationships` and `voices` using the ordinary person-authoring shapes and validation. Omitted arrays default to empty. These are authored initial social facts. Genetic parentage alone does not establish a known caregiver, an authority or a voice. The existing inheritance route still derives traits and aptitudes; supplying social context does not change its genetic RNG draws.

## Archives and daily steps (4.9)

`exportRun` writes archive format 7. Each event and receipt journal in `current` contains its newest 64 entries. The complete accepted input log remains in `history` as a lossless dictionary; `readRunHistory(archive)` is its single public decoder. Actor memory keeps its own retention policy. A snapshot's journals are recent diagnostics, so their lengths do not equal lifetime allocation counters. Live `step` results and inspections keep their ordinary semantics.

`restoreRun` reconstructs complete private journals and deduplication indexes by executing the accepted history. It checks the reconstructed actor, pending requests, active work, continuations and retained snapshot before returning a run. Restore therefore costs approximately a replay, and its cost grows with total accepted history. `forkRun(run)` branches an already admitted live run without this cold replay. It detaches current state, pending requests, mutable journals and indexes; it retains the complete immutable accepted history. Both runs continue through the same `step` boundary. Forking changes neither source state nor randomness and grants no actor-reading access. Host-owned world state must be copied separately. Give each branch a distinct autosave slot; do not overwrite the source slot. A fork has a separate lifetime: the host retains an already admitted opaque Run and continues it through `step`. Preview consumes and discards its conditional branch and returns bounded readings. These are separate host lifetime concerns, not extra actor routes. `step` remains the sole actor write route; `inspect` and `preview` remain the actor read routes. Journal cursors belong to one live run and cannot cross a fork. Use `restoreRun` for files and `forkRun` for a live branch. `replay` still reproduces a current-version export exactly. Archives from another package/build/schema are refused; no old-export conversion is provided.

The existing daily fidelity uses larger adaptive cells with the same faculty equations, physical branch checks and hazard roots. Its local normalized numerical estimate is `1e-7`; fine-only runs retain their existing `1e-12` policy. Cells reanchor when fidelity changes, so a new daily policy never recomputes an earlier fine span. Needs retain reached reservoir values at canonical daily boundaries, keeping varying-force work bounded to a day. This introduces no faculty switch and skips no host input or reached semantic boundary.

The local estimate is not a certified global error bound. This release loosens the ten-seed fine/daily comparison limit from `1e-9` to `1e-5`. The control covers 24 hours only and measured a maximum current-state difference of `7.44e-6`; fine repeat and irregular-read limits remain `1e-9`. Physical events matched exactly in that fixture. A different daily path can approximate a fine path differently; each current-version archive still replays its own path exactly.

### A host's own copy of a run

HF 4.18.0 adds `exportRunCopy` and `restoreRunCopy` for trusted host storage. Use `trimRun` to discard history and `hasFullHistory` to check whether the run still retains its full history.

`exportRunCopy(run)` returns a `RunCopy`: plain JSON with a format, a version, the engine identity, a checksum and an opaque `body`. The body holds what the archive leaves out: the complete journals and the offer revision each open activity began under. `restoreRunCopy(copy)` returns a live run that continues exactly as the copied run would have. It does not execute the history, so its cost follows the size of the copy.

- It refuses a copy from another package, build or schema, or of another copy version (`unsupported-archive`), a copy whose checksum does not match (`hash-mismatch`) and a malformed one (`invalid-admission`). Check `ok`; a refusal changes nothing.
- It trusts the copy. The checksum finds damage, not forgery. Use it for a copy this host wrote and kept. Use `restoreRun` for a file from anywhere else.
- Host-owned world state is not in the copy. Save it at the same instant, beside the copy.
- The copy grows with the accepted history and the journals, which are packed. A run packs only what is new since its last copy, so copy the same live run each time. It carries no migration: a new engine release refuses copies made before it.

### Verify a whole copy

Call `verifyRunCopy(copy)` in a host worker while live play continues. This synchronous check
replays the accepted history, compares the complete private journals and verifies the original
offer revisions of open activities. It requires a whole copy. A recent copy cannot pass this check.

On success the `RunCopyVerification` report contains `copyDigest`, `fullHash`, `transactions`,
`hostEdition` and `verified`. Match `copyDigest` to the submitted checkpoint. The report covers
only that checkpoint. Keep the last verified save on refusal, worker failure or a stale reply.
The check establishes consistency. It cannot authenticate a file supplied by someone else.

Use the same HF build in the host and the worker. Import `verifyRunCopy` from
`@adam0white/human-framework`. The [Node worker](https://github.com/adam0white/human-framework/blob/main/packages/human/examples/verify-copy-worker.ts)
and [browser worker helper](https://github.com/adam0white/human-framework/blob/main/packages/human/examples/verify-copy-browser.ts)
are source examples in the repository. The npm tarball contains the compiled library and its declarations.
Both examples accept an `AbortSignal`. [Cancel the audit](https://github.com/adam0white/human-framework/tree/main/packages/human/examples#checking-a-save-while-play-continues)
when the player leaves the save. Check the active session again before retaining a verified checkpoint.
See [the replay controls](https://github.com/adam0white/human-framework/blob/main/docs/performance-5.md#when-a-copy-is-appropriate)
for the checks that distinguish a complete copy from a trimmed one.

### A run without its past

`exportRunCopy(run, { recent: true })` writes a small copy whose size does not grow with the time lived. `trimRun(run)` makes the same cut in a live run. Every person's state, the world, the queue, pending requests and random numbers are kept whole. The run goes on exactly as it would have with its past.

The cut keeps the newest transaction, the newest 256 entries of each journal, the admission of everyone who came during the run, and older entries that the engine still reads. It cannot be undone, and a whole copy of a cut run is still cut.

`hasFullHistory` becomes false immediately. The archive refusals below apply once the cut omits a transaction. If you cut before the second transaction, the archive still contains the entire input history and can replay and restore.

| Asked of a cut run                                                                        | Answer                                                                                                         |
| ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `step`, `preview`, `forkRun`, `inspect` (except the rows below)                           | As for the whole run                                                                                           |
| `inspect` with `events` and a retained `afterEvent`                                       | As for the whole run                                                                                           |
| `inspect` with `events` and no `afterEvent`, or an older one                              | Refused. Keep the id of the newest event you read, or take the last one in `current.events` (select `current`) |
| `inspect` with `diagnostic: 'full-hash'`; `exportRunJournal`, also with an earlier cursor | Refused                                                                                                        |
| `exportRun`                                                                               | An archive with the same `initial` and `current`, and only the newest transaction in `history`                 |
| `restoreRun`, `replay` of that archive                                                    | Refused (`unsupported-archive`)                                                                                |
| `readRunHistory` of that archive                                                          | Throws, as for every archive it does not accept                                                                |

Ask `hasFullHistory(run)` before offering an archive as a complete one. To keep a run that can be checked by replay, store the seed, the opening and the inputs yourself.

A repeated input, evidence or effect ID is recognised only while its receipt is kept. A host that sends an input again long after the first time must check that itself.

## Live traits, held norms and authored social responses (4.5)

Use `inspect(run, {perspective: {kind: 'host'}, people: [], select: ['current']})` for detached host control data. The optional `Inspection.current` is the existing `RunState`, exactly equal to `exportRun(run).current` at that instant. It includes all people in their existing order, world, pending requests, offers and revisions, queue, clocks, RNG and the same newest-64 duplicate event and receipt windows. `people` still selects ordinary person views and validates their IDs; it does not filter the run-wide current slice. Mixed selections return both outputs at the same instant. Omit `current` to retain the existing reading contract; the result then has no `current` property. Every person perspective, including self and mixed requests, refuses this selector before current projection. Preview's selections remain unchanged.

Host inspection may select `control` for each requested person's current offer book and activity. An absent offer book is `null`. The inspection also returns `worldRevision` from the same snapshot, including when `people` is empty. This is the current revision, which can differ from a pending request's issued revision. Read again after a mutation or restore; earlier results remain detached and frozen. Person perspectives refuse `control`. Full `current` and unselected outputs are unchanged.

Current inspection does not pack accepted history or calculate cold archive hashes. It clones and freezes the current slice; its cost still grows with retained current state. Obtain immutable effective parameters once from `exportRunJournal(run).opening.initial.effective`. Keep complete exports and journal chunks for persistence, history, hash verification and cold replay; the newest-64 current receipt window is not all-history membership. This read creates no player knowledge, observation, peer certification or scientific evidence. The bounded public controls establish contract behavior, not game performance or human validity; Neighbours adoption and its unchanged timing gates remain separate work.

Use `inspect(run, {perspective, people, select: ['traits', 'heldNorms']})` for live rules. Host perspective receives actual HEXACO traits and the current `HeldNorm[]`, including standing, conviction and provenance. Self perspective receives `unobserved` for raw traits; an authored personality model does not imply accurate selfknowledge. Self held norms expose the person's own understanding. Other-person readings return `unobserved` for both selections. These detached reads work during pending and active actions without portable projection, state changes or RNG changes. Held norms model a person's current understanding, never a religious ruling.

`conversation.requested` accepts optional `confidentMin` between 0 and 0.5. It is the minimum absolute distance from 0.5 for a held belief to be offered. Omitting it preserves the builtin 0.2. It changes this prepared conversation only; other runs and later conversations keep their own policies.

An actual `social.received` input may carry an authored response to its evidence:

```ts
sourceTrustResponse: {
  sourceId: 'teller',
  multiplier: 0.8,
  basis: {author: 'world', ruleId: 'response-to-comparison', edition: '1'},
}
```

The source must be registered, must equal the social event's `other` person, and cannot be the recipient or `self`. The multiplier is finite and between 0 and 1. The belief owner multiplies the current held source trust (or its ordinary default when absent) by this coefficient in the same transaction as the actual social event, only when the social owner marks that event applied. The basis identifies an authored world rule, not an empirical psychological rate, external truth, norm or ruling. It does not retroactively rewrite belief log odds. No opposite belief or fabricated confirmation is needed. The original input and host-only `source-trust-responded` event retain the evidence, basis and actual before/after values. Existing contradiction inputs retain their semantics. Repeating any social evidence ID for the same recipient under a new input ID refuses the whole transaction, whether either copy carries a source-trust response; no second relationship or trust effect is applied. A later failed input in the same batch rolls back both effects. Use fresh evidence IDs only for distinct actual evidence.

The released lab client 0.5.2 deliberately retains its exact HF 4.4.0 portable bridge dependency. HF 4.5 does not add a companion SDK feature or change the central site's HF 3.2.0 actor pin.

## Condition, observer forecasts and learned practice (4.7)

All readings leave through `inspect` or `preview`. Select `condition` to read `{outwardSigns, selfReport}` as host or self. Both use the existing reserve filter; spoken condition can conceal more than visible signs. A host may deliver visible signs through `person.glimpsed` and spoken evidence through `person.reported`. Inspection itself creates no observation. Other-person `summary` is now `unobserved`; use `condition` for the single supported impression reading instead of raw summary cue storage. Another person's `condition` is an `ImpressionReading`: `targetId` and sorted `cues`, each with `key`, `value`, decayed `confidence` and optional `seenAt`. Missing fatigue, pain, fear and mood cues return their engineering prior with confidence zero. `person.reported` also admits host-authored assessment keys such as `trait:household:warm`. These are held assessments, not new actor traits or factual corrections. Interpret a witnessed custom act through that same reported-evidence route with an identified source; do not copy impression weighting into a host.

A person perspective may now preview another person's likely answer. Supply the observer in `perspective`, the target in `person`, and explicit current hypothetical `offers.received`, `suggestion.received` and `decision.requested` inputs for that target. Inputs must identify the actual host or observer as source. Preview constructs a separate imagined actor and runs the ordinary runtime. It uses only held impression cues, pulled toward their priors by confidence. It never reads the target's true body, traits, memories, agenda, activity, offers or RNG. All unobserved faculties use explicit neutral constructor priors; age and sex are constructor placeholders, not claims about the target. The forecast stops at host truth boundaries and resolves no outcome. `impression.cues` carries the evidence confidence, not a calibrated probability of the answer. Another-person `bodyForecast` uses the separate body-only conditional contract below, before any imagined actor is constructed. `until` advances only the detached imagined actor; hypothetical inputs must be at the current time. Self previews also admit scoped hypothetical host offers, suggestions and decisions for the self actor, at timestamps admitted by ordinary `step`. After the current timestamp has closed, use a later hypothetical input time; preview never reopens the live timeline. Other host inputs still refuse. Both forecast paths leave the live archive and RNG unchanged.

Observed tie references retain identity only; the forecast never materializes or reads those people. Trust cues describe heeding a declared advising voice and do not fill information-source trust. Cues for undefined skills or undeclared advising voices remain visible in the impression reading but cannot create an undefined faculty reference.

Select `beliefs` for held proposition credence (0–1), sources and timestamps. This replaces raw stored log odds in the reading; hosts do not copy the conversion formula. Select `needs` for the existing faculty's perceived need levels and urgencies. Select `promptings`, `review` or `advice` for the person's current response practice, review state, or retained standing advice. Host and self can read these; another observer receives `unobserved`. Prompting responses include `effectivePractice` at the run time. Advice includes its current `effectiveWeight`. The underlying stored values and their source fields remain available in the same reading.

Use timestamped `prompting.response-learned` with `{person, response: {id, kind, practice, cue?}}` to learn a bounded response. Its practice clock starts at the input time; existing response IDs refuse rather than overwrite. Use `review.style-changed` with `{person, style}` to change a held review style. Its source is the input source, and prior reviews and resolves remain intact. `review.requested` still requests the actual review. `tuning.promptings.practiceHalfLifeDays` accepts 1–120 days, including 3.106; this changes the same always-on decay faculty rather than introducing a separate fast mode.

Older engine archives refuse explicitly after the engine identity changes. Start fresh; current-version exports restore and replay exactly. These contracts do not establish that a game has adopted them or completed its carryover journey.

## Source trust and bodily forecasts (4.4)

Use `inspect(run, {perspective, people, select: ['sourceTrust']})` to read held source trust. Host and self perspectives receive the person's source-id-to-trust map. Another observer receives `{kind: 'unobserved'}`. These numbers describe held evidence, not whether a source is objectively truthful.

`preview` accepts optional `bodyForecast` spans, such as `{label: 'climb', durationMs: 600_000, load: {effort: 0.85, focus: 0, mode: 'awake'}}`. A following span can describe later errands. For host and self, the result's `bodyForecast` has `kind: 'conditional-body'`, `person`, `from` (the live run time) and `spans`. Narrow on `kind` before reading `spans`. Each span contains `label`, `endsAt`, `worst`, `worstOf` and `basis: 'conditional-load-projection'`. `worst` is the maximum perceived need during that span, not only its endpoint. The existing body owner bounds the horizon and number of spans and returns a structured error for unsupported work. The forecast conditions on declared loads and current ambient evidence. It does not predict host outcomes or action admission. `until` still controls the detached run preview; body spans begin at `from` and have their own declared durations. Preview changes no live state or RNG and never reads another person's hidden body in a person perspective.

For another person, `bodyForecast.kind` is `observer-conditional`. It returns `person`, `from`, optional `evidence: {key: 'fatigue', fatigueValue, confidence, seenAt?, ageMs?}`, explicit `assumptions`, and a `projection` union. Missing evidence is omitted; unknown age omits both age fields. `projection.status: 'unavailable'` supplies an explicit knowledge or representation `reason` and no samples. `available` supplies two named samples (`lower-pressure` and `higher-pressure`), each with `initial: {fatigue, sleepiness, pressure, exertion}` and labelled physical `spans`, including `endpoint: {fatigue, sleepiness}`. Every initial fatigue must equal the raw held value exactly through the body owner's readout. A floating-point mismatch refuses both samples. Each sample fixes pressure (0.2 or 0.8), solves exertion, and uses the disclosed neutral body and environment priors. Confidence never changes these priors or supplies an error radius. These assumed bodies are neither target truth, probabilities nor bounds on all compatible bodies. Compare declared work/rest loads by sample name; no categorical comfort or departure verdict follows.

This branch requires empty `inputs`, absent/empty `select`, no `fidelity`, 1–4 uniquely labelled positive-duration spans, finite effort/focus in [0,1], awake/sleep mode, and `until` equal to the current time plus all durations. Safe time arithmetic, the source span limit, and the smaller of 24 hours and the source horizon also apply. Malformed shapes return `invalid-schema`, cross-field conflicts `invalid-admission`, and horizon/work exhaustion `limit-exceeded`; numerical exhaustion returns no partial samples. Evidence below confidence 0.12, older than 12 hours, missing age or unseen refuses by explicit engineering policy. Queries never refresh evidence. The body owner receives only held fatigue, current time, declared loads and a copied, frozen physical constant whitelist with its own canonical hash. It receives no target body, motives, ambient, continuation, RNG or run specification. Outer `at` stays at the current time, `hypothetical` stays true and `possibilities` is empty. This projects conditional physical loads only; departure and autonomous sleep onset remain unavailable.

Shared counters debit before each RHS call (8192/sample, 16384/request), interpolation fit (8192/sample, 16384/request) and actual body read (131072/sample, 262144/request), including retries and failed work. The shared kernel retains a 1 ms floor and 1e-12 local numerical tolerance. Neither is predictive accuracy. Boundary searches and materialization are outside these counters; no overall CPU bound is claimed.

`DEFAULT_NORMS` supplies sourced authoring defaults for `definitions.norms` and calendar validation. Its research and interpretation references retain pending review status and modelling limitations. A held norm is a person's understanding, never a ruling. For daily prayer, supply `definitions.calendar.days[].prayers` and `nextFajrMs`, a `salah` definition with the default sourced provenance and source references, and a `pray` action. A person holding salah as obligatory or recommended receives the five worship duties whose windows have not closed at admission. Existing matching retained duties remain authoritative; earlier missed duties are not invented. Supplied times are offsets from midnight in milliseconds, and the host supplies one-shadow Asr and red-twilight Isha. The framework computes no astronomy or divine acceptance. A prayer keeps its window only when the activity begins inside it, so offer a walk to the mosque as its own activity rather than as part of the prayer. If the window closes without a prayer begun inside it, one begun too early does not excuse the miss: the duty closes `broken`, with a debt and a breach. The research record does not address an early start by mistake, so this is an engineering default, not a ruling. These rules and the five-prayer unconsciousness waiver apply to `worship` commitments under the norm id `salah`.

For host customs with `guardianForBride`, unknown evidence stays pending.
Confirmed absence requires a host-recognized substitute who is neither partner.
The existing exception for an unjust refusal remains separate. Each partner must consent
personally, even with guardian evidence. The host supplies those attestations.
See the [decision record](https://github.com/adam0white/human-framework/blob/main/research/decisions.md).

For Ramadan or Eid, use separate days. Supply an interval in absolute milliseconds within that day. Match the sourced norm id, references and provenance. `fasting` uses `sawm-ramadan` and distinct declared `violatingActions`. `eid` uses `eid-prayer` and a declared `pray-eid` action. A matching held norm schedules the window. A missed recommended Eid gathering can disappoint someone in proportion to the plan's personal importance. It carries no religious breach or make-up debt. [Admission and missed-window controls](https://github.com/adam0white/human-framework/blob/main/packages/human/test/run-worship-calendar.test.ts).

## Retained portable people

HF 5 projections in version 2 require both `experience` and `skills`, even for a new person.
Remap practice and purpose actions, credential issuers and contacts. The world clock offset shifts
observation times, purpose history, last practice and expiry. It preserves durations and age.

- In `entity` and `source` mappings, the original person id and `self` always refer to the arrival.
  A different person who shares the arrival's new id needs a separate destination. A person recorded
  as both a source and a contact needs the same destination in both roles. A remembered voice must
  map to a declared voice or person.
- Use an explicit `entity` mapping for a host place, method context, shared duty or work target outside
  the cast, even if its name stays the same. For example, `{kind: 'entity', source: 'kiln', target: 'kiln'}`
  carries the workshop context of a completed task. A work target can follow the worker's own outcome
  into an expectation, a recollection or a matching duty. A place binding covers episodes, recollections
  and matching resolution cues. Use `proposition` to rename a tag used as a resolution cue. If both
  bindings apply to one cue, they must agree.
- These bindings register no people. Contacts, role models, witnessed actors, personal recollection
  cues, beneficiaries and colleagues covering a duty still need known counterparts.
- Each referenced norm needs one source catalogue entry matching the receiving definition after
  renaming. The person's interpretation and conviction travel separately from that definition.
- Keep active courtships, marriages, pregnancy and mourning out of both the retained source and the
  receiving opening. A transfer cannot establish consent. A native opening can still author local family
  history. A version 1 arrival keeps the receiving chapter's authored routines.
- Use `skill` to rename a declared skill. Match its learning domain. Admission carries the level at last
  practice, practiced milliseconds and any aptitude. Leave the corresponding opening entries empty.
  Keep `learned.peakLevel` when present. HF 5.2 can receive a 5.1.3 retained skill. Upgrade a 5.1.3
  receiver before sending a skill with an earlier peak. That version rejects the extra field.
  A refresher on 5.1.3 can replace the learner’s earlier peak. Import keeps the recorded level.
  It cannot recover a peak the sender has already lost.
  A credential can expire while the holder remains fluent. A credential or aptitude alone grants no
  level. Purpose names and external certificate labels keep their names unless a skill binding explicitly
  renames a certificate.
- Host `inspect` supplies source skill definitions automatically. If calling `projectPortablePerson`
  directly for a retained HF 5 actor, pass `skillDefinitions: spec.definitions.skills` with the calendar.

`hf-portable-person/1` remains the approximate profile/body/mood passport. `hf-portable-person/2` additionally retains beliefs, source trust, episodes, gists, expectations, contradictions, held norm provenance, continuing commitments, owed duties, exemption evidence, age and the source calendar definition. Runtime clocks, scheduler continuations and RNG remain in the source archive. Unsupported active activities, clinical state, ongoing goals and other unsupported obligations refuse projection instead of disappearing.

For a current run, call `inspect` with host perspective, one person, `select: ['persona', 'calendar']`, and `portable: {person, castId, castRevision}`. Keep cast registry validation and claim ownership in the host. For admission, pass an otherwise empty authored memory/agenda opening to `createPerson` with `portable: {person: passport, mapping: {offsetMs, references}}`. Each reference has `kind` (`action`, `entity`, `source`, `norm`, `proposition` or `skill`), `source` and `target`. The offset must align the source instant with the receiving run. The referenced receiving actions, people, sources, skills and sourced norms must exist. Missing mappings, collisions, conflicting opening duties and incompatible norm claims refuse the complete admission. The original portable input is retained for exact run replay. An arrival during play undergoes the same checks. Its mapped source instant can precede the arrival.

`projectPortablePerson` can project a restored native legacy person with an explicit source `calendar` expressed in milliseconds. Legacy engine 2.21/2.23 and 3.x actor clocks use minutes; the adapter converts their semantic times once. Legacy held norms without provenance require explicit `legacyNormProvenance` plus the actual `legacyNormCatalogue`; the claims must match the sourced receiving catalogue apart from the added provenance. A biography-only or calendar-only historical passport cannot recover memories that it never contained. Preserve the original source archive and use its verified historical replay boundary. This is a bounded retained-state transfer, not an old-save converter or a claim of arbitrary-world portability.

## Authoring identifiers and tuning bounds

Authored biography episodes use unique `eN` ids, where `N` is a nonnegative integer (`e0`, `e1`, …). The memory owner advances its next episode counter beyond the greatest authored id. An arbitrary label such as `hull-event` is a summary or tag, not an episode id. For example:

```ts
biography: [
  {
    id: 'e0',
    at: start - 5_000,
    kind: 'observation',
    valence: 0.2,
    salience: 0.8,
    summary: 'Inspected the hull.',
    tags: ['hull-event'],
    basis: { kind: 'authored', author: 'world' },
    provenance: ['inspection-1'],
  },
];
```

`RunTuning` accepts the following ranges, inclusive. Omitted fields use the recorded defaults. Values outside these ranges refuse admission; the `Unit` type alone does not express every supported range.

| Field                                    | Supported values              |
| ---------------------------------------- | ----------------------------- |
| `planning.depth`                         | integers 2–5                  |
| `planning.presentBias`                   | 0.5–1                         |
| `assent.minStrength`                     | 0.5–0.9                       |
| `assent.pressure`                        | 0.05–0.15                     |
| `doze.hazardScale`, `crisis.hazardScale` | 0.5–1.5                       |
| `promptings.practiceHalfLifeDays`        | 1–120                         |
| `promptings.echoRate`                    | 0 (off, default) or 0.05–0.15 |

## Versions

The release version is the package version (the `version` field in `package.json`). From 4.0.0 the engine version is
the same string; `RUN_ENGINE` in each archive adds a build hash and a schema hash, so a host can tell exactly
which engine wrote a save. The public API follows [semver](https://semver.org/). Each release is a tag `vX.Y.Z`
and a GitHub release whose notes are that version's section of the root
[CHANGELOG.md](https://github.com/adam0white/human-framework/blob/main/CHANGELOG.md), with the package tarball
attached (`npm run release`, from a clean checkout of pushed `origin/main`). A 5.x minor can add faculties or change numerical policy.
Native archives and copies require the exact engine build. Keep that build for an existing run.
Use a portable person to begin a new chapter under a different engine.

## What it does not model

- **Space and travel.** There is no map or pathfinding. Hosts fold travel into action durations.
- **Language.** Narration is rendered from structured events with stable variation. No LLM is involved.
- **Calibrated human behaviour.** Parameters are engineering defaults chosen for plausible behaviour at
  game time scales. Where a published model informs a shape (two-process sleep, power-law practice, OCC
  appraisal, HEXACO, Schwartz values), the module's doc comment names it. Each module's doc comment
  starts with a scope paragraph that also lists what that faculty leaves out.
- **Rulings or divine judgment.** Norms come from the host's definitions with provenance (`SourcedNorm`).
  A person holds an _understanding_ of a norm, with a standing and a conviction. That understanding is
  not a ruling. The library never computes divine acceptance. Where schools of thought differ, the
  position HF takes, and why, is recorded in
  [research/decisions.md](https://github.com/adam0white/human-framework/blob/main/research/decisions.md).

## Further reading

- [docs/framework.md](https://github.com/adam0white/human-framework/blob/main/docs/framework.md): the architecture, which module owns which state slice, the
  utility terms and will rules.
- [docs/findings.md](https://github.com/adam0white/human-framework/blob/main/docs/findings.md): negative findings recorded during development.

## License

MIT; see [LICENSE](LICENSE). The repository's `docs/` and `research/`, which this README links to, are
CC BY 4.0.

## fdlibm notices

`dist/core/libm.js` ports `e_exp.c`, `e_log.c`, `k_cos.c`, `k_sin.c` and `e_rem_pio2.c`
from Sun/FreeBSD fdlibm. The original notices are preserved below and in that module.
Sources: [Netlib fdlibm](https://netlib.org/fdlibm/) and
[FreeBSD e_exp.c](https://cgit.freebsd.org/src/tree/lib/msun/src/e_exp.c).

```text
 * fdlibm notices: e_exp.c (Sun 2004); e_log.c, k_cos.c, k_sin.c and e_rem_pio2.c (Sun 1993).
 * Sources: https://netlib.org/fdlibm/ and FreeBSD lib/msun/src/e_exp.c.
 * ====================================================
 * Copyright (C) 2004 by Sun Microsystems, Inc. All rights reserved.
 *
 * Permission to use, copy, modify, and distribute this
 * software is freely granted, provided that this notice
 * is preserved.
 * ====================================================
 *
 * ====================================================
 * Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
 *
 * Developed at SunSoft, a Sun Microsystems, Inc. business.
 * Permission to use, copy, modify, and distribute this
 * software is freely granted, provided that this notice
 * is preserved.
 * ====================================================

```

### Narration and game phrasebooks

Every narrated live event receives its wording choice when emitted. The Run owns
one seeded stream and a recent-choice window for each person and semantic key.
`inspect`, detached `preview` and chronicle output share the renderer. Reading or
paginating does not consume randomness. Choices never consume actor RNG.

Games pass reviewed phrasebooks in `RunSpec.definitions.lexicon.wordings` and
partial per-person overrides in `lexicon.voices`. Both use the closed keys exported by
`NARRATION_TEMPLATES` (event frames) and `NARRATION_FRAGMENTS` (predicates and
reasons), and must retain the exact named slots. Missing keys use the
plain-English defaults through the same selection route. For example:

```ts
lexicon.voices = {
  selim: {
    'decision.act': [
      'I will {action}.{why}',
      'I choose to {action}.{why}',
      'I intend to {action}.{why}',
      'I have decided to {action}.{why}',
    ],
    'suggestion.resolved': [
      'I {verdict}.{reason}',
      'After considering it, I {verdict}.{reason}',
      'This time, I {verdict}.{reason}',
      'I {verdict} after thinking it over.{reason}',
    ],
  },
};
```

The `{verdict}` slot is a complete grammatical predicate, such as `accepted the
advice`, `decided to follow the advice` or `refused the advice`. Do not append `the
advice` again. Host phrases should speak in the person's first person and must
not claim divine acceptance or a religious ruling. Norm reasons describe only
the person's own understanding.

Phrasebooks also replace verdict predicates and reason sentences through the same
`wordings` and `voices` tables. This faculty is always on. Add one or more
distinct alternatives under a closed semantic key; omitted keys use plain English.
Unknown keys refuse admission with `invalid-schema` and a message naming the key.
For example, a person's table may contain:

```ts
// Add these fragments to the same person's table.
const fragments = {
  'verdict.complied': [
    'will do it if you insist',
    'will do it, though I disagree',
    'will follow your request reluctantly',
    'will do as you ask, despite my doubts',
  ],
  'verdict.deferred': [
    'will consider it after I {alternative}',
    'will {alternative} first',
    'need to {alternative} before considering your request',
    'will consider your request after I {alternative}',
  ],
  'reason.need:rest': [
    'I need rest.',
    'I need to rest first.',
    'I need time to recover.',
    'I need a pause to recover.',
  ],
};
lexicon.voices = { ...lexicon.voices, selim: { ...lexicon.voices?.selim, ...fragments } };
```

Verdict keys are `verdict.assented`, `verdict.complied`, `verdict.deferred`,
`verdict.modified`, `verdict.refused`, `verdict.commanded`, `verdict.cannot` and
`verdict.deferred.later`.
`verdict.cannot` describes recorded inability; ordinary refusal uses `verdict.refused`.
Deferred and modified fragments require `{alternative}` when a winning action is
recorded. It contains the action's counter-offer label. Author those labels as
base verb phrases if using frames such as `after I {alternative}`. A deferral
without a winning action uses `verdict.deferred.later` with no slots. A deferral
behind a commitment can use the optional ninth key `verdict.deferred.promise`.
Author it with the noun phrase slot `{promise}`. Only the recorded
`commitmentLabel` can fill that slot. Omit the wording or the label for
the ordinary `later` response. A counteroffer cannot create a promise.

Games can author complete sentences, including contractions and exclamations:

```ts
const replies = {
  'suggestion.resolved': ['{verdict}{reason}'],
  'verdict.assented': ["Yes! Let's go."],
  'verdict.deferred': ['I will {alternative} first.'],
  'verdict.deferred.later': ['Not yet. Ask me again later.'],
};
```

The wrapper and fragments use the same existing phrasebook route, without a switch.
A wrapper without literal `I {verdict}` must resolve all eight `verdict.*` keys
to authored fragments through the effective voice/game tables. The promise key stays optional. Admission names
the first missing key; it never silently mixes complete sentences with built-in
predicates. The example above is an excerpt: supply the other five verdict keys
before admitting the run. Keep fragment grammar consistent across inherited tables.
Other verdicts have no slots. Reason keys use `reason.` followed by a catalogued exact
reason or family, such as `reason.need:rest`, `reason.distrust`, `reason.norm` or
`reason.skill`. The exported `NARRATION_FRAGMENTS` catalog lists every admitted key and its slots.
Reason variants are complete sentences without slots. An exact reason entry of `['']`
can suppress a redundant explanation after a complete answer. The outer template still
needs both slots. Check your whole lexicon with `wordingIssue(lexicon)`. It returns
`undefined` on success or a typed error with a path.

The outer `suggestion.resolved` template must now retain both `{verdict}` and
`{reason}`. The renderer adds a leading space to a nonempty reason; an unknown
engine reason renders as an empty string. Game text never needs to parse reason
codes or choose a phrase from an event index. Each used fragment receives a
recorded choice through the event-time selector. Reads reuse those choices and
consume no randomness. Partial person voices fall through to run wordings and
then the English defaults for each fragment.

Migration: add `{reason}` to existing `suggestion.resolved` templates. Move host
verdict and reason tables into the lexicon and remove the host adapter. Keep the
predicate grammar (`I {verdict}.`), including `{alternative}` where required.
Current engine archives replay exactly; archives from older engine builds require
a fresh run under the current engine policy. Decision motives and aggregate daily
verdicts keep their built-in wording: a motive is not an objection, and an
aggregate does not retain each reply’s alternative. Label expansions, other
daily-summary fragments and inspection/chronicle-change projections remain
built-in English.

The window excludes up to two previous alternatives for each person and meaning,
while always leaving at least one candidate. A single authored wrapper stays fixed;
two alternatives alternate. With four or more alternatives, two recent choices stay
excluded. Unrelated events do not clear a person's window.

At emission, mood, trust in the advising voice and strength of the habit for the
chosen act are captured in broad tenth bands. Low mood, distrust and practiced
acts favor shorter alternatives; the converse favors longer ones. This is a
bounded style heuristic, not a claim about psychology. It changes narration only.
The captured evidence travels with the chosen phrase for exact replay; readers
never consult later or hidden actor state. Cross-person forecasts still use
only the observer's admitted impressions.

Archive format 7 deliberately changes replay identity after format 6. Start
fresh for older archives. The canonical hash algorithm and its golden tests
remain unchanged.
