# Changelog

Releases of Human Framework (HF), packaged as `@adam0white/human-framework` (`@human/framework` up to 2.1.0). The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions follow [Semantic Versioning](https://semver.org/).
The release version is the package version, tagged `vX.Y.Z`. Up to 3.x each entry also names the
`ENGINE_VERSION` (simulation behaviour and save format) it ships; from 4.0.0 the engine version is the package
version, stamped with build and schema hashes in `RUN_ENGINE`. See the version policy in
[packages/human/README.md](packages/human/README.md#versions). The games in `apps/site` are not covered here.

`npm run release` publishes the section whose heading matches the package version as the GitHub release notes.
Each released section opens with `Engine: X.Y.Z.` matching `ENGINE_VERSION`; the script refuses otherwise. Use
absolute links in sections, since they are copied into the release page.

## [5.3.1] — 2026-12-30

Engine: 5.3.1.

### Fixed

- A recent run copy now keeps the same allocation receipts whether you trim a live
  run or restore a full copy first. People can have the same episode or gist
  number. Restoring a full copy can share equal references between them.
  Each person's counters now retain only their own earlier receipts.
  The discrepancy affected the copy digest. We observed no change in a person's
  current state or next decision.
- The copy schema is unchanged. The engine stamp advances with the package.
  Open earlier copies with their original engine.

## [5.3.0] — 2026-12-30

Engine: 5.3.0.

### Added

- `appraiseExchange` reads a person's recent observations, acquisitions and commitments.
  It distinguishes a typical price for the same quantity from the value of keeping or
  replacing the goods. A traveller who gathers supplies easily may ignore a discount.
  A tired traveller may take an interest in that same offer.
- [The same offer after two different weeks](https://github.com/adam0white/human-framework/blob/v5.3.0/packages/human/examples/exchange.ts)
  holds the prices, receipts and stock fixed. Only the observer's working conditions change.

### Migration

Start new runs with 5.3.0. Keep the engine that wrote each existing archive. The new
function is a read-only export under `/experience`. A host can use it alongside an
earlier run. It requires no archive migration and never changes a bid or transfers goods.

## [5.2.0] — 2026-12-29

Engine: 5.2.0.

### Added

- `step` reports private learning receipts in execution order. Use `learning` to distinguish
  hands-on practice, practice recorded at the end of a day, observation and transfer.
  Each receipt compares competence immediately before and after the opportunity.
- The short-session driver exposes `lastLearning()` for the most recent committed turn.
  Restoring a session rebuilds those receipts from its commands. Failed turns leave them intact.
- The joinery example compares three ways to spend fifteen minutes with a craftsperson.
  It checks the lesson against what the learner remembers at noon.

### Fixed

- A learner cannot earn an instruction bonus by naming themselves as the teacher.
  For solo work omit `instruction`. Observing one's own work can still count as an
  observation without teaching the skill a second time.
- A transfer that contributes nothing now leaves the related skill's forgetting curve alone.
  A potter practising clay with a zero transfer to wood used to reset the date of the last
  woodworking lesson. That changed future estimates of retained skill.
- [A refresher after a long break](https://github.com/adam0white/human-framework/tree/v5.2.0/research/skill-retention-2026-12-29)
  could leave someone less skilled a week later than skipping the lesson. The retention
  floor now uses the earlier peak. Current ability still declines during disuse.

### Updating

Start new runs with 5.2.0. Keep the engine that wrote each existing archive. Learning
receipts are host output. Continue to use personal readings for a player-facing view.
For portable people, upgrade the receiving game first. HF 5.2 accepts 5.1.3 skills.
The older engine rejects retained skills carrying the new optional `peakLevel`.
A 5.2 receiver cannot reconstruct a peak that an earlier refresher on 5.1.3 overwrote.

## [5.1.3] — 2026-12-28

Engine: 5.1.3.

### Fixed

- An unchanged sleep debt could make `step` fail with `limit-exceeded: readout
  interpolation`. At 46.57776 hours, cancellation in a quartic fit produced an
  error larger than the ordinary tolerance. Splitting the interval repeated
  the same error. HF now uses the exact constant when a fit misses tolerance
  and all five fitting samples and four independent checks agree exactly.
- The [regression tests](https://github.com/adam0white/human-framework/blob/v5.1.3/packages/human/test/daily-body-projection.test.ts)
  cover stepping, restore and replay. Changing any one sample still forces
  subdivision. The work limits and tolerances stay the same.
- A newly authored person could already need to fall or stand at the opening
  time. Ordinary steps now apply a physical change due at that instant once,
  before advancing. A proposal that changes nothing still fails. The
  [two-person test](https://github.com/adam0white/human-framework/blob/v5.1.3/packages/human/test/run-body-branches.test.ts)
  checks a companion, a split step, save recovery and replay.

Start fresh runs with 5.1.3. Reopen native archives with their original build.

## [5.1.2] — 2026-12-28

Engine: 5.1.2.

### Performance

- A person comparing routes with a common workload can reuse completed steps of the
  physical forecast within that decision. Each route retains its exact endpoint,
  peak needs and numerical work limit.
- In the paired Exile study, 22 of 48,000 ticks exceeded 50 ms, down from 66.
  Both builds made the same 9,292 decisions. The host and private state matched
  at every measured dawn. Some ticks still exceeded the 20 Hz budget.
  See the [comparison and controls](https://github.com/adam0white/human-framework/blob/v5.1.2/docs/forecast-reuse.md).

The public API, archive schema and numerical policy stay the same. Start fresh runs
with 5.1.2. Reopen each native archive with the build that wrote it.

## [5.1.1] — 2026-12-28

Engine: 5.1.1.

### Performance

- Ordinary runs avoid serializing complete body trajectories for a cache lookup. A partial
  step can reuse its immutable fit. Forecasts read the previous sample and the host frame directly.
- A hazard check at the current time samples decayed emotions from their anchors. It skips a
  longer probe only when pressure is zero and the other hazard checks agree.
- The [resident benchmark](https://github.com/adam0white/human-framework/blob/v5.1.1/docs/resident-throughput.md)
  covers small groups at ordinary resolution and compares their decisions with 5.1.0.

The public API and numerical policy stay the same. Start fresh runs with 5.1.1.
Reopen previous archives with the build that wrote them.

## [5.1.0] — 2026-12-28

Engine: 5.1.0.

### Added

- `considerWork` lets a worker accept, defer or decline a shift. Their own needs, experience,
  relationships and alternatives affect the answer. The host checks each new shift separately.
- `workWindow` finds the first continuous block of free time around commitments, care and rest.
  The [household example](https://github.com/adam0white/human-framework/blob/v5.1.0/packages/human/examples/host-projections.ts)
  follows a proposed repair through a conflict, fatigue, recovery and pressure.

### Changed

- Read recent events from the tail of the journal. A self forecast copies the observer and
  projects the new events, retaining older evidence of which claims reached the listener.
  Freeze detached projections during copying. The [paired measurements](https://github.com/adam0white/human-framework/blob/v5.1.0/docs/projections-5.md)
  report costs at the Well, on Watch and in Exile.
- Check forecast selection against the admitted data. Update the compiler and development tools.

Start a new run with 5.1.0. Restore and replay existing archives with the build that wrote them.
Use an explicit portable-person import for a new chapter. The archive schema is unchanged.

## [5.0.1] — 2026-12-27

Engine: 5.0.1.

### Changed

- Reuse body readings across columns of the same numerical fit. Each column still decides
  independently when to subdivide. The needs solver reads only the character scores it uses.

### Fixed

- Freezing a polynomial object alone leaves its coefficient arrays mutable.
  A later reading can now observe a corrected coefficient instead of reusing a stale result.

Start a new run with 5.0.1. Restore and replay each existing archive with the exact build
that wrote it. The archive schema is unchanged. The new engine has a distinct build stamp.

## [5.0.0] — 2026-12-27

Engine: 5.0.0.

### Added

- People can learn from a failed demonstration, infer a procedure from their own work, revise a mistaken recollection and hold a purpose across years. New host readings separate retained events, imagined scenes and the person's current interpretation. [Examples and controls](https://github.com/adam0white/human-framework/blob/main/packages/human/README.md#experience-between-visits).
- A person can spend time investigating a premise. Planning can use explicit conditions, waiting costs, deadlines, uncertain consent and an outside option. A skill and a licence are separate requirements. [Seven comparisons](https://github.com/adam0white/human-framework/blob/main/research/opportunity-cost.md).
- Reports distinguish the deed, the witness and the delivery. Sight, a known language and the signal can bound what reaches attention. One deed reported twice earns one social response within the retained window. Safe outcomes can reduce alarm. A direct sighting can correct false news of a death.
- People can keep a duty for the group. Hosts can find mutually available pairs and record what each participant heard, rejected, countered or signed. [Two-party host example](https://github.com/adam0white/human-framework/blob/main/packages/human/examples/host-projections.ts).
- `step` accepts an explicit routine for [whole days between scenes](https://github.com/adam0white/human-framework/blob/main/docs/time-passage.md). Use this approximation only when the host knows the work, provisions and rest. The Night Watch exceeded the predeclared error limit on two held-out seeds and keeps ordinary time.
- `dutyOutlook` gives a witness conditional fatigue scenarios and counts uncertain departures separately. `traceRequest` distinguishes a private decision, a host settlement and a handover that someone observed.
- `compareRuns` and `compareChoices` locate differences between two verified runs. [Choice evidence](https://github.com/adam0white/human-framework/blob/main/docs/decision-evidence.md) includes all candidates, terms and draws even when the personal trace has expired. `probeChoice` can re-score a proposal without selected sources of influence while holding vetoes and the draw fixed. `verifyRunCopy` can check a trusted checkpoint off the main thread.
- Use `/experience` for detached projections, `/authoring` for sourced calendars, held norms and input ordering, `/portable` for person transfers and `/host` for the [transactional driver](https://github.com/adam0white/human-framework/blob/main/docs/host-starter.md). The public `wordingIssue` checks game narration.

### Changed

- Reduced repeated computation in numerical spans, decision preparation, state copying and replay. The [performance report](https://github.com/adam0white/human-framework/blob/main/docs/performance-5.md) separates matched workloads, native runtime measurements and whole-day approximations.
- Confirmed absence under a custom requiring a guardian now leaves the marriage pending for a recognized substitute. Both partners must still give their own consent. The fast and Eid calendar fields now schedule sourced commitments for people holding matching norms. See the [decision record](https://github.com/adam0white/human-framework/blob/main/research/decisions.md).
- Promises affect the named recipient's regard. Reviewing an attempt can rehearse a response. A host can supply `reviewLabel` for a commitment and an optional `verdict.deferred.promise` phrase for a recorded deferral.

### Fixed

- Hosts can deliver observations attached to accepted and rejected activity starts. Previously these reports could pass validation and then disappear.
- A missed Eid gathering cannot create individual prayer debt. Missing a recommended personal plan can still disappoint its holder. Daily prayer debt and make-up accounting stay separate.
- A doze crossing, prolonged starvation and the first interval of an accepted sleep activity now respect the reached physical boundary. The dead receive no later evening reviews or day closures. Active relationships and continuing bonds have separate capacity.
- The release and deployment commands check the completed aggregate and triggering workflow for the exact pushed revision. A retry recognizes a completed tag push or matching upload after a lost response. Drafts and incomplete uploads require reconciliation.

### Migration

Start new runs. A 4.x archive, journal or trusted checkpoint requires its original build. Keep that build for reading old evidence. To start a new chapter, explicitly project a portable person, map the receiving world's identifiers and validate the result. HF 5 version-two projections require both experience and learned skills. Map old skill ids to the receiving host's domains. The host retains its world, custody and permissions.

Read [the host guide](https://github.com/adam0white/human-framework/blob/main/docs/host-kit.md) before porting. Rebuild any worker with the same package version as the application. Replace deep imports with [public entry points](https://github.com/adam0white/human-framework/blob/main/docs/api.md). Use one scheduling route for each worship commitment. Remove duplicate host-created pledges if enabling the calendar route. Supply each spouse's attestation separately. Use a direct `saw` percept only for a sight the person could receive. Preserve the actual reporting channel for testimony.

## Historical Lab notes before the repository move

Lab release work moved to [games/lab](https://github.com/adam0white/games/tree/main/lab).
Client 0.5.22 and kit 0.5.39 supersede both proposals below. Their archives remain separate from the framework package.

### Lab client after 0.5.19

- Feedback dialog: when the preview promised only the note (the run could not be exported or did not fit), Submit passes `noteOnly` and `sendFeedback` no longer samples a fresh run snapshot.
- A linked feedback note returns its acknowledged record id, so the reference the dialog shows finds the note in the inbox. Chunked snapshots still return their upload reference.
- Inbox (`npm run lab:inbox`): a note sent with recording off never matches a linked timeline by name or id.

### Lab client 0.5.19 and kit 0.5.36

- Use the HF 4.17 chapter projection for coarse life while retaining its serialized clock format; remove the Lab client HF 3 dependency. Preserve old test data as captured fixtures. Kit admits client 0.5.19. Publication and consumer adoption remain pending.

## [4.19.0] — 2026-12-23

Engine: 4.19.0.

### Changed

- Require each spouse's own consent to a marriage. The `marriage` lifecycle input takes `consents`, one attestation (`person`, `stance`, evidence `basis`) for each partner, in place of `acceptedProposal`, which the engine never read. A missing or refused consent refuses the marriage and changes neither person; a guardian's consent never stands in for a spouse's. The engine trusts the host's attestation and does not check it against recorded proposal answers (owner confirmed, 2026-12-23).
- Refuse `fasting` and `eid` on a calendar day with `invalid-admission`. They were accepted and silently ignored. Author the fast or the Eid prayer as the person's commitments.

### Fixed

- Count only daily prayers (`salah`) towards the five-prayer unconsciousness waiver, once for each prayer, and drop only that stretch's prayer debts, including one whose make-up is already scheduled. Five unrelated worship duties could erase a missed prayer's debt.
- Keep a daily prayer's window only when the prayer begins inside it. A prayer begun before dawn counted as Fajr. The rule now holds for the commitment's pull, the obligatory weight of the `salah` norm, protection while under way, the omission rule and settlement; a prayer begun in its time and finished after it still counts. Eid and every other commitment keep the overlap rule. Make-ups keep it too, as an engineering choice. A prayer begun early and still under way when its window closes leaves the duty `broken`, with a debt and a breach, like any unprayed one: the research record does not say whether an early start by mistake lifts blame, so this is an engineering default, not a ruling (owner confirmed the default, 2026-12-23).
- Turn prompt recurrence off by default, as [the decision record](https://github.com/adam0white/human-framework/blob/main/research/decisions.md) states: `promptings.echoRate` defaults to 0 and accepts 0. The default was 0.1. Only people with the `fault` reading behave differently: they keep the guilt and lose the recurring pull.

### Migration

Start fresh from 4.18.0 saves and exports. Replay hashes change for every run that omits `promptings.echoRate`, and for runs with daily prayers. Replace `acceptedProposal` with `consents` in `marriage` inputs; `betrothal` is unchanged. To keep recurrence, author `promptings.echoRate` between 0.05 and 0.15. In the hour before its window a prayer no longer gets the commitment's pull or the obligatory norm weight, only the recommended weight, so offer travel to the mosque as its own activity. Both prayer rules recognise a daily prayer as a `worship` commitment under the norm id `salah`. A host that holds daily prayers under another id loses the five-prayer waiver it had in 4.18.0, and an early start still counts for them; use `salah` to get both rules.

## [4.18.0] — 2026-12-22

Engine: 4.18.0.

### Added

- Add `exportRunCopy` and `restoreRunCopy`: a host keeps its own copy of a live run and goes on from it without replaying the history. The copy carries the complete journals and the open activities' offer revisions, with a version, the exact engine identity and a checksum. A restored run continued byte-identically for four days in the fixture. The copy is trusted, not verified; `restoreRun` is unchanged and remains the way in for files.
- Add `exportRunCopy(run, { recent: true })`, `trimRun(run)` and `hasFullHistory(run)`: a run can drop its past and go on exactly as before, so a copy and the run's memory no longer grow with the time lived. A cut run kept every field of its state equal to the whole run's for three days in the fixture, with an injury, an open promise, a pending request, a queued arrival and a cut each day. Replay, restore from the archive, the autosave journal, the full hash and events before the cut are refused on such a run.

### Changed

- Make `step` cheaper with the same results. A later probe of an undisturbed body takes the cells an earlier, longer probe already integrated; need paths keep the fit of each interval; memory that the engine built from a checked state is frozen and not checked again, while every state from outside still is; and the body forecast shares one body for each sampled time. State, hashes and receipts stayed byte-identical in three games. Processor time fell by 23 to 43% and allocation by 25 to 41%, by game.
- Keep at most 512 character readings per trajectory instead of 4,096. Results are unchanged. In one 18-night kitchen story, memory at the end fell from 332 MB to 99 MB and 4% more readings were worked out; the state was identical at 19 points.

### Fixed

- Fix a run that could never go on. Where a need crossed a threshold inside one millisecond, the mood's numerical cell was already 1 ms wide with an error of 3e-12 against a tolerance of 1e-12, so `step` returned `limit-exceeded` for every later time. A 1 ms cell may now keep an error of at most 1e-9, measured against 64 steps within the millisecond and carried in the cell and the owner's error total. Anything larger is still refused. Runs that met no such cell are unchanged.
- Mark a superseded queued offer revision inapplicable so later steps can advance with the newer book.
- Reject an offer book if any participant is absent from the run.
- Require each action outcome to match the active offer’s action ID and the activity’s start time.
- Keep the active order ID so withdrawing an older order leaves its replacement in force.
- Let self-previews advance past unrelated host requests while retaining requests that involve the observer.
- Check opening kin scopes for missing premises, future times and invalid revisions before creating a run.
- Read only own properties for offers and queued suggestions so IDs such as `toString` work in inspection and decisions.
- Emit a `voice-promise` event with trust before and after each kept or broken promise in the step and the recipient’s event history.
- Restore project credit against the actor’s goal history and completed settlements even after closed goals leave the agenda.
- Begin pursuit from the selected offer’s goal terms only when the host accepts the start, even with decision retention set to zero.
- Show widowhood in held lifecycle readings only from the observer’s death evidence and preserve the factual waiting period.
- Reject conflicting dawn times on adjacent prayer days regardless of calendar order.
- Reject undeclared skills and conflicting learning domains in demonstrations, practice offers, actions and routines before learning.
- Keep action and target identities distinct in memory, curiosity and portable transfers, and refuse ambiguous legacy keys.
- Correct the F14 per-cycle estimates in the family comment without changing the conception prior.

### Migration

Under the existing 4.x exact-engine rule, start fresh if you have a 4.17.0 save or export. Active commands now carry an `orderId`. Steps that keep or break a promise emit a `voice-promise` event. Portable transfers refuse ambiguous legacy action/target keys. Hosts that send malformed offers, outcomes or kin scopes, or reference undeclared skills, now receive admission errors.

## [4.17.0] — 2026-11-04

Engine: 4.17.0.

- Add another-person bodily `preview` conditional on the observer's held fatigue evidence and declared physical loads. The result discloses evidence, neutral priors and two named assumed-body samples, or an explicit unavailable reason. It does not read the target's hidden body.
- This is an assumed-body conditional, not a target prediction, clearance, departure decision, autonomous sleep-onset forecast or claim of predictive accuracy. Evidence and numerical work limits can refuse the projection. No overall CPU bound is claimed. See the [SDK contract](https://github.com/adam0white/human-framework/blob/main/packages/human/README.md#source-trust-and-bodily-forecasts-44) and [port recipe](https://github.com/adam0white/human-framework/blob/main/docs/hf4-port-recipe.md).
- Migration: narrow `bodyForecast.kind` before reading its fields. Host/self results use `conditional-body`; another-person results use `observer-conditional`, whose `projection.status` must also be narrowed. Older 4.x saves require a fresh start under the exact-engine policy. No legacy continuation or archive conversion is added.

## [4.16.3] — 2026-11-03

Engine: 4.16.3.

- Avoid copying the retained queue when discovery found no events for the current phase. Discovery and the nonempty removal filter stay unchanged.
- In one instrumented seed-21 aborted 31-day prefix using fresh Node 26.12 Worker isolates, the private prototype was faster in all seven fixed pairs: paired median reduction 1.271188 s; median per-pair relative reduction 9.424452%. Complete native/raw-host values and counts matched in all 17 runs. See the [experiment](https://github.com/adam0white/games/blob/main/lab/docs/lab/experiments/empty-phase-removal-2026-11-03.md) for the method and limits.
- This is a finite prototype result, not browser, full-game, save or two-second qualification. The fixture did not exercise nonempty discovery. Before the version bump, published 4.16.2 and the identity-preserving private prototype both replayed the 777-transaction native checkpoint; that is not a 4.16.3 save.
- Migration: older 4.x saves require a fresh start under the existing exact-engine policy. No legacy continuation, archive repair or retagging is added.

## SDK companion candidates — client 0.5.16 / kit 0.5.33

- Client defers the initial shelf consent exchange until synchronous bundle initialization completes. This fixes the fresh central bridge failure without changing consent, origin or MessagePort checks.
- Reader certificates may declare a readonly `castIds` allowlist. Omission retains existing unscoped coverage; an empty list covers nobody. Unlisted people remain blocked. The client 0.5.5 floor, per-person skips, source validation, clinical refusals and atomic expected-head checks remain.
- Candidate reader coverage adds Glance, optional Good Hands roles, Rope, Stairwell, Hearsay and Pass with retained source/live receipts. Good Hands' required Nermin remains excluded. Stairwell's rendered UI remains unverified; its safety proof uses headless/native/file replay and exact live HTTP assets. Pending Murmur and Voice entries block publication until their exact live reader qualification. The [rollout record](https://github.com/adam0white/games/blob/main/lab/docs/lab/reader-rollout-2026-10-30.md) defines the release gate.
- Central apps validate complete cast authority before native/file activation or source writes. Voice keeps its refusal notice below the toolbar, correlates full exports by request ID, and keeps indivisible eager comparisons out of the file request loop. Current app runtime remains published client15/kit32; fresh initialization proof requires the later immutable16/33 adoption.
- Migration for players: Well, Voice and Watch saves and exports written before this deploy carry no cast authority and are now refused with the start-fresh message; there is no legacy continuation. A Voice Continue whose run no longer replays is refused the same way instead of showing a run that ignores input. After an accepted local Continue, autosave exports and controls wait for its people to be restored instead of being dropped; if their receipts fail, the save is refused with a plain start-fresh message instead of freezing the game. A refused save also gives up its people's shelf authority, so nothing from it is checkpointed, and Voice's "Start this game with local people" button now starts a fresh game while the refused save stays as it was.
- Migration: candidates only. Client retains exact embedded HF 4.15.0 and its explicit legacy alias; no HF actor change. Older HF hosts may retain their current certified SDK rather than add another current HF instance. Kit adds exactly client 0.5.16 to its peer list. App pins remain on their existing immutable artifacts until publication and separate adoption. No journey is established.

## SDK companion candidates — client 0.5.15 / kit 0.5.32

- Client 0.5.15 binds the six Neighbours cast identities to their authored actor roles: Nora/ada, Derya/elin, Sam/sam, Bilal/jo, Rafi/ravi and Ece/noor. The existing source, ownership and reader checks remain in force; these bindings do not certify Neighbours admission or custody.
- Client 0.5.15 also binds Commonstead’s eight canonical cast identities to their same-ID native actors. These are identity bindings; receiving history, retirement, custody and deployed adoption remain separate.
- Watch is certified as a per-person reader on deployed client 0.5.14; this does not establish admission or a journey.
- Neighbours must rename its displayed actors to their canonical cast names before adopting client 0.5.15; for example, Nora is shown as Ada.
- Migration: none; hosts bump the pin, and kit's peer range accepts 0.5.15.
- Kit 0.5.32 adds client 0.5.15 to its optional peer list. Both candidates retain HF 4.15.0. The site continues to use published client 0.5.14 and kit 0.5.31 until the companion artifacts are released and adopted. These versions are candidates, not published releases.

## [4.16.2] — 2026-11-03

Engine: 4.16.2.

- Correct yearly chronicle episode production to the existing five-field contract: id, day, summary, valence and salience. Daily action/target details and yearly action tallies remain. The producer no longer spreads daily-only fields into a yearly record that the closed archive schema rejects.
- A public control authors ordinary biography, respects the31-day retention minimum, closes33 actual days, exports through JSON, restores the complete run and checks the same next step. It preserves daily optional metadata and all existing chronicle/archive controls. This is a functional representation check, not long-life or latency qualification.
- Migration: package4.16.2/build `3e09080cb2721c73ee5989dd119c2908cee0d63412e5171cb09228527d4466dc`; schema stays `6b51a28671ab680f170f8320d507c86cd36d71baf7c0e0d957ad8b267990e35d`. Existing exact-engine checks remain. Older4.x saves require a fresh start; no archive repair, rewritten engine tag or legacy continuation is added.
- Published from signed commit `328a262ebea5261e38ff33edcb270ade6816ee20` after two exact CLEAR reviews, green source CI and the normal serialized release. The [publisher](https://github.com/adam0white/human-framework/actions/runs/41594948298) succeeded; npm integrity and registry-linked provenance payload, source and publisher binding checks passed. The Sigstore certificate and signature chain were not independently audited. No game speedup follows: Child's original36-month arrange plus prior query measured1,045,165.849ms against2,000ms, then failed milestone restore. Full game adoption and remaining performance/coverage gates stay open.

## [4.16.1] — 2026-11-03

Engine: 4.16.1.

- Qualification follow-up (2026-11-03): Child reached day1096, then its own exported native yearly episode was rejected by restoreRun for an unknown action field. The published API reproduced the refusal. Release notes disclose this limitation;4.16.2 is the corrective producer candidate.

### Changed

- Remove the first private clone and deep freeze of an accepted transaction before commit. Commit still clones and freezes the transaction for history; the public result retains its own copy. Performance has not been measured, and this change does not establish a game performance result.

### Migration

- No host API changes are required. Archives and journals require the exact package, build and schema identity; start a fresh run when an older build is refused. Existing games and SDK artifacts retain their current pins until separately adopted.

## [4.16.0] — 2026-11-01

Engine: 4.16.0.

### Added

- Host inspection can select `control` for each requested person's current offer book and activity, with `null` for an absent book. The same snapshot supplies `worldRevision`, including for empty people lists. Person perspectives refuse this selection. Read again after mutation or restore; full `current` is unchanged.

### Migration

- Use the inspection's current world revision for host receipts; an issued request's revision can be stale. Archives require the exact package, build and schema identity.

## [4.15.1] — 2026-11-01

Engine: 4.15.1.

### Changed

- Avoid a second complete clone and deep freeze of an already detached inspection. The public reading remains deeply frozen and detached, including lifecycle results. Query admission and all faculties remain unchanged.
- On one existing one-person public-host checkpoint, three interleaved samples of 50 host-current reads had median times of 11.884 ms before and 6.421 ms after the change. This isolated measurement excludes setup, export and equality checks; it does not establish a game performance result or close the Neighbours, Child or Valley port gates.

### Migration

- No host API changes are required. Archives and journals require the exact current package, build and schema identity; start a fresh run when an older build is refused. Existing games and SDK artifacts retain their current pins until separately adopted.

## [4.15.0] — 2026-10-29

Engine: 4.15.0.

### Added

- Host-only `inspect` selection `current` returns optional `Inspection.current`, the exact exported `RunState` with the existing newest-64 duplicate journal windows. Reuses the archive projector and detached frozen boundary without packing accepted history or calculating cold hashes. Person perspectives refuse the selector, including self. Mixed selections stay coherent; unselected reads and preview keep their behavior.

### Migration

- Start fresh when an older build/schema archive is refused. Complete accepted history, native exports, journals, cold restore and replay retain their contracts. No actor input, scientific parameter or faculty changes. This is host control data, not player knowledge; game adoption and performance are separately unverified.
- Companion candidates: client 0.5.14 pins HF 4.15.0; kit 0.5.31 admits that client. The old central app graph changes only those two SDK manifest pins and keeps its game engine 3.2.0. CENTRAL's independent published 4.14 port graph is not upgraded by this train.
- Give a live branch its own autosave slot. `forkRun` retains an admitted opaque Run for later steps; preview discards its conditional branch after returning readings. Actor writes still use `step`, and actor reads use `inspect` or `preview`.

## [4.14.0] — 2026-10-29

Engine: 4.14.0.

- Add `forkRun(run)` for an independent branch of an already admitted live run. It retains the complete accepted history and detaches mutable state, pending boundaries, journals and indexes through the same kernel fork used by preview. It returns an opaque run; all actor changes still enter through `step`, and all readings leave through `inspect` or `preview`.
- Keep cold `restoreRun` and `replay` validation unchanged. Hosts no longer need to execute the whole accepted past merely to branch a live counterfactual. Host world state remains the host's responsibility; journal cursors cannot cross branches.
- Prepare companion client 0.5.13 with exact HF 4.14.0 and kit 0.5.30 with that client peer. Central game adoption is a separate port.

Migration: use `forkRun` only with a live run from this package instance. Continue using `restoreRun` for untrusted serialized files. Copy the host world separately. Current engine archives require a fresh run under the existing 4.x policy. No faculty, physics, retention limit or authored person changes.

## [4.13.0] — 2026-10-29

Engine: 4.13.0.

- Let games author complete reply sentences through the existing phrasebook route: a single `{verdict}{reason}` wrapper needs no invented punctuation variants. Phrasebooks accept one or more distinct nonempty variants; selection excludes up to two recent choices while always leaving a candidate. No switch or alternate narrator is added.
- Add slot-free `verdict.deferred.later` for deferrals without a winning action and deferrals behind a commitment. Never substitute `do something else` or a promise label into an action phrase for these replies. Normal action deferrals retain their recorded `{alternative}`.
- Refuse incomplete effective game/voice sentence phrasebooks by the first missing verdict key, so complete-sentence wrappers never silently fall back to subjectless built-in predicates.
- Keep suggestion decisions, actor RNG, difficulty and the replay-hash test. Event-time wording choices remain recorded; reads never choose again.

Migration: author verdict fragments as complete sentences with `suggestion.resolved: ['{verdict}{reason}']` when a person's voice needs contractions or exclamations. Author `verdict.deferred.later` without slots. A commitment label is evidence for a promise explanation, not an action verb phrase. Current engine archives require a fresh run under the existing 4.x boundary.

## [4.12.0] — 2026-10-29

Engine: 4.12.0.

- Extend the existing `lexicon.wordings` and per-person `lexicon.voices` route with closed `verdict.*` predicate and `reason.*` sentence keys. Missing entries use English defaults; unknown semantic keys refuse admission with a named `invalid-schema` error. There is no enable switch or second narration route.
- Render suggestion reasons and distinguish recorded inability from refusal. Deferred and modified predicates receive the recorded alternative or commitment label in plain English; absent evidence uses neutral wording. The same renderer uses recorded fragment choices without read-time randomness or actor RNG changes.
- Keep decision motives and aggregate daily verdicts in their built-in wording so reply objections cannot replace motives or invent an aggregate alternative. The public fragment catalog states required slots without claiming context-dependent defaults.
- Prepare companion client 0.5.12 with exact HF 4.12.0 and kit 0.5.29 with that client peer. The central site runtime remains on its separately owned port.

Migration: `suggestion.resolved` templates must retain both `{verdict}` and `{reason}`. Verdicts remain first-person predicates, with `{alternative}` required for deferred/modified entries; reasons are complete sentences. Move host verdict/reason tables into the phrasebook and remove index-based host selection. Older engine builds require a fresh run under the existing 4.x policy. Publication and Rope adoption require separate receipts.

## [4.11.0] — 2026-10-29

Engine: 4.11.0.

- Extend the existing `retelling.requested` input: omit `gistIds` to select the teller’s salient gists, or pass an explicit list (including an empty list). `placeIds` still filters them. `limit` is an integer from 0 through 3, defaulting to 3. Communication still reaches a listener only after the host resolves the actual emission and reception.
- Preserve optional authored initial relationships and voices in the existing inherited-newborn context. Omitting them retains the empty social default. Genetic parents do not imply known caregivers or authorities; trait and aptitude inheritance remains framework-owned.
- Give each decision’s term effects an identity that includes its persisted decision number, so recurring opportunities can reconsider the same offer without colliding with earlier effects.
- Accept factual family-contact spans that ended before admission, matching the existing family owner contract. Apply only uncovered duration at the current clock; retain future-span refusal and overlap protection.
- Prepare client 0.5.11 with exact HF 4.11.0 and kit 0.5.28 with that client peer. The central site retains its HF 3.2.0 runtime until its separate port.

Migration: the engine and schema identities change. Start a fresh run for archives from earlier engine builds. Watch can request ordinary retelling without reading private gist IDs from an archive; its adoption and release remain separate.

## [4.10.0] — 2026-10-29

Engine: 4.10.0.

### Live person readings

- `inspect` selects `affect` (mood and named feelings with intensity, cause and target) and `expectations` (learned action/target outcomes), including pending and active work. Host and self receive detached current readings. Other observers receive `unobserved`; hidden feelings and learning are not inferred from target truth.
- Felt emotion readings omit internal decay timestamps and parameters. Mood leaves through `affect` only; the self summary contains the name.
- `preview.select` requests the same faculties at its conditional endpoint through the inspection projector. Another-person previews keep these readings unobserved and retain their observer-held impression evidence. Reads consume no RNG and do not alter the live Run. No opt-in faculty, archive inspection or portable-departure workaround is introduced.
- Client 0.5.9 binds all five Voice roles to their existing cast identities. The general peer-reader write gate remains closed until actual peer capability is verified. Kit 0.5.26 pins the companion client. The central host checks portable claims before admitting each person, so refused writes become named skips.
- Follow-up SDK artifacts: client 0.5.10 and kit 0.5.27 restore Tariq’s Left Hand binding. Warren client 0.5.7 and Well client 0.5.9 are verified live per-person readers; recheck 2026-11-03. The general peer rule now also opens Watch writes for Kian and Tamar of the Wall because Warren is their only other peer. Unknown peers remain write-blocked; reader certification does not promise admission of every history.

Migration: the engine/schema identity changes; start a fresh run for older archives. The existing G4 display row owns these readings and the G2 registry owns role identity. This release does not by itself migrate Watch, Voice or Well or certify peer deployments.

### Autosave and recovery

- Keep one route per persistence purpose: complete native archives for downloads and playtest replay exports; the append-only journal for autosave only. `exportRunJournal` emits complete initial authoring once, then only new accepted transactions. A run-bound cursor refuses another run, fork or changed opening. Each chunk binds its predecessor, inclusive transaction range and digest; the committed head refuses incomplete or reordered prefixes. Hosts must atomically commit chunks, matching host snapshot and head before advancing the cursor.
- `restoreRunJournal` executes the entire committed history through the same constructors, transaction verifier and final reconstructed-state validation as native recovery. Optional event/state checkpoints remain verified and retained. This does not introduce trusted-snapshot restore, discard accepted inputs or bound semantic history. Native archive format 7 remains complete and self-contained. Previous exact engine builds remain refused under the existing 4.x policy.
- Avoid repeated construction of trait-shift data inside the need loop while preserving its exact arithmetic and iteration order. Frozen JSON validation checks descriptor membership directly instead of searching each array index in all prior keys. Canonical replay-hash expectations and mutable admission remain unchanged.
- Add the opt-in `node scripts/bench-journal.ts [--full]` headless control. It reports newly written and cumulative bytes, checkpoint costs, complete native recovery and continuation. It is synthetic evidence, separate from Valley's day-12/881-day gates and Child's chapter budgets.
- Prepare client 0.5.9 with exact HF 4.10.0 and kit 0.5.26 with the compatible client peer. Publication and game adoption require separate receipts.

## [4.9.0] — 2026-10-29

Engine: 4.9.0.

- Reduce numerical allocation while preserving exact operation order: reuse fixed quartic interpolation bases, replace integrator callback chains with same-order loops, and avoid copying discarded Character sampler metadata. Canonical JSON uses fewer temporary objects with identical bytes and refusal rules. Chronicle updates share only validated deeply frozen closed-day records; mutable inputs and descendants still receive all validation.
- Host event inspection indexes first-match event ownership once per query while retaining complete history, projection order and cursor behavior.
- **History codec (introduced during format 6 development; shipped in archive format 7):** accepted history is a canonical dictionary of scalar and structural nodes instead of repeated JSON subtrees. Every accepted input and optional checkpoint remains present. Highly repetitive histories that exceed the dictionary amplification limit use a canonical literal root, so admitted runs stay exportable without weakening decoder limits. `readRunHistory(archive)` is the single pure decoder for tools that inspect accepted transactions. Restore and replay still execute the complete decoded history. The current actor snapshot and the format-5 journal retention policy remain. Format 5 and prior engine builds are refused; start a fresh run. This changes archive hashes and shape, not simulation results or the canonical hash algorithm.
- Dictionary admission rejects forward references, duplicates, unreachable nodes, invalid keys and noncanonical order. Expanded work is bounded by safe-integer arithmetic and an amplification limit of the larger of 10 million canonical text units or 1,024 times the encoded pool units. The limit scales with history length; no term-length cap or semantic memory trimming is introduced.
- Add opt-in headless Child and Valley workloads (`node scripts/bench-g7.ts`). Timings, archive sizes and unresolved game budgets are recorded in `docs/findings.md` and `docs/hf4-game-needs.md`; microbenchmarks alone do not establish port acceptance.

### Always-on narration

- Prepare companion client 0.5.8 (exact HF 4.9.0) and kit 0.5.25 (client 0.5.8 peer) for one current framework graph. Package/artifact publication and game adoption remain separate receipts.
- Game phrasebooks replace event frames and action forms. Built-in verdict, reason, label and summary/projection fragments remain plain English; extending that vocabulary through the same lexicon has a 2026-11-03 roadmap checkpoint.
- Select plain-English defaults and game-authored phrases through the same event-time wording owner. Record one seeded stream per person and meaning in Run state; inspect, preview and chronicles use the single renderer without read-time draws.
- Exclude the last two alternatives for each person and meaning. All default and authored phrasebooks have at least four distinct alternatives; shorter authored tables are refused at admission. Partial person voices still fall through to the run phrasebook and then the English defaults.
- Shape wording length preference with the person's event-time mood, trust in the advising voice and habit strength for the act. Broad tenth bands avoid narrating numerical integration noise. This is an authored style heuristic, not a psychological finding; it never changes an actor's choices or RNG.
- Replace raw advice verdicts with first-person English, including “I accepted the advice” and “I refused the advice.” Compliance and command responses describe the decision to follow; they do not claim that the host settled an act. Daily chronicles include recorded advice responses. Faith wording describes the person's held understanding; it computes no divine acceptance and issues no ruling.

Migration: archive format **7** records default choices, the recent-choice window and event-time wording context, following G7-PERF's format 6 history codec. Replay hashes and engine identity deliberately change. Older archives require a fresh start. Current-format continuation and replay remain exact; canonical hashing itself does not change. The `suggestion.resolved` slot `{verdict}` now contains the complete predicate (for example `accepted the advice`); host templates should say `I {verdict}.`, without adding another object. No legacy wording path is retained.

## [4.8.1] — 2026-10-28

Engine: 4.8.1.

### Portable runtime arrivals

- `person.arrived` accepts the same validated portable admission used by `createPerson`. Hosts can keep an uninvited visitor outside the Run until an actual decision admits them. Invalid references, future mapped sources and duplicate actors refuse the complete transaction.
- Runtime arrival preserves the original source clock mapping and duty timestamps. It does not simulate actions or body changes during the person's absence. The arriving actor begins at the actual arrival time; normal faculties then own elapsed duties.
- Public persona projection retains previous portable history and omitted-history counts for runtime arrivals by reading the accepted arrival input. The complete source admission remains in the replay log. Restore and replay retain the same projection.
- Client 0.5.7 pins this HF patch and retains the released portable-write rollout gate; kit 0.5.24 adds that client peer and includes the already merged resumable recipe traversal. Existing SDK and game publication receipts remain separate.

## [4.8.0] — 2026-10-28

Engine: 4.8.0.

### G2 — Left Hand portable shelf roles

- Register Left Hand's existing Yusuf, Idris, Samira and Danyal canonical identities and their local actor ids in the existing portable shelf source/target map. Both approximate v1 and retained v2 use the same HF-owned projection and admission functions. No second passport, transport, admission DTO or actor mutation route is added.
- Publish companion client 0.5.4 with the exact HF 4.8 reader and kit 0.5.22 with its compatible peer declaration. Preserve source identity, cast revision, current-actor departure, unfinished host responsibilities, clinical conflicts, receiving ownership and atomic shelf claims. A role entry grants no clinical recovery or departure from active work. Other games must still adopt supported source and receiving routines before a cross-game journey is established.
- Treat an invalid portable source or ownership record as a named per-person refusal during batch preparation. Other eligible people continue, while the final atomic claim still checks every original parent.
- Superseded by client 0.5.10 (see 4.10.0 above): Tariq's Left Hand shelf role was temporarily withheld until live peers could skip arrivals per person. Client 0.4.x hosts refused the whole cast batch when one person had a foreign portable head. The restored role now follows the general peer-reader write gate.
- Keep current-version replay exact. The package version changes the engine identity; older run archives refuse with the existing start-fresh message. The Left Hand port, deployment and actual shelf journey have separate delivery evidence.

## [4.7.0] — 2026-10-28

Engine: 4.7.0.

### Condition readings, observer forecasts and runtime practice (G4)

- Extend `inspect` with reserve-filtered outward/spoken condition, confidence-bearing observer impressions, and faculty-owned needs, prompting practice, review state and retained-advice readings. Another observer never receives the target's hidden state. Custom authored `trait:<id>` assessments enter through existing reported evidence.
- Expose held belief credence through the existing beliefs selection so hosts do not copy the log-odds conversion. Raw log odds remain in owned memory and retained exports, not normal readings.
- Support another-person answer preview by constructing a detached prior actor from the observer's held impressions and explicit hypothetical current offers and suggestions. The ordinary runtime evaluates it with a fixed separate RNG; target state and RNG are never consulted. Return cue confidence and unknown-faculty limitations. Host outcomes remain unresolved. Observed ties retain identity-only references; undefined skill/voice cues stay in the impression reading, and voice trust never fills information-source trust.
- Admit scoped hypothetical host offers, suggestions and decisions in self-person previews at ordinary input timestamps, including after the current timestamp has closed. Preserve normal input-source admission, refuse other host inputs and never reopen live time.
- Add companion client 0.5.3 and kit 0.5.20 artifact sources. Register Good Hands, Pass and Murmur source/receiver roles in the existing retained portable shelf route; use the exact HF 4.7 reader for current retained schemas and preserve ordinary CAS/ownership checks. The immutable 0.5.2 artifact keeps its original 4.4 dependency.
- Add timestamped `prompting.response-learned` and `review.style-changed` inputs through the existing faculties. Keep response bounds and existing review history. Review style keeps its source; learned-response provenance stays in the input log. Allow the same practice-decay half-life to range from 1 to 120 days, including 3.106; no fast switch or alternate kernel.
- Migration: other-person `summary` is `unobserved`; `condition` replaces its raw stored-cue output with the supported decayed reading. The engine identity changes. Older archives are refused explicitly; start fresh. Current-version exports restore and replay exactly. The three game integrations remain separate delivery work.

## [4.6.0] — 2026-10-28

Engine: 4.6.0.

### G5 — bodily review and delivery

- Schedule ordinary reconsideration at rising perceived hunger, thirst and sleepiness thresholds during ongoing work. Retain protest evidence and settled advice's trust effects. Universal protest quality stays with the host; removed urgency feedback and night tags are deliberately given up.
- Retain the 4.5.2 observation-to-body wake route and preserved doze marker. The source-authored seed-7 recipient naturally dozes at tick 57, then wakes at an actual nearby knock after quiet advancement; JSON restore and replay retain the result. No duplicate wake input or host wake rule is added.

### G8 — actual voice acts and answered requests

- Add host-only `voice.evidence-received` through `step`. Actual acts and granted/refused requests retain their stable outcome identity, occurrence time and action in the existing evidence/event ledgers and `inspect`. Will derives trust from the person's experienced valence with its existing assumed asymmetry and repetition discount. A promise, grant or refusal alone does not establish benefit.
- Use the same recipient-specific stable id for input, evidence and actual outcome; repeated delivery is rejected. These are ordinary host-world requests, never divine acceptance or answered prayer. Deliver after occurrence and include `felt` valence for acts/requests.

### G9 — received support

- The same evidence route records acknowledged care or accompaniment without a numerical effect. Reported actual comfort reaches the existing crisis recovery owner and halves remaining recovery on the millisecond clock, capped at its old end. A sub-minute receipt can no longer extend recovery through a one-minute floor.
- Support creates neither assent, orders, another Person nor a voice-trust coefficient. Trust learning and comfort recovery remain explicit engineering assumptions, not calibrated causal claims or religious outcomes.

### G15 — focused-work bodily fatigue

- Sustained awake focus contributes to the existing bodily depletion store at an assumed 0.03 per hour of the remaining store. Existing rest/sleep recovery remains; sleep suppresses focus load. Physical repair stays with the host.

### G6: step cost and archive

- Write archive format 5 with the newest 64 records in each duplicated event and receipt journal. Keep every accepted transaction and input for exact current-version replay. Actor memory retains its existing policy; input history and live journals still grow.
- Reconstruct complete private journals and deduplication indexes during cold restore. Restore checks the executed state, pending requests, active work and retained archive before returning. This trades restore time for smaller archives; restore now costs approximately a replay, and that cost grows with total accepted history.
- Avoid discarded memory copies, share unchanged private numerical continuation cells through copy-on-write, reuse reached-hazard absence under identical physical inputs, and reuse unchanged lifecycle proposals. Canonical JSON memoizes only deeply frozen fragments and uses the standard UTF-8 encoder. Reached state and history hashes remain identical in the six-person fine-frame control; public exports still detach all data.
- Replace repeated linear trajectory scans with exact binary lookup. Shared endpoints keep the earlier cell for a read and the later cell for a future boundary. The same kernels, reached events and fine-step semantics remain in use.

### G7: cheaper larger daily step

- Give daily fidelity larger adaptive numerical cells using the same faculty equations, physical branch checks and hazard roots. Daily local normalized estimates use `1e-7`; fine-only runs keep `1e-12`. Rebase retained numerical policy at fidelity transitions and Needs reservoir anchors at canonical daily boundaries. This release loosens the ten-seed fine/daily comparison limit from `1e-9` to `1e-5`. The control covers 24 hours only and measures `7.44e-6` maximum current-state difference. Fine repeat and irregular-read limits remain `1e-9`. This is finite engineering evidence, not a certified global error bound.

### Migration

Migration: format-4 archives, including 4.5 saves, are refused with `invalid-schema` at `$.version`. Format-5 archives with a different package/build/schema are refused with `unsupported-archive` at `$.engine`. Both refusals require starting fresh; no archive conversion is provided. Hosts must treat exported journals as recent diagnostics and keep complete replay inputs in `history`. Journal length no longer equals a lifetime allocation counter. No game upgrade or deployment is included in package publication.

### G10

- Prove addressed retelling and testimony through `communication.resolved`, source provenance, contradiction and direct correction. Add host-only `testimony.withdrawn` to remove a named source's recorded applied log-odds contribution. Contributions drift with beliefs; authored priors without recorded contributions refuse withdrawal rather than invent a subtraction. The existing six-source history bounds withdrawal; evicted evidence cannot be reconstructed, and a returning source tracks new contributions only. A retained withdrawal base prevents clipping from inventing evidence when several accounts are removed. When withdrawal clips the remaining balance, retained effects scale together to that bounded posterior so later testimony still changes it. This subtracts recorded applied effects, not an unsaturated counterfactual. Direct confirmation replaces earlier testimony. Joint work releases through the existing host interruption boundary when a required participant dies; this does not give survivors death knowledge. `death.heard` remains the explicit news boundary for grief and relationship death knowledge. Limit: objective widowhood/mourning already affect marriage admission and lifecourse mortality before news; they are not knowledge-bounded. Authored and physiological joint-death release both have run controls.

### G11

- Extend immutable `RunSpec.tuning` with `will.temperature` (0–1), `cognition.needScale` (2–8) and `cognition.effortScale` (0.5–2). Temperature zero keeps deterministic assent; it never disables the will. Record every supported tuning leaf's effective value and authored/default provenance for replay, including omitted siblings of partial overrides. Effort remains a per-decision intensity cost; elapsed physical demand belongs to the body owner. These are bounded engineering parameters, not fitted human measurements or a measured Warren defect.

### G13

- Add host-only `quantity.observed` (`person`, `evidenceId`, nonnegative finite `truth`, unit `difficulty`) and `quantity-estimated` events (`value`, `confidence`). Restore Glance's shipped algorithm: true sleepiness increases error, perceived sleepiness changes confidence, and a nonzero truth/difficulty consumes exactly one actor draw, advancing both RNG words and the recorded uniform-draw ordinal through the shared draw owner. Zero truth/difficulty consumes none. Invalid or overflowing observations refuse atomically. A dead reader uses the existing run admission refusal (`inapplicable`/`actor-dead`) with no estimate or draw. Self inspection exposes the estimate, never an exact gauge.

### G14

- Add `runWire(run, json)` with the closed `hf-run-wire` version 1 envelope over the existing `step` and `inspect` routes. Unknown versions/operations/fields, malformed JSON and duplicate keys (including escaped equivalents) refuse before mutation. Replies carry the existing typed `Result`. Native/WASM and Python/Pyodide bridge parity remain separate host proofs.

### G10–14 migration

- The engine identity changes; older engine archives are refused. Current exports restore and replay exactly. Beliefs can now include a withdrawal base and recorded source contributions, and tuning provenance paths now name the coefficient. Keep replay hashes. No game port or host parity is claimed by this framework release.

## [4.5.3] - 2026-10-28

Engine: 4.5.3.

### Fixed

- Give each person's decision terms distinct effect IDs when a shared calendar event asks several people to choose from identically named offers. This fixes the Hearsay port's first-midnight duplicate-effect refusal.
- Normalize rounded zero after signed utility terms cancel. This keeps later Hearsay decisions exportable instead of leaking negative zero into the archive.
- Project supplied daily prayer times into duties for people who hold the sourced salah norm as obligatory or recommended. The existing calendar route supplies opening/closing opportunities; retained duties remain authoritative, including their mapped windows on portable admission. This models the person's understanding, never divine acceptance. Games supply times and a `pray` action; no astronomy or host copy of the schedule is needed.

## [4.5.2] — 2026-10-28

Engine: 4.5.2.

- End voluntary sleep when its actual completed, interrupted or failed activity outcome settles. The body owner records the existing wake event with actual outcome evidence, preserves the sleep interval and permits ordinary awake choices afterward. Ongoing sleep and rejected starts do not wake early.
- Preserve an involuntary doze through idle advancement so actual attended wake evidence still works after a quiet interval. An actually accepted awake activity ends sleep or doze with the real start receipt as wake evidence; pending or rejected starts do not wake. Deliberate sleep retains its existing activity load.
- Apply the ended activity's actual receipts before waking, preserving sleeping-interval semantics for awake-only bladder voiding. No new public call or input is introduced.
- Replay correction: affected 4.5.1 sleep and doze histories change under these fixes. The new engine identity explicitly refuses older archives; start fresh. Current-version exports restore and replay exactly.

## [4.5.1] — 2026-10-28

Engine: 4.5.1.

- Deduplicate every `social.received` transaction by recipient and evidence ID, including a plain copy followed by a source-trust response copy, or the reverse.
- Apply an authored source-trust response only when the social owner applies the event. The response must name the event's `other` person.
- Ignore reputation propositions whose subject is not a person in the run. Authored trait words such as `open` no longer turn `door:open` into a character claim or create a non-person tie.
- 4.5.x correction: affected 4.5.0 input logs produce corrected social and trust results under 4.5.1. The engine identity changes, so 4.5.0 archives retain the explicit incompatible-engine refusal. Current 4.5.1 exports must restore and replay exactly; replay-hash tests remain in place.

## [4.5.0] — 2026-10-27

Engine: 4.5.0.

- Add optional immutable `definitions.reputationTraits` authoring. Additional character words use the existing belief-reputation owner and conversation classification; builtin traits remain active and cannot be replaced. Finite signed coefficients, distinct IDs and valid trait names are required before a run is constructed.
- Belief corrections move relationships back toward their prior values through the same received-evidence route. Run archives retain the vocabulary for exact replay; concurrent runs do not share it. Coefficients are engineering assumptions, not moral worth or religious rulings.
- Extend existing `inspect` with `traits` and `heldNorms`, including during pending and active actions. Host reads return actual values; self traits and other-person facets remain unobserved. Self held norms describe the person's understanding, never a ruling.
- Add optional bounded `confidentMin` to `conversation.requested`; absent retains the builtin 0.2. Add evidence-bearing `sourceTrustResponse` to `social.received`, applying an explicitly authored multiplier through the belief owner. Response-bearing evidence deduplicates through the existing causal receipt ledger; rejection rolls back both social and trust effects. Contradiction and social-only semantics remain unchanged.
- Lab client 0.5.2 deliberately retains its exact HF 4.4.0 portable bridge. No companion SDK or central actor upgrade is part of HF 4.5.
- Migration: add `{id, affection, trust, respect}` rows for host-authored character words. No new input kind, setter or runtime call is introduced. Current engine identity changes; older run archives require the existing explicit start-fresh refusal.

## [4.4.0] — 2026-10-27

Engine: 4.4.0.

- Extend the existing portable route with `hf-portable-person/2`. Host `inspect` projects retained beliefs, trust, memory, duties, exemptions, age and calendar provenance; `createPerson` admits them through explicit clock and reference mappings. Unsupported active work, missing references, conflicting duties and incompatible source norms refuse atomically. Native legacy engine 2.21 and 2.23 controls preserve minute-based duties and history through millisecond conversion and exact replay. The approximate v1 passport remains supported.
- Lab client 0.5.2 extends the same shelf helpers to retained v2 passports, finite Stairwell roles and explicit mapped authoring. Lab kit 0.5.19 adds the exact client compatibility declaration. The central receiver pins those source versions while its actor engine stays on 3.2.0. Artifact publication and host deployment have separate receipts.
- Export `DEFAULT_NORMS` as sourced working understandings, retaining research records, interpretation references, exemptions and pending source-review limitations. These describe a person's understanding, never a ruling.
- Admit `sourceTrust` in `inspect`. Host and self readings expose the person's held source trust; other observers receive `unobserved`.
- Add optional declared body-load spans to `preview` and return structured conditional bodily forecasts through the existing body owner. Every span records its end, worst perceived need and severity. Forecast reads preserve the live run and keep unknown host outcomes explicit.
- Migration: use `preview(..., {bodyForecast: [{label, durationMs, load}], ...})` for bodily forecasts and `inspect(..., {select: ['sourceTrust'], ...})` for source trust. Current engine identity changes; old run archives still require an explicit start-fresh refusal.

## [4.3.1] — 2026-10-27

Engine: 4.3.1.

- Patch the companion shelf client and central host admission: an unsupported or dead person is named and skipped while eligible people continue. The full original cast remains in the atomic parent check. The actor and portable projection rules are unchanged.
- A local start belongs to this game and preserves the shared carryover preference. Skipped people keep their saved histories through play and local reload.

## [4.3.0] — 2026-10-27

Engine: 4.3.0.

- Add the pure `./portable` projection/admission contract for approximate people across HF3 and HF4. Existing shelf envelopes, registry checks, CAS and replay inputs remain authoritative. Identity, profile, body resources, mood and bounded source summaries travel; unsupported source obligations and clinical state refuse plainly.
- Add reciprocal Days/Commonstead shelf adapters through lab-client 0.5.0, and central receiving admission. The site and Commonstead retain their HF3 actor engines.
- Migration: this does not convert old run saves or enable the previously rejected lossless portable admission DTO. Games opt into the new versioned passport through the HF-owned shelf helpers and pin its complete admission input for replay. Unknown passports refuse without replacing saved history.

## [4.2.0] - 2026-10-27

Engine: 4.2.0.

- Games can give each person reviewed wording in `definitions.lexicon.voices[personId]`. Each missing template key falls back to `lexicon.wordings`, then built-in text. The same renderer serves all tables. Each person's choices for each line stay in their own seeded sequence, replay checks them, and alternatives do not repeat immediately.
- Decision intention text depends on the selected wording and is stored in person state; it has no effect on behaviour. Wording randomness remains separate from actor randomness.
- Every template slot and its possible values are documented for offline voice writers. No table preserves built-in narration byte for byte. Existing 4.1 archives must start fresh under the new engine stamp.

## [4.1.0] - 2026-10-27

Engine: 4.1.0.

- Games can ship reviewed alternative wordings in `definitions.lexicon.wordings`. HF checks template keys and named slots before creating a run. Workers AI can generate these files offline; gameplay never calls a model.
- Each person and template has a seeded wording stream. HF records the choice when an event happens, so repeated reads, paginated reads, restored runs and replays keep it. Two or more alternatives never repeat immediately. Missing entries keep today's wording.
- The existing renderer handles both default and authored wording. Wording randomness stays separate from person and world randomness. Existing 4.0 archives must start fresh under the new engine stamp.

## [4.0.2] - 2026-10-27

Engine: 4.0.2. Fix crisis advancement after recovery.

- Stop crisis hazard integration at the end of its refractory period. Eligibility remains fixed within each numerical interval, then rebases at that boundary. A person with sustained grief can recover and later enter another crisis without stalling the run.
- **Archives.** 4.0.2 refuses 4.0.1 saves with `unsupported-archive` at `$.engine`; games start fresh. Replay hashes change: on the same one-hour fixture inputs, `hashes.initial`, `hashes.current` and `hashes.full` differ from 4.0.1 because the engine stamp and stored crisis hazard identity changed. `hashes.history` matches in that control.
- Pin a public 48-hour control with two onsets and recoveries. Whole and hourly stepping produce identical events and actor RNG; each current-version archive restores and replays exactly.
- Qualify the architecture's retained 3.x reference so removed comfort percepts, body-threshold interrupts and default protest-quality penalties are not claimed as 4.x behavior. Distinguish ordinary suggestion inputs from the separate coercion route.

Use the exact package version for saved-run replay. These are engineering controls, not clinical validation. No playtest or panel run is included.

## [4.0.1] - 2026-10-27

Engine: 4.0.1. A speed patch with no change in behaviour: every decision, `hashes.current` and `hashes.history` match 4.0.0 on the same inputs.

- **Diagnosis corrected.** A 4.0.0 `step` did not copy or hash the whole run; its cost stays flat as a run grows. The time went to fixed per-step work ([finding](https://github.com/adam0white/human-framework/blob/main/docs/findings.md#hf-401-step-cost-2026-10-27)).
- **Cheaper steps.** Hazard draining skips its physiology probes when nothing they read has changed. Memory validated on entry is not validated again. Validators build an issue path only when they report one. `sha256` reuses one buffer, and stream origins and per-span id hashes are memoized. A Smoke night costs about a third less CPU; its whole-frame p95 at 4x CPU throttle fell from 25.0 to 16.6 ms.
- **Linear replay.** `replay` reads each re-stepped transaction from the newest history node instead of rebuilding the history list per step, which made replay quadratic in run length.
- **Archives.** `hashes.initial` and `hashes.full` cover the engine stamp, which names the exact package version, so they change while `hashes.current` and `hashes.history` do not; `replay` and `restoreRun` in 4.0.1 refuse a 4.0.0 archive with `unsupported-archive` at `$.engine`; games start fresh. Archives still grow with every step; bounding events and receipts changes the archive format and is a [roadmap row](https://github.com/adam0white/human-framework/blob/main/docs/roadmap.md).

## [4.0.0] - 2026-10-27

Engine: 4.0.0. One run API, with every faculty always on. The owner set the goal on 2026-10-26: "Let's make every opt in feature default v4 go! Sacrifice compatibility and saves." People now differ through their state, never through switches. Each concern has one way in and one way out. 3.x saves, exports and option selectors are not read by 4.0. Games may stay on 3.x, and 3.x patches keep explicit opt-in and exact legacy continuation.

- **Eight calls.** `createRun`, `createPerson`, `step(run, { until, fidelity?, inputs })`, `inspect`, `preview`, `exportRun`, `restoreRun` and `replay` are the whole callable API, plus the pure `projectChapterClock`. Every host change enters as a timestamped `Input`. Every reading leaves through `inspect` (actual state, from the host or one person's perspective) or `preview` (a counterfactual that never changes the run). The host is the only writer of the world. Two runs in one process share no state, including tuning.
- **Always on.** The `enable*` flags, `PersonSpec.enable`, feature selectors, version markers and legacy-continuation branches are deleted. Faculties that 3.x left opt-in are always on in 4.0: assent cost, literal wording, curiosity, projects, planning, promptings, review, crisis, community death handling and the warmth-through-25 upbringing. Where no sourced default exists, the faculty runs with an engineering default recorded in docs/findings.md. A zero coefficient never switches a faculty off. An authored `review.style: 'none'` or `promptings.reading: 'none'` is a held reading in the person's state, not a switch.
- **One clock, with a daily step.** `skip`, `catchUp: 'events'`, `runSilent`, `liveRoutine` and `liveCommunity` are deleted as public paths. A batch chooses `fidelity: { mode: 'fine' }` (the default) or `{ mode: 'daily', dayMs: 86400000, anchor }`. The daily clock is a first-class larger step, not a separate simulation. This reverses two 3.0 decisions: Q15 kept `skip`, and Q5 kept assignment-based tuning of module-wide mutable defaults. Tuning now belongs to the run spec and is copied per run.
- **Replay.** `exportRun` gives a closed `hf-run` version 4 archive. `replay` rebuilds it from its spec and input log and checks every hash. Replaying the same input log with the same step chunking is byte-exact. Different chunkings of the same inputs keep clocks, counters, RNG, the set of events and their order exact; continuous values such as mood and needs agree within 1e-9 (ruling 26, owner-approved). Fields that count step calls (`counters.nextTransaction`, `cursor.frameOrdinal`, `history`), the acceptance order of `receipts.inputs`, the stored order of `queue` and the hashed trajectory condition ids differ across chunkings, so `hashes.current` and `hashes.full` differ too; only `replay` of the same log is promised. Each accepted step adds about 240 bytes of history to the archive.
- **One renderer.** Narration, review, promptings and forecasts are rendered from structured events by one renderer with stable variation. The plain pack and the selectable wording modes are deleted; literal wording is the one vocabulary, and the host lexicon supplies names and action forms. Host prose given with an observation is kept verbatim and reaches that person's own events. Death news carries who died as data (`observation-attended.died`), and the renderer words it from the lexicon.
- **Reviews and necessity.** A person who goes on with a long activity is asked again every `reviewInterval` (30 minutes awake, 120 asleep) until it ends; those decisions carry `review: true` and do not count as new decisions in the chronicle. A firmly held prohibition on theft or forbidden food lifts at survival desperation, only for an act that meets a food or water need, and the act is recorded with `activity.necessity` (Qur'an 2:173, as the person understands it).
- **Errors.** A host input the engine refuses is `invalid-admission`; an engine budget is `limit-exceeded`; an engine fault (a `TypeError`) is thrown, not returned. A batch that resolves pending requests keeps the paused fidelity, and one that names a different fidelity is refused. A calendar must use 86 400 000 ms days with simulation time 0 at midnight.
- **Communication** goes through the same step boundary: a `CommunicationRequest` is issued, the host resolves it with `communication.resolved`, and the listener hears only what was delivered.
- **Portable admission is rejected.** `PersonAuthoring.admission`, and host `inspect` selections of `persona`, `calendar` or `chapter`, fail with one documented `invalid-admission` message (`PORTABLE_ADMISSION_REJECTED`). A person enters a 4.0 run only as authored state. A new design must first pass the third-world admission gate that failed on 2026-10-26.
- **Performance** (one Apple Silicon machine under load from other work; engineering measurements, not a budget proof): 50 ms steps for one person, p50/p95 0.57/2.02 ms; for six people, 2.98/6.02 ms; one 24-hour fine step for one person, about 0.5 s. Plain-data copies replace `structuredClone` in the engine (it remains only as the fallback for a non-plain host value), and trajectories are memoized per segment.

### Owner-approved scope

The owner approved the scope rulings on 2026-10-27: "All good decisions (codex to 4.1, delete code, allow difference), keep going." ([owner directions](https://github.com/adam0white/human-framework/blob/main/docs/owner-directions-2026-10-18.md#2026-10-27--hf-40-scope-rulings-approved-adam-verbatim)). Deferred to 4.1 with a target of 2026-11-17, listed in [the roadmap](https://github.com/adam0white/human-framework/blob/main/docs/roadmap.md): the JSON wire adapter, the request and settlement ledger beyond what retelling needs, the 44-coefficient tuning surface, a sourced default norm set with research references, a run route for the Zakat al-Fitr planner (4.0 keeps the pure planner and its sourced norm unexported; a host authors the commitments itself), a portable admission design, run-level controls for death news and communication with retelling, the Qalb reading, the 4.0 docs prose, the 3.x feelings and percepts listed under Removed, a calendar route for worship schedules, and the test-only display modules.

### Host migration

There is no migration path from 3.x. Start a fresh 4.0 run and author each person with `createPerson`; a 3.x save restored into 4.0 is refused. Pin the exact package `4.0.0` and keep the archive (`exportRun`) as the save and the playtest export: it carries the seed, the input log and the state, and `replay` verifies it. Replace each 3.x call with an input to `step`, a read with `inspect`, or a what-if with `preview`. Hosts that need a 3.x API stay on 3.2.x. Node 24 or later and TypeScript 7 or later remain required.

### Removed

- Source: `person.ts`, `restore.ts`, `migrate.ts`, `persona.ts`, `persona-calendar.ts`, `feature-selectors.ts`, the 3.x `types.ts`, the old narration packs, `presentation.ts` and `body/quantity.ts`, and unused helpers in `core/math.ts`, `core/random.ts` (`chance`, `pick`), `run-person.ts`, `run-scheduler.ts`, `narrate/lexicon.ts`, `needs.ts`, `span.ts` and `agenda.ts`. The `WireRequest` and `WireResponse` types return with the 4.1 wire adapter. The legacy 3.x code is deleted rather than ported (ruling 25).
- 3.x behaviours with no 4.0 reader, with their parameters (4.1 rows in the roadmap): loneliness and boredom felt from belonging and leisure urgency (`lonelinessFrom`, `boredomFrom`); a comfort percept easing a mental break (`comfortCloseness`); night tags on episodes (`nightFrom`, `nightTo`); the trust penalty for needs left urgent during a suggested activity (`voiceHarmGain`, `voiceHarmUrgency`); the default quality of work done under protest (`protestQuality`); body-need interrupt thresholds (`interruptThresholds`; reviews now come on the review cadence, at most 30 minutes late awake and 120 asleep). Removed as duplicates: `promiseSlack` (the offer's own promise is kept) and `PERSON_DEFAULTS.moodEmotionGain` (affect owns its gain).
- Worship schedules: `RAMADAN_DEFAULTS` and `MAKRUH_DEFAULTS` leave the effective parameters. The sourced window helpers in `agenda/prayer.ts` (prayer, makruh, Ramadan, Eid, retiming) stay in source, unexported, until the 4.1 calendar route.
- Tests that pinned removed behaviour or restated code: 3.x migration fixtures, legacy continuation, feature selectors, event catch-up, the 3.x community simulation and long-run timing. One control per merged faculty and the replay-hash test are kept.
- Examples in `packages/human/examples/`: assent-cost-control, body-forecast-control, chapter-clock-control, community-death-repair-control, curiosity-control, death-dispatch-control, event-catch-up-control, event-catch-up-profile, feature-inputs-control, felt-body-control, game-requests-29-control, game-requests-control, h3-starter (README.md, control.ts, starter.ts), host-api-control, literal-wording-control, method-alternatives-control, method-control, narration-control, observation-aptitude-control, observed-reputation-control, persona-control, plain-narration-control, plain-surfaces-control, planning-control, projects-control, promptings-control, q26-conditioned-forecast-control, qalb-control, received-consequences, reset-prospect-control, review-control, tick-input-control, upbringing-warmth-control, why-not-control and zakat-al-fitr-control. Their faculty controls are now 4.0 tests. Kept and rewritten for 4.0: minimal, suggestions, community, host-gifts-and-work-control, word-and-witness-control and plain-world-control.

## [3.2.0] - 2026-10-26

Engine: 3.2.0. Explicit literal wording, assent cost and payment planning, with repairs to opted-in community death handling and upbringing. New people use engine 3.2.0. Valid loaded 3.1 people keep their raw state and RNG through default mutators with optional behavior selectors omitted. Restoring a supported snapshot separately migrates its engine stamp to 3.2.0 without inferring options or rewriting retained text.

- Add `lexicon.wording: 'literal-v1'` for literal task, duty and recall wording. It requires plain English where that route already does; custom lines and existing variation slots keep their priority. Omitted selectors retain old generated and stored text.
- Add explicit `enableAssentCost` configuration for the final assented ordinary advice, including a promoted adviser. Insisted, refused and displaced suggestions retain their existing rules. Coefficients and provenance are host choices, not a universal cost of thought.
- Add opt-in `zakatAlFitr`, `readZakatAlFitr` and a sourced held norm. A preferred appointment and an outstanding payment are separate. Host-confirmed amounts determine payment; generic `Commitment.completion: 'end'` admits completion by the window. Existing prayer and duty spans keep their rules. This models a person's held understanding, never divine acceptance.
- Export read-only `validateFeatureInputs` and bounded issue types for selected creation and observation inputs. It does not enforce, coerce or validate whole people or worlds. Hosts validate a batch before mutation if they need atomic rejection.
- Export event catch-up helpers for an explicit fine-driver `catchUp: 'events'` mode and host read barriers. Inactive people can be stale; delayed discovery and changed floating-point tick partitions are declared limits. No eager equivalence or general performance improvement is claimed. See [the host contract](https://github.com/adam0white/human-framework/blob/v3.2.0/docs/event-catch-up.md).
- Community death handling now interrupts work involving a dead community partner without completing it or granting credit. Participation means `with`, actual joint membership, or the existing talk/call/conversation target convention. A generic `targetId` alone remains a referent and does not prevent remembering someone who died. Pending proposals retain their public status and gain an optional involuntary settlement reason. Actual running participant loss is retained by decision identity in optional `Community.partnerDeaths`, including after proposal pruning and JSON restore; proposal review alone is not cancellation evidence. Unrelated work still completes. Explicit attended death delivery establishes factual widowhood at the declared death minute independently of news attention; knowledge and grief still require attended notice.
- Correct the warmth-through-25 attachment response rate so warmth enters responsiveness once. Preserve age plasticity and the explicit age taper. Living zero-warmth carers still move attachment toward the existing zero-warmth responsiveness (0.3 × normalized mood), equally weighted when every warmth weight vanishes. This boundary is an engineering assumption. No living carers creates no attachment exposure. Values, norms and voice trust receive no zero-warmth influence; the omitted model keeps its original zero-warmth gate. These are authored rules, not a fitted human model. Reject unsupported defined death, upbringing and forecast selectors before mutation; save and reapply valid host options after restore.
- Community-mode running work now synchronizes lagging declared participants before resolution even when nobody dies. This adds tick boundaries and can change floating-point state, threshold discovery and later choices relative to opted-in 3.1. Generic target-only work does not receive that preflight. Old opted-in replays require their exact old package; omitted-policy continuation remains unchanged.
- Keep portable-person admission finite, including published engine 3.1.0 provenance. Restore migrates supported snapshots to current rules; replay old opted-in rules with the exact old package. No new cast API, game-specific framework code or automatic host feature adoption is added.

### Host migration

Pin package 3.2.0, engine 3.2.0, effective tuning and the ordered input log for new runs. Existing supported Person snapshots restore through the explicit 3.1-to-3.2 migration; the stamp is the only migration change. A host's saved configuration still owns options. Do not relabel old replay exports or infer option use from the engine stamp. The central site dependency advances to 3.2.0; external game upgrades and public deployment have separate gates. TypeScript 7 or later and Node 24 or later remain required. Lab client 0.4.11 and kit 0.5.12 remain the existing immutable release artifacts.

## [3.1.0] - 2026-10-25

Engine: 3.1.0. Explicit community death handling, continuous household influence and conditioned body forecasts. Omitted options preserve the HF3.0 continuation, apart from the engine stamp. No new Person state or automatic opt-in is added.

- Add `deathHandling: 'community'` to fine and routine community stepping and joint acceptance. Driver-owned alive-to-dead transitions emit one death at the resulting clock, deliver attended news and release pending joint proposals. Cover catch-up, partner/wait synchronization, daily batches and future-dated `finish` advancement. `tellDeaths: false` suppresses news while retaining cleanup. Direct `tellDeath` gains `receipt: 'attended'`; it keeps its existing clock behavior.
- Add `RaiseOptions.model: 'warmth-through-25'` and matching `LiveCommunityOptions.upbringing`. Living parents or guardians can provide routine upbringing through young adulthood. Warmth scales norm and attachment learning continuously; guardianship supplies no affection. The age horizon and rates are engineering assumptions. Existing calls retain their old arithmetic and parent-only routine cutoff.
- Add per-call `forecastContext: 'conditioned'` to body forecasts, decisions, predictions and command previews, including driver and observer wrappers. Only the forecast term uses current pregnancy/environment modifiers and effective body parameters, held through the bounded horizon. The existing observer model remains partial for traits, motives and selected body cues; pregnancy and surroundings are copied from the target, so these are not inferred observer knowledge. This predicts no future weather, pregnancy progression or clinical outcome. Direct forecast helpers gain an optional body-parameters argument.
- Hosts save these options in their run configuration and supply them after restore. The options are never inferred from Person or community snapshots. Keep exact package pins for replay.
- Add the missing setting-choice and supported-task-completion engineering controls; strengthen existing sleep-awareness, unrelated-skill and age-peak assertions. These are program regressions, not participant-data replication or calibrated human predictions. Correct N4's evidence wording without changing its formulas.
- Preserve released engine 2.23 portable fields and the existing finite native-person admission guard when advancing the current engine. Keep the same validation, calendar, health, norm and obligation gates. No new cross-game journey is established by the metadata guard test.
- Preserve the upstream Sun fdlibm notices in source, emitted package JavaScript and README. Exponential and other kernel arithmetic stays unchanged. Internal community helpers remain outside the public root exports.

## [3.0.0] - 2026-10-25

Engine: 2.23.0. Breaking API cleanup and current toolchain. Seeded numerical behavior and saved Person state stay unchanged relative to HF 2.23.0.

### Migration from 2.x

- Rename the Person composites: use `glimpsePerson` instead of `glimpseOf`, and `acquaintPerson` instead of `acquaintWith`. Keep primitive `glimpse` and `acquaint`.
- Use positional time in `glimpse`, `glimpsePerson`, `hear`, `conceive` and `retell`; the deprecated options-object forms are removed. In `conceive`, seed comes before time. In `retell`, optional settings come after time. Untyped callers passing removed options objects receive `TypeError` before Person state changes; positional time must be finite.
- Remove `TRAIT_NAMES` (use `TRAIT_KEYS`), `expit` (use `sigmoid`), and the accidentally public internal `keysOf` helper (hosts use `Object.keys`; enumeration order stays unchanged). Remove the unused third argument from `repent` and `recordRepair`.
- Use the callable `RoutineSource = (person, day) => Routine` in both routine drivers. Wrap fixed routines in `() => routine`; capture community context in a closure instead of a third argument. Selection order stays unchanged.
- Keep `skip`. Drop the proposed `skipTo` rename because it adds no player value (roadmap item Q15).
- Retain assignment-based tuning of existing mutable defaults (roadmap item Q5). Settings apply to the whole module instance. Hosts save effective settings or baseline-relative overrides and restore the pristine baseline before applying them; Person snapshots do not capture tuning. Keep settings fixed during a run. Existing frozen defaults remain frozen.

Exact before/after calls and routine restore guidance: [v3 migration](https://github.com/adam0white/human-framework/blob/v3.0.0/packages/human/README.md#migrating-to-v3).

### Horizon 3

- Export opt-in `canonicalTickInputs`, `TickInput` and `TickInputKey`: a bounded same-runtime complete-input barrier with deterministic sender/sequence ordering. It adds no transport, consensus, payload validation or actor-loop behavior. The lexical priority is a host policy.
- Include the recorded first probes, bounded host starter and contingent-speech recipe. Traditions uses existing method-learning APIs; no duplicate faculty. Negative probes and future prospective prediction evidence remain explicit. See [the Horizon 3 results](https://github.com/adam0white/human-framework/blob/v3.0.0/docs/hf-roadmap-2026-10-20.md#horizon-3-long-bets).

### Maintenance

- Accept npm 11 array and npm 12 package-keyed pack metadata in release and packed-consumer smoke checks; both require exactly one local tarball.
- Upgrade Biome to 2.6.3, Vite to 8.3.5, Wrangler to 4.152.0, and release-workflow npm to 12.2.1. Add pinned Knip 6.43.0 and Playwright 1.64.1; other direct external dependencies were already current at the registry check. Advance Worker compatibility to 2026-10-25.
- Remove private dead site exports and files, share duplicate hook setup, and resolve formatter and TypeScript lint findings. Keep legacy continuation, replay hashes and headless controls. CSS cascade warnings have explicit dispositions; Watch visual decisions follow the active plain-English pass.
- Keep Undici 7.30.1 for Miniflare's legacy dispatcher contract; 8.12.3 replaces the callbacks its HTTP 421 guard wraps. Review this upstream compatibility exception by 2026-11-03. No telemetry logging or privacy settings change.

## [2.23.0] - 2026-10-25

Engine: 2.23.0. Doze and plain-English fixes change opted-in runs. Runs using neither option retain exact state and seeded RNG continuation after normalizing engine metadata. Existing saves restore under the corrected rules; replay old opted-in runs with their original package.

- A dozing person can wake from a detectable urgent percept that occurred during the current doze span and arrived at a later checkpoint. Other delivered percepts pass through ordinary bounded attention instead of being discarded.
- `begin` refuses every replacement of unfinished dozed work, including voluntary sleep and choices made after waking. Hosts must call `finish` for the interrupted activity first.
- Correct plain-English shared-task proposals, interrupted-doze logs, named held-rule and trust descriptions, listener memories, singular urge counts, bodily-state lists and bladder explanations. Listener wording follows the listener's plain-English choice; mixed-lexicon conversations can therefore produce different stored memories. Legacy conversation and actor narration remain unchanged when plain English is absent; the explicitly called `qalbReading` reader now names its subjects.
- Replace application-specific wording in framework comments and examples with neutral descriptions.

## [2.22.0] - 2026-10-25

Engine: 2.21.0. The new observation input is explicit. Existing input behavior and saved Person shape are unchanged; legacy continuation remains byte-identical.

- Add explicit inherited aptitude for `observeSkill` and attended demonstrations. Earlier observation calls retain their exact rate, state and RNG, including authored families.
- Add a reset-world prospect identity control and host guidance. Current progress can fall while the peak and advancement clock persist; stale abandonment still applies. This does not improve the measured performance of moving objects to a destination across repeated world resets.

## [2.21.0] - 2026-10-25

Engine: 2.21.0. Existing callers retain continuation when the new faculties remain disabled.

- Add optional minute-grid doze onset from true sleepiness, posture and stimulation. A dozed person wakes only when the host delivers a current, detectable heard, felt or social percept with high salience. There is no spontaneous wake. The host resolves stopped work; enabled minute checkpoints can change continuous body state and cost time proportional to elapsed minutes.
- Add explicit `estimateQuantity(p, { truth, difficulty })`. A valid nonzero request consumes one seeded draw and returns a value and confidence; zero truth or difficulty is exact without a draw. Error shape and confidence coefficients are engineering constants.
- Add optional bladder storage and urgency. A toilet offer declares `voidsBladder`; a successfully completed outcome declares `voidedBladder`. An advertised toilet does not itself empty the bladder, and pain `relief` is separate. Filling and choice coefficients are engineering constants, not clinical calibration.
- The migration from engine 2.17.0 stamps 2.21.0 without enabling the new faculties. With no opt-in, full-state continuation matches HF 2.20.0 after engine metadata normalization only. The site games remain pinned to HF 2.20.0; Watch's helper adoption uses that pin. Library 2.21.0 metadata is separate from game delivery.

## [2.20.0] - 2026-10-25

Engine: 2.17.0. Existing callers retain their state and RNG continuation.

- Reject non-finite pregnancy dates and seeds during restore while retaining other usable family fields. Finite engine-produced saves follow the same path.
- Consolidate need-key enumeration through `keysOf`, preserving saved insertion order and existing sorted readouts.
- Add optional authored `PersonSpec.habits` and `expectations`, copied defensively in order with explicit validation and existing bounds.
- Add explicit `gestureVoiceTrust` and `addTiredness` host calls. Magnitudes remain host premises; neither ticks or draws RNG.
- Ignore inherited or non-finite reputation trait effects instead of allowing invalid effects to corrupt relationships.
- Add `confirmObservedReputation`, equivalent to the existing manual primitive composition, and the read-only attributed `qalbReading` narration lens. No spiritual score, state mutation or decision input.
- Add a bounded thousand-lives measurement harness. Fine and coarse workloads remain explicitly distinct; no engine tuning.

## [2.19.0] - 2026-10-25

Engine: 2.17.0. Actor-loop behaviour and save format are unchanged.

- Add explicit `Lexicon.plainEnglish`: complete, literal English for built-in narration, suggestion replies, intentions, person summaries, generated memories, stock village outcomes, family events and community logs. Template keys, counts and selection order stay stable. Host phrase packs retain precedence.
- Add opt-in plain prompting and bodily-forecast explanations. Preserve each held interpretation of a thought, the response, and the meaning of duty and review; no religious ruling is added.
- Add `labelLine`, `commitmentLabel`, `normLabel` and `reasonLine` display readers. Stored labels and machine reason codes stay exact. Unknown host prose is not translated; unknown reason codes need host-authored display text.
- Default narration and full-state continuations remain exact against npm2.18.0, including the opt-in faculty and project-loop controls. Plain-language choices are saved and must be pinned for game replay. Game adoption follows each game's separate plain-English delivery.

## [2.18.0] - 2026-10-23

Engine: 2.17.0. Actor-loop behaviour is unchanged.

- Add an optional pure chapter clock: seeded hourly opportunities, monotone return watermark, bounded24-slot catch-up and explicit skipped intervals. It does not simulate full days, resolve obligations or alter a Person.
- Browser hosts can pin these clock outcomes alongside existing strict persona passports. Canonical profiles, qualified assignments, local life fiction, storage and consent remain host-side.

## [2.17.0] - 2026-10-23

Engine: 2.17.0.

### Added

- Explicit `enableProjects(p, { protectProgress: true })`: an offer or received successor can declare `diminishes` prospect ids. A project no longer credits its own undo, including a planned chain containing that step. The person can also learn an exact action/target/place link from a directly perceived drop after its own completed act. Learning is bounded and excludes explicitly witnessed acts by another person.
- `adoptProjectTask` converts a matching active project to a host task while retaining its identity, net progress, highest credited reading, progress clock and pursuit. An absent match returns `undefined`; abandoned projects stay abandoned.
- Opt-in per-person and per-minute assent/deferral variants, noun-safe chronicle action forms, a host resource noun for material narration, plain third-person prompting lines, actor-addressed recall and varied cause-aware review lines. These are presentation options; review wording never excuses a duty.
- Per-call host reputation traits, loyal warnings when word gets back to the subject, a relay-confidence threshold and a conversation phrasing callback after selection.

### Compatibility

- Existing enabled projects keep their prior behaviour unless `protectProgress` is explicitly true. Other narration and social options remain absent by default. Migration from engine 2.14.1 only stamps the version; existing state, RNG and continuation remain exact apart from the engine stamp.
- Published persona and calendar-passport payloads stamped 2.14.1 continue to validate and admit with their source provenance unchanged. Unknown source engines remain rejected.
- Focused tests and the `projects-control.ts` and `narration-control.ts` headless controls accompany the changes. Island results are recorded separately from these controlled cases.

## [2.16.0] - 2026-10-23

Engine: 2.14.1.

### Added

- Separate opt-in calendar passports: `projectCalendarPersona`, `validateCalendarPersona` and `admitCalendarPersona`. The versioned wrapper carries continuing obligations, owed records and actual receipts, exact held understandings and explicitly matched source-backed norm definitions. Every reference and timestamp requires a declared mapping. Hosts choose calendars; HF invents no dates, rulings, waivers or scores.
- Read-only `isContinuingCommitment` exposes the agenda's existing continuation semantics, including an exempt released recurrence. Existing actor-loop behavior and the original persona format remain exact.

### Fixed

- Correct the passport source-schema TypeScript declaration to the actual `Person['schema']` string type.

## [2.15.0] - 2026-10-23

Engine: 2.14.1.

### Added

- Opt-in, deterministic persona projection and admission. Explicit skill, episode and commitment mappings preserve approved state across unrelated hosts. Unsupported ongoing obligations and incompatible identity or health facts are rejected. Existing actor behavior and legacy continuation remain unchanged.
- Opt-in `retirePaidMakeUps` archives only a recorded kept make-up and returns detached frozen receipts. Unpaid or unproven obligations still block travel. Pregnancy and temporal relationship stores are outside passport v1.
- One cast browser shelf through the existing identity frame, with versioned checksummed envelopes, atomic parent revision checks, explicit conflict forks and inspect/export/delete controls. Client 0.3.0 and kit 0.4.0 ship as local tarballs.
- Canonical first-wave cast registry and private inbox measurement from complete received exports. Same-epoch continuity retains normal recording. Changed recording identities require explicit historical-linkage consent before any persona-derived upload.

## [Unreleased]

## [2.14.1] - 2026-10-20

Engine: 2.14.1. Corrects a modelling assumption inside the released projects and persistence faculties: restoring an earlier perceived reading is not net progress, and a started pursuit's pull should fade without progress.

### Fixed

- Newly enabled perceived-progress projects retain their highest reading in `Goal.project.peak`. Only a new high refreshes staleness and importance; contributions below that high restore rather than earn advancement credit. Event-credited projects cannot observe reversals and retain their existing credit.
- `onFinished.advanced` counts a contribution made from at or above the high-water mark before the host shows the result; only the next perception confirms a new high and moves the clock, importance and pull, and the composite does not consume `advanced`.
- Newly enabled persistence halves both continuation and switching terms every 30 minutes without goal progress (`stallHalfLifeMinutes`, bounded 1..1440). The goal's progress clock survives pursuit release and re-formation. Existing release rules remain unchanged.

### Compatibility

- Enabling either faculty stamps its slice with `behaviour: 2`. Re-enabling projects seeds missing peaks on active perceived-progress goals from their current progress without lowering existing peaks. Re-enabling on every load opts in by that act.
- Migration from 2.14.0 only stamps the engine version. Slices restored without the marker retain exact 2.14.0 crediting and an undecaying pull until the host re-enables them.

### Release

- Tag `v2.14.1` on source commit `3ed1633` (CI passed after a lockfile fix-forward); the release's `npm run check`: 2022 passed, 8 skipped. Trusted npm workflow 39549741147 succeeded. Registry integrity `sha512-3TZrIG7OSvor5X9hf00yh+NSeiI+ZogXS4u3S/ivKD3J2kL6W/TTezzEKyz/SMJ63KybMUwZyco3QgRjtVmgpQ==`; `npm audit signatures` in a fresh install reports a verified attestation; the installed package reports 2.14.1, engine 2.14.1.
- Legacy continuation: a mid-loop save made by the published 2.14.0 package continues for 90 minutes with the same hash under 2.14.0 and 2.14.1 (engine metadata normalized); the earlier projects, persistence and opt-in fixture hashes are unchanged.
- Control: on one's own pile, taking a piece and putting it back for 120 minutes, the 2.14.0 behaviour completes 60 rounds with an undecaying pull; behaviour 2 completes 14, the pull halves by minute 30, the pursuit releases at minute 47, and the person then chooses the alternative. The existing arms keep their numbers.
- Review: one independent Codex review ([review](https://github.com/adam0white/human-framework/blob/main/docs/reviews/hf-2.14.1-codex-review.md)), which also re-reviewed the 2.14.0 post-review fixes `8da7aff` and `54408c7`. Verdict "fix first": a public `adoptGoal` could skip the high-water mark (fixed with a test); `onFinished.advanced` at the old high (documented); a second maximum-duration release replaces an earlier rest interval (from `8da7aff`; reachable only with a maximum shorter than the defaults; documented); a tiny event credit resets the decay clock (accepted, P3). Restore reconciliation and the `materialIds` truncation passed.
- Site pins 2.14.1 at commit `ba15e32`, deployed (Cloudflare version `e1c3ea23-c979-40bd-92d3-e737affaebbd`); live `/release.json` shows framework 2.14.1, that commit, `dirty: false`.
- Island rerun on the published package: [experiment](https://github.com/adam0white/games/blob/main/lab/docs/lab/experiments/island-2026-10-20.md#rerun-with-engine-2141-hf5).

## [2.14.0] - 2026-10-20

Engine: 2.14.0. _Projects and persistence_ (owner, 2026-10-20: "Add those faculties and other feat to HF"; sources in [research/projects-and-persistence.md](https://github.com/adam0white/human-framework/blob/main/research/projects-and-persistence.md)). The island rerun on 2.12.0 found that a person with met needs set no free-time goal and built nothing, and that a started chain was not kept. A person can now turn what they perceive into a self-set project, and keep a started pursuit going. Both are opt-in: without them, state, decisions and digests are the same as 2.13.0 with only the engine stamp normalized, including when percepts carry prospect data. Saves migrate from 2.13.0 by stamping the version.

### Added

- Projects (`enableProjects(p, spec?)` or `PersonSpec.enable.projects`; `projectAppeal`, `PROJECTS_DEFAULTS`; state `Person.projects`). A host shows a prospect on a percept (`Percept.prospect`: `id`, `label`, `kind` of `make`, `arrange`, `gather` or `finish`, optional `placeId`, `materialIds` and perceived `progress`). An attended prospect is retained (at most 8, newest wins, forgotten after a day). When physiological and safety urgency is below 0.35, fear is low, no commitment window is open and no project is active, the person adopts at most one, at most every 30 minutes: appeal rises with openness (conscientiousness for `finish`), with unmet leisure, competence or autonomy, with a resumption pull for a half-finished thing, and a little with curiosity. The project is an agenda goal with `Goal.project` and a 120-minute temporal half-life, so 2.12 planning values routes to it. An offer, outcome or received successor (`successor.advances`, new) whose `advances` lists the prospect id advances it. With perceived progress, only re-perceived progress moves it (it can fall; 1 achieves it). A project without a progress rise for 180 minutes is abandoned, with a 60-minute cooldown. Restore keeps one active project.
- Persistence (`enablePersistence(p, spec?)` or `PersonSpec.enable.persistence`; `pursuitOf`, `PERSISTENCE_DEFAULTS`; state `Person.pursuit`). Beginning an option with positive direct or planned goal credit starts one pursuit. Options serving that goal gain `pursuit:<goalId>`; other options pay `pursuit:switch`, except options carrying a commitment term. Both are capped and scaled down by physiological and safety urgency and by fear, so hunger, duty and danger still interrupt; a short interruption is followed by resumption. A pursuit ends when its goal ends, after 20 minutes unserved, or after 240 minutes, after which the same goal rests for 20 minutes. This is a bounded bias and a switching cost, not a planner.
- Headless control [`projects-control.ts`](https://github.com/adam0white/human-framework/blob/v3.2.0/packages/human/examples/projects-control.ts). One free day: projects on adopts and finishes a five-placement project; off, and on while hungry, adopt and place nothing. A three-step project under two distractions for 180 minutes: both faculties complete 59 chains, projects alone 2, persistence alone and neither 0; a person turned hungry at minute 60 eats within a minute and places 40 more afterwards.

### Notes

- All thresholds and coefficients are engineering defaults, not fitted values; the research note keeps findings and defaults apart. A prospect's `materialIds` keeps the first eight distinct ids rather than rejecting a longer list (found by the island candidate run).
- The narration batch moves to engine 2.15.

### Release

- Tag `v2.14.0` on source commit `febc37c` (CI run 39544694811 passed); the release's `npm run check`: 2014 passed, 8 skipped. Trusted npm workflow 39545020547 succeeded. Registry integrity `sha512-GzDr88kyt0JhV0RFrSvkvZV7ko41Q6ZwzQvE6oiDRJAJTLBVVbNwvgeQFQAmhJ1rrXzMp20n4TXU5ctdllmckw==`; `npm audit signatures` in a fresh install reports a verified attestation, and the installed package exports `enableProjects` and `enablePersistence` (2.14.0, engine 2.14.0).
- Review: one independent Codex review ([review](https://github.com/adam0white/human-framework/blob/main/docs/reviews/hf-2.14.0-codex-review.md)), verdict "fix first", two findings (a pursuit could re-form at once after its maximum duration; restore accepted several active projects and bypassed the cooldown), both fixed before release with tests. The later fix that truncates `materialIds` to eight was not re-reviewed. Legacy continuation was checked against 2.13.0 fixture digests.
- Site pins 2.14.0 at commit `604f22b`, deployed (Cloudflare version `dee2b6ba-dd86-4883-ae1a-290a83a981c9`); live `/release.json` shows framework 2.14.0, that commit, `dirty: false`.
- Island rerun on the published package: [experiment](https://github.com/adam0white/games/blob/main/lab/docs/lab/experiments/island-2026-10-20.md#rerun-with-engine-214-hf5).

## [2.13.0] - 2026-10-20

Engine: 2.13.0. _Why not_ ([slice plan](https://github.com/adam0white/human-framework/blob/main/docs/hf-roadmap-2026-10-20.md#slice-3-if-time-allows); The Pass's requests 1 and 4 in [game-requests-2026-10-18.md](https://github.com/adam0white/games/blob/main/lab/docs/game-requests-2026-10-18.md)). A declined suggestion can say what decided it, and a person can hold a rule of their own as a will-not. Both are opt-in: without them, state, decisions, resolution JSON and digests are the same as 2.12.0 with only the engine stamp normalized. Saves migrate from 2.12.0 by stamping the version.

### Added

- Suggestion reasons (`enableSuggestionReasons(p)` or `PersonSpec.enable.suggestionReasons`, flag `Person.will.suggestionReasons`). A score-decided `deferred` or `modified` resolution gains `decidedBy: { kind, source?, margin }`. `kind: 'inertia'` means that without the running activity's inertia the suggested option would have won ("not straight off my break"). Otherwise `kind: 'term'` names the source whose summed terms most favour the winner over the closest suggested offer, with ties broken by source string. `margin` is the rounded gap the suggestion failed to close; both sides are compared by the inertia-adjusted score the choice used. It changes no verdict, sentence, counter or RNG draw. Vetoes, outcomes imposed by insistence and stochastic winners below the best live score carry no `decidedBy`.
- Firm self-rules (`Commitment.firm: true` on a self abstention, one with no linked obligatory norm). While its window is open, the abstained action is a will-not, `refused/willNot` with reason `rule:<label>` (the id if there is no label), for suggestions and for the person's own choice. Insisting does not override it. The norm abstention's survival exception applies unchanged: with `necessity` on, a person past the desperation threshold may break it to meet a bodily need. Without `firm`, a self abstention stays a negative term as before. Restore keeps a valid flag and drops a malformed one.
- Headless control [`why-not-control.ts`](https://github.com/adam0white/human-framework/blob/v3.2.0/packages/human/examples/why-not-control.ts): one suggestion in five arms. Break inertia: deferred, `decidedBy` inertia, margin 0.14. A norm: refused, `norm:boundary`. A habit: deferred, `decidedBy` term `habit`, margin 0.59. A firm rule: refused, `rule:leave it alone`. The same rule without `firm`: deferred, `decidedBy` term `abstain:c1`.

### Notes

- A firm rule models a rule the person holds, not a religious ruling. The narration batch of §1.3 (per-person deferral and assent lines) is a separate release, engine 2.14, so default voice wording is unchanged here.

### Release

- Tag `v2.13.0` on source commit `7586ada` (CI run 39539504674 passed); the release's `npm run check`: 1984 passed, 8 skipped. Trusted npm workflow 39539828142 succeeded. Registry integrity `sha512-OLYZxBohnCuwvAiQNmMJaHe6Zme/3ke0P6e7sXiRbPhRZ5HGrMP4Hzy9Z/VhyJP6NU1AMcoAOMF790qSXAKL8w==`; `npm audit signatures` in a fresh install reports a verified attestation, and the installed package exports `enableSuggestionReasons` (2.13.0, engine 2.13.0).
- Review: one independent Codex review ([review](https://github.com/adam0white/human-framework/blob/main/docs/reviews/hf-2.13.0-codex-review.md)), two findings (`decidedBy` compared against the wrong suggested offer when several matched; a stochastic lower winner still got an explanation), both fixed before release with a regression test.
- Site pins 2.13.0 at commit `7cd5d55`, deployed (Cloudflare version `afa6f7d5-3341-476f-b0f2-23713f2dda57`); live `/release.json` shows framework 2.13.0, that commit, `dirty: false`.

## [2.12.0] - 2026-10-20

Engine: 2.12.0. _Steps ahead_ ([slice plan](https://github.com/adam0white/human-framework/blob/main/docs/hf-roadmap-2026-10-20.md#current-increment-curiosity-and-play-then-bounded-planning-owner-2026-10-20); sources in [research/curiosity-and-play.md](https://github.com/adam0white/human-framework/blob/main/research/curiosity-and-play.md#bounded-planning-and-present-bias)). A person can value the first step of a short chain toward a goal: go, take, carry, put. Opt-in: a person without the planning slice gives the same state, decisions and digests as 2.11.0 with only the engine stamp normalized, and received consequences keep their single successor. Saves migrate from 2.11.0 by stamping the version.

### Added

- Opt-in bounded planning (`enablePlanning(p, { depth?, presentBias? })` or `PersonSpec.enable.planning`, state `Person.planning`, owned by `prospection/`). Chains link retained consequences where one claim's successor is exactly the next claim's trigger (action, target, place). Depth is 2 to 5 steps including the current action (default 4). The search is depth first in stable source and id order, with a budget of 64 node expansions and no claim used twice. A route never uses a claim whose trigger an earlier step of the same route already performed, because completing an action consumes every open claim it triggers. Access probabilities multiply along the chain, waits and the goal's temporal half-life discount later steps, and one whole route contributes per offer. An optional present bias (0 < β ≤ 1) discounts value and cost that arrive only through later steps. Depth 2 gives exactly the 2.3.0 single-successor result.
- Known consequences: `seedConsequences(p, sourceId, claims)` is host setup for what a person already knows about how their world works (channel `known`, weighted by stated chance and confidence, not source trust). Nothing is inferred from the person's history.
- With planning, a person retains up to 64 claims and accepts batches of 16. Without it, the bounds stay at 16 and 4. Revision memory stays at 64.
- Explanation: `planRoute(p, aff, now?)` reads the best route's steps, timing, access and per-goal values without changing anything. A route of two or more successors sets `Term.ref` on its cost term to the chain's claim ids, joined by `>`.
- Headless control [`planning-control.ts`](https://github.com/adam0white/human-framework/blob/v3.2.0/packages/human/examples/planning-control.ts): one goal reached in four steps in two renamed domains (parcel, garden). The planner (depth 4) completes it in four minutes. With planning off, or at depth 3, the person never starts it and does a nearer two-step task instead. With present bias β = 0.5, the person does the nearer task first and only then starts the far one.

### Notes

- This is not a general planner. It searches only claims the person holds, never the host's world, and it executes nothing.

### Release

- Tag `v2.12.0` on source commit `8d46688` (CI run 39536610111 passed); the release's `npm run check`: 1976 passed, 8 skipped. Trusted npm workflow 39536936399 succeeded. Registry integrity `sha512-eG39H2oK27P1EellS2qYADicbe1RyKXGwXIcmX4RSe58hMk28LXrNSCLWE8K3OUOn17TxwsD0HN9VV3UgeIlsw==`; `npm audit signatures` in a fresh install reports a verified attestation, and the installed package exports `enablePlanning`, `planRoute` and `seedConsequences` (2.12.0, engine 2.12.0).
- Review: one independent Codex review ([review](https://github.com/adam0white/human-framework/blob/main/docs/reviews/hf-2.12.0-codex-review.md)), two findings (a route could use a claim its own first step consumed; a stale state comment), both fixed before release with a regression test.
- Site pins 2.12.0 at commit `56944f5`, deployed (Cloudflare version `8e673552-aac0-448b-84b9-b70b911b081b`); live `/release.json` shows framework 2.12.0, that commit, `dirty: false`.

## [2.11.0] - 2026-10-20

Engine: 2.11.0. _Curiosity and play_ ([slice plan](https://github.com/adam0white/human-framework/blob/main/docs/hf-roadmap-2026-10-20.md#current-increment-curiosity-and-play-then-bounded-planning-owner-2026-10-20); sources in [research/curiosity-and-play.md](https://github.com/adam0white/human-framework/blob/main/research/curiosity-and-play.md)). When a person's needs are met, they are drawn to try what they cannot yet predict, to keep at what they are getting better at, and to vary what they just did. Opt-in: a person without the slice gives the same state, decisions and digests as 2.10.0 with only the engine stamp normalized (the public `fingerprint` includes the stamp, so it changes). Saves migrate from 2.10.0 by stamping the version.

### Added

- Opt-in curiosity (`enableCuriosity(p, spec?)` or `PersonSpec.enable.curiosity`, state `Person.curiosity`, module `curiosity/`). `consider` adds three bounded terms. `curiosity:unknown` comes from the person's own uncertainty about the option's outcome. `curiosity:progress` is learning progress: prediction error falling. Noise earns only small, passing progress from chance runs, well below a learnable option's. `curiosity:vary` pulls toward an action kind done within the last hour with a different target or place. All three scale with a relaxed-field gate (physiological and safety urgency, fear), openness and age. Completed and failed acts update bounded histories (32 keys, 8 recent acts) and give a small intrinsic reward to leisure and competence in proportion to learning progress, capped at 0.03. Identifiers over 512 characters are not tracked. `curiosityOf(p, aff, now?)` reads the signals without changing anything. Boredom is unchanged and still acts through host `novel` tags.
- Headless control [`curiosity-control.ts`](https://github.com/adam0white/human-framework/blob/v3.2.0/packages/human/examples/curiosity-control.ts): one adult with familiar, learnable and noisy options for one day of 96 decisions. With curiosity on and needs met, the adult chose familiar 20, learnable 62 and noisy 14 (in the last third: learnable 19, noisy 4). With curiosity off, it chose familiar 96. With curiosity on and the adult hungry, it chose familiar 96, because the gate closes. The control shows exploration followed by a preference for the option that became reliable. It does not isolate learning progress: in this setup, ordinary outcome learning alone also separates learnable from noisy (a review run with `progressScale: 0` gave 24 and 2 in the last third). The unit tests pin the progress term itself.

### Notes

- The coefficients are engineering defaults, not fitted values. Curiosity adopts no goals or projects. That waits on the island rerun after planning (roadmap §3b).

### Release

- Tag `v2.11.0` on source commit `da7377b` (CI run 39534894283 passed); the release's `npm run check`: 1962 passed, 8 skipped. Trusted npm workflow 39535394836 succeeded. Registry integrity `sha512-sa520xSTG6cEzbpPXH7YExMJtqNyul23MIljI7JW1X8C7KWpx4FBQxko8GyGkX2MGdyc+YR/y/scSZUEi9GYUw==`; `npm audit signatures` in a fresh install reports a verified attestation, and the installed package exports `enableCuriosity` and `curiosityOf` (2.11.0, engine 2.11.0).
- Review: one independent Codex review ([review](https://github.com/adam0white/human-framework/blob/main/docs/reviews/hf-2.11.0-codex-review.md)), five findings, all applied before release.
- Site pins 2.11.0 at commit `010c551`, deployed (Cloudflare version `fddb79b5-6d71-4496-8031-1e18065e759d`); live `/release.json` shows framework 2.11.0, that commit, `dirty: false`.

## [2.10.0] - 2026-10-20

Engine: 2.10.0. _Word and witness_ ([roadmap](https://github.com/adam0white/human-framework/blob/main/docs/hf-roadmap-2026-10-20.md) §1.1): who first said a thing, what it costs a source to be caught telling two stories, and how a person believes others now see them. Everything is opt-in by data: a person, percept or call that uses none of the new fields gives byte-identical state and decisions to 2.9.x, and legacy digests are unchanged. The engine stamp moves because the new term can change decisions when a host supplies the evidence. Saves migrate from 2.9.0 by stamping the version.

### Added

- Provenance: an attended claim may carry `origin` and an opaque host `lineage` (at most 64 characters). The belief keeps `provenance = { origin, firstFrom, at, lineage? }` from its first acquisition; later tellings and direct confirmation never overwrite it. `converse(..., { provenance: true })` relays origin and lineage; repetition still compares only proposition and value. `provenanceOf(p, prop)` reads it. Decisions never read provenance.
- Contradiction: `contradicted(p, { sourceId, prop, value, reporterId?, at? })` lowers source trust when the person learns that one source gave opposite accounts of one proposition: `after = before - 0.25 * w * before`, with `w = 1` when the person heard both accounts and the testimony weight of the reporter otherwise. It applies only against a retained first-hand account from that source with the opposite value, once per source and proposition, never raises trust and touches no other store. Two independent sources disagreeing stays ordinary uncertainty. An attended `told` percept may carry up to four `reports` that run this check.
- Believed regard: the impression a person holds of another gains an opt-in `regard` cue (how I believe they see me, −1 to 1, half-life 60 days), fed only by the person's own evidence that the other knows: own-act percepts listing `witnesses`, or `noteKnownBy(p, { otherId, act, via: 'told', sourceId })` weighted by trust in the teller. A witness the person did not see changes nothing. `regardOf(p, otherId, now)` reads it. `socialTerms` adds `regard:<id>` (at most 0.3) to repair offers towards someone believed to think badly of the person. The architecture documents how a broken promise reaches the breaker, the promisee and the witnesses.
- Headless control [`word-and-witness-control.ts`](https://github.com/adam0white/human-framework/blob/main/packages/human/examples/word-and-witness-control.ts): four people over 20 days in two renamed domains, with full, no-regard, no-contradiction, no-provenance and secret-witness arms giving the same verdicts in both domains.

### Notes

- `regard` is now a reserved impression cue key. HF never wrote it before 2.10.0; a host that stored its own cue under that key should rename it before upgrading.
- The repair term persists while believed regard stays negative. HF does not judge whether an apology was accepted; the host delivers that as feedback.
- A contradiction from a reporter at or below the trust floor records nothing (`untrusted-reporter`). A pair loses trust once, at the strongest reporter weight seen.

### Fixed

- Source trust reads and writes use own properties only, so an id such as `constructor` or `__proto__` behaves like any unseeded source (trust 0.5) instead of reading an inherited value or throwing; `confirm` no longer writes such an id by plain assignment. Ordinary ids are unaffected.

## [2.9.1] - 2026-10-20

Engine: 2.9.0. The _Host kit_ ([roadmap](https://github.com/adam0white/human-framework/blob/main/docs/hf-roadmap-2026-10-20.md) §1.2) and the owner's maintenance sweep. Behaviour-neutral: the engine stamp is unchanged, and every replay, fixture, hash and full-state legacy digest is unchanged. Patch number, not minor, because 2.10.0 is the approved name of _Word and witness_; nothing is removed.

### Added

- Host setup: `seedSourceTrust` authors testimony trust and `seedBelief` authors starting knowledge without an observation marker or reputation update. Both clamp finite values; source trust rejects self ids. The architecture documents relationship, voice and source trust separately.
- Saves: `fingerprint(person)` hashes the restored, recursively key-sorted saved form with a browser-safe 64-bit string hash. Key insertion order and optional empty slices removed by restore do not change the digest; this is a change detector, not a cryptographic check.
- Host recipes: [host-kit](https://github.com/adam0white/human-framework/blob/main/docs/host-kit.md) covers travel, effort and duration, need and work utility, community-state write-back and feeding residents, with executable tests.
- Death news: `tellDeath` accepts `{ late: 'now' | 'throw' }`. The existing tolerant default is preserved; explicit strict mode rejects ahead-of-time listeners before delivering news to anyone. The reported default throw did not reproduce on this baseline.

### Maintenance

- Update Vitest 5.0.3 → 5.0.5 and Wrangler 4.149.0 → 4.151.3; retain latest TypeScript 7.0.2, Vite 8.3.4, Biome 2.5.15, @vitejs/plugin-react 6.1.2 and @types packages.
- Update React and React DOM 19.3.0 → 19.3.1, fake-indexeddb 6.2.5 → 6.2.6 and happy-dom 20.14.6 → 21.0.4. Align the site HF pin 2.8.0 → 2.9.1 with the local source its build and tests already use; lab-client, lab-kit and playtester workspace versions stay unchanged.
- Refresh the lockfile and allowScripts for esbuild 0.28.2 and workerd 1.20261019.1. Remove the sharp override because the new miniflare dependency pins the patched 0.35.5 version itself.
- Advance the Worker compatibility date 2026-10-01 → 2026-10-20 after reviewing Cloudflare's compatibility flag history; no additional flags needed. Update the documented tool versions.
- Pin Vite 8.3.4 across the workspace (`overrides`): Vitest had hoisted Vite 8.3.2, which has open advisories fixed in 8.3.3.
- Refactors without behaviour change, from the [maintenance audit](https://github.com/adam0white/human-framework/blob/main/docs/reviews/hf-maintenance-audit-2026-10-20.md): `finish` (person), `evaluate` (will) and `stepCommunity` (sim) split into private helpers; three internal-only `export` keywords dropped (`effortValue`, `materialValue`, `goalValue`, never in the package entry); shared test builders; a validated-revision comparison without a double cast; stale scope and architecture comments corrected.
- CI: `npm run api-doc -- --check` fails when docs/api.md is stale, and a packed-tarball consumer smoke test runs a public example outside the workspace.

### Deprecated

- `expit` (use `sigmoid`, the same function), removed in 3.0. The `now` argument of `repent` and `recordRepair` is optional and is removed in 3.0. The 2.0 options-object forms and `TRAIT_NAMES` keep their 3.0 removal: the audit found no game using them, but the README promises them until 3.0 and removing an export is breaking. The owner's direction allowed removals where no game needs them; none were made, and the owner can call a 3.0 for them.

### Not migrated

- Cloudflare's `cf` CLI (1.0.0-beta.19) was tried as a replacement for wrangler; its build and dry-run deploy reject this workspace root, so deployment stays on wrangler (recheck 2026-12-01, docs/findings.md).

## [2.9.0] - 2026-10-19

Engine: 2.9.0. Takes the games' polish requests filed against 2.8.0 (The Two Voices 1, 2 and 5; The Pass 8), each opt-in or additive, plus doc notes (Voices 3 and 4). New state is optional and starts absent; engine 2.8.0 saves migrate by a version stamp. Persons that use no opt-in slice continue exactly (full-state digests match npm 2.3.0 with the engine stamp normalized); persons on the promptings and review slices without 2.9.0 options continue exactly as 2.8.0 (digests measured against the 2.8.0 release source, with the engine stamp and the new review-term `ref` normalized).

- Several named commitments: when `Outcome.fulfills` (or the activity's `Affordance.fulfills`) lists two or more ids, `finish`/`onFinished` keeps every listed commitment that is pending and in window, and no other. With one listed (or none of several eligible), one completion keeps the earliest-ending match, explicit or by action, as before. This is the one behaviour change for existing options: a host that named several commitments in 2.8.0 had one kept; no game in this repository names more than one.
- Cued turning-away responses: `PromptingResponse.cue` (and in `PromptingsSpec.responses`) names what a response was learned for: an action, an offer tag, or the opposing norm or goal (`n1`, `norm:n1`, `goal:g1`). At a prompt the person uses the most practised response whose cue matches, else the most practised uncued response; a cued response never serves a prompt it does not match. Each response used at a decision point gains practice once. New `responseCueMatches`, `PromptContext`; `promptingsReading` shows cues.
- Host-set practice half-life: `enablePromptings(p, { practiceHalfLifeDays })` (state `PromptingsState.practiceHalfLifeDays`), one value per person, default 60 days unchanged; `practiceAt(r, now, halfLifeDays?)`.
- A resolve term names its resolve: `Term.ref` (new optional field) carries the resolve's key on `review:resolve` when exactly one resolve weighed in; `source` is unchanged so hosts matching `review:resolve` exactly keep working.
- Docs: commitment labels should be noun phrases for `reviewLine` (`Commitment.label`, review SCOPE); a recurring commitment lapses on any unlived day (review SCOPE); goal terms are never negative, by design (`agendaTerms`).
- Headless control `packages/human/examples/game-requests-29-control.ts`: one or two named commitments (1 kept, then 2), uncued and cued responses, a week of disuse at 60 and 7 days (0.74, 0.40), and the resolve `ref`.

## [2.8.0] - 2026-10-19

Engine: 2.8.0. Takes the games' requests (docs/game-requests-2026-10-18.md) and adds an HF-character playtester beside the framework. All new state is optional and starts absent; engine 2.7.0 saves migrate by a version stamp. Persons and hosts that use none of it continue exactly (full-state digests match npm 2.3.0 with only the engine stamp normalized).

- Going along: `Affordance.alongside: PersonId[]` names people going this way; each known, living tie adds `together:<id>` = 0.12 × closeness. `decide(p, offers, { reconsider: true })` drops the running activity's inertia bonus for that decision (promise inertia stays) and is recorded as `DecisionRecord.reconsider`. The Rope's tug case.
- Fullness (opt-in, `enableFullness(p)` or `enable: { fullness: true }`): an offer advertising food, water or relief to a need past comfort gets `full:<need>` = −0.03 × gain × over², so idle choice stops looping on drinks. The Rope's Kestrel loop.
- A voice's word: `seedVoice(p, voiceId, trust, { replace })` sets an authored trust on an existing person; `noteVoicePromise(p, voiceId, { kept, at, action })` moves trust by whether the voice kept its own promise (kept +0.1 of headroom, diminishing per action; broken −0.25 of trust). New `WILL_DEFAULTS.promiseKeptGain`, `promiseBrokenLoss`.
- Forecast thresholds per offer: `Affordance.forecastAt: { comfortAt, spentAt }` and `forecastThresholds(aff)`; invalid pairs fall back to the defaults. The Glance's night keepers.
- Headless control `packages/human/examples/game-requests-control.ts`: partner leaving (N, C, T, CT arms: only CT goes on, 12 of 12), fullness off and on (120 sips to 2), kept and broken promises.
- New private workspace package `packages/playtester` (not published): an HF person plays a game through a four-call adapter (observe, actions, apply, advance) and the session traces where it got bored, frustrated, rewarded or stopped. Four personas; toy-game controls; an example adapter for The Pass (https://github.com/adam0white/pass), read-only against that repository.
- Rejected or deferred requests, with reasons, are in the triage table; the shape and source references of the new defaults are in research/empirical-models.md §6b (unaudited citations).
- Scope excludes a bladder, partner handshakes, promise excuses or size, and narration variety (engine 2.9).

## [2.7.0] - 2026-10-18

Engine: 2.7.0. Adds the evening self-review (muhasaba), the second slice of research/reconciliation.md. The review is optional state (`review`) that starts absent; engine 2.6.0 saves migrate by a version stamp. Persons without the review decide exactly as before.

- `review/`: `enableReview(p, spec)` (or `enable: { review }`), `reviewIfDue`, `reviewTerms`, `reviewLine`, `resolveKey`, `REVIEW_DEFAULTS`, `sanitizeReview`. From 21:00 (or at the day's close) the person reviews the commitments kept and broken since their last review; a broken one forms a resolve, an if–then intention that leans on that commitment's own term (`review:resolve`, bounded) at its next occasion. Released and excused commitments form none.
- Held review styles: `accounting`, `ruminating` (weaker resolves, some distress), `none`. Sources in reconciliation.md §8 (Q 59:18; ʿUmar's athar after Tirmidhi 2459; Gollwitzer & Sheeran 2006; Breines & Chen 2012; Watkins 2008).
- Headless control `packages/human/examples/review-control.ts`: no review, accounting, ruminating, and a person who never lapses.
- Scope excludes revising methods or prompting responses, tawba conditions, divine reckoning and sleep effects.

## [2.6.0] - 2026-10-18

Engine: 2.6.0. Adds an opt-in slow fatigue store and applies an open fast's hunger damping in the bodily forecast. The store is optional state (`body.depletion`) that starts absent; engine 2.5.0 saves migrate by a version stamp. Offers without `followedBy` decide exactly as before, and so does any person without the store who is not fasting; a fasting person's `followedBy` offers now see damped hunger.

- `body.depletion` (opt-in via `enableFatigueStore(p)` or `enable: { fatigueStore: true }`): accumulated exertion that fills while effort stays above `depletionFloor`, more slowly for fit people, and recovers with rest and faster with sleep (scaled by `recovery`). It raises perceived fatigue and so lowers capacity. Five new required `BodyParams` keys: hosts that build `BodyParams` by hand must spread `BODY_DEFAULTS`.
- The bodily forecast carries the store forward, so hours of climbing now make a declared descent weigh.
- The forecast reads the body as the person perceives it under an open fast: hunger is damped, thirst is not (N2b).
- Control arms `store-morning` and `store-undeclared` in both domains.
- Replay review: the three site games do not enable the store and declare no `followedBy`; their regression tests pass unchanged, so no behaviour-version migration is needed.
- Scope excludes injury, route search, planned rests and separate muscle/glycogen compartments.

## [2.5.0] - 2026-10-18

Engine: 2.5.0. Adds a bodily forecast over known follow-on exertion. The person state shape is unchanged; engine 2.4.0 saves migrate by a version stamp. Offers without the new field decide exactly as before.

- `Affordance.followedBy: FollowOn[]` declares exertion the person knows must follow an act (the way back, carrying the load home). The person forecasts their own body through the act and those spans with the ordinary body model, as they perceive it.
- One bounded term, `forecast:body`, weighs the worst perceived fatigue, sleepiness, hunger or thirst during the follow-on. It is pure and draws no randomness.
- `body/ forecastBody`, `bodyForecastFor`, `bodyForecastTerm`, `forecastLine`, `FORECAST_DEFAULTS` and the composite's `bodyForecast(p, aff)`, which returns the spans and a line such as "I can do it, but I'll be spent for the descent."
- Headless control `packages/human/examples/body-forecast-control.ts`: rested, depleted, depleted without the declared return (ablation) and evening arms in two renamed domains.
- Scope excludes cumulative exertion (the body model has none), route search, planned rests, injury prediction, fasting perception and host surroundings in the forecast.

## [2.4.0] - 2026-10-18

Engine: 2.4.0. Adds opt-in promptings and turning away, the first slice reconciling the Islamic understanding of the human with current science as interpretations people hold. Engine 2.3.0 saves migrate by a version stamp; persons without the slice continue exactly (full-state digests match npm 2.3.0 with only the engine stamp normalized).

- New module `promptings/` owning optional `Person.promptings`: `enablePromptings(p, spec)` or `PersonSpec.enable.promptings`. A prompt is a noticed pull (habit, emotion, need, host `temptation` tag) toward an option a held norm or goal opposes. It is recorded as `assented`, `turned` or `passed` and is never a breach or an intention; only an assented, finished act reaches the conscience record.
- Practised responses (`refuge`, `redirect`, `leave`) add a bounded `promptings:turn` term, absent at survival desperation. Practice grows with use and halves over 60 days of disuse. No RNG is drawn.
- Held readings per person (`whisper`, `inclination`, `intrusion`, `fault`, `none`) with provenance. The first three and `none` give identical decisions and differ in vocabulary only. `fault` (scrupulous) adds guilt at the prompt; an optional `echoRate` recurrence term is a labelled assumption, off by default.
- Read-only lenses: `promptingsReading(p)`, `promptingLine`, and `nafsReading(p)` (the three Qurʾanic descriptions with evidence, never a level).
- Headless control `packages/human/examples/promptings-control.ts`: no response, practised redirect, `fault`, and a fixed penalty at two strengths over 60 days.
- Scope excludes: the source of any thought, a measure of faith, spiritual rank, reward for resisting, clinical OCD, abstention-window prompts and chronicle lines (roadmap).

## [2.3.0] - 2026-10-17

Engine: 2.3.0. Adds opt-in expected completion valuation and bounded received consequences. Engine 2.2.0 saves migrate by a version stamp; old optional method records remain intact.

- An attended external `told` percept addressed to the person or broadcast can carry `consequences` or `withdrawConsequences`. Source-labelled knowledge lives in optional `Person.prospection`, with exact action/target/place matching, completion windows, revisions, expiry, consumption and conservative restore. Self testimony and explicit other recipients are rejected; revision records serialize identically before and after restore. There is no inferred consent or automatic execution.
- `Goal.temporal.halfLifeMinutes` explicitly enables time **and action-success** valuation for direct actions as well as one described successor. Existing `deadline` remains urgency, not a cutoff. Without temporal opt-in, existing goal formulas and decisions remain unchanged.
- One coherent received route can contribute to active goals. Expected successor effort and material cost use the same readers as actual offers, remain undiscounted and are charged once without maturity scaling. Routes compete in the rounded units emitted in ordinary decisions. Own completed requests consume their opportunity without advancing terminal goals.
- State retains at most 16 opportunities and 64 source/id revision records. A batch that would exceed still-valid revision capacity is rejected atomically. Consumed entries leave before unused entries when entry capacity is exceeded. Deduplication is bounded to seven days; capacity is shared globally rather than allocated by source trust. The query is current retained evidence, not a durable audit.
- A frozen domain-neutral control covers useful, late, costly, uncertain, withheld, removed-knowledge, removed-goal, temporal-off and refused arms in two renamed domains. Legacy continuation digests compare full person state against npm 2.2.1 with only the engine stamp normalized.
- Scope excludes graph search, waiting opportunity cost, future body prediction, goal synthesis and guarantees of consent or outcome. Favorable control parameters are explicit engineering premises, not calibrated human estimates.

## [2.2.1] - 2026-10-14

Engine: 2.2.0. Corrects acquired method evidence. The person state shape is unchanged; engine 2.1.0 saves migrate by a version stamp that preserves optional method records.

- Modeling-assumption correction: independently successful actions do not prove exclusivity. Evidence grades each action independently, so another successful procedure no longer counts as its failure. Same-action failure, attention, source trust, decay and restore bounds remain unchanged.
- A domain-neutral control covers two independently successful procedures, withheld teaching, skill-only support, same-action failure, ordinary need-driven choice and snapshot restore. Existing game replay controls still pin behavior after normalizing only engine metadata.
- Missing or mismatching required cues do not match a method. An unobserved hidden exception can still match received cues; hidden exception detection remains unsupported.

## [2.2.0] - 2026-10-10

Engine: 2.1.0. Adds optional demonstrated conditional methods. Existing hosts without method state retain their previous decisions; engine 2.0.0 saves migrate by a version stamp.

- Acquired categorical cue conjunctions and attended success/failure examples live in `Person.methods`, independently of scalar skills. `receiveMethodCues`, `clearMethodContext`, `demonstrateMethod` and `methodEvidence` expose the bounded faculty. Ordinary cognition includes source-labelled method evidence for offers carrying a matching received context.
- Missing cues remain unknown; conflicting examples reduce support. Attention, source trust, disuse and failed practice grade evidence. Conditions/actions are canonicalized independently of arbitrary method labels. Restore validates bounds and safe ids, and retains a 256-example deduplication horizon across evidence/rule eviction.
- Existing Game 1/2 playtest packets retain their original full-state hashes. Their replay behavior is verified by normalizing only the person-engine stamp; runtime exports honestly retain the current stamp, so loading an older packet reports an engine-metadata hash difference.
- A domain-neutral headless control keeps two methods and one exception, with identical offers across trained, valid-alternative teaching, withheld, scalar-skill-only and acquired-state-ablation arms. The exception's ordinary safe fallback is not claimed as learned exception recognition. This is bounded explicit conditional acquisition, not a universal planner or calibrated human-learning model.

## [2.1.4] - 2026-10-07

Engine: 2.0.0. Unchanged. A packaging release: no API or simulation behaviour changes; replays, fixtures and state
hashes are byte-identical to 2.1.3.

- The first version published to npm by the release workflow (trusted publishing), with an npm provenance
  attestation linking the package to this repository and commit. 2.1.3 was published by hand and has none.

## [2.1.3] - 2026-10-07

Engine: 2.0.0. Unchanged. A packaging release: no API or simulation behaviour changes; replays, fixtures and state
hashes are byte-identical to 2.1.2.

- The package is published to npm as `@adam0white/human-framework` (`npm install @adam0white/human-framework`). This
  version is published by hand; from the next one, a release workflow publishes each version with trusted publishing
  (OIDC, no stored token) and an npm provenance attestation.

## [2.1.2] - 2026-10-06

Engine: 2.0.0. Unchanged. A security fix; replays, fixtures and state hashes are byte-identical to 2.1.1.

### Fixed

- A host id of `__proto__`, `constructor` or `prototype` (a person, action or skill) is refused with an error. Before, it could write through to `Object.prototype` when `stepCommunity`, the village scenario or `skillFamilies` filed per-id records (found by CodeQL once the repository went public). No other ids change behaviour; replays and hashes are unchanged.

## [2.1.1] - 2026-10-06

Engine: 2.0.0. Unchanged. A packaging release: no API or simulation behaviour changes; replays, fixtures and state hashes
are byte-identical to 2.1.0.

- The package is renamed from `@human/framework` to `@adam0white/human-framework` (the `@human` npm scope is not ours). Imports change; the API does not.
- The package is licensed under MIT (was `UNLICENSED`); the tarball includes `LICENSE`. The repository's `docs/` and `research/` are CC BY 4.0.

## [2.1.0] - 2026-10-05

Engine: 2.0.0. Unchanged from 2.0.0. A polish release: no simulation behaviour changes; playtest replays, engine fixtures and
state hashes are byte-identical to 2.0.0. Deprecated forms listed below are removed in 3.0.

### Added

- `PersonSpec.enable: { gists, yearbook, character, skillRetention }` turns those long-run faculties on at creation,
  the same as calling `enableGists`, `enableYearbook`, `enableCharacterChange` and `enableSkillRetention` after it.
- `emotionLevel(p, id, targetId?)`: the summed intensity of one emotion (optionally toward one target).
- `ageAt(p, at)`: age in years at a given minute (`ageYears(p)` is `ageAt(p, p.now)`).
- `TRAIT_KEYS`, `VALUE_KEYS` (the canonical key order) and `DAYS_PER_YEAR`.
- Positional forms for host events, which take `at` as the last required argument:
  `glimpse(observer, targetId, signs, at, clarity?)`, `glimpseOf(observer, target, at, clarity?)`,
  `hear(observer, targetId, key, value, at, weight?)`, `conceive(mother, father, seed, at)`,
  `retell(teller, listener, at, opts?)` with the new `RetellOptions` type. The rule is in
  [docs/framework.md](https://github.com/adam0white/human-framework/blob/main/docs/framework.md#argument-order).

### Changed

- `snapshot` and `restore` moved to their own module (`restore.ts`); each optional slice is now checked by its
  owning module. Same exports, same results.
- `restore` checks the entries of saved year records too: malformed actions, episodes and illness entries are
  dropped, each list is held to its live bound, and one record per year is kept, in year order. A save the engine
  wrote is unchanged.
- `MAX_MINUTE` is defined in `types.ts` (still exported from the package root).
- `sanitizeInjuries`, `sanitizeGroups` and `sanitizeImpressions` are marked `@internal` like the other restore
  sanitizers, so they leave docs/api.md; they are still exported at runtime.
- Doc comments, docs/framework.md and the package README match the code; game-specific wording is out of the
  framework source.

### Deprecated (removed in 3.0)

- The 2.0 options-object forms `glimpse(…, { at, clarity })`, `glimpseOf(…, { at, clarity })`,
  `hear(…, { at, weight })`, `conceive(…, { seed, at })` and `retell(…, { at, … })`: pass `at` positionally.
- `TRAIT_NAMES`: use `TRAIT_KEYS`.

## [2.0.0] - 2026-10-04

Engine: 2.0.0. HF 2.0 adds the faculties a life over decades needs: experience over years, upbringing and heredity,
courtship and marriage, surroundings, multi-year stepping and impressions of others, each opt-in or absent until
used. Engine 2.0.0 changes no behaviour for a valid save; the engine versions in between (1.8.0, 1.9.0) are listed
under Changed.

### Upgrading from 1.x

- **Saves.** `restore` upgrades every save from engine 1.4.0 onward: HF 1.0.0 (engine 1.6.0), 1.1.0 (1.6.0), 1.2.0
  (1.7.0) and pre-release 2.0 builds (1.8.0, 1.9.0). A 1.9.0 save continues exactly as 1.9.0 would; the only shape
  change is `ambient.now` → `ambient.percept`, which the migration renames. Saves from 1.4.0 to 1.8.0 restore and
  continue under the current rules (the 1.7.0 prayer rules, the 1.9.0 omission rule), so they do not replay what the
  old engine would have done next. Saves older than 1.4.0 are refused. `restore` is stricter about crafted saves: a
  non-finite `now`, or one beyond `MAX_MINUTE`, is refused, and every list and value is held to its live bound and
  range ([security review](https://github.com/adam0white/human-framework/blob/main/docs/reviews/2026-10-04-h2-summary.md#security)); a save the engine wrote is unchanged.
- **Renamed.** `consolidate` → `foldGists`; `enableSkillConsolidation` → `enableSkillRetention`; `underWay` →
  `isUnderWay`; `believed` → `believedValue`; the skills primitive `observe` → `learnByWatching` (the composite
  `observeSkill` is unchanged); `RoutineLifecourse` → `LifecourseOptions` (it was a copy); `AmbientState.now` →
  `AmbientState.percept`.
- **Removed.** `courtshipOf` (use `courtshipStage` or `p.bonds`), the town scenario (below), and exports that only
  their own module used: `injuryAffects`, `experiencePush`, `habitKey`, `dayFold`, `crowdingExcess`, `exposureRisk`,
  `qualityFactor`, `instructionFactor`, `cueKind`, `priorOf`, `hasImpression`, `isJointOffer`, `isConversation`,
  `awaitingJoint`, `warmthNow`, `fastingCtx`.
- **Behaviour.** Two fixes change runs only where they apply: `answerNow` no longer books (and tallies) a refusal for
  a voice it did not hear because `maxVoices` crowded it out, and an unknown `Affordance.skill.domain` learns on the
  general curve instead of resetting the skill to 0. Games 1 and 2 replay their recorded playtests unchanged.

### Added

- `retell(teller, listener, { at, trust?, limit?, placeIds? })` (memory, L2): a teller's strongest lasting gists
  become the listener's weaker told gists, scaled by trust, so a child fears a place their parents fear before ever
  standing there and their own visits later outweigh it. No randomness. With `RETELL_DEFAULTS`.
- `setRetention(p, { trace?, chronicleDays? })`, `PersonSpec.retention` and the optional `Person.retention`: per-person
  bounds for hosts that live people sparsely over decades. A shorter trace (0 keeps none) and day records bounded by
  age as well as count (dropped days fold into the yearbook at once). No decision changes. Game 3 uses it to halve
  its save pages ([performance review](https://github.com/adam0white/human-framework/blob/main/docs/reviews/2026-10-04-h2-summary.md#performance)).
- `MAX_MINUTE`, the largest minute `restore` accepts.

- Family (`family/`, HF 2.0 L2): `conceptionChance`, `conceive`, `pregnancyDue`, `deliver` (pregnancy and birth as
  host-driven events; gestation from research), `raise` (ongoing upbringing: warmth-weighted values, the lived
  example of norms, attachment security, trust in the household's voices), `aptitudeOf`, and inherited learning
  aptitudes through `createChild`'s opt-in `ChildSpec.aptitudes`. New optional `Person.family`, `PersonSpec.family`.
- Courtship and marriage (`partnering/`, L3): `attraction`, `compatibility`, `court`, `courtshipStage`, `betroth`,
  `kinship`, `canMarry`, `marry`, `widow`, `widowhoodMortality`; offers `courtingOffer`, `proposeOffer`,
  `proposalOffers` (accepting is an ordinary decision, so a person can refuse); `familyVoices` (relatives' approval
  as weighed voices); customs `GENERIC_CUSTOM` and `MUSLIM_CUSTOM`; a separate `MARRIAGE_NORMS` catalog. A spouse's
  perceived death ends the marriage and starts any waiting period. Divorce is not modelled yet. New optional
  `Person.bonds`. Sources: [research/marriage-sources.md](https://github.com/adam0white/human-framework/blob/main/research/marriage-sources.md), decisions in [research/decisions.md](https://github.com/adam0white/human-framework/blob/main/research/decisions.md).
- Surroundings (`environment/`, L4): `setAmbient`, `clearAmbient`, `ambientMood`. Cold, darkness, crowding, beauty
  or squalor, weather and day length shift mood (small, research-bounded offsets), body (cold metabolism, slower
  recovery and sleep) and needs. New optional `Person.ambient`. Sources: [research/family-environment-sources.md](https://github.com/adam0white/human-framework/blob/main/research/family-environment-sources.md).
- `understandNorm` (conscience) and `adoptVoiceTrust` (will); `advanceAffect` takes an optional mood offset.
- Multi-year stepping (L5): `routineDay` and `liveRoutine` live a person by a host `Routine` one coarse day at a time
  (decays, skill practice, companions, remembered events, one appraisal, opt-in chronic onsets and natural death on
  the person's RNG); `liveCommunity` steps a settlement day by day, tells deaths, raises minors with their parents
  (`LiveCommunityOptions.upbringingMinutes`) and leaves the bookkeeping `stepCommunity` needs to resume. 25 people for 50 years run in
  about 3.5 s (`npm run bench`). New `SimEvent` kinds `onset` and `stage`; `advanceAffect` takes an optional
  substep cap.
- Lasting memory (L5): `enableGists`, `foldGists`, `gistsFor`. Episodes that are forgotten or older than 180 days
  fold into bounded gists of what mattered, which still shape choices through a `memory` term (a fear learned at 20
  still counts at 40). Yearbook: `enableYearbook`, `foldDay`, `yearRecord`, one bounded summary per year.
- Experience over years (L1): `Affordance.skill.domain` picks a learning age curve; `finish` applies a host
  `SkillTransfer` (`FinishOptions.transfer`, `World.skillTransfer`); `Outcome.practice` sets practice quality and
  instruction (`instructionFrom`); `observeSkill` and `Percept.demonstrates` teach by watching;
  `enableSkillRetention` lengthens forgetting with practice hours; `enableCharacterChange` matures traits and
  values with age and moves traits slowly with sustained experience around a set point, within ±0.15 of the
  anchor. Sources and assumptions: [research/long-run-sources.md](https://github.com/adam0white/human-framework/blob/main/research/long-run-sources.md).
- Impressions (HF 2.0 L6, `social/impressions.ts` and the composite `impression.ts`): what one person believes about another's state (fatigue, pain, fear, mood), fear of places, traits, ties, trust in a voice and seen skill (`skill:<id>` keys, weight halving over a year), each with a confidence, learned only from observations the host reports (`glimpse`/`glimpseOf`, `observeAct`, `hear`, `acquaint`/`acquaintWith`). A person's reserve (`setReserve`, default from emotionality) hides pain and fear from faces and more from words (`selfReport`); a limp always shows. `predictAs` and `previewCommandAs` run `predict`/`previewCommand` on the person as the observer pictures them (`imagine`), so a player's read and a villager's judgement use one function. Cognition adds a `companion:<id>` term on risky offers shared with people one holds impressions of (`companionSteadiness`). New optional state `social.impressions` and `social.reserve`, absent until used; observing draws no randomness, so runs that do not use it replay byte for byte.
- `tellDeath(c, dead, at)`: a told `death` percept to everyone with a tie; a spouse is widowed.
- `answerNow(p, affordances, suggestion, opts)` (person.ts), with `answerSuggestion` (will) and `noteAnswer`
  (chronicle): answer a suggestion between decision points without touching the running activity. A refusal is booked
  as a decision books it (pressure, refused counter, `pushed`/`worn` trust costs, chronicle tally) and returned with
  `booked: true`; any other verdict writes nothing and equals `predict`. No RNG, no trace entry. Game 2 uses it so a
  refused word is answered at once and does not interrupt him.

### Changed

- Engine 2.0.0: `AmbientState.now` is renamed `percept` (migrated); `restore` validates impressions, character, bonds
  and gists by range and bound in their owning modules (`sanitizeCharacter` is new) and holds every list to its live
  cap; `tick` returns on a minute it cannot step instead of looping. No valid run changes.
- Engine 1.8.0 adds the optional long-run state above, each piece absent until used; runs that use none of it are
  unchanged apart from deaths being told (below).
- Engine 1.9.0, the omission rule (found by Game 2's faith-pushing simulated players, docs/findings.md). A duty stays
  protected past its window's end while an activity that keeps it, begun inside the window, is under way: a prayer
  begun in its time counts ([research/decisions.md](https://github.com/adam0white/human-framework/blob/main/research/decisions.md)), so an insisted option no longer abandons it. An
  activity that would cover a protected duty's whole closing stretch and run past the window's end is reviewed when
  the stretch begins, so a sleep begun just before Fajr's last minutes no longer runs through sunrise unweighed.
  Capacity and necessity still lift the rule. New exports `agenda.isUnderWay`, `will.dutyReviewAt`. The village
  continuation hashes are unchanged; the Game 1 playtest run shifts by minutes.
- `stepCommunity` tells each death to everyone alive with a tie (`StepOptions.tellDeaths`, default true): they
  grieve, keep the tie as a memory, and a spouse is widowed. Runs without deaths are unchanged; no playtest fixture
  changed.

### Removed

- **Breaking:** the town scenario (`createTown`, `townPeople`, `townSpecs`, `townCalendar`, `townDay`, `homeOf`,
  `selinEidCallMinute`, `TOWN_IDS`, `TOWN_DEFAULTS`, `TOWN_EID_DAY`, `TOWN_GAME_CREATE`, `TOWN_GAME_START` and the
  `Town`, `TownState`, `TownOptions`, `TownDay`, `TownPersonId` types). It was Game 2's world, not a reference
  host, so it moved to the game (`apps/site/src/voice/sim/town.ts`). `createVillage` stays as the framework's
  reference host. Hosts that used the town should copy that file; it only uses the public API. Town edits no
  longer change `ENGINE_VERSION`.

## [1.2.0] - 2026-10-04

Engine: 1.7.0. `restore` upgrades saves from engine 1.4.0, 1.5.0 and 1.6.0; they continue under 1.7.0 rules.

### Added

- Faith defaults from [research/decisions.md](https://github.com/adam0white/human-framework/blob/main/research/decisions.md) (most common position across schools): `PrayerTimes.sunrise` with Fajr ending at sunrise; `makruhWindows` / `inMakruhTime` for the three disliked times; `eidWindow` and a recommended `eid-prayer` norm linked by default.
- Make-up debt (qada): a missed obligatory prayer or broken obligatory fast adds an `OwedMakeUp`. Sleep through the whole window and being downed lift the blame but keep the debt; more than five windows lost in one downing drop that stretch's debt; a mental break stays accountable. `missedExcuse`, `owedMakeUps`, `scheduleMakeUp`.
- Platform-independent math: `dexp`, `dlog`, `dcos`, `dpow` (`core/libm.ts`). The engine uses them everywhere instead of `Math.exp`/`log`/`cos`/`**`, so a run gives the same bits on every OS, CPU and JavaScript engine; a test fails on any platform transcendental in engine code. Hosts with deterministic game code can use them too.

### Changed

- Behaviour wherever prayer windows are used (see the 1.7.0 entry in [docs/framework.md](https://github.com/adam0white/human-framework/blob/main/docs/framework.md)). The town reference scenario supplies sunrise, holds the Eid prayer and offers make-ups between Dhuhr and Asr.
- About 8% slower simulation from the portable math (village bench, median 1695 ms to 1823 ms).

### Fixed

- Replays were not bit-identical across platforms: native transcendental functions differ in the last bit between macOS arm64 and Linux x64 on the same Node version.

### Security

- `migrate` looks versions up as own properties only; `restore` drops unknown top-level keys and malformed new optional state.

## [1.1.0] - 2026-10-04

Engine: 1.6.0. `restore` upgrades person saves from engine 1.4.0 and 1.5.0; older saves are refused.

### Added

- Save migration: `migrate`, `migratableVersions`, `MIGRATIONS` and the `MigrationStep` type. `restore` passes a
  save from an earlier engine through a chain of steps keyed by the version each upgrades from. The steps only
  restamp the version: a migrated save continues under 1.6.0 rules and does not replay the old engine where rules
  changed. Tested against real 1.4.0 and 1.5.0 saves (`test/fixtures`), whose continuations stay byte-identical to
  the old engine's own. Community and world state are not migrated.
- Commanded control: `command`, `releaseCommand`, `previewCommand` and `StepOptions.controlled`. A command is a
  separate input to the will, not a stronger suggestion; it yields the verdict `commanded` and charges autonomy,
  voice pressure and trust per controlled hour by how much the person would rather have done something else. A
  pressing need suspends it for a decision; death, a mental break, being downed or an order to break a held norm
  ends it. Suggestion and `insist` semantics are unchanged.
- Mental breaks (crisis state in affect): `enableBreaks`, `inBreak`, `checkCrisis`, `breakHazard`,
  `breakBehaviour`, `breakAllows`, `easeBreak`, `skipCrisis`, `strain`, `CRISIS_DEFAULTS` and the `CrisisEvent`
  type. Opt-in per person; the host supplies the break behaviours. During a break only the behaviour's offers are
  open and no voice reaches the person. Off by default, with no state and no RNG draws.
- Injury depth: per-part capacities read from injuries (`DEFAULT_PARTS` or the injury's own `affects`), an opt-in
  `Affordance.requires` veto, host-set bleeding with clotting (`bleedRate`, `bleedStep`) and `tend`, and a downed
  state set by `knockDown` / `standUp` or derived for people with `enableDowned` (`isDowned`). Downed narrows
  offers to floor, rest and sleep.
- Insiders, outsiders and threats: `joinGroups`, `meet`, `careFor`; harm to insiders weighs in judgement and
  appraisal. `Percept.threat` becomes a fear prospect aimed at its source (`threatFrom`), stronger for a wary
  person facing an outsider, and the person avoids options at a feared place.
- Town scenario: once the doctor has spoken, Halil is offered a once-a-day 30-minute walk by the river (in Ramadan
  only after breaking the fast and not during the meal); finishing it right after eating withholds the
  after-meal smoking habit through habit extinction. New optional state `lastWalk`, `lastAte`.

### Changed

- Engine 1.5.0: standing advice counts the running activity as on offer, so advice that started an activity is
  still heard at its reviews after the offer's start window has closed.
- Engine 1.5.0: Halil's cigarette in the town scenario has no place. It had been keyed to the tea house, so the
  seeded after-meal habit was never reinforced and nothing at home could withhold it.
- `npm run check` (and `npm test`) no longer asserts wall-clock budgets; they moved to `npm run bench`, which runs
  the framework with Vite's module runner off.

### Known issues

Recorded in [docs/findings.md](https://github.com/adam0white/human-framework/blob/main/docs/findings.md) (2026-10-04): duties missed during a mental break are booked as
missed like any other; a downed villager still "rests at home" because the village has no places; threat fear
fades in hours unless the host keeps sending the threat.

## [1.0.0] - 2026-10-03

Engine: 1.4.0. First release of Human Framework v1: one `Person` actor with body, needs, affect, memory, beliefs,
skills, habits, relationships, values, an understanding of moral norms and a will that can refuse a suggestion;
the community driver (`stepCommunity`), `predict`, snapshots and input-log replay; the village and town
scenarios. Shown live by Games 1 and 2 at https://human.adamwhite.work.

[Unreleased]: https://github.com/adam0white/human-framework/compare/v5.0.0...HEAD
[5.0.0]: https://github.com/adam0white/human-framework/compare/v4.19.0...v5.0.0
[2.1.2]: https://github.com/adam0white/human-framework/compare/v2.1.1...v2.1.2
[2.1.1]: https://github.com/adam0white/human-framework/compare/v2.1.0...v2.1.1
[1.1.0]: https://github.com/adam0white/human-framework/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/adam0white/human-framework/releases/tag/v1.0.0
