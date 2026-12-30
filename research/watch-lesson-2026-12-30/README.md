# Who taught Meryem?

The Night Watch, scenario 32. The card offers to let Tamar teach Meryem for
an hour at the expense of their work in the fields. Answering two days
later changed Meryem’s whole shift and left Tamar’s unchanged.

| Day 198 | Meryem | Tamar | Practice credited to Meryem | Instruction reported |
| --- | --- | --- | --- | --- |
| Decline | Fields | Fields with Kian | None | None |
| Approve | A sling lesson | Fields with Kian | 900 minutes | None |

Tamar’s action, duration, company, end time and skill state matched exactly.
The game named Tamar as Meryem’s partner. The proposed routine included
60 minutes with instruction at quality 0.9. The settled action recorded
900 minutes at 0.7, the same quality and duration as ordinary practice.
The host used the proposed minutes for effort and the whole shift for practice.

**What to change in a future scenario.** Keep permission separate from attendance.
Count a lesson only for time when both people took part. Charge field time to
whoever actually left the fields. Keep ordinary practice available separately.
Preserve scenario 32 for its existing saves and replays.

## Repeat the comparison

Use the Games checkout at `e96ff9a4fde241908c39cf829c094fcc0d710c69` with
its frozen dependencies, HF 4.17.0 and Node 26.12.0. From this directory
run `node lessons.mjs "$GAMES/games/watch"`. Set `GAMES` to the Games root.
Append `--require-instruction` to see the missing receipt fail.

The [control](lessons.mjs) starts from the public summer fixture on day 195.
It checks the projected card, the answers the game accepts, immediate and
delayed answers, a duplicate answer, and continuation after an approved
snapshot. The day 198 rule hashes were `24f82e46` and `e18df5aa`, respectively.
Two extra cases stage departure and death. Neither is needed for the conflict.
This fixture does not measure how often the card arises after a full winter.

The relevant files are in `games/watch/src/watch/sim/`. Compare the routine in
`life.ts`, offer settlement in `season.ts` and physical time in `actor-world.ts`.
See also the [ordinary and batched winter comparison](../watch-2026-12-29/).
