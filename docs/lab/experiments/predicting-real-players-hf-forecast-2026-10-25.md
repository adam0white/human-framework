# Frozen HF forecast for Good Hands — 2026-10-25

## Prospective registration

Frozen at **2026-10-25T17:19:27.729743+00:00**, before any qualifying future run. This is a separate forecast from the analyst priors in [the first registration](predicting-real-players-2026-10-25.md). It addresses that registration's missing HF provenance without changing its rules or scoring historical people. No new simulated or human playtest round runs.

The existing Good Hands HF cohort supplies the forecast: nine deterministic sessions, completionist/mischief/rulesLawyer on seeds1–3, HF2.9.0, playtester source b715021, game27d8d90,60 modeled minutes. Source: Good Hands `docs/playtests/2026-10-20-hf-r5.json.gz`, SHA256 `4583333d94838cf7763c403327390bfb657c89cd14bb6bc1ccd73931953ff820`; its public report is [Good Hands round5 (archived private source)](https://github.com/adam0white/goodhands/blob/main/docs/playtests/2026-10-20-hf-r5.md). We read only this simulated cohort, no private human runs or notes, to derive forecasts. Archive lookup and arithmetic are the first cheap instrument probe; future predictive accuracy remains untested.

- HF voluntary quit forecast: **1/9**, from the one actual `quit` ending among nine HF sessions. Five `agenda` endings and three `time-limit` endings stay separate. The predicted quit point is **week1 Saturday**, at1260 modeled seconds (21minutes).
- Confusion proxy forecast: **9/9**, at the **opening interview choice**, from nine deterministic `near-equal-promises` rubric warnings. This is the playtest rubric's output, not an HF person's expressed confusion or a validated human measure. The explicit hypothesis is that this screen warning predicts a human reporting confusion.
- Baseline: fixed0.5 for each binary outcome. No calibration or post-observation fitting. The old build, small selected persona mix, and changed live copy make generalization uncertain; record those conditions when scoring.

Cohort: the next20 distinct real human Good Hands fresh runs started strictly after this freeze, ordered by server receipt time, whose participants explicitly enabled recording or sent the run and whose complete data and outcome labels are available. Default-on capture alone does not establish explicit opt-in. Exclude bots, simulated panels, developer smoke tests, imports/replays, duplicates and incomplete receipt/start/opt-in metadata. This adds no consent UI or recruitment. Score only a single recorded destination build; the first eligible run pins it, and other builds are excluded with counts. Different build from27d8d90 is an explicit transfer test, never same-build validation. Freeze the first20 before examining outcomes.

Quit label: participant explicitly says they voluntarily stopped within the first60 minutes without completing the game; an explicit complete observation through60 minutes without quitting is false. Technical failure, missing end events, elapsed silence or absent declaration is unknown, never an inferred quit. Confusion label: participant explicitly reports confusion about choosing an opening interview; an explicit report of no such confusion is false. No new questions are sent by this work. Absent labels remain unknown. Compare exact chapter/screen points only where recorded, with no inferred traits or individualized player models.

GO for further predictive validation requires20 eligible runs, at least16 known labels per outcome, mean binary Brier improvement at least0.02 over0.5 baseline, both absolute rate errors at most0.15, and both predicted points modal among labelled positive outcomes. No positive labelled outcomes means a point prediction misses; missing point labels mean PENDING. Otherwise NO-GO once sufficient evidence exists. Compute scores over the same labelled subset for forecast and baseline; report denominators, misses, unknowns and exclusions. No replacing missing labels after cohort freeze. A GO validates only this narrow out-of-sample forecast; it does not make HF playtesters judges of enjoyment.

## Instrument result and next step

**PENDING EVIDENCE.** Historical HF archive parsed; derived quit count1/9, opening ambiguity warnings9/9 and exact point provenance. No prospective human score exists. No HF faculty or telemetry model was added. The analyst registration's earlier historical availability check cannot supply this future cohort. Next check **2026-11-03**: use the owner's private inbox to count qualifying post-freeze receipts and known labels, then score under the frozen criteria or apply the Nov3 stopping rule below. Do not start new rounds before owner readiness acceptance. Frozen machine-readable forecast and registration hash remain in `~/code/.lab-scratch/h3/prediction-hf-forecast/`.

## Review clarification

The1/9 forecast uses all nine historical sessions as the denominator under a declared extrapolation convention. Five agenda stops censor observation before60 minutes; they are not observed60-minute non-quits. Thus1/9 is a frozen forecast derived from the HF cohort's mixed stopping rules, not a measured60-minute quit probability. This weak premise stays visible when scoring the unchanged prediction. Confusion remains a menu-rubric proxy, not an HF person's reported mental state.

## V3 dated stopping rule — 2026-10-25

**Decision deadline2026-11-03: NO-GO if fewer than20 eligible labelled runs exist.** This deadline overrides any earlier instruction to retain PENDING indefinitely. Until then the forecast is frozen and evidence is PENDING. No prospective cohort or accuracy score is claimed here.

Use only existing, explicitly authorized voluntary participant declarations already supplied through the private inbox as the candidate label source. No inferred quit from silence, no rubric-generated human confusion label, no recruitment, new questions, new consent UI or player/playtester rounds. The release owner checks eligibility/build/receipt/consent metadata and labels at Nov3 review, with counts and exclusions. Twenty runs without adequate known labels do not pass: retain the frozen >=16-known-per-outcome and other score/point gates; at the deadline insufficient labels or missing required point evidence is also NO-GO for validation. Owner may explicitly override the stopping decision. A NO-GO for missing evidence is not a measured forecasting failure or permission to train a player model.

## Owner override — 2026-12-03

**Owner override 2026-12-03: decision deferred; no outside players yet to score against; revisit when the first outside cohort has played, or by 2027-03-01.** This is the explicit owner override the V3 stopping rule allows; it replaces the 2026-11-03 NO-GO decision with a deferral. The scorer, the frozen forecast and the frozen study copy in `fixtures/hf-forecast/` are unchanged: a scorer run with a review date after 2026-11-03 still reports NO_GO_MISSING_EVIDENCE for insufficient evidence, and the scorer itself says that owner override sits outside the instrument.
