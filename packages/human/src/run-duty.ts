/**
 * Scope: an observer's next assignment. Keep two conditional body scenarios
 * separate from the observed frequency of leaving comparable duties early.
 * Count relief, gaps and the end of observation explicitly. The host supplies
 * only contiguous periods actually witnessed by this observer. This model
 * neither infers compliance nor estimates a calibrated probability.
 */
import { preview } from './run.ts';
import { freezeData, readKernel } from './run-kernel.ts';
import type * as T from './run-schema.ts';

export type DutyObservation = {
  id: T.Id;
  person: T.PersonId;
  observer: T.PersonId;
  duty: T.Id;
  /** Fatigue the observer could see at the time the person took up the post. */
  fatigue: T.Unit;
  from: T.Time;
  until: T.Time;
  /** Last instant continuously observed. Leaving at the scheduled end counts as finishing. */
  through: T.Time;
  end: 'left' | 'relieved' | 'lost-sight' | 'finished';
};
export type DutyQuery = {
  observer: T.PersonId;
  person: T.PersonId;
  duty: T.Id;
  spans: readonly T.BodyForecastLoad[];
  observed: readonly DutyObservation[];
};
export type DutyOutlook = {
  body: Extract<T.PreviewBodyForecast, { kind: 'observer-conditional' }>;
  /** An observed frequency interval. Neither endpoint imputes a personal motive. */
  departures:
    | { kind: 'unknown'; reason: 'no-current-cue' | 'few-comparisons'; comparable: number }
    | {
        kind: 'observed';
        comparable: number;
        departed: number;
        finished: number;
        unknown: number;
        lower: T.Unit;
        upper: T.Unit;
        latestAgeMs: number;
        evidence: readonly T.Id[];
      };
};
const day = 86_400_000;
const valid = (s: string) => typeof s === 'string' && s.trim().length > 0 && s.length <= 256;

/** Compare the next shift to at least three witnessed shifts of the same length
 * and kind in the last 30 days with starting fatigue within 0.125. These
 * tolerances are engineering assumptions. One report per period. */
export function dutyOutlook(run: T.Run, q: T.DeepReadonly<DutyQuery>): T.Result<T.DeepReadonly<DutyOutlook>> {
  const fail = (message: string): T.Result<never> => ({
    ok: false,
    error: { code: 'invalid-admission', path: '$.duty', message },
  });
  if (
    !q ||
    ![q.observer, q.person, q.duty].every(valid) ||
    q.observer === q.person ||
    !Array.isArray(q.observed) ||
    q.observed.length > 64 ||
    !Array.isArray(q.spans) ||
    !q.spans.length ||
    q.spans.length > 4
  )
    return fail('Expected an observer, another person, a named duty, 1–4 loads and at most 64 observations');
  const now = readKernel(run).current.at;
  let duration = 0;
  for (const span of q.spans) {
    if (!span || !Number.isSafeInteger(span.durationMs) || span.durationMs <= 0)
      return fail('Invalid load duration');
    duration += span.durationMs;
  }
  if (!Number.isSafeInteger(now + duration) || duration > day) return fail('Invalid duty horizon');
  let last = -Infinity,
    start = -Infinity;
  const seen = new Set<string>();
  for (const r of q.observed) {
    if (
      !r ||
      !valid(r.id) ||
      seen.has(r.id) ||
      r.person !== q.person ||
      r.observer !== q.observer ||
      !valid(r.duty) ||
      !Number.isFinite(r.fatigue) ||
      r.fatigue < 0 ||
      r.fatigue > 1 ||
      ![r.from, r.until, r.through, r.until - r.from, now - r.from].every(Number.isSafeInteger) ||
      r.from <= start ||
      r.from < last ||
      r.from >= r.until ||
      r.until > now ||
      r.through < r.from ||
      r.through > r.until ||
      !['finished', 'left', 'relieved', 'lost-sight'].includes(r.end) ||
      (r.end === 'finished' && r.through !== r.until)
    )
      return fail(
        'Use unique, ordered, non-overlapping past observations by this observer about this person',
      );
    start = r.from;
    last = r.through;
    seen.add(r.id);
  }
  const answer = preview(run, {
    perspective: { kind: 'person', observer: q.observer },
    person: q.person,
    inputs: [],
    until: now + duration,
    bodyForecast: q.spans,
  });
  if (!answer.ok) return answer;
  const body = answer.value.bodyForecast;
  if (body?.kind !== 'observer-conditional') return fail('An observer forecast is required');
  const cue = body.evidence;
  if (!cue || cue.ageMs === undefined || cue.ageMs > 12 * 3_600_000 || cue.confidence < 0.12)
    return {
      ok: true,
      value: freezeData({ body, departures: { kind: 'unknown', reason: 'no-current-cue', comparable: 0 } }),
    };
  const comparisons = q.observed.filter(
    (r) =>
      r.duty === q.duty &&
      r.until - r.from === duration &&
      now - r.from <= 30 * day &&
      Math.abs(r.fatigue - cue.fatigueValue) <= 0.125,
  );
  const n = comparisons.length;
  const newest = comparisons.at(-1);
  if (n < 3 || !newest)
    return {
      ok: true,
      value: freezeData({ body, departures: { kind: 'unknown', reason: 'few-comparisons', comparable: n } }),
    };
  let departed = 0,
    finished = 0;
  for (const row of comparisons) {
    if (row.through === row.until) finished++;
    else if (row.end === 'left') departed++;
  }
  const unknown = n - departed - finished;
  return {
    ok: true,
    value: freezeData({
      body,
      departures: {
        kind: 'observed',
        comparable: n,
        departed,
        finished,
        unknown,
        lower: departed / n,
        upper: (departed + unknown) / n,
        latestAgeMs: now - newest.through,
        evidence: comparisons.map((r) => r.id),
      },
    }),
  };
}
