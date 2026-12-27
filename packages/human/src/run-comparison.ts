/** SCOPE: compare two complete, current, host-private archives or journals.
 * Verify both tails before disclosing a difference. Align accepted transactions
 * by ordinal, independent of autosave chunk boundaries. Reconstruct the first
 * changed checkpoint even when later inputs undo the change. No live writes.
 */

import { cloneData } from './core/clone.ts';
import { createPerson, createRun, forkRun, replay, restoreRunJournal, step } from './run.ts';
import { archiveSnapshot } from './run-archive.ts';
import { freezeData, historyEntries, readKernel } from './run-kernel.ts';
import type * as T from './run-schema.ts';
import { stepWithParticipantIds } from './run-step.ts';
import { scoreWithout } from './will/will.ts';

export type DifferenceValue =
  { kind: 'missing' | 'array' | 'object' } | { kind: 'scalar'; value: null | boolean | number | string };
export type RunDifference = {
  /** Ordinal zero denotes the opening. Path keys use JSON string escaping. */
  ordinal: number;
  path: string;
  left: DifferenceValue;
  right: DifferenceValue;
};
export type RunComparison = {
  transactions: { left: number; right: number };
  opening: RunDifference | null;
  input: RunDifference | null;
  state: RunDifference | null;
};

function describe(x: unknown): DifferenceValue {
  if (x === undefined) return { kind: 'missing' };
  if (x === null || typeof x === 'number' || typeof x === 'string' || typeof x === 'boolean')
    return { kind: 'scalar', value: x };
  return { kind: Array.isArray(x) ? 'array' : 'object' };
}
function firstDifference(a: unknown, b: unknown, ordinal: number, path: string): RunDifference | null {
  if (a === b) return null;
  if (a && b && typeof a === 'object' && typeof b === 'object' && Array.isArray(a) === Array.isArray(b)) {
    const arrays = Array.isArray(a);
    const keys = arrays
      ? Array.from({ length: Math.max(a.length, (b as unknown[]).length) }, (_, i) => String(i))
      : [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
    for (const key of keys) {
      const l = Object.hasOwn(a, key) ? (a as Record<string, unknown>)[key] : undefined;
      const r = Object.hasOwn(b, key) ? (b as Record<string, unknown>)[key] : undefined;
      const d = firstDifference(l, r, ordinal, `${path}[${arrays ? key : JSON.stringify(key)}]`);
      if (d) return d;
    }
    return null;
  }
  return { ordinal, path, left: describe(a), right: describe(b) };
}
function verified(raw: unknown, side: 'left' | 'right' | 'run'): T.Result<T.Run> {
  const journal = typeof raw === 'object' && raw !== null && Object.hasOwn(raw, 'opening');
  const check = journal ? restoreRunJournal(raw) : replay(raw);
  if (!check.ok)
    return { ok: false, error: { ...check.error, path: `$.${side}${check.error.path.slice(1)}` } };
  return { ok: true, value: check.value.run };
}
type Accepted = T.DeepReadonly<T.AcceptedTransaction>;
function batch(tx: Accepted): T.DeepReadonly<T.StepBatch>;
function batch(tx: Accepted | undefined): T.DeepReadonly<T.StepBatch> | undefined;
function batch(tx: Accepted | undefined): T.DeepReadonly<T.StepBatch> | undefined {
  return (
    tx && {
      inputs: tx.inputs,
      fidelity: tx.fidelity,
      until: tx.until,
      ...(tx.passage ? { passage: tx.passage } : {}),
    }
  );
}
function authored(run: T.Run) {
  const k = readKernel(run);
  return { spec: k.spec, people: k.initialPeople };
}
function initialize(run: T.Run): T.Result<T.Run> {
  const { spec, people } = authored(run);
  const made = createRun(cloneData(spec) as T.RunSpec);
  if (!made.ok) return made;
  for (const person of people) {
    const accepted = createPerson(made.value, cloneData(person) as T.PersonAuthoring);
    if (!accepted.ok) return accepted;
  }
  return made;
}
function changedState(left: T.Run, right: T.Run, ordinal: number) {
  const a = archiveSnapshot(readKernel(left).current);
  const b = archiveSnapshot(readKernel(right).current);
  // Inspect the substantive snapshots before event and receipt bookkeeping.
  for (const key of ['world', 'people', 'community'] as const) {
    const d = firstDifference(a[key], b[key], ordinal, `$.current.${key}`);
    if (d) return d;
  }
  return firstDifference(a, b, ordinal, '$.current');
}

/** Find the first authored, accepted-batch and executed state differences.
 * Returns the ordinary admission error prefixed by the failing side.
 * Compares the shorter run's final state with the first additional step.
 */
export function compareRuns(left: unknown, right: unknown): T.Result<T.DeepReadonly<RunComparison>> {
  const l = verified(left, 'left');
  if (!l.ok) return l;
  const r = verified(right, 'right');
  if (!r.ok) return r;
  const a = historyEntries(l.value),
    b = historyEntries(r.value);
  const count = Math.max(a.length, b.length);
  const opening = firstDifference(authored(l.value), authored(r.value), 0, '$.initial');
  let input: RunDifference | null = null;
  for (let i = 0; i < count && !input; i++)
    input = firstDifference(batch(a[i]), batch(b[i]), i + 1, `$.history[${i}]`);
  let state: RunDifference | null = null;
  if (opening || input) {
    const start = initialize(l.value);
    if (!start.ok) return start;
    const x = start.value;
    let y: T.Run | undefined;
    if (opening) {
      const other = initialize(r.value);
      if (!other.ok) return other;
      y = other.value;
      state = changedState(x, y, 0);
    }
    // The common prefix has identical authoring and admitted batches. Step it
    // once, forking just before the first changed input. Boundary hashes are
    // never treated as host input.
    for (let i = 0; !state && i < count; i++) {
      if (!y && i + 1 === input?.ordinal) y = forkRun(x);
      const one = batch(a[i]),
        two = batch(b[i]);
      if (one) {
        const reached = step(x, one);
        if (!reached.ok) return reached;
      }
      if (y && two) {
        const reached = step(y, two);
        if (!reached.ok) return reached;
      }
      if (y) state = changedState(x, y, i + 1);
    }
  }
  return {
    ok: true,
    value: freezeData({ transactions: { left: a.length, right: b.length }, opening, input, state }),
  };
}

export type ChoiceComparison = {
  /** Number of identical choices, irrespective of supporting reasons and host batching. */
  matched: number;
  difference: null | {
    kind: 'choice' | 'timing' | 'person' | 'unpaired';
    left: T.ChoiceBoundary | null;
    right: T.ChoiceBoundary | null;
  };
};

/** The live scheduler records only on this private re-execution. Hold one
 * transaction at a time, independent of the actor's configured trace length. */
function* choices(initial: T.Run, source: T.Run): Generator<T.ChoiceBoundary, T.Result<null>> {
  for (const tx of historyEntries(source)) {
    const recorder: T.ChoiceRecorder = { rows: [] };
    const result = stepWithParticipantIds(initial, undefined, batch(tx), recorder);
    if (!result.ok) return result;
    yield* recorder.rows;
  }
  return { ok: true, value: null };
}

/** Compare decisions in execution order, including reviews. A row without
 * a partner does not prove why the other run stopped. Scores and draws
 * describe the actual selection before a possible command or insistence.
 * This host-only reading does not identify a causal effect by itself. */
export function compareChoices(left: unknown, right: unknown): T.Result<T.DeepReadonly<ChoiceComparison>> {
  const l = verified(left, 'left');
  if (!l.ok) return l;
  const r = verified(right, 'right');
  if (!r.ok) return r;
  const a = initialize(l.value);
  if (!a.ok) return a;
  const b = initialize(r.value);
  if (!b.ok) return b;
  const one = choices(a.value, l.value),
    two = choices(b.value, r.value);
  for (let matched = 0; ; matched++) {
    const x = one.next(),
      y = two.next();
    if (x.done && !x.value.ok) return x.value;
    if (y.done && !y.value.ok) return y.value;
    const first = x.done ? null : x.value,
      second = y.done ? null : y.value;
    if (!first && !second) return { ok: true, value: freezeData({ matched, difference: null }) };
    const kind =
      !first || !second
        ? 'unpaired'
        : first.at !== second.at
          ? 'timing'
          : first.person !== second.person
            ? 'person'
            : first.decision.chosenAffordanceId !== second.decision.chosenAffordanceId ||
                first.decision.chosenAction !== second.decision.chosenAction ||
                first.decision.review !== second.decision.review ||
                firstDifference(first.task, second.task, matched, '$.task') !== null
              ? 'choice'
              : null;
    if (kind) {
      const difference: NonNullable<ChoiceComparison['difference']> = { kind, left: first, right: second };
      return { ok: true, value: freezeData({ matched, difference }) };
    }
  }
}

export type ChoiceProbe = {
  boundary: T.ChoiceBoundary;
  without: T.RankedChoice;
  /** Terms removed across all live options. Zero means no such contribution. */
  removedTerms: number;
  changedProposal: boolean;
};

/** Re-score a zero-based decision in a verified host replay. This experiment holds
 * vetoes and the exact draw fixed. It predicts only the proposal, before any
 * command or insistence. Replay different inputs to test the final verdict. */
export function probeChoice(
  raw: unknown,
  index: number,
  omit: { sources: readonly string[]; inertia?: boolean } = { sources: [] },
): T.Result<T.DeepReadonly<ChoiceProbe>> {
  const fail = (path: string, message: string): T.Result<never> => ({
    ok: false,
    error: { code: 'invalid-admission', path, message },
  });
  if (!Number.isSafeInteger(index) || index < 0)
    return fail('$.index', 'Expected a nonnegative choice index');
  if (
    !omit ||
    !Array.isArray(omit.sources) ||
    omit.sources.length > 32 ||
    omit.sources.some((k) => typeof k !== 'string' || !k.length || k.length > 1024) ||
    new Set(omit.sources).size !== omit.sources.length ||
    (omit.inertia !== undefined && typeof omit.inertia !== 'boolean') ||
    Object.keys(omit).some((k) => k !== 'inertia' && k !== 'sources')
  )
    return fail('$.omit', 'Expected up to 32 distinct source names and optional inertia');
  const source = verified(raw, 'run');
  if (!source.ok) return source;
  const replayed = initialize(source.value);
  if (!replayed.ok) return replayed;
  const stream = choices(replayed.value, source.value);
  for (let i = 0; ; i++) {
    const item = stream.next();
    if (item.done) return item.value.ok ? fail('$.index', 'Choice outside this history') : item.value;
    if (i !== index) continue;
    const boundary = item.value;
    const control = scoreWithout(boundary, new Set(), false);
    if (firstDifference(control, boundary.selection, i, '$.selection'))
      return {
        ok: false,
        error: {
          path: '$.selection',
          code: 'hash-mismatch',
          message: 'The unmodified proposal could not be reproduced',
        },
      };
    const sources = new Set(omit.sources);
    const without = scoreWithout(boundary, sources, omit.inertia === true);
    const live = new Set(boundary.selection.ranked.map((r) => r.id));
    let removedTerms = 0;
    for (const c of boundary.decision.considered)
      if (live.has(c.affordanceId)) {
        for (const t of c.terms) if (sources.has(t.source)) removedTerms++;
      }
    return {
      ok: true,
      value: freezeData({
        boundary,
        without,
        removedTerms,
        changedProposal: without.proposed !== boundary.selection.proposed,
      }),
    };
  }
}

/** Host-authored names identify separate actual deliveries. A percept is
 * identified by the receiving person and its own id. Never infer delivery
 * from the originator's action or infer speech from a decision. */
export type RequestQuery = {
  person: T.PersonId;
  observer: T.PersonId;
  from: T.Time;
  until: T.Time;
  adviceId?: T.Id;
  caution?: T.Id;
  reply?: T.Id;
  arrival?: T.Id;
  handover?: T.Id;
  departure?: T.Id;
};
type Milestone = 'caution' | 'reply' | 'arrival' | 'handover' | 'departure';
export type RequestTrace = {
  /** The deadline is exclusive. Later results retain their timestamps. */
  closed: boolean;
  seen: Partial<Record<Milestone, { perceptId: T.Id; at: T.Time; deliveredAt: T.Time; attention: number }>>;
  decision: null | { id: T.Id; at: T.Time; verdict: T.SuggestionVerdict };
  /** Only a new activity prompted by assent or compliance can appear here. */
  activity: null | {
    id: T.Id;
    request: T.RequestId;
    askedAt: T.Time;
    settled: readonly {
      at: T.Time;
      requestId: T.RequestId;
      disposition: T.ActionResolution['disposition'];
      evidenceId?: T.Id;
    }[];
  };
};

/** Follow a request across a complete verified history, even after the
 * event window rolls over. This is a privileged host audit. The caller
 * assigns the meaning of the percept ids. A private verdict is not a reply. */
export function traceRequest(raw: unknown, q: RequestQuery): T.Result<T.DeepReadonly<RequestTrace>> {
  const fail = (message: string): T.Result<never> => ({
    ok: false,
    error: { code: 'invalid-admission', path: '$.query', message },
  });
  const names: Milestone[] = ['caution', 'reply', 'arrival', 'handover', 'departure'];
  if (
    !q ||
    ![q.from, q.until, q.until - q.from].every(Number.isSafeInteger) ||
    q.from >= q.until ||
    !(q.caution || q.adviceId) ||
    !q.observer ||
    !q.person ||
    Object.entries(q).some(
      ([key, value]) =>
        !['from', 'until'].includes(key) &&
        (!['person', 'observer', 'adviceId', ...names].includes(key) ||
          typeof value !== 'string' ||
          !value.length),
    )
  )
    return fail('Expected participants, an observation or advice id and a nonempty time window');
  const noted = names.filter((k) => q[k] !== undefined);
  if (new Set(noted.map((k) => q[k])).size !== noted.length)
    return fail('Each milestone needs distinct evidence');
  const source = verified(raw, 'run');
  if (!source.ok) return source;
  const last = readKernel(source.value).current;
  if (!Object.hasOwn(last.people, q.person) || !Object.hasOwn(last.people, q.observer))
    return fail('Unknown participant');
  const replayed = initialize(source.value);
  if (!replayed.ok) return replayed;
  const seen: RequestTrace['seen'] = {};
  let decision: RequestTrace['decision'] = null;
  let activity: RequestTrace['activity'] = null;
  const settlements: NonNullable<RequestTrace['activity']>['settled'][number][] = [];
  for (const tx of historyEntries(source.value)) {
    const recorder: T.ChoiceRecorder = { rows: [] };
    const made = stepWithParticipantIds(replayed.value, undefined, batch(tx), recorder);
    if (!made.ok) return made;
    for (const e of made.value.events) {
      if (e.at < q.from) continue;
      const d = e.data;
      if (d.kind === 'observation-attended') {
        const tag = noted.find((k) => q[k] === d.perceptId);
        if (!tag || e.person !== (tag === 'caution' ? q.person : q.observer) || d.occurredAt < q.from)
          continue;
        if (seen[tag]) return fail('Ambiguous milestone identity');
        seen[tag] = {
          perceptId: d.perceptId,
          at: d.occurredAt,
          deliveredAt: d.deliveredAt,
          attention: d.attention,
        };
      }
      if (e.person !== q.person) continue;
      if (d.kind === 'suggestion-resolved' && q.adviceId !== undefined && d.adviceId === q.adviceId) {
        if (decision) return fail('Ambiguous advice identity');
        const verdict = d.resolution.verdict;
        decision = { id: d.decisionId, at: e.at, verdict };
        const row = recorder.rows.find((r) => r.person === q.person && r.decision.id === d.decisionId);
        if (
          row?.startRequest &&
          (verdict === 'assented' || verdict === 'complied' || verdict === 'commanded')
        ) {
          activity = {
            id: row.startRequest.activityId,
            request: row.startRequest.id,
            askedAt: row.at,
            settled: settlements,
          };
        }
      }
      if (d.kind === 'action-settled' && activity && d.activityId === activity.id)
        settlements.push({
          at: e.at,
          requestId: d.requestId,
          disposition: d.disposition,
          ...(d.outcomeEvidenceId === undefined ? {} : { evidenceId: d.outcomeEvidenceId }),
        });
    }
  }
  return { ok: true, value: freezeData({ closed: last.at >= q.until, seen, decision, activity }) };
}
