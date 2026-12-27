/**
 * Contrastive learning from the actor's own focused, settled attempts.
 * The host names a context and supplies observations, never a successful
 * method. A cue predicts an outcome only after at least two independent
 * observations on each side, with no counterexample in the retained window.
 * A learned association can suggest one next action. It never executes it.
 */
import { cmpStr, decay } from '../core/math.ts';
import type { Cue, DeepReadonly, Id, Time } from '../run-schema.ts';
import { id } from './guard.ts';

export interface Attempt {
  context: Id;
  observedAt: Time;
  cues: readonly Cue[];
  action: Id;
  start: Time;
  end: Time;
  success: boolean;
  evidence: Id;
}
export type ProcedureQuestion = Pick<Attempt, 'context' | 'observedAt' | 'cues' | 'action'> & { at: Time };
export interface ProcedureReading {
  /** Positive for an action favoured in this context, negative for a warning. */
  support: number;
  /** Several perfect predictors remain alternatives. They cannot compound. */
  alternatives: readonly {
    cue?: Cue;
    sequence: readonly Id[];
    matching: readonly Id[];
    contrasting: readonly Id[];
  }[];
  conflict: boolean;
}
type Log = DeepReadonly<readonly Attempt[]>;
const max = 32;
function cues(data: DeepReadonly<readonly Cue[]>) {
  if (
    !Array.isArray(data) ||
    data.length === 0 ||
    data.length > 24 ||
    new Set(data.map((x) => x.cue)).size !== data.length
  )
    throw new RangeError('Invalid observed cues');
  for (const q of data) {
    id(q.cue);
    if (q.cue.length > 96 || typeof q.value !== 'string' || q.value.length < 1 || q.value.length > 128)
      throw new RangeError('Invalid cue');
  }
}
export function checkAttempts(log: Log, at: Time) {
  if (!Array.isArray(log) || log.length > max || new Set(log.map((row) => row.evidence)).size !== log.length)
    throw new RangeError('Invalid practice history');
  let end = Number.MIN_SAFE_INTEGER;
  for (const row of log) {
    for (const key of [row.context, row.action, row.evidence]) id(key);
    cues(row.cues);
    if (
      typeof row.success !== 'boolean' ||
      ![row.observedAt, row.start, row.end, at - row.observedAt].every(Number.isSafeInteger) ||
      row.observedAt > row.start ||
      row.start < end ||
      row.end <= row.start ||
      row.end > at
    )
      throw new RangeError('Invalid trial interval');
    end = row.end;
  }
}
export function appendAttempt(previous: Log, row: DeepReadonly<Attempt>): Attempt[] {
  const log = [...previous.slice(1 - max), row];
  checkAttempts(log, row.end);
  return log.map((q) => ({ ...q, cues: q.cues.map((x) => ({ ...x })) }));
}
function prefix(log: Log, n: number, q: DeepReadonly<ProcedureQuestion>) {
  const result: Id[] = [];
  let start = q.at;
  for (let i = n - 1; i >= 0 && result.length < 2; i--) {
    const before = log[i];
    if (
      !before?.success ||
      before.end !== start ||
      before.context !== q.context ||
      before.observedAt !== q.observedAt ||
      before.action === q.action
    )
      break;
    result.unshift(before.action);
    start = before.start;
  }
  return result;
}
export function inferProcedure(log: Log, q: DeepReadonly<ProcedureQuestion>): ProcedureReading {
  id(q.context);
  id(q.action);
  cues(q.cues);
  if (![q.at, q.observedAt, q.at - q.observedAt].every(Number.isSafeInteger) || q.at < q.observedAt)
    throw new RangeError('Invalid method clock');
  checkAttempts(log, q.at);
  const result: ProcedureReading = { support: 0, alternatives: [], conflict: false };
  if (log.length < 4) return result;
  const rows = log.flatMap((row, i) =>
    row.context === q.context && row.action === q.action
      ? [{ row, prior: prefix(log, i, { ...row, at: row.start }) }]
      : [],
  );
  if (rows.length < 4) return result;
  const alternatives: ProcedureReading['alternatives'][number][] = [];
  const prior = prefix(log, log.length, q);
  let direction = 0;
  function consider(sequence: Id[], cue?: Cue) {
    const yes: DeepReadonly<Attempt>[] = [];
    const no: DeepReadonly<Attempt>[] = [];
    for (const pair of rows) {
      const value = cue ? pair.row.cues.find((x) => x.cue === cue.cue)?.value : undefined;
      // Missing information cannot serve as the opposite of a measured cue.
      if (cue && value === undefined) continue;
      if (!cue && pair.prior.length < sequence.length) continue;
      const match = cue
        ? value === cue.value
        : sequence.every((v, i) => pair.prior.at(i - sequence.length) === v);
      (match ? yes : no).push(pair.row);
    }
    const success = yes[0]?.success;
    if (
      success === undefined ||
      yes.some((a) => a.success !== success) ||
      no.some((a) => a.success === success)
    )
      return;
    const weights = (set: typeof yes) => {
      const observations = new Map<Time, number>();
      for (const r of set) observations.set(r.observedAt, decay(1, q.at - r.end, 90 * 86400000));
      return observations.size < 2 ? 0 : [...observations.values()].reduce((a, b) => a + b, 0);
    };
    const n = Math.min(weights(yes), weights(no));
    if (!n) return;
    const sign = success ? 1 : -1;
    if (direction && sign !== direction) result.conflict = true;
    direction = sign;
    const amount = (0.48 * n) / (n + 2);
    if (amount > Math.abs(result.support)) result.support = sign * amount;
    alternatives.push({
      ...(cue ? { cue: { ...cue } } : {}),
      sequence: [...sequence, q.action],
      matching: yes.map((x) => x.evidence),
      contrasting: no.map((x) => x.evidence),
    });
  }
  for (let n = prior.length; n > 0; n--) consider(prior.slice(-n));
  for (const cue of q.cues.slice().sort((a, b) => cmpStr(a.cue, b.cue))) consider([], cue);
  if (result.conflict) result.support = 0;
  return { ...result, alternatives };
}
