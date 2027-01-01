# HF 5 examples

These programs use the public package API and fictional people. Build the package first.
From the repository root you can then run the Node examples with Node 26. For example,
`node packages/human/examples/verify-copy-worker.ts` starts a real worker thread.

- `minimal.ts` authors one person, offers actions, settles each host request and checks that restore and replay give the same archive hash. It has no local imports, because the packed-package smoke test copies the example sources to a separate consumer.
- `suggestions.ts` previews a player suggestion without changing the run, then records the person's actual response.
- `community.ts` runs two people, settles two requests issued against the same world revision, and checks a saved and restored run against an uninterrupted one.
- `host-gifts-and-work-control.ts` prepares gift receipts from current host stock. Low stock gives a partial gift; empty stock or an interruption gives nothing.
- `word-and-witness-control.ts` checks a broken promise, a known witness against an unreported one, source trust held by the recipient and exact replay.
- `plain-world-control.ts` checks that host-written prose is kept and that repeated person-perspective reads change neither the archive hash nor the random state.
- `host-projections.ts` checks a community reading, a portable person, an authored calendar window and a repair plan informed by a trade credential.
- `host-loop.ts` runs two workshop shifts with the short-session host, interrupts both, restores play and continues a detached branch through bare `step`.
- [joinery.ts](joinery.ts) compares watching, working alone and getting help during the same fifteen minutes. It checks the learner’s skill against the host’s receipt and reads it again at noon.
- [watching.ts](watching.ts) asks whether Rowan saw the hinge cut while passengers stepped off the ferry.
- [exchange.ts](exchange.ts) asks whether a tired worker cares more about a price cut. The same three stalls offer the same prices in both runs.
- `traditions.ts` follows an adult through paid observation, a demonstration and the next boat repair. The shipwright and the observer each have competing work.
- `verify-copy-worker.ts` resumes a trusted whole copy, checks the original checkpoint on a Node worker thread, refuses a damaged copy and cancels another check.
- `verify-copy-browser.ts` sends a copy to a dedicated module worker. A browser host supplies a factory for its own bundler.

The 3.x examples were removed in 4.0. The 4.0 entry in [the changelog](../../../CHANGELOG.md) lists them.

## Fifteen minutes at the ferry

Rowan and Senna have walked to the mill. While they wait for the ferry, Senna cuts
a wooden hinge. Rowan can watch, try it alone, or ask Senna to guide the cut.

In your own ESM project with `@adam0white/human-framework` 5.3.1 installed, copy
[joinery.ts](joinery.ts) and [minimal.ts](minimal.ts) into the same directory.
Run `node joinery.ts` there with Node 24 or later. For a separate type check,
install TypeScript 7 and `@types/node`, then run
`tsc --ignoreConfig --noEmit --allowImportingTsExtensions --module NodeNext --types node joinery.ts`.

From this repository’s root, run

```sh
node packages/human/examples/joinery.ts
```

| Rowan’s choice            | Minutes spent cutting | Competence at 07:15 | Competence at noon |
| ------------------------- | --------------------: | ------------------: | -----------------: |
| Watch Senna               |                     0 |            0.180492 |           0.180453 |
| Cut alone                 |                    15 |            0.184145 |           0.184104 |
| Cut with Senna’s guidance |                    15 |            0.188271 |           0.188229 |

These are three runs from one fictional morning. Rowan starts at 0.18.
Watching can teach a skill without adding any practice time. In the two
hands-on runs only the instruction on Rowan’s completed action changes.
The difference at 07:15 measures the effect of guidance in this case.
By noon each skill reading has fallen a little. The time spent cutting stays
on the record.

The host checks both adults’ actual work before reporting the lesson.
Use `step`’s `learning` field to read each change as it happens. A single
step can include two people practising the same skill. Read the player’s own
skill later with `inspect` from that person’s perspective. Keep the host’s
receipts private.

## Did Rowan see the cut?

With Senna in sight, Rowan can learn from watching her cut a hinge. Six passengers
step ashore. Their arrivals take priority and Rowan misses the cut. Neither scene gives Rowan
hands-on practice.

Run `node packages/human/examples/watching.ts` after building the package.
For an installed package, copy [watching.ts](watching.ts) and [minimal.ts](minimal.ts)
into the same folder. Run `node watching.ts` there.

Use one input per demonstration. A host that knows Rowan watched reports
`skill.witnessed`. If the host knows only that the work was visible, send
`observation.received` with the demonstration and the arrivals together.
HF checks sight and attention. A sleeping learner misses the cut. A learner
who has fallen but remains awake can still see it.

## Checking a save while play continues

Save the host world alongside `exportRunCopy(run)`. Keep that pair separate from live mutable state.
Use `restoreRunCopy` only with a checkpoint this host wrote and controlled. If it succeeds, play can
continue while a worker checks that same **whole** copy. A recent copy lacks the history for this check.
Pin the same HF build in the worker and in the host.

For Node, copy [verify-copy-worker.ts](verify-copy-worker.ts) and [minimal.ts](minimal.ts)
into an ES module project with the package installed. Call `verifyInBackground(copy, signal)`.
Both files are examples in this repository. They use public imports.

For a browser bundler with module worker support, copy
[verify-copy-browser.ts](verify-copy-browser.ts) into your project. Add this worker entry beside it
as `verify.worker.ts`.

```ts
import { verifyRunCopy } from '@adam0white/human-framework';

self.onmessage = ({ data }) => self.postMessage(verifyRunCopy(data));
```

The host assigns a new session to each audit. Call `leaveSave()` when the player closes or
switches saves. A synchronous replay cannot process a cancellation message while busy.
The helper terminates its dedicated worker on abort, refusal, success or failure.

```ts
import type { RunCopy } from '@adam0white/human-framework';
import { verifyInBrowser } from './verify-copy-browser.ts';

let active: AbortController | undefined;
export function leaveSave() {
  active?.abort();
  active = undefined;
}

export async function audit<T extends { copy: RunCopy; world: unknown }>(
  checkpoint: T,
  retain: (verified: T) => void,
  failed: (reason: unknown) => void,
) {
  leaveSave();
  const session = new AbortController();
  active = session;
  try {
    const saved = structuredClone(checkpoint);
    const report = await verifyInBrowser(
      saved.copy,
      () => new Worker(new URL('./verify.worker.ts', import.meta.url), { type: 'module' }),
      session.signal,
    );
    if (active !== session) return;
    if (!report.ok) return failed(report.error);
    if (report.value.copyDigest !== saved.copy.digest) return failed('Different checkpoint');
    retain(saved);
  } catch (error) {
    if (active === session) failed(error);
  } finally {
    if (active === session) active = undefined;
  }
}
```

Use a synchronous `retain` to mark the verified pair. If storage is asynchronous, include a
session or revision check in its commit as well. Preserve the previous verified pair on any
failure. HF checks its own copy. The host must validate its world separately.
