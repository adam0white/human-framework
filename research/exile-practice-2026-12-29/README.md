# How much did the baker learn?

Five batches of flatbread yielded two stretches of Craft practice. An idle friend
earned none. One player went offline for 44 ticks. Their personal clock fell behind
by exactly 44 ticks. We ran the same sequence solo and with six seats.

Read [the findings](FINDINGS.md), [the measured rows](check01/evidence.json) and
[the archive comparisons](check01/archive-comparison.json). All commands came
from a script. The host ran locally with synthetic players.

[One tick before the last stroke](INTERRUPTED.md) starts two runs from a
save with a bake waiting and a fence almost finished. Cancelling the fence
changes which skill receives the first practice time. Both runs use the
same first work ID. Compare receipts within a single run and accepted step.

## Reproduce

Use Node 26.12.0. Point `GAMES` at the [Exile 2.2.0 checkout](https://github.com/adam0white/games/blob/1b46e130e59033736754845731ef50350af5b3b1/experiments/exile/README.md), including its
vendored HF 5.1.3. Point `HF` at this HF 5.2.0 checkout. Install with
`pnpm install --frozen-lockfile` in the HF root. From this directory run
the following with a fresh output name.

```sh
pnpm -C "$HF/packages/human" run build
node study.mjs "$GAMES" "$HF/packages/human/dist" repeat01
node check-archives.mjs repeat01 > repeat01/archive-comparison.json
cmp check01/evidence.json repeat01/evidence.json
cmp check01/archive-comparison.json repeat01/archive-comparison.json
```

The driver starts a new process per engine. Node module hooks route all HF imports to that process’s engine. A read-only observer at the traveller clock copies successful outcomes and private learning receipts. The main host still runs resident, household and traveller clocks. The observer leaves source files, accepted results and skill state untouched.

The driver rejects changed module hashes. The file manifests below identify the measured inputs. [Games and baseline hashes](check01/5.1.3/sources.json) and [games and candidate hashes](check01/5.2.0/sources.json) cover every imported game and HF module. Each tree digest hashes the sorted UTF-8 lines `relativePath space fileSHA256 LF`. Runtime engine stamps and tree digests are in [evidence.json](check01/evidence.json).

| Input | SHA-256 or HF build ID |
| --- | --- |
| Exile host, 117 imported files | `387e4c8559c636691d25d5fef081851362b3fb9e3f8cd84af013c621535e987f` |
| HF 5.1.3 build | `bad8c4a2d849898de111f2649608a6816b1cbc5e86bc34eca321b41a178ddcb5` |
| HF 5.2.0 build | `de01e48707afd9f350d12e2bd3e599bdc479a7b272c5d74a24bd55fce629833b` |

## Acceptance

Seed 1, Hearth, full resident and traveller simulation. Each tick advances the world clock by 14,400 ms. Each run steps 375 ticks and repeats the final 206 from a same-engine save. The four combinations execute 2,324 ticks. The original check completed in 3.06 seconds on one development machine including module loading, inspection and archive I/O. This duration says little about production frame budgets.

| Tick | Input or checkpoint | Required observation |
| ---: | --- | --- |
| 0 | Accept Mara’s grain option, buy three units separately and bake four batches. In the six-seat case feed a horse. | Practice queued, zero earned |
| 1–45 | Third seat walks in the six-seat case | Walking can accrue only to this traveller |
| 125 | Read skills and owner views. Disconnect seat two. | Craft, Trade, Care and Walking settle where applicable |
| 169 | Save mid-batch. Continue and independently reopen. Reconnect seat two. Bake again on both branches. | 44 Craft ticks assigned and 11 queued before the new batch. Disconnected clock unchanged |
| 250 | Read skills again | One further Craft receipt. Artisan practice requirement met |
| 375 | Read skills and compare copies | No duplicate credit, equal final archives on both branches |

Each successful work span must match its own private receipt under HF 5.2.0. HF 5.1.3 must omit learning. Both must agree on exact per-seat practice totals, rounded owner displays, settled clocks and pending ticks. The fixture rejects seven altered observation logs in each scenario. They omit a receipt, duplicate a settlement, change a seat, add 1 ms, change evidence, omit an entire step or substitute cumulative time for new practice. The controls alter only detached logs.

`check-archives.mjs` reads the generated snapshots without loading an engine. It verifies world and personal time, engine stamps and receipt omission. Within a run, the compressed files must match their recorded lengths and hashes. The final compressed files must match after reload.

The [comparison across machines](check01/archive-comparison.json) hashes the exact bytes after decompression. Two distributions of Node 26.12.0 shipped different versions of zlib. They produced four different final gzip hashes, yet all 16 saved snapshots matched byte for byte after decompression. Generated save files and raw work IDs stay outside the report.

## Source references

Paths below are relative to the respective project root.

| Source | Relevant code |
| --- | --- |
| `experiments/exile/hf/travellers.js` | `summary`, `finish`, `done`, `advance` and the staggered first window |
| `experiments/exile/hf/traveller-clock.js` | `reflect` resolves actual start and end times with the host |
| `experiments/exile/hf/host.js` | `forSeat`, `snapshot`, `reopen` |
| `experiments/exile/frontier/training.js` | Craft and Walking labels, Artisan threshold |
| `scripts/exile-practice-batches.test.mjs` | Accepted purchase and bake fixture |
| `packages/human/src/run-schema.ts` | `LearningReceipt`, `StepResult` |
| `packages/human/src/run-dispatch.ts` | Direct practice and transfer rows |
| `packages/human/src/skills/skills.ts` | `retainedAt`, elapsed time, practice change |
