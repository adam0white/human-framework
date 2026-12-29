# A host loop for HF 5

## Contract registered 2026-12-27

The [October starter](https://github.com/adam0white/games/blob/main/lab/docs/lab/experiments/standalone-game-engine-2026-10-25.md) was a copied HF 2 template. Its public delivery target of November 3 was missed. This is the supported contract for a compact turn-based scenario. The optional entry point is `@adam0white/human-framework/host`. Existing hosts can keep calling `step` directly.

| Public call                           | Meaning                                                                                                                                   |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `openHost(rules, seed)`               | Create an ordinary HF run from a deterministic opening.                                                                                   |
| `host.play(until, command)`           | Apply one checked host command to a private branch. Fulfil each reached request in engine order. Return the complete events of this turn. |
| `host.at`, `host.world`, `host.turns` | Read the last committed clock, immutable world and number of accepted turns.                                                              |
| `host.lastLearning()`                 | Read private skill changes across all steps in the last committed turn. A turn with no learning returns an empty array.                   |
| `host.snapshot()`                     | Get a detached live Run fork and a mutable copy of the committed world. Either can continue without this driver.                          |
| `host.save()`                         | Write a canonical JSON string with format, version, engine, host edition, seed, time-stamped commands, final world and complete run hash. |
| `restoreHost(rules, text)`            | Validate the envelope, reconstruct from the seed and commands with the same edition and require byte-equivalent canonical state.          |

Read [learning receipts](../packages/human/README.md#what-changed-in-this-lesson) only after a successful play. A failed play leaves them unchanged. Restore reconstructs the last turn. Use the turn number to avoid showing the same lesson twice.

One recipe action can contribute to a longer stretch of practice. In the
[Exile comparison](../research/exile-practice-2026-12-29/FINDINGS.md), five batches of
flatbread produced two receipts. Use the accepted durations to explain how the
player spent the morning. Read the current skill separately because it can
change between practice sessions.

The host supplies `HostRules<World, Command>`. `open(seed)` returns the run specification, authored people and world. `accepts(value)` checks one JSON command. `begin(world, command, turn)` returns fresh inputs. `settle(world, requests, turn)` returns the receipts for the exact requests it is given. The turn has an ordinal starting at one, a starting clock `from` and an inclusive `until`. Callbacks can change only the world argument, which is a private copy. They cannot send messages, charge external accounts, use an ambient clock, or draw unsaved random numbers. The host owns the fiction, physical outcomes and all transfers. Save its random stream in the world.

A failed turn throws. Its trial state is discarded. Only after success may the caller persist or publish the result. The library runs no I/O. An imported command log is a replayable scenario, never authority over a server, room, account, rating or leaderboard. Save files include private material. Store them separately from public views. Reject an old edition and give the player an explicit start-fresh choice.

Use this bounded helper for short sessions. A command covers up to one simulated day. A session holds at most 4,096 turns, 16,384 calls to step, 256 calls per turn and 8 MiB of UTF-8 JSON. One command is at most 16 KiB. Every step retains the ordinary engine limits. Bound the content and work of host callbacks separately. Enforce tighter budgets or run a local worker for imported files. For a long-running world use the journal API and a separate host ledger.

Acceptance requires two competing actions, an interruption with an actual receipt, continuity while active, refusal without state change, an identical resumed branch, a detached continuation with the driver removed and the same checks in a clean installed consumer. There is no networking, persistence service, automatic submission of play data or interface in this package.
