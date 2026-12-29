# Verifying the Watch case

The [case report](watch-samira.md) and [historical decision](historical.md)
answer separate questions. These commands use Node and local files. They
never start a game, run the engine or fetch dependencies. Run them from
this directory. The saved records used Node 26.12.0.

## Recalculate the continuation from its records

```sh
node read.mjs | cmp - results.json
```

[read.mjs](read.mjs) uses [samira.json](samira.json) alone. Each arm
contains one row per Watch day, ordered from 90 through 364. For day
`d` use `rows[d - 90]`. Column names are in `info.columns`. The
clock starts on year day 60. Daytime offers run for 15 hours. A declaration
credits practice at its 24-hour boundary. The first 90 hours of sling and
90 hours of craft predate thaw. The reader subtracts them. It checks each
day's totals, last practice time and winning scores for the early choices.
It calculates the signed difference from the retained readings at dusk.

The [question and endpoints](protocol.md) were fixed after the first
11 days. The first action change after day 95 is day 100. The full list
of changes and the timing of the sign reversal are descriptive follow-up.
No identity between the selection case and the historical records is assumed.

## Recalculate the original decision

Use the two checked-in Markdown files in your HF and Games checkouts.

```sh
node historical.mjs "$HF/docs/time-passage.md" \
  "$GAMES/games/watch/docs/time-passage-2026-12-27.md" | cmp - historical.json
```

The exact source SHA-256 values at review were

| File | SHA-256 |
| --- | --- |
| HF | `9a35c3419eb750dcd3491051ba7f35e60faa6663b9fccae73d35ddb24bf37876` |
| Games | `622287471c94758b3fa8f6f0db878cfc63671e3bab7e82a0fe0e5c0f6e07e820` |

## Verify the projection against original December 29 exports

This optional check requires the original research folder. `TRACE` is
the folder containing the thaw checkpoint and the six prefix and dusk
traces. `STUDY` contains the recorded plan, manifest and result summaries.

```sh
node extract.mjs "$TRACE" "$STUDY" | cmp - samira.json
cmp "$STUDY/continuation-plan.md" protocol.md
```

[extract.mjs](extract.mjs) checks the seven pinned digests, scenario,
engine identity, opening rows, continuity, accepted scores, daily accounting,
the single changed confidence read, declaration records and both original
summaries. `info.digest` identifies the files it read. `info.revisions`
records Watch, consent amendment, cast and HF commits. The study used a
private hook over that base engine. Watch exposed retained competence via
`actor.ts` line 215. The producer matched offer, decision, acceptance and
completion before export. The reader can check the recorded summaries and
digests. It cannot recreate raw receipts or verify unobserved people.
