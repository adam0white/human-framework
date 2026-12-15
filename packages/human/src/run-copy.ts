/** SCOPE: a host's own copy of one live run, to go on from without living the past again.
 * The copy holds the whole private record: state, complete journals, accepted history and the
 * offer revision each open activity began under. The archive cannot serve: it trims journals.
 * A recent copy holds the same state with only the newest history and journals (`run-recent.ts`).
 *
 * Trusted, not verified. Restoring checks the exact engine, the copy version and a checksum, so a
 * stale or damaged copy is refused. It does not execute history, so a forged copy with a matching
 * checksum is accepted. Use it only for a copy this host wrote and kept; `restoreRun` remains the
 * way in for files, and a host can still verify with `replay` of its archive afterwards.
 * No migration, repair, storage adapter or access to actor state.
 */
import { canonicalJson, hashCanonical } from './run-canonical.ts';
import { ListPacker, type PackedList, unpackList } from './run-copy-pack.ts';
import { RUN_ENGINE } from './run-engine.ts';
import { historyEntries, type KernelParts, readKernel, reviveKernel, trimKernel } from './run-kernel.ts';
import { buildParameters } from './run-parameters.ts';
import { type Arrival, recentParts } from './run-recent.ts';
import type * as T from './run-schema.ts';

const FORMAT = 'hf-run-copy';
/** Another version for a run without its past: an engine that cannot hold one must refuse it. */
const WHOLE = 1;
const RECENT = 2;

/** Plain JSON. `body` is opaque text; keep it unread and unchanged. */
export type RunCopy = {
  format: typeof FORMAT;
  version: typeof WHOLE | typeof RECENT;
  engine: { package: string; build: string; schema: string };
  /** Checksum of `body` and the fields above. Consistency evidence, not authentication. */
  digest: string;
  body: string;
};

type Lists = Readonly<Record<string, readonly unknown[]>>;
type Body = Pick<KernelParts, 'spec' | 'initialPeople' | 'started' | 'activityOffers'> & {
  /** The two grown parts are null here: they keep their place in the property order. */
  current: Omit<T.RunState, 'events' | 'receipts'> & { events: null; receipts: null };
  /** What grows with the time lived: `history`, `events` and one list for each receipt journal. */
  grown: Readonly<Record<string, PackedList>>;
  /** Recent copies only: who was admitted during the run. */
  arrivals?: readonly Arrival[];
};
const digestOf = (copy: Omit<RunCopy, 'digest'>): string =>
  hashCanonical('hf-run4/copy', copy.format, copy.version, copy.engine, copy.body);

function refuse(
  path: string,
  message: string,
  code: T.ContractError['code'] = 'invalid-admission',
): T.Result<never> {
  return { ok: false, error: { code, path, message } };
}
const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/** Copies a live run whole, or with `recent` only what it needs to go on. The run is only read. */
export function exportRunCopy(run: T.Run, options: { readonly recent?: boolean } = {}): RunCopy {
  const record = readKernel(run);
  const recent = options.recent ? recentParts(record) : null;
  const { events, receipts } = recent ?? record.current;
  const arrivals = recent?.arrivals ?? record.arrivals;
  const lists: Lists = { history: recent?.history ?? historyEntries(run), events, ...receipts };
  // A packer only appends, so the lists of a recent copy need their own.
  const packers: Map<string, ListPacker> = (recent ? null : record.packers) ?? new Map();
  if (!recent) record.packers = packers;
  const grown: Record<string, PackedList> = {};
  for (const [name, list] of Object.entries(lists)) {
    let packer = packers.get(name);
    if (!packer) {
      packer = new ListPacker();
      packers.set(name, packer);
    }
    grown[name] = packer.pack(list);
  }
  const body: Body = {
    spec: record.spec,
    initialPeople: record.initialPeople,
    current: { ...record.current, events: null, receipts: null },
    started: record.started,
    activityOffers: [...record.activityOffers],
    grown,
    ...(arrivals ? { arrivals } : {}),
  };
  const copy = {
    format: FORMAT,
    version: arrivals ? RECENT : WHOLE,
    engine: { ...RUN_ENGINE },
    body: JSON.stringify(body),
  } as const;
  return { ...copy, digest: digestOf(copy) };
}

/** A live run from a copy this host kept, or a refusal. It continues exactly as the copied run would have. */
export function restoreRunCopy(input: unknown): T.Result<T.Run> {
  if (
    !isObject(input) ||
    input.format !== FORMAT ||
    typeof input.body !== 'string' ||
    typeof input.digest !== 'string' ||
    !isObject(input.engine)
  )
    return refuse('$', 'not a run copy');
  const copy = input as unknown as RunCopy;
  if (copy.version !== WHOLE && copy.version !== RECENT)
    return refuse('$.version', 'run copy of another version', 'unsupported-archive');
  try {
    if (canonicalJson(copy.engine) !== canonicalJson(RUN_ENGINE))
      return refuse(
        '$.engine',
        'a copy requires this exact package, build and schema',
        'unsupported-archive',
      );
    if (digestOf(copy) !== copy.digest)
      return refuse('$.digest', 'run copy checksum mismatch', 'hash-mismatch');
    const body = JSON.parse(copy.body) as Body;
    if ((copy.version === RECENT) !== Array.isArray(body.arrivals))
      return refuse('$.body.arrivals', 'only a recent copy lists the admissions made during the run');
    const parameters = buildParameters(body.spec.tuning);
    if (!parameters.ok) return parameters;
    const offered = new Set(body.activityOffers.map(([id]) => id));
    for (const actor of Object.values(body.current.people))
      if (actor.activity && !offered.has(actor.activity.id))
        return refuse(
          `$.body.current.people.${actor.id}.activity`,
          'Activity lacks an original start offer revision',
        );
    const { history, events, ...receipts } = Object.fromEntries(
      Object.entries(body.grown).map(([name, list]) => [name, unpackList(list)]),
    ) as unknown as Pick<KernelParts, 'history'> & Pick<T.RunState, 'events'> & T.ReceiptLedger;
    const run = reviveKernel({
      spec: body.spec,
      parameters: parameters.value,
      initialPeople: body.initialPeople,
      current: { ...body.current, events, receipts },
      started: body.started,
      history,
      activityOffers: body.activityOffers,
      ...(body.arrivals ? { arrivals: body.arrivals } : {}),
    });
    readKernel(run).packers = new Map(
      Object.entries(body.grown).map(([name, list]) => [name, ListPacker.from(list)]),
    );
    return { ok: true, value: run };
  } catch (error) {
    if (!(error instanceof TypeError || error instanceof SyntaxError)) throw error;
    return refuse('$.body', error.message);
  }
}

/** Drops the past of a live run, so that its memory stops growing with the time lived. The run goes on
 * exactly as before; `hasFullHistory` is false from then on. It cannot be undone. */
export function trimRun(run: T.Run): void {
  trimKernel(run);
}

/** Whether this run still holds its past since the first step. Without it there is no replay, no restore
 * from its archive and no autosave journal. */
export function hasFullHistory(run: T.Run): boolean {
  return readKernel(run).arrivals === null;
}
