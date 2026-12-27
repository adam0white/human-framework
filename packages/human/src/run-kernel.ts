import type { ExpandedRunArchive } from './run-archive.ts';
/** SCOPE: opaque per-run storage. No process-wide handle map or instance methods.
 * Transaction history uses immutable append nodes; frames never copy prior history.
 * Export/replay materializes that history. Preview clones only its current branch
 * state, and shares immutable definitions/parameters/history nodes.
 */

import { cloneData } from './core/clone.ts';
import { EngineLimitError } from './core/limit.ts';
import type { ListPacker } from './run-copy-pack.ts';
import type { DerivedParameters } from './run-parameters.ts';
import { type Arrival, recentParts } from './run-recent.ts';
import { indexMemoryReference } from './run-references.ts';
import type * as T from './run-schema.ts';
import { initialRunState } from './run-state.ts';

export type HistoryNode = Readonly<{
  previous: HistoryNode | null;
  transaction: T.DeepReadonly<T.AcceptedTransaction>;
  length: number;
}>;
type ReceiptJournal = { [K in keyof T.ReceiptLedger]: T.ReceiptLedger[K][number][] };
type RunJournal = { events: T.RunEvent[]; receipts: ReceiptJournal };
/** Internal exact counter/work exhaustion; callers receive a structured limit error. */
export class RunLimitError extends EngineLimitError {}

export type RunRecord = {
  spec: T.DeepReadonly<T.RunSpec>;
  parameters: T.DeepReadonly<DerivedParameters>;
  initialPeople: readonly T.DeepReadonly<T.PersonAuthoring>[];
  current: T.RunState;
  started: boolean;
  history: HistoryNode | null;
  /** Null while the history and journals are complete. After a cut, the admissions made during the run. */
  arrivals: readonly Arrival[] | null;
  inputIds: Set<T.Id>; // derived private index; archive ledger remains authoritative
  journal: RunJournal;
  /** Greatest allocated memory identities by person. Journals retain every receipt. */
  allocations: Map<T.PersonId, T.Reference[]>;
  effectIds: Set<T.Id>;
  evidenceIds: Set<string>;
  activityOffers: Map<T.Id, number>; // current activities only; derived from original start requests
  /** What `exportRunCopy` has packed so far. Derived from the history and journals; absent until a run is copied. */
  packers?: Map<string, ListPacker>;
};
// Only cold construction/restore/preview copies existing journals. Hot transactions
// append validated deltas to these arrays after all fallible work has succeeded.
function bindJournal(current: T.RunState): RunJournal {
  const receipts: ReceiptJournal = {
    dispositions: [...current.receipts.dispositions],
    communications: [...current.receipts.communications],
    inputs: [...current.receipts.inputs],
    settlements: [...current.receipts.settlements],
    evidence: [...current.receipts.evidence],
    effects: [...current.receipts.effects],
    allocated: [...current.receipts.allocated],
  };
  const journal = { events: [...current.events], receipts };
  current.events = journal.events;
  current.receipts = receipts;
  return journal;
}
export function freezeData<T>(value: T): T.DeepReadonly<T> {
  const pending: unknown[] = [value];
  const visited = new Set<object>();
  while (pending.length) {
    const item = pending.pop();
    if (item !== null && typeof item === 'object' && !visited.has(item)) {
      visited.add(item);
      // One push per value: spreading a long array (history, events) overflows the call stack.
      for (const child of Object.values(item)) pending.push(child);
      Object.freeze(item);
    }
  }
  return value as T.DeepReadonly<T>;
}
class Kernel {
  #record: RunRecord;
  constructor(record: RunRecord) {
    this.#record = record;
  }
  static create(record: RunRecord): T.Run {
    const handle = new Kernel(record);
    Object.setPrototypeOf(handle, null);
    Object.freeze(handle);
    // The public nominal brand has no runtime value. This is its sole constructor
    // boundary; private-field membership below validates every internal access.
    return handle as unknown as T.Run;
  }
  static read(handle: T.Run): RunRecord {
    if (handle === null || typeof handle !== 'object' || !(#record in handle))
      throw new TypeError('expected a run created by this engine');
    return handle.#record;
  }
}
function activityOfferIndex(state: T.DeepReadonly<T.RunState>): Map<T.Id, number> {
  const active = new Set(
    Object.values(state.people).flatMap((actor) => (actor.activity ? [actor.activity.id] : [])),
  );
  const offers = new Map<T.Id, number>();
  for (const event of state.events)
    if (
      event.data.kind === 'action-requested' &&
      event.data.request.stage === 'start' &&
      active.has(event.data.request.activityId)
    )
      offers.set(event.data.request.activityId, event.data.request.offerRevision);
  return offers;
}
export function makeKernel(
  spec: T.DeepReadonly<T.RunSpec>,
  parameters: T.DeepReadonly<DerivedParameters>,
): T.Run {
  const privateSpec = freezeData(cloneData(spec));
  const current = initialRunState(privateSpec);
  return Kernel.create({
    spec: privateSpec,
    parameters,
    initialPeople: [],
    current,
    started: false,
    history: null,
    arrivals: null,
    inputIds: new Set(),
    journal: bindJournal(current),
    allocations: new Map(),
    effectIds: new Set(),
    evidenceIds: new Set(),
    activityOffers: new Map(),
  });
}
export function readKernel(run: T.Run): RunRecord {
  return Kernel.read(run);
}
/** Everything private to one run that cannot be derived. The caller gives up these values. */
export type KernelParts = {
  spec: T.DeepReadonly<T.RunSpec>;
  parameters: T.DeepReadonly<DerivedParameters>;
  initialPeople: readonly T.DeepReadonly<T.PersonAuthoring>[];
  /** Journal entries are deep-frozen by unpackList or archive recovery. */
  current: T.RunState;
  started: boolean;
  /** Each transaction is deeply frozen by unpackList or by archive recovery. */
  history: readonly T.DeepReadonly<T.AcceptedTransaction>[];
  activityOffers: readonly (readonly [T.Id, number])[];
  /** Given when the history and journals are only the recent part. */
  arrivals?: readonly Arrival[];
};
type Indexes = Pick<RunRecord, 'journal' | 'allocations' | 'inputIds' | 'effectIds' | 'evidenceIds'>;
/** Binds fresh journals to the state and derives every index from them. */
function indexJournals(current: T.RunState): Indexes {
  const journal = bindJournal(current);
  const allocations = new Map<T.PersonId, T.Reference[]>();
  for (const allocation of current.receipts.allocated) {
    if (allocation.scope.kind !== 'person') continue;
    const person = allocation.scope.person;
    let refs = allocations.get(person);
    if (!refs) {
      refs = [];
      allocations.set(person, refs);
    }
    indexMemoryReference(refs, allocation.reference);
  }
  return {
    journal,
    allocations,
    inputIds: new Set(current.receipts.inputs.map((input) => input.id)),
    effectIds: new Set(current.receipts.effects.map((effect) => effect.id)),
    evidenceIds: new Set(
      current.receipts.evidence.map((receipt) => JSON.stringify([receipt.person, receipt.id])),
    ),
  };
}
/** One live run from detached parts. It supplies no missing field, migration, repair or counter reset. */
export function reviveKernel(parts: KernelParts): T.Run {
  const { current } = parts;
  const indexes = indexJournals(current);
  let history: HistoryNode | null = null;
  for (const transaction of parts.history) {
    if (!Object.isFrozen(transaction)) throw new TypeError('run history must be frozen');
    history = Object.freeze({
      previous: history,
      transaction,
      length: transaction.ordinal,
    });
  }
  return Kernel.create({
    spec: freezeData(parts.spec),
    parameters: parts.parameters,
    initialPeople: freezeData(parts.initialPeople),
    current,
    started: parts.started,
    history,
    arrivals: parts.arrivals ? freezeData(parts.arrivals) : null,
    ...indexes,
    activityOffers: new Map(parts.activityOffers),
  });
}
/** Drops the past of a live run in place. The same cut as a recent copy that is restored. */
export function trimKernel(run: T.Run): void {
  const record = Kernel.read(run);
  const { history, events, receipts, arrivals } = recentParts(record);
  const current: T.RunState = { ...record.current, events, receipts };
  const transaction = history[0];
  Object.assign(record, indexJournals(current));
  record.current = current;
  record.arrivals = arrivals;
  record.history = transaction
    ? Object.freeze({ previous: null, transaction, length: transaction.ordinal })
    : null;
  delete record.packers;
}
/** Cold private reconstruction, after complete recovery admission. The sole
 * assertion removes readonly qualifiers from a detached, fully checked JSON DTO.
 */
export function restoreKernel(
  archive: T.DeepReadonly<ExpandedRunArchive>,
  parameters: T.DeepReadonly<DerivedParameters>,
): T.Run {
  const current = cloneData(archive.current) as T.RunState;
  freezeData(current.events);
  freezeData(current.receipts);
  return reviveKernel({
    spec: cloneData(archive.initial.spec),
    parameters,
    initialPeople: cloneData(archive.initial.people),
    current,
    started: archive.history.length > 0,
    history: freezeData(cloneData(archive.history)),
    activityOffers: [...activityOfferIndex(current)],
  });
}
export function forkKernel(run: T.Run): T.Run {
  const source = Kernel.read(run);
  // bindJournal makes private append arrays. Rewalking each immutable event,
  // decision and settlement here made a daily rollback copy cost the whole past.
  // Keep the original field order for hosts that compare serialized copies.
  const current: T.RunState = {
    ...cloneData({ ...source.current, events: undefined, receipts: undefined }),
    events: source.current.events,
    receipts: source.current.receipts,
  };
  return Kernel.create({
    spec: source.spec,
    parameters: source.parameters,
    initialPeople: source.initialPeople,
    current,
    started: source.started,
    history: source.history,
    arrivals: source.arrivals,
    inputIds: new Set(source.inputIds),
    journal: bindJournal(current),
    allocations: new Map([...source.allocations].map(([person, refs]) => [person, [...refs]])),
    effectIds: new Set(source.effectIds),
    evidenceIds: new Set(source.evidenceIds),
    activityOffers: new Map(source.activityOffers),
  });
}

export type TransactionStage = {
  base: T.RunState;
  current: T.RunState;
  events: T.RunEvent[];
  receipts: ReceiptJournal;
};
export function stageTransaction(run: T.Run): TransactionStage {
  const base = Kernel.read(run).current;
  return {
    base,
    // Frame handlers replace changed slices. No prior events, receipts or input
    // index are cloned. Wording draws update their own detached map; other
    // handlers replace changed slices without mutating shared state.
    current: { ...base, counters: { ...base.counters }, wording: { ...base.wording } },
    events: [],
    receipts: {
      dispositions: [],
      communications: [],
      inputs: [],
      settlements: [],
      evidence: [],
      effects: [],
      allocated: [],
    },
  };
}
export function commitTransaction(
  run: T.Run,
  stage: TransactionStage,
  startsRun = true,
  transaction?: T.DeepReadonly<T.AcceptedTransaction>,
): void {
  const record = Kernel.read(run);
  if (record.current !== stage.base) throw new TypeError('stale transaction stage');
  if (stage.current.events !== stage.base.events || stage.current.receipts !== stage.base.receipts)
    throw new TypeError('transaction replaced an append-only journal');
  // Preflight finishes before the first mutation. The dispatcher supplies only
  // new input IDs after complete batch admission, including IDs queued for later.
  const newIds = new Set<T.Id>();
  for (const input of stage.receipts.inputs) {
    if (record.inputIds.has(input.id) || newIds.has(input.id)) throw new TypeError('input already committed');
    newIds.add(input.id);
  }
  let history = record.history;
  if (transaction) {
    const ordinal = (history?.length ?? 0) + 1;
    if (transaction.ordinal !== ordinal) throw new TypeError('non-successive transaction ordinal');
    history = Object.freeze({
      previous: history,
      transaction: freezeData(cloneData(transaction)),
      length: ordinal,
    });
  }
  // Detach only this transaction's new records. A later owner mutation cannot
  // rewrite previously committed evidence through a shared nested object.
  const events = cloneData(stage.events);
  const receipts = cloneData(stage.receipts);
  freezeData(events);
  freezeData(receipts);
  const active = new Set(
    Object.values(stage.current.people).flatMap((actor) => (actor.activity ? [actor.activity.id] : [])),
  );
  const activityOffers = new Map([...record.activityOffers].filter(([id]) => active.has(id)));
  for (const event of events)
    if (
      event.data.kind === 'action-requested' &&
      event.data.request.stage === 'start' &&
      active.has(event.data.request.activityId)
    )
      activityOffers.set(event.data.request.activityId, event.data.request.offerRevision);
  if ([...active].some((id) => !activityOffers.has(id)))
    throw new TypeError('Activity lacks its original start offer revision');
  for (const event of events) record.journal.events.push(event);
  const append = <K extends keyof ReceiptJournal>(key: K) => {
    for (const receipt of receipts[key]) record.journal.receipts[key].push(receipt);
  };
  append('dispositions');
  append('communications');
  append('inputs');
  append('settlements');
  append('evidence');
  append('effects');
  append('allocated');
  for (const input of stage.receipts.inputs) record.inputIds.add(input.id);
  for (const allocation of receipts.allocated) {
    if (allocation.scope.kind !== 'person') continue;
    const person = allocation.scope.person;
    let refs = record.allocations.get(person);
    if (!refs) {
      refs = [];
      record.allocations.set(person, refs);
    }
    indexMemoryReference(refs, allocation.reference);
  }
  for (const effect of receipts.effects) record.effectIds.add(effect.id);
  for (const receipt of receipts.evidence)
    record.evidenceIds.add(JSON.stringify([receipt.person, receipt.id]));
  record.current = stage.current;
  record.history = history;
  record.activityOffers = activityOffers;
  record.started ||= startsRun;
}
export function appendHistory(run: T.Run, transaction: T.DeepReadonly<T.AcceptedTransaction>): void {
  const record = Kernel.read(run);
  const ordinal = (record.history?.length ?? 0) + 1;
  if (transaction.ordinal !== ordinal) throw new TypeError('non-successive transaction ordinal');
  record.history = Object.freeze({
    previous: record.history,
    transaction: freezeData(cloneData(transaction)),
    length: ordinal,
  });
}
export function historyEntries(run: T.Run): readonly T.DeepReadonly<T.AcceptedTransaction>[] {
  // After a cut the list starts above ordinal 1, so a node's length is not its position here.
  const entries: T.DeepReadonly<T.AcceptedTransaction>[] = [];
  for (let node = Kernel.read(run).history; node; node = node.previous) entries.push(node.transaction);
  return Object.freeze(entries.reverse());
}
/** The transaction at 1-based `ordinal` when it is the newest one, without materializing the history. */
export function newestTransaction(
  run: T.Run,
  ordinal: number,
): T.DeepReadonly<T.AcceptedTransaction> | undefined {
  const node = Kernel.read(run).history;
  return node?.length === ordinal ? node.transaction : undefined;
}

/** New accepted nodes only. Identity proves that the cursor is an actual prefix;
 * elapsed history is never scanned beyond that retained immutable node.
 */
export function historySince(
  run: T.Run,
  position: HistoryNode | null,
): readonly T.DeepReadonly<T.AcceptedTransaction>[] | null {
  let node = Kernel.read(run).history;
  const entries: T.DeepReadonly<T.AcceptedTransaction>[] = [];
  while (node !== position) {
    if (!node) return null;
    entries.push(node.transaction);
    node = node.previous;
  }
  entries.reverse();
  return entries;
}

/** Recovery may retain independently verified optional checkpoint metadata on the
 * transaction it just executed. This never substitutes archived execution state.
 */
export function retainNewestTransaction(
  run: T.Run,
  transaction: T.DeepReadonly<T.AcceptedTransaction>,
): void {
  const record = Kernel.read(run);
  const node = record.history;
  if (!node || node.length !== transaction.ordinal)
    throw new TypeError('expected newest executed transaction');
  record.history = Object.freeze({ ...node, transaction: freezeData(cloneData(transaction)) });
}
