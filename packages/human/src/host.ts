/** Optional short-session host driver. The host owns outcomes and its separate
 * world. A turn commits an ordinary Run fork and its world together. A save is
 * a bounded deterministic replay log, never evidence of permission or identity.
 * Rules must be pure except for mutation of the supplied private world copy.
 */
import { createPerson, createRun, exportRun, forkRun, step } from './run.ts';
import { canonicalCopy, canonicalJson, compareCodePoints, hashCanonical, utf8 } from './run-canonical.ts';
import { RUN_ENGINE } from './run-engine.ts';
import type {
  DeepReadonly,
  HostRequest,
  Input,
  LearningReceipt,
  PersonAuthoring,
  Result,
  Run,
  RunEvent,
  RunSpec,
  Time,
} from './run-schema.ts';
import { hasDuplicateKeys } from './run-wire.ts';

export interface HostTurn {
  readonly ordinal: number;
  readonly from: Time;
  readonly until: Time;
}
export type HostRules<World, Command> = {
  open: (seed: number) => { spec: RunSpec; people: readonly PersonAuthoring[]; world: World };
  /** Include shape, range and identifier checks in this guard. */
  accepts: (value: unknown) => value is Command;
  begin: (world: World, command: DeepReadonly<Command>, turn: HostTurn) => readonly Input[];
  /** Requests are sorted by ID. Return receipts in the same order. */
  settle: (world: World, requests: DeepReadonly<readonly HostRequest[]>, turn: HostTurn) => readonly Input[];
};
export interface HostSession<World, Command> {
  readonly at: Time;
  readonly edition: string;
  readonly turns: number;
  readonly world: DeepReadonly<World>;
  play(until: Time, command: Command): DeepReadonly<readonly RunEvent[]>;
  /** Private learning from the last committed turn, in step order. Empty at
   * opening. Restore reconstructs it. A rejected play leaves it unchanged. */
  lastLearning(): DeepReadonly<readonly LearningReceipt[]>;
  snapshot(): { run: Run; world: World };
  save(): string;
}
const byteLimit = 8 * 1024 * 1024;
const maxTurns = 4096;
const bytes = (value: unknown) => utf8(canonicalJson(value)).byteLength;
function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new RangeError(message);
}
function need<T>(result: Result<T>): T {
  if (!result.ok)
    throw new RangeError(`${result.error.code} at ${result.error.path}: ${result.error.message}`);
  return result.value;
}
function worldCopy<W>(data: DeepReadonly<W>): W {
  return JSON.parse(canonicalJson(data)) as W;
}
type LoggedCommand<C> = { until: Time; command: DeepReadonly<C> };
type Body<C> = {
  format: 'hf-host';
  version: 1;
  seed: number;
  engine: typeof RUN_ENGINE;
  edition: string;
  commands: readonly LoggedCommand<C>[];
  world: unknown;
  runHash: string;
};
function envelope<C>(body: Body<C>) {
  return { body, checksum: hashCanonical('hf-host/v1', body) };
}
export function openHost<W, C>(rules: HostRules<W, C>, seed: number): HostSession<W, C> {
  check(
    Number.isSafeInteger(seed) && seed >= 0 && seed <= 0xffffffff && !Object.is(seed, -0),
    'Invalid scenario seed',
  );
  const { spec, people, world: initial } = rules.open(seed);
  check(spec.seed === seed, 'Opening seed mismatch');
  const edition = spec.host.edition;
  let run = need(createRun(spec));
  for (const p of people) need(createPerson(run, p));
  let world = canonicalCopy(initial) as DeepReadonly<W>;
  let at = spec.start,
    steps = 0,
    entries = 0,
    busy = false;
  const empty: readonly DeepReadonly<LearningReceipt>[] = Object.freeze([]);
  let last = empty;
  const log: LoggedCommand<C>[] = [];
  const body = (value: unknown, commands: readonly LoggedCommand<C>[], runHash: string): Body<C> => ({
    format: 'hf-host',
    version: 1,
    engine: RUN_ENGINE,
    seed,
    edition,
    commands,
    world: value,
    runHash,
  });
  // Both hashes have fixed width. Measure only the new world and log element,
  // so an ordinary turn never rescans the command history or hashes a Run.
  const size = (value: unknown, logBytes: number) => {
    const hash = '0'.repeat(64);
    check(
      bytes({ body: body(value, [], hash), checksum: hash }) + logBytes <= byteLimit,
      'Session save limit exceeded',
    );
  };
  size(world, 0);
  const session: HostSession<W, C> = {
    get at() {
      return at;
    },
    edition,
    get turns() {
      return log.length;
    },
    get world() {
      return world;
    },
    lastLearning() {
      return last;
    },
    snapshot() {
      return { run: forkRun(run), world: worldCopy<W>(world) };
    },
    save() {
      return canonicalJson(envelope(body(world, log, exportRun(run).hashes.full)));
    },
    play(until, command) {
      check(!busy, 'Reentrant turn');
      check(log.length < maxTurns, 'Session turn limit reached');
      check(
        Number.isSafeInteger(until) && !Object.is(until, -0) && until >= at && until - at <= 86400000,
        'Invalid turn horizon',
      );
      busy = true;
      try {
        const input = canonicalCopy(command);
        check(bytes(input) <= 16384 && rules.accepts(input), 'Invalid host command');
        const entry = { until, command: input as DeepReadonly<C> };
        const entrySize = bytes(entry) + Number(log.length > 0);
        const turn = Object.freeze({ ordinal: log.length + 1, from: at, until });
        const draft = worldCopy<W>(world),
          fork = forkRun(run);
        const events: DeepReadonly<RunEvent>[] = [];
        let learning: DeepReadonly<LearningReceipt>[] | undefined;
        let inputs = rules.begin(draft, entry.command, turn);
        for (let count = 1; count <= 256 && steps + count <= 16384; count++) {
          const reached = need(step(fork, { until, inputs }));
          for (const event of reached.events) events.push(event);
          if (reached.learning) {
            learning ??= [];
            for (const item of reached.learning) learning.push(item);
          }
          if (reached.boundary.type === 'until') {
            check(reached.reachedUntil && reached.at === until, 'Unfinished turn');
            const next = canonicalCopy(draft) as DeepReadonly<W>;
            size(next, entries + entrySize);
            log.push(entry);
            entries += entrySize;
            steps += count;
            world = next;
            run = fork;
            at = until;
            last = learning ? Object.freeze(learning) : empty;
            return Object.freeze(events);
          }
          const requests = Object.freeze(
            [...reached.boundary.requests].sort((a, b) => compareCodePoints(a.id, b.id)),
          );
          inputs = rules.settle(draft, requests, turn);
          check(inputs.length === requests.length, 'One receipt is required per pending request');
          for (const [i, input] of inputs.entries())
            check(
              (input.kind === 'action.resolved' || input.kind === 'communication.resolved') &&
                input.payload.requestId === requests[i]?.id,
              'Receipt order or identity mismatch',
            );
        }
        throw new RangeError('Host resolution limit reached');
      } finally {
        busy = false;
      }
    },
  };
  return Object.freeze(session);
}
function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
/** Cold replay, never an in-place replacement. Reject invalid checksums before
 * calling the host and verify the reconstructed world and full run at the end. */
export function restoreHost<W, C>(rules: HostRules<W, C>, text: string): HostSession<W, C> {
  check(
    typeof text === 'string' && text.length <= byteLimit && utf8(text).length <= byteLimit,
    'Invalid session file size',
  );
  const file: unknown = JSON.parse(text);
  check(
    !hasDuplicateKeys(text) && object(file) && Object.keys(file).length === 2 && object(file.body),
    'Invalid session envelope',
  );
  const { body } = file;
  check(
    body.format === 'hf-host' &&
      body.version === 1 &&
      typeof body.seed === 'number' &&
      typeof body.edition === 'string' &&
      Array.isArray(body.commands) &&
      body.commands.length <= maxTurns &&
      canonicalJson(body.engine) === canonicalJson(RUN_ENGINE) &&
      file.checksum === hashCanonical('hf-host/v1', body),
    'Session version or checksum mismatch',
  );
  const session = openHost(rules, body.seed);
  check(body.edition === session.edition, 'Host edition mismatch');
  for (const item of body.commands) {
    check(
      object(item) &&
        Object.keys(item).length === 2 &&
        typeof item.until === 'number' &&
        Object.hasOwn(item, 'command'),
      'Invalid saved command',
    );
    session.play(item.until, item.command as C);
  }
  check(session.save() === canonicalJson(file), 'Session edition, world or replay mismatch');
  return session;
}
