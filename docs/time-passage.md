# Whole days between scenes

A host can account for an interval in which every living person followed a
stable routine. It supplies the actual work and sleep budget per day. It can
also record one kind of practice per person per day. The declaration belongs
to one accepted step and travels with its replay history.

Use this when the host knows that provisions and ordinary rest maintained
each person's daily state. Use ordinary steps whenever a player can intervene,
supplies change, a choice matters, or the outcome of work is in doubt.

## Host contract

This example starts at the current time of a run with one living person,
Ada, and an authored `clay` skill.

```ts
import { step, type Run } from '@adam0white/human-framework';

function accountForWorkshop(run: Run, at: number) {
  const hour = 3_600_000;
  const days = 10;
  return step(run, {
    until: at + days * 24 * hour,
    inputs: [],
    passage: {
      days,
      people: [
        {
          person: 'ada',
          workMs: 7 * hour,
          effort: 0.6,
          sleepMs: 8 * hour,
          practice: {
            skill: 'clay',
            durationMs: hour,
            difficulty: 0.5,
            quality: 0.7,
          },
        },
      ],
    },
  });
}
```

- Give one account for each living person. Omit dead people. A new interval
  starts with the people alive at its opening.
- Choose a positive whole number of 24-hour days. Omit `fidelity`. The engine
  records daily resolution with the opening time of day as its anchor.
- Work and sleep together must fit one day. The balance is awake rest.
  Zero work requires zero effort. Effort, difficulty and quality are in
  `[0, 1]`. Practice uses part of the declared work time.
- Deliver other inputs separately. Resolve pending requests and finish
  activities. Close open offers and wait for sleepers to wake. A queued
  input or scheduled routine choice inside the interval requires ordinary
  time. So do bleeding, incapacity, active crises and a pregnancy due by
  the end of the interval.
- Inspect the returned result. A refusal leaves the entire run unchanged,
  including any work proposed before an emergency arose. Retry from the
  previous clock with ordinary steps and actual host receipts.

## What advances

| Part of a life                                                              | Rule                                                                                                                                                      |
| --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Age, pregnancy, courtship, mourning                                         | Readers use the reached clock and recorded dates. No birth, meeting or consent is inferred.                                                               |
| Fitness                                                                     | Closed exponential toward the equilibrium implied by detraining and work. The age ceiling is sampled at each reached boundary, at most one day apart.     |
| Wounds, illness, health                                                     | The body integrates its existing rates, weighted by work, awake rest and sleep at the same trial state. A physical emergency refuses the interval.        |
| Mortality and chronic onset                                                 | The life owner integrates risk over the resulting paths and commits reached draws in the ordinary order. A death ends further practice.                   |
| Skills                                                                      | Retention decays with elapsed time. Recorded practice applies once per completed day through the existing challenge, aptitude, quality and transfer laws. |
| Memory, ties, character, habits, beliefs                                    | Ordinary owners advance and close each calendar day. Existing episodes can become gists.                                                                  |
| Commitments                                                                 | Deadlines still apply. An unfulfilled promise can break and leave a memory. The host supplies no inferred attendance or excuse.                           |
| Hunger, thirst, sleep pressure and debt, bladder, exertion, depletion, pain | The routine holds the opening phase of the daily cycle. There is no invented meal or sleep receipt.                                                       |
| Mood, stress and psychological needs                                        | Daily drift pauses. Specific emotions still decay. Reached events and appraisals can still affect a person.                                               |
| Within-day dozing and crisis onset                                          | Elapsed routine time spends no hazard budget. The engine retains any earlier draw and only the integral already reached.                                  |

The source [controls](../packages/human/test/run-passage.test.ts) compare one
ten-day account with two five-day accounts, then resume ordinary time. People,
continuations, pending events, owner clocks and random state must agree
exactly. Transaction counts and history hashes differ. Other controls check
analytical mortality and chronic-onset crossings, 90-day fitness half-life,
armed doze and crisis budgets, emotional decay, medical recovery, actual
promise deadlines, gestation, native and journal replay, whole copies and a
forged account with recomputed hashes.

For a separate timing run, use `node scripts/bench-frontier.ts passage 5`
under the [Lab suite lock](performance-5.md#reproduce). The 12-person
workshop covers 30 days, two healing injuries and six people practising a
skill. Each repetition checks two 15-day intervals and full replay outside
the measured call. This workload has a different contract from a day lived
through timed receipts and decisions.

`node scripts/bench-calendar.ts` checks a longer interval. It starts six
people aged 3, 16, 31, 34, 52 and 68 at 07:00. The four adults each work
six hours per day, including an hour of pottery practice. The two younger
people have no work or practice. These initial schedules stay fixed.
Run with `1` for a 31-day check or omit the argument to cover 1,096 days.

The script compares a single declaration with monthly declarations on an
independent branch. Every emitted event and the final people, owner clocks,
continuations, queue and random state must agree. Each living practitioner
must have exactly one hour of practice per elapsed day. It also replays the
archive and checks the first minute of ordinary time after both kinds of
restore against uninterrupted play.

## Staged comparison in The Night Watch

The host trial for `lab-x301` asks whether a declared routine preserves the
state that matters at the second winter's first dusk. The comparison uses
the headless Keeper from `games/watch/test/watch/years.ts` in the Lab
repository at `80a7e2f6b6334461b34b1d2dcff264cf74cc28bd`, scenario 31.
It exercises a private host adapter against HF source. The adapter changes
no game in production.

The control and trial resume the same thaw checkpoint. The control lives the
season by ordinary Watch rules. The trial keeps seasonal transitions, daily
calendar hooks, prayer commitments, cards and ordinary winter night. It
offers one whole day at a time, after waking and closing active work. A
refusal returns to the host's ordinary day. The host records an error if
its ordinary fallback also fails.

The trial uses the following schedule.

1. Consider year days 93 through 358. Keep every fifth day, open cards,
   season changes, lessons, fire, harvest, the fair and their preceding days
   at ordinary resolution.
2. Each resident has nine hours of sleep and one 15-hour daytime offer from
   the game's `dayOffers`. Weight each option by the matching routine's
   `chance`, defaulting to one. In offer order, select by cumulative weight
   at the fractional part of `day * (sqrt(5) - 1) / 2 + phase`. Here `day`
   counts midnights since the start of play. For each code point of the
   person's ID, compute `h = (31 * h + codePoint) % 1009` starting at zero.
   Set `phase = h / 1009`.
3. Use the offered effort and difficulty. For skill work use the same
   duration and 0.7 practice quality as Watch's completion receipt. This
   timetable predicts activity. It supplies no decision, consent, contact,
   attendance or success evidence.

Compare public host readings after restoring each saved copy. Require the
same clock, ages, living people and marriages. Allow a difference of one
birth. For fitness, health, each skill's retained competence and trust in
the Keeper, require maximum absolute error at most 0.05. For need levels,
affection and familiarity require mean absolute error at most 0.1. Check
stored need reservoirs separately. Check the next winter night through
dawn as a continuation test. The first seed is 7. Seeds 3 and 11 are
independent follow-ups.

### Development run on seed 7

Both simulations used the same pre-release HF 5 source on Node 26.12.0.
An earlier run without passage support also reached the ordinary control's
exact saved bytes at dusk and dawn. The ordinary dusk copy digest was
`9c73970596957bebf4cbfb65c6b6e7a4f205b57f6425e32d01fb928a369a8c91`.
The control took 319.5 s from thaw to dusk. The trial took 90.8 s with CPU
profiling enabled. These are single observations on a shared Mac.

The engine accepted 207 days and recorded 343 days of practice across the
cast. No day required fallback. Both runs reached dusk at minute 440220
with the same 12 people alive including the Keeper, the same ages, one
marriage, no births and 20 sacks of grain. Condensed memories numbered 94
in the control and 81 in the trial. Both runs finished the next night.

The schedule failed the skill criterion. Of 33 competencies, one differed
by more than 0.05. Samira finished with sling competence 0.72358 in the
control and 0.77527 in the trial. The trial assigned 29 days of sling
practice against 16 in the control. Her last practice also came 91 days
later. A close cast average concealed large individual differences. One
water need differed by 0.673 and one directed affection by 0.477 at dusk.

A second schedule learned from each person's completed daytime activities
on previous ordinary days. It grouped offers by skill, home or other work.
It counted days without completion as home. It combined observations from
the preceding 90 days with 18 days of nominal weights, distributing each
category's observations in proportion to its current offers' weights. It
used the same rotation and day selection. It recorded 433 practice days
and raised the largest skill error to 0.05379. The prior ordinary days
sampled during this intervention did not predict the uninterrupted season
closely enough.

A third schedule kept a full week in every 28 days at ordinary resolution
and used the original weights. A fourth returned to the original schedule
but required ordinary resolution for all of autumn. Only this fourth
schedule passed the seed 7 criteria. All four reached the following dawn.

| Dusk comparison                          | Ordinary | Every fifth day | Learned weights | A week in four | Ordinary autumn |
| ---------------------------------------- | -------: | --------------: | --------------: | -------------: | --------------: |
| Declared days                            |        0 |             207 |             207 |            193 |             138 |
| Declared practice days across all people |        0 |             343 |             433 |            312 |             226 |
| Seconds from thaw                        |    319.5 |            90.8 |            81.8 |          115.1 |           202.6 |
| Condensed memories                       |       94 |              81 |              81 |             83 |              87 |
| Largest skill error                      |        0 |         0.05169 |         0.05379 |        0.05427 |         0.03890 |
| Mean need error                          |        0 |         0.05315 |         0.05315 |        0.04996 |         0.02436 |
| Mean stored reservoir error              |        0 |         0.04158 |         0.04158 |        0.03250 |         0.02918 |
| Mean affection error                     |        0 |         0.04245 |         0.04245 |        0.03792 |         0.02276 |
| Mean familiarity error                   |        0 |         0.01154 |         0.01154 |        0.00910 |         0.00155 |

The comparison used absolute errors. Every schedule matched health and
trust in the Keeper. Fitness differed by less than 0.00001. Keeping
autumn ordinary still left a single need 0.267 away from the control and
a directed affection 0.247 away. A small mean does not guarantee that a
specific household's next encounter will play out the same way.

### Held-out seeds

The ordinary-autumn policy, comparator and thresholds were fixed before
running seeds 3 and 11. Both sides used the same development snapshot of
HF 5. These trials test the host's predictions. The passage API by itself
cannot establish what a person would have chosen on an omitted day.

Seed 3 failed at dusk and again at dawn. All 13 people including the
Keeper, both marriages, the clock, ages, health and trust agreed. Neither
run recorded a birth or a failed day. Both had 18 sacks at dusk and 15
at dawn. The trial accounted for 138 days and 258 practice days across
the cast. It reached dusk in 133.1 seconds versus 371.3 for ordinary play.

Two of 36 competencies exceeded the 0.05 limit. The affected skill was
sling use in both cases. Hours below count practice since thaw.

| Person | Ordinary competence | Trial competence | Practice hours, ordinary / trial | Days since practice, ordinary / trial |
| ------ | ------------------: | ---------------: | -------------------------------: | ------------------------------------: |
| Idris  |             0.68982 |          0.74739 |                        180 / 375 |                        148.83 / 18.83 |
| Samira |             0.70173 |          0.75894 |                        180 / 360 |                         122.83 / 5.83 |

To isolate the effect of elapsed time, we read the trial's skill state
through the same [retention function](../packages/human/src/skills/skills.ts)
with only the last practice date replaced by the ordinary date. The two
errors fell from 0.05757 and 0.05721 to 0.00869 and 0.01069. The trial's
last practices took place during autumn, after ordinary decisions resumed.
The earlier changes that led to these different decisions remain unresolved.
The reported gate uses the original, unaltered readings. One water need
differed by 0.587 and one directed affection by 0.237 at dusk.

The first ordinary run of seed 11 stopped on day 138 of play. Scenario 31
submitted a marriage with `acceptedProposal`. Its pinned HF 4.17 accepts
that field. Starting in HF 4.19 a ceremony requires both partners' consent
records. We preserved this failure and resumed both arms from the same thaw
with one host correction. The adapter records the proposer's own choice
and the respondent's acceptance, each aimed at the other person, and
submits both decision IDs. A refusal clears the pending proposal. The
Keeper's blessing supplies neither partner's consent.

Seed 11 then reached dusk and dawn on both sides with the same 14 people
alive including the Keeper, the same ages, three marriages, one birth and
14 sacks. The trial took 188.9 seconds to dusk versus 485.9 seconds in the
control. It accounted for 137 days and 254 days of practice. The engine
refused a declaration on year day 198 while activities remained open.
The ordinary day succeeded.

The ordinary control also needed Watch's own recovery on day 296 of play.
A receipt at 21:00:55.395 led to an `ineligible crisis boundary` refusal.
Watch rolled back that day and replayed it at home without work or company.
The comparison therefore lacks an uninterrupted ordinary control on this
seed. We counted the recovery as a failure.

Idris's sling competence alone exceeded the skill limit on seed 11.
The control read 0.68830 after 180 hours of practice and a 130.83-day gap.
The trial read 0.74715 after 375 hours and a 26.83-day gap. Holding the
last practice date at the ordinary date reduced the error from 0.05885 to
0.01930. Changing the date for this diagnostic did not change the gate.

We also checked whether the order of substitutions mattered. For each
failed skill, we started with the ordinary state, substituted the trial's
three stored fields in each of the six possible orders, then averaged
the change in competence at each substitution. The three signed averages
sum to the measured difference before rounding.

| Seed and person | Level at last practice | Total practice time | Date of last practice | Trial minus ordinary |
| --------------- | ---------------------: | ------------------: | --------------------: | -------------------: |
| 3, Idris        |               −0.00843 |            +0.00974 |              +0.05626 |             +0.05757 |
| 3, Samira       |               −0.00311 |            +0.00725 |              +0.05307 |             +0.05721 |
| 11, Idris       |               +0.00429 |            +0.00944 |              +0.04512 |             +0.05885 |

The date made the largest contribution in all three cases. On seed 3 both
people had a lower level at last practice in the trial, yet their more
recent practice left them more competent at dusk. This calculation
explains the reading given those records. It cannot explain why either
person chose different work after ordinary play resumed.

| Absolute error                   | Limit |  7 dusk |  7 dawn |  3 dusk |  3 dawn | 11 dusk | 11 dawn |
| -------------------------------- | ----: | ------: | ------: | ------: | ------: | ------: | ------: |
| Largest skill difference         |  0.05 | 0.03890 | 0.03892 | 0.05757 | 0.05758 | 0.05885 | 0.05886 |
| Mean need difference             |  0.10 | 0.02436 | 0.02021 | 0.03278 | 0.02791 | 0.02405 | 0.02662 |
| Mean stored reservoir difference |  0.10 | 0.02918 | 0.01971 | 0.02721 | 0.01744 | 0.02255 | 0.01842 |
| Mean affection difference        |  0.10 | 0.02276 | 0.02260 | 0.02162 | 0.02170 | 0.02251 | 0.02338 |
| Mean familiarity difference      |  0.10 | 0.00155 | 0.00148 | 0.00122 | 0.00273 | 0.00141 | 0.00849 |

Health and trust in the Keeper matched exactly throughout these six
comparisons. The largest fitness difference was below `3e-15`. These are
observations from a private adapter and development snapshot, before the
release build. Its HF source tree fingerprint was
`676be388bdfc3f9f7ab5ba0c1563b669a9657b1824f3e28dcfaa92667343eb73`.
The ordinary-autumn policy failed both held-out seeds. Keep Watch on
ordinary time. Use a whole-day declaration only for work the host actually
knows took place.

### Which autumn practices differed

We read the completed daytime outcomes in each person's memory at dusk.
We grouped them by Watch's year day, from 270 through 364. Each person
had one daytime completion per day on both sides, except for Idris on
year day 356 in the seed 11 control. That was the recovery on day 296 of
play. The last declaration on both trials was year day 268.

| Seed and person | First harvest replaced by craft | First harvest replaced by sling practice | All trial sling practice days in autumn |
| --------------- | ------------------------------: | ---------------------------------------: | --------------------------------------- |
| 3, Idris        |                             283 |                                      285 | 285, 292, 299, 308, 346                 |
| 3, Samira       |                             285 |                                      287 | 287, 294, 301, 310, 359                 |
| 11, Idris       |                             283 |                                      285 | 285, 292, 299, 308, 338                 |

The controls recorded no autumn sling practice for these people. On
seed 11, Idris also swapped rest and harvest on days 271 and 272. All
three first changes in practice preceded the recovery. The final sling
completion in each trial matched the skill's last practice timestamp
exactly. These retained outcomes locate the changes in activity. They
do not preserve the competing scores that led to each choice.

### Sleep acceptance control

The ordinary seed 11 recovery led to a separate
[public API reproduction](../packages/human/test/run-sleep-settlement.test.ts).
On engine seed 6, the person began with mood valence −1 and a sleep
pressure of 0.6. A host accepted a 450-minute sleep and requested the
first 180 minutes in one step. The engine refused with the same
`ineligible crisis boundary` message. A separate call for the first minute
let the run continue.

Only the body owner had applied the new sleep mode at the start of
its span. The other owners still saw the awake person. The engine now
applies the change at the host's acceptance. An offer and a person's
choice alone leave the body awake. Both step schedules finish with the
same needs, crisis state and random cursor. The already drawn crisis
budget remains in place and accrues zero pressure during sleep. The
archive replays exactly. This control tests the engine defect separately
from the host's prediction of daily work.

### Repeating seed 11 after the sleep correction

On 27 December we resumed the same thaw twice with the same host and
ceremony correction. A private copy of the development engine changed
only the sleep settlement in the dispatcher and body owner. We retained
the original development build identifier
`6533009500d568dae3b15d91e0de5d43a63a00512fcff322c6b7acc6d1dc2068`
in that copy solely to read this experimental checkpoint. The changed source
fingerprint was
`df10443888eb1d853735cda8a5f990e7e7dee8a6498da3f39580b59b658268b4`.
It was never distributed.

Both runs reached dusk at minute 440220 and dawn at 441000 with no
day requiring recovery. The trial declared 137 days and 254 person-days
of practice. A refusal on year day 198 returned to ordinary time. With
the observer active the ordinary and trial runs took 268.1 and 112.7
seconds from thaw to dusk. These are separate development runs on a
shared machine.

Only the skill criterion still failed. Idris's sling error was 0.05885
at dusk and 0.05886 at dawn. The ordinary run recorded all 275 daytime
completions, including the one missing on year day 356 in the earlier
control. Correcting sleep did not remove the forecast error.

We also recorded the offers and public decisions for Idris. Within each
run we matched the accepted start, 900-minute completion, timestamps
and action to each decision. Across runs we paired 135 ordinary days by
Watch year day after the first declaration. Decision times matched on
day 95. On the other 134 days the trial started between 30 ms earlier
and 23 ms later. The alternative names and vetoes agreed. Only the
offered skill difficulties differed. Watch derives these from each
person's current skill. The chosen action differed on 78 days.

These differences in the offers and choices were measured on the earlier
development snapshot. We did not repeat this Watch experiment on the
frozen build used for the [performance measurements](performance-5.md),
`e26d24ee387fd476a3ca9b9e7e5f9f2d28b37ecae930386860073ecaf54981db`.

On year day 93 Idris completed craft in the control. The trial declared
days 93 and 94. A declared practice can teach a skill, but supplies no
completed action from which to learn an outcome expectation. At the
next ordinary decision on day 95 the control had two samples of craft
and one of sling practice. The trial had one of each.

The [memory owner](../packages/human/src/memory/memory.ts) gives an
expectation confidence of `samples / (samples + 3)` at these defaults.
The [curiosity owner](../packages/human/src/curiosity/curiosity.ts) uses
the remaining uncertainty. The table gives the score of the trial's
chosen action minus the score of the control's chosen action. Positive
values favour the trial's action. The last column measures the change
in that gap attributable to the recorded `curiosity:unknown` term.

| Year day | Ordinary action | Trial action   | Ordinary gap | Trial gap | Uncertainty contribution to change |
| -------: | --------------- | -------------- | -----------: | --------: | ---------------------------------: |
|       95 | Sling practice  | Craft          |      −0.0298 |   +0.0102 |                            +0.0556 |
|      283 | Harvest         | Craft          |      −0.0830 |   +0.0008 |                            +0.0599 |
|      285 | Harvest         | Sling practice |      −0.0580 |   +0.0011 |                            +0.0393 |

On day 95, exchanging only that term for every live option exchanged
the two winners. On day 285, substituting the ordinary term in the
trial restored harvest to first place. The reverse substitution left
harvest first in the ordinary scores. These are arithmetic checks on
recorded choices. They cannot establish a season-long counterfactual.
Watch continues to run ordinary days.

### First disagreements on both held-out seeds

The [Watch record](https://github.com/adam0white/games/blob/main/games/watch/docs/time-passage-2026-12-27.md)
extends the comparison to the three residents outside the tolerance.
A read-only observer reproduced all four dusk saves and separate actor,
world and queue records from the earlier development snapshot. The
available actions and vetoes agreed on all 402 paired resident-days.
The chosen action differed on 206 of them.

On the first disagreement for each resident the ordinary choice was
sling practice. The trial choice was craft. Swapping only the count of
craft samples in the uncertainty term reversed all three winners in
both directions. On seed 11 Idris had practised for 120 hours in both
runs. Only the ordinary schedule produced a second observed outcome.
This isolates a change in expectation despite equal recorded hours.
The later effect on a full season of practice remains unresolved.
