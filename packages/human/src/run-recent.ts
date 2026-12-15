/** SCOPE: the recent part of one live run, without the past it no longer needs to go on.
 * A person's whole present is in the run's own state, so that part is never cut. What goes is the record of how
 * the run got here: accepted transactions and journal entries. Each journal keeps at least the tail
 * an archive shows, and older entries that the engine still reads for a decision or a projection.
 *
 * Lost for good: export for replay, the autosave journal, and events older than the kept ones; each
 * of those is refused on a cut run. Duplicate input, evidence and effect IDs are recognised only while
 * their receipt is kept. No summary of the past, merge of two runs or way to restore a cut history.
 */
import type { HistoryNode, RunRecord } from './run-kernel.ts';
import type * as T from './run-schema.ts';

/** Newest entries kept of each journal. At least the archive's own retention (64). */
export const RECENT_LIMIT = 256;

export type Arrival = T.DeepReadonly<Extract<T.Input, { kind: 'person.arrived' }>>;
export type RecentParts = {
  history: readonly T.DeepReadonly<T.AcceptedTransaction>[];
  events: readonly T.RunEvent[];
  receipts: T.ReceiptLedger;
  arrivals: readonly Arrival[];
};

/** The newest entries, and older ones that are still needed, in their original order. */
function newest<Entry>(list: readonly Entry[], needed: (entry: Entry) => boolean = () => false): Entry[] {
  const start = Math.max(0, list.length - RECENT_LIMIT);
  return list.filter((entry, index) => index >= start || needed(entry));
}

/** An unbroken tail of the events. It reaches back to the request of each pending boundary and of
 * each kept told claim, because a listener's reading joins the two. */
function recentEvents(state: T.RunState): readonly T.RunEvent[] {
  const { events } = state;
  const issued = new Map<T.Id, number>();
  for (const [index, event] of events.entries())
    if (event.data.kind === 'communication-requested' || event.data.kind === 'action-requested')
      issued.set(event.data.request.id, index);
  let start = Math.max(0, events.length - RECENT_LIMIT);
  for (const request of state.pending) start = Math.min(start, issued.get(request.id) ?? start);
  for (let index = events.length - 1; index >= start; index--) {
    const data = events[index]?.data;
    if (data?.kind === 'claim-told') start = Math.min(start, issued.get(data.deliveryRequestId) ?? start);
  }
  return events.slice(start);
}

/** The highest episode and gist each person was ever given: memory refuses a counter below them. */
function highestAllocations(
  allocated: T.ReceiptLedger['allocated'],
): Set<T.ReceiptLedger['allocated'][number]> {
  const highest = new Map<string, { value: number; entry: T.ReceiptLedger['allocated'][number] }>();
  for (const entry of allocated) {
    if (entry.scope.kind !== 'person') continue;
    const key = JSON.stringify([entry.scope.person, entry.reference.kind]);
    const value = Number(entry.reference.id.slice(1));
    const best = highest.get(key);
    if (!best || !(value <= best.value)) highest.set(key, { value, entry });
  }
  return new Set([...highest.values()].map((item) => item.entry));
}

/** Admissions during the run that were consumed or still wait in the queue. */
function arrivalsOf(record: RunRecord, queued: ReadonlySet<T.Id>): readonly Arrival[] {
  const consumed = new Set(
    record.current.receipts.dispositions.filter((r) => r.kind === 'consumed').map((r) => r.inputId),
  );
  const added: Arrival[] = [];
  for (let node = record.history; node; node = node.previous)
    for (const input of [...node.transaction.inputs].reverse())
      if (input.kind === 'person.arrived') added.push(input);
  const known = new Set<T.Id>();
  return [...(record.arrivals ?? []), ...added.reverse()].filter((input) => {
    // The newest transaction stays in the history, so a second cut meets its arrivals again.
    if (known.has(input.id) || !(consumed.has(input.id) || queued.has(input.id))) return false;
    known.add(input.id);
    return true;
  });
}

/** Reads the record and changes nothing. The result holds the record's own frozen entries. */
export function recentParts(record: RunRecord): RecentParts {
  const { current, history } = record;
  const { receipts } = current;
  const queued = new Set(
    current.queue.flatMap((event) => (event.data.kind === 'input' ? [event.data.input.id] : [])),
  );
  const arrivals = arrivalsOf(record, queued);
  const arrived = new Set(arrivals.map((input) => input.id));
  const events = recentEvents(current);
  const asked = new Set(
    events.flatMap((event) => (event.data.kind === 'communication-requested' ? [event.data.request.id] : [])),
  );
  const highest = highestAllocations(receipts.allocated);
  return {
    // The newest transaction carries the count from which the next ordinal follows.
    history: history ? [history.transaction] : [],
    events,
    receipts: {
      dispositions: newest(receipts.dispositions, (receipt) => arrived.has(receipt.inputId)),
      communications: newest(receipts.communications, (receipt) => asked.has(receipt.requestId)),
      inputs: newest(receipts.inputs, (receipt) => queued.has(receipt.id)),
      settlements: newest(receipts.settlements),
      evidence: newest(receipts.evidence),
      effects: newest(receipts.effects),
      allocated: newest(receipts.allocated, (entry) => highest.has(entry)),
    },
    arrivals,
  };
}

/** The consumed admission of a person who came during the run. */
export function arrivalOf(
  record: RunRecord,
  person: T.PersonId,
): T.DeepReadonly<T.PersonAuthoring> | undefined {
  const find = (inputs: readonly T.DeepReadonly<T.Input>[]) =>
    inputs.find(
      (input): input is Arrival =>
        input.kind === 'person.arrived' &&
        input.payload.authored.id === person &&
        record.current.receipts.dispositions.some(
          (receipt) => receipt.inputId === input.id && receipt.kind === 'consumed',
        ),
    )?.payload.authored;
  // Immutable nodes are walked only for a cold portable projection.
  for (let node: HistoryNode | null = record.history; node; node = node.previous) {
    const found = find(node.transaction.inputs);
    if (found) return found;
  }
  return record.arrivals ? find(record.arrivals) : undefined;
}
