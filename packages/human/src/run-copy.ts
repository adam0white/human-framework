/** SCOPE: a host's own copy of one live run, to go on from without living the past again.
 * The copy holds the whole private record: state, complete journals, accepted history and the
 * offer revision each open activity began under. The archive cannot serve: it trims journals.
 * A recent copy holds the same state with only the newest history and journals (`run-recent.ts`).
 *
 * Trusted, not verified. Restoring checks the exact engine, the copy version and a checksum, so a
 * stale or damaged copy is refused. It does not execute history, so a forged copy with a matching
 * checksum is accepted. Use it only for a copy this host wrote and kept; `restoreRun` remains the
 * way in for files. `verifyRunCopy` replays a whole copy and checks the private journals too.
 * No migration, repair, storage adapter or access to actor state.
 */
import { exportRun, replay } from './run.ts';
import { canonicalJson, equalData, hashCanonical } from './run-canonical.ts';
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

/** A worker can send this result back to its host without sending a live run. */
export type RunCopyVerification = Readonly<Omit<T.ReplayResult, 'run'> & { copyDigest: string }>;

type Lists = Readonly<Record<string, readonly unknown[]>>;
const journals: Record<keyof T.ReceiptLedger | 'history' | 'events', true> = {
  history: true,
  events: true,
  inputs: true,
  dispositions: true,
  settlements: true,
  communications: true,
  evidence: true,
  effects: true,
  allocated: true,
};
const journalNames = Object.keys(journals);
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
  const result = openCopy(input);
  return result.ok ? { ok: true, value: result.value.run } : result;
}

function openCopy(input: unknown): T.Result<{ run: T.Run; digest: string }> {
  try {
    if (!isObject(input)) return refuse('$', 'not a run copy');
    // Capture inert own fields once. The parser and any verification report
    // must use the same body and digest that passed the checksum.
    const field = (key: keyof RunCopy): unknown => Object.getOwnPropertyDescriptor(input, key)?.value;
    const bodyText = field('body'),
      digest = field('digest'),
      engine = field('engine'),
      version = field('version');
    if (
      field('format') !== FORMAT ||
      typeof bodyText !== 'string' ||
      typeof digest !== 'string' ||
      !isObject(engine)
    )
      return refuse('$', 'not a run copy');
    if (version !== WHOLE && version !== RECENT)
      return refuse('$.version', 'run copy of another version', 'unsupported-archive');
    if (canonicalJson(engine) !== canonicalJson(RUN_ENGINE))
      return refuse(
        '$.engine',
        'a copy requires this exact package, build and schema',
        'unsupported-archive',
      );
    const copy = { format: FORMAT, version, engine: RUN_ENGINE, body: bodyText } as const;
    if (digestOf(copy) !== digest) return refuse('$.digest', 'run copy checksum mismatch', 'hash-mismatch');
    const body = JSON.parse(copy.body) as Body;
    if (
      !isObject(body) ||
      !isObject(body.spec) ||
      !Array.isArray(body.initialPeople) ||
      typeof body.started !== 'boolean' ||
      !isObject(body.current) ||
      !isObject(body.current.people) ||
      body.current.events !== null ||
      body.current.receipts !== null ||
      !Array.isArray(body.activityOffers)
    )
      return refuse('$.body', 'incomplete run copy');
    if (
      !isObject(body.grown) ||
      Object.keys(body.grown).length !== journalNames.length ||
      journalNames.some((name) => !Object.hasOwn(body.grown, name))
    )
      return refuse('$.body.grown', 'incomplete run copy journals');
    if (copy.version === RECENT ? !Array.isArray(body.arrivals) : body.arrivals !== undefined)
      return refuse('$.body.arrivals', 'only a recent copy lists the admissions made during the run');
    const parameters = buildParameters(body.spec.tuning);
    if (!parameters.ok) return parameters;
    const offered = new Set<string>();
    for (const entry of body.activityOffers) {
      if (
        !Array.isArray(entry) ||
        entry.length !== 2 ||
        typeof entry[0] !== 'string' ||
        !Number.isSafeInteger(entry[1]) ||
        entry[1] < 0 ||
        offered.has(entry[0])
      )
        return refuse('$.body.activityOffers', 'invalid open activity revision');
      offered.add(entry[0]);
    }
    for (const actor of Object.values(body.current.people))
      if (actor.activity && !offered.delete(actor.activity.id))
        return refuse(
          `$.body.current.people.${actor.id}.activity`,
          'Activity lacks an original start offer revision',
        );
    if (offered.size > 0) return refuse('$.body.activityOffers', 'unmatched open activity');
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
    return { ok: true, value: { run, digest } };
  } catch (error) {
    if (!(error instanceof TypeError || error instanceof RangeError || error instanceof SyntaxError))
      throw error;
    return refuse('$.body', error.message);
  }
}

/** Audit one whole copy kept by this host. Replay checks the complete input history and the
 * exported state. Check the untrimmed journals, open offers and admission flag separately.
 * This is synchronous work for a host worker. Match copyDigest to the submitted copy before
 * using the report. A successful replay establishes consistency only, never authorship. */
export function verifyRunCopy(input: unknown): T.Result<RunCopyVerification> {
  const restored = openCopy(input);
  if (!restored.ok) return restored;
  if (!hasFullHistory(restored.value.run))
    return refuse('$.version', 'verification requires a whole copy with its past', 'unsupported-archive');
  try {
    const verified = replay(exportRun(restored.value.run));
    if (!verified.ok) return verified;
    const { run, ...report } = verified.value;
    const copy = readKernel(restored.value.run);
    const executed = readKernel(run);
    if (copy.started !== executed.started)
      return refuse('$.body.started', 'admission state differs from replay', 'hash-mismatch');
    if (
      copy.activityOffers.size !== executed.activityOffers.size ||
      [...copy.activityOffers].some(([id, revision]) => executed.activityOffers.get(id) !== revision)
    )
      return refuse('$.body.activityOffers', 'open offer revisions differ from replay', 'hash-mismatch');
    const kept: Lists = { events: copy.current.events, ...copy.current.receipts };
    const rebuilt: Lists = { events: executed.current.events, ...executed.current.receipts };
    // Compare one decoded record at a time, even after a long campaign.
    for (const [name, entries] of Object.entries(kept)) {
      const expected = rebuilt[name];
      if (
        !expected ||
        entries.length !== expected.length ||
        entries.some((entry, i) => !equalData(entry, expected[i]))
      )
        return refuse(`$.body.grown.${name}`, 'private journal differs from replay', 'hash-mismatch');
    }
    return { ok: true, value: Object.freeze({ ...report, copyDigest: restored.value.digest }) };
  } catch (error) {
    if (!(error instanceof TypeError || error instanceof RangeError || error instanceof SyntaxError))
      throw error;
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
