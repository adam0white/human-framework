/** SCOPE: a host's own copy of one live run, to go on from without living the past again.
 * The copy holds the whole private record: state, complete journals, accepted history and the
 * offer revision each open activity began under. The archive cannot serve: it trims journals.
 *
 * Trusted, not verified. Restoring checks the exact engine, the copy version and a checksum, so a
 * stale or damaged copy is refused. It does not execute history, so a forged copy with a matching
 * checksum is accepted. Use it only for a copy this host wrote and kept; `restoreRun` remains the
 * way in for files, and a host can still verify with `replay` of its archive afterwards.
 * No migration, repair, partial copy, storage adapter or access to actor state.
 */
import { canonicalJson, hashCanonical } from './run-canonical.ts';
import { ListPacker, type PackedList, unpackList } from './run-copy-pack.ts';
import { RUN_ENGINE } from './run-engine.ts';
import { historyEntries, type KernelParts, readKernel, reviveKernel } from './run-kernel.ts';
import { buildParameters } from './run-parameters.ts';
import type * as T from './run-schema.ts';

const FORMAT = 'hf-run-copy';
const VERSION = 1;

/** Plain JSON. `body` is opaque text; keep it unread and unchanged. */
export type RunCopy = {
  format: typeof FORMAT;
  version: typeof VERSION;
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

/** Copies a live run whole. The run is only read. */
export function exportRunCopy(run: T.Run): RunCopy {
  const record = readKernel(run);
  const { events, receipts } = record.current;
  const lists: Lists = { history: historyEntries(run), events, ...receipts };
  record.packers ??= new Map();
  const grown: Record<string, PackedList> = {};
  for (const [name, list] of Object.entries(lists)) {
    let packer = record.packers.get(name);
    if (!packer) {
      packer = new ListPacker();
      record.packers.set(name, packer);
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
  };
  const copy = {
    format: FORMAT,
    version: VERSION,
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
  if (copy.version !== VERSION)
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
