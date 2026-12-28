/** SCOPE: internal deterministic numerical cells. No state/RNG outside returned data.
 * DP5(4) with Shampine quartic extension; estimates are not certified global error bounds.
 * Integer-ms adaptive mesh is anchored to physical conditions, never caller targets.
 */

import { cloneData } from '../core/clone.ts';
import { dexp, dlog } from '../core/libm.ts';
import { EngineLimitError } from '../core/limit.ts';
import { random } from '../core/random.ts';
import type {
  ActorRandomCursor,
  DeepReadonly,
  HazardContinuation,
  HazardKey,
  NumericalClock,
  OwnerOutput,
  ScalarCell,
  ScalarTrajectory,
  ValidationIssue,
} from '../run-schema.ts';
export const clip = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
export const smooth = (a: number, b: number, x: number) => {
  const q = clip((x - a) / (b - a));
  return q * q * (3 - 2 * q);
};
export const LN2 = Math.LN2;
export const DAY = 86400000;
export const YEAR = 365.25 * DAY;
export function minutes(a: number, b: number): number {
  const dt = b - a;
  if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || !Number.isSafeInteger(dt) || dt < 0)
    throw new RangeError('unsupported time span');
  return dt / 60000;
}
export function output<S>(state: S, at: number): OwnerOutput<S> {
  return {
    state,
    effects: { terms: [], modifiers: [], appraisals: [] },
    events: [],
    nextBoundary: null,
    advancedThrough: at,
  };
}
export function clock(at: number, id: string, hash: string): NumericalClock {
  return { advancedThroughMs: at, conditionAnchorMs: at, conditionId: id, effectiveParametersHash: hash };
}
function allFinite(value: unknown): boolean {
  if (typeof value === 'number') return Number.isFinite(value);
  if (!value || typeof value !== 'object') return true;
  for (const child of Object.values(value as Record<string, unknown>)) {
    if (typeof child === 'number') {
      if (!Number.isFinite(child)) return false;
    } else if (child !== null && typeof child === 'object' && !allFinite(child)) return false;
  }
  return true;
}
export function validateNumbers(value: unknown, path = 'state'): ValidationIssue[] {
  if (allFinite(value)) return [];
  const out: ValidationIssue[] = [],
    keys: string[] = [];
  // The path is joined only for a reported number; a valid walk builds no strings.
  const walk = (v: unknown) => {
    if (typeof v === 'number' && !Number.isFinite(v))
      out.push({
        path: [path, ...keys].join('.'),
        code: 'invalid-schema',
        message: 'finite number required',
      });
    else if (v && typeof v === 'object')
      for (const k of Object.keys(v)) {
        keys.push(k);
        walk((v as Record<string, unknown>)[k]);
        keys.pop();
      }
  };
  walk(value);
  return out;
}
export function evaluateCell(c: DeepReadonly<ScalarCell>, at: number): number {
  const x = ((at - c.originMs) / 60000 - c.leftOffsetMinutes) / (c.rightOffsetMinutes - c.leftOffsetMinutes);
  const q = c.coefficients;
  if (q.length !== 5) throw new RangeError('invalid quartic cell');
  return (
    (((required(q[4]) * x + required(q[3])) * x + required(q[2])) * x + required(q[1])) * x + required(q[0])
  );
}
// Generated trajectories append ordered, non-overlapping cells. Select the first
// cell whose end covers the clock, preserving the earlier cell at shared ends.
function trajectoryIndex(p: DeepReadonly<ScalarTrajectory>, at: number, inclusive: boolean) {
  let lo = 0,
    hi = p.segments.length;
  while (lo < hi) {
    const mid = lo + Math.floor((hi - lo) / 2);
    const segment = required(p.segments[mid]);
    if (inclusive ? segment.to < at : segment.to <= at) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}
function trajectorySegment(p: DeepReadonly<ScalarTrajectory>, at: number, inclusive: boolean) {
  const segment = p.segments[trajectoryIndex(p, at, inclusive)];
  return segment && segment.from <= at ? segment : undefined;
}
export function scalarAt(p: DeepReadonly<ScalarTrajectory>, at: number): number {
  const s = trajectorySegment(p, at, true);
  if (!s) throw new RangeError('trajectory does not cover numerical dependency');
  return evaluateSegment(s, at);
}
/** A single owner samples nearby ticks repeatedly. Retain one cursor for
 * the duration of the projection. On a retry or rewind search the original
 * trajectory. A shared endpoint belongs to its earlier segment. */
export function scalarReader(path: DeepReadonly<ScalarTrajectory>): (at: number) => number {
  const parts = path.segments;
  let index = 0;
  let current = parts[0];
  return (at) => {
    if (current && at > current.from && at <= current.to) return evaluateSegment(current, at);
    if (current && at > current.to) {
      const next = parts[index + 1];
      if (next && at > next.from && at <= next.to) {
        index++;
        current = next;
        return evaluateSegment(next, at);
      }
    }
    index = trajectoryIndex(path, at, true);
    current = parts[index];
    if (!current || !(current.from <= at))
      throw new RangeError('trajectory does not cover numerical dependency');
    return evaluateSegment(current, at);
  };
}
function evaluateSegment(s: DeepReadonly<ScalarTrajectory>['segments'][number], at: number): number {
  const h = (at - s.from) / 60000;
  switch (s.kind) {
    case 'constant':
      return s.value;
    case 'linear':
      return s.initial + s.ratePerMinute * h;
    case 'exponential':
      return s.target + (s.initial - s.target) * dexp(-s.ratePerMinute * h);
    case 'quartic':
      return evaluateCell(s.cell, at);
  }
}
const A = [
  [],
  [1 / 5],
  [3 / 40, 9 / 40],
  [44 / 45, -56 / 15, 32 / 9],
  [19372 / 6561, -25360 / 2187, 64448 / 6561, -212 / 729],
  [9017 / 3168, -355 / 33, 46732 / 5247, 49 / 176, -5103 / 18656],
  [35 / 384, 0, 500 / 1113, 125 / 192, -2187 / 6784, 11 / 84],
];
const C = [0, 1 / 5, 3 / 10, 4 / 5, 8 / 9, 1, 1];
const E = [
  35 / 384 - 5179 / 57600,
  0,
  500 / 1113 - 7571 / 16695,
  125 / 192 - 393 / 640,
  -2187 / 6784 + 92097 / 339200,
  11 / 84 - 187 / 2100,
  -1 / 40,
];
const P = [
  [1, -8048581381 / 2820520608, 8663915743 / 2820520608, -12715105075 / 11282082432],
  [0, 0, 0, 0],
  [0, 131558114200 / 32700410799, -68118460800 / 10900136933, 87487479700 / 32700410799],
  [0, -1754552775 / 470086768, 14199869525 / 1410260304, -10690763975 / 1880347072],
  [0, 127303824393 / 49829197408, -318862633887 / 49829197408, 701980252875 / 199316789632],
  [0, -282668133 / 205662961, 2019193451 / 616988883, -1453857185 / 822651844],
  [0, 40617522 / 29380423, -110615467 / 29380423, 69997945 / 29380423],
] as const;
export function monotoneCell(c: ScalarCell): boolean {
  const q = c.coefficients;
  const at = (x: number) => q[1] + 2 * q[2] * x + 3 * q[3] * x * x + 4 * q[4] * x * x * x;
  const points = [0, 1];
  const a = 12 * q[4],
    b = 6 * q[3],
    d = 2 * q[2];
  if (a === 0) {
    if (b !== 0) points.push(-d / b);
  } else {
    const disc = b * b - 4 * a * d;
    if (disc >= 0) {
      points.push((-b + Math.sqrt(disc)) / (2 * a), (-b - Math.sqrt(disc)) / (2 * a));
    }
  }
  // A new onset can integrate to far less than 1e-15. An absolute slack alone
  // lets its quartic cross zero three times, so firstMs changes its answer when
  // asked to stop at the very crossing it found. Scale slack to the derivative.
  const scale = Math.abs(q[1]) + 2 * Math.abs(q[2]) + 3 * Math.abs(q[3]) + 4 * Math.abs(q[4]);
  const slack = Math.min(1e-15, 16 * Number.EPSILON * scale);
  return points.every((x) => x < 0 || x > 1 || at(x) >= -slack);
}
export type Derivative = (at: number, y: readonly number[]) => number[];
/**
 * The most error (scaled, as the tolerance is) that a cell at the 1 ms floor may keep. No integer-ms cell steps around a
 * kink of the forcing inside one millisecond, so refusing that cell refuses every later time. The bound is what one
 * span's fine cells may gather together anyway: 8192 evaluations are some 1170 cells of 1e-12. A kink of a rate stays
 * under it up to a slope of about 160 per minute per minute. A steeper one, or a real jump of the rate, is refused.
 */
export const FLOOR_CELL_ERROR = 1e-9;
/**
 * The error of a floor cell that ends at `values`, against 64 trapezoid steps within the same millisecond. The embedded
 * estimate compares two smooth fits and can be hundreds of times too small at a kink.
 */
function floorError(
  at: number,
  y: readonly number[],
  f: Derivative,
  values: readonly number[],
  scales: readonly number[],
): number {
  const h = 1 / 60000 / FLOOR_STEPS;
  let fine = [...y];
  for (let j = 0; j < FLOOR_STEPS; j++) {
    const a = f(at + j / FLOOR_STEPS, fine),
      b = f(
        at + (j + 1) / FLOOR_STEPS,
        fine.map((v, i) => v + h * required(a[i])),
      );
    fine = fine.map((v, i) => v + (h / 2) * (required(a[i]) + required(b[i])));
  }
  return Math.max(...fine.map((v, i) => Math.abs(v - required(values[i])) / (scales[i] ?? 1)));
}
const FLOOR_STEPS = 64;
export function integrateCell(
  at: number,
  y: readonly number[],
  widthMs: number,
  f: Derivative | { rate: (at: number) => number },
  tolerance = 1e-12,
  scales: readonly number[] = y.map(() => 1),
  monotoneIndices: readonly number[] = [],
  gate: ((values: readonly number[]) => number) | null = null,
) {
  if (typeof f !== 'function' && y.length !== 1) throw new RangeError('A time-only rate needs one integral');
  let w = Math.max(1, Math.floor(widthMs));
  if (!Number.isSafeInteger(at)) throw new RangeError('safe numerical anchor required');
  if (!Number.isSafeInteger(at + w)) w = Number.MAX_SAFE_INTEGER - at;
  if (w < 1) throw new RangeError('no supported future numerical interval');
  let calls = 0,
    floor = false;
  while (true) {
    const h = w / 60000;
    const k: number[][] = [];
    // A hazard depends on the time and previously solved forcing paths,
    // never on the trial value of its own integral. Sample the same nodes and
    // keep the same error estimate, work charge and dense extension.
    if (typeof f !== 'function') {
      for (const fraction of C) k.push([f.rate(at + fraction * w)]);
      calls += C.length;
    } else {
      for (let j = 0; j < 7; j++) {
        const row = A[j] ?? [],
          yy: number[] = [];
        for (let i = 0; i < y.length; i++) {
          let sum = 0;
          for (let l = 0; l < row.length; l++) sum += (row[l] ?? 0) * (required(k[l])[i] ?? 0);
          yy.push(required(y[i]) + h * sum);
        }
        k.push(f(at + (C[j] ?? 0) * w, yy));
        calls++;
      }
    }
    let err = -Infinity;
    for (let i = 0; i < y.length; i++) {
      let sum = 0;
      for (let j = 0; j < E.length; j++) sum += (E[j] ?? 0) * (required(k[j])[i] ?? 0);
      err = Math.max(err, Math.abs(h * sum) / (scales[i] ?? 1));
    }
    if (!Number.isFinite(err)) throw new RangeError('nonfinite numerical derivative');
    if (w === 1 && err > tolerance && err <= FLOOR_CELL_ERROR) {
      const ends = y.map((v, i) => {
        let sum = v;
        for (let l = 0; l < 4; l++)
          for (let j = 0; j < P.length; j++) sum += h * (P[j]?.[l] ?? 0) * (k[j]?.[i] ?? 0);
        return sum;
      });
      err = Math.max(err, floorError(at, y, typeof f === 'function' ? f : (t) => [f.rate(t)], ends, scales));
      calls += 2 * FLOOR_STEPS;
      floor = err <= FLOOR_CELL_ERROR;
    }
    if (err <= tolerance || floor) {
      const cells: ScalarCell[] = [];
      for (let i = 0; i < y.length; i++) {
        // Traverse each stage once for all four dense coefficients. Keep
        // the stage order and final multiply by h identical in every column.
        let first = 0,
          second = 0,
          third = 0,
          fourth = 0;
        for (let j = 0; j < P.length; j++) {
          const row = required(P[j]),
            slope = required(k[j])[i] ?? 0;
          first += row[0] * slope;
          second += row[1] * slope;
          third += row[2] * slope;
          fourth += row[3] * slope;
        }
        cells.push({
          originMs: at,
          leftOffsetMinutes: 0,
          rightOffsetMinutes: h,
          coefficients: [required(y[i]), h * first, h * second, h * third, h * fourth],
          estimatedError: err,
        });
      }
      let retry = false;
      for (const i of monotoneIndices) {
        const cell = required(cells[i]);
        if (monotoneCell(cell)) continue;
        if (w > 1) {
          retry = true;
          break;
        }
        // At the 1 ms floor only the two endpoints can be reached. Keep both
        // and interpolate the integral linearly. Still refuse a negative rate
        // or a falling integral, even at this resolution.
        const first = cell.coefficients[0];
        const delta = evaluateCell(cell, at + 1) - first;
        if (delta < 0 || k.some((sample) => required(sample[i]) < 0))
          throw new EngineLimitError('limit-exceeded: nonmonotone hazard cell');
        cells[i] = { ...cell, coefficients: [first, delta, 0, 0, 0] };
      }
      if (retry) {
        w = Math.max(1, Math.floor(w / 2));
        continue;
      }
      // The caller decides every discrete branch of its right-hand side (floor and
      // ceiling clamps, threshold gates) once, from the anchor, and `gate` names that
      // branch set. End the cell at the last millisecond whose accepted values keep the
      // anchor's branch set; a change inside the first millisecond gets one 1 ms cell,
      // the time-resolution floor, and the next anchor decides the new branch set.
      const values = cells.map((c) => evaluateCell(c, at + w));
      let cut = w;
      if (gate) {
        const g0 = gate(y),
          valuesAt = (t: number) => cells.map((c) => evaluateCell(c, t));
        if (gate(values) !== g0) {
          const crossing = firstMs(at + 1, at + w, (t) => gate(valuesAt(t)) !== g0);
          cut = Math.max(1, crossing - 1 - at);
        }
      }
      if (cut < w) {
        w = cut;
        continue;
      }
      return {
        to: at + w,
        cells,
        values,
        nextWidth: err < tolerance / 32 ? w * 2 : w,
        calls,
        error: err,
      };
    }
    if (w === 1 || calls >= 8192)
      throw new EngineLimitError('limit-exceeded: numerical cell unresolved; use shorter span');
    w = Math.max(1, Math.floor(w / 2));
  }
}
export function initialWidth(timeConstantMinutes: number): number {
  let width = 1;
  const limit = Math.max(1, (timeConstantMinutes * 60000) / 8);
  while (width * 2 <= limit) width *= 2;
  return width;
}
export function newHazard(key: HazardKey, at: number, id: string, hash: string): HazardContinuation {
  return {
    key,
    episodeOrdinal: 0,
    clock: clock(at, id, hash),
    eligibility: 'closed',
    threshold: null,
    anchorIntegral: 0,
    acceptedIntegral: 0,
    absoluteIntegralError: 0,
    acceptedThroughMs: at,
    materializedAtMs: at,
    activeIntegralCell: null,
    nextTrialWidthMinutes: 1,
    crossing: null,
    pendingEvent: null,
  };
}
export function draw(cursor: DeepReadonly<ActorRandomCursor>): { value: number; rng: ActorRandomCursor } {
  const rng: ActorRandomCursor = cloneData(cursor);
  if (
    !Number.isSafeInteger(rng.identity.uniformDraws) ||
    rng.identity.uniformDraws >= Number.MAX_SAFE_INTEGER
  )
    throw new EngineLimitError('limit-exceeded: actor random draw counter');
  const value = random(rng.words);
  rng.identity.uniformDraws++;
  return { value, rng };
}
export function arm(h: DeepReadonly<HazardContinuation>, rng: DeepReadonly<ActorRandomCursor>, at: number) {
  const d = draw(rng);
  return {
    hazard: {
      ...copyContinuation<HazardContinuation>(h),
      threshold: {
        exponentialBudget: -dlog(1 - d.value),
        drawOrdinal: d.rng.identity.uniformDraws,
        allocatedAtMs: at,
      },
      eligibility: 'positive' as const,
    },
    rng: d.rng,
  };
}
export function firstMs(lo: number, hi: number, predicate: (at: number) => boolean): number {
  while (lo < hi) {
    const m = lo + Math.floor((hi - lo) / 2);
    if (predicate(m)) hi = m;
    else lo = m + 1;
  }
  return lo;
}
/** Exact integer ceil(log2(span)) without a platform transcendental (libm rule). */
function halvingsToOneMs(span: number): number {
  let halvings = 0;
  for (let width = 1; width < span; width *= 2) halvings++;
  return halvings;
}
// The five abscissae never vary. Build their basis once, retaining the same
// multiply/divide and accumulation order for every fitted coefficient.
const QUARTIC_NODES = [0, 0.25, 0.5, 0.75, 1] as const;
const QUARTIC_BASIS = QUARTIC_NODES.map((x, j) => {
  let poly = [1],
    denominator = 1;
  for (let k = 0; k < 5; k++)
    if (k !== j) {
      const next = Array<number>(poly.length + 1).fill(0);
      for (let l = 0; l < poly.length; l++) {
        next[l] = (next[l] ?? 0) - required(QUARTIC_NODES[k]) * (poly[l] ?? 0);
        next[l + 1] = (next[l + 1] ?? 0) + (poly[l] ?? 0);
      }
      poly = next;
      denominator *= x - required(QUARTIC_NODES[k]);
    }
  return { poly, denominator };
});
/** Coefficients for samples at 0, 1/4, 1/2, 3/4 and 1. Internal numerical algebra. */
export function quarticCoefficients(values: readonly number[]): ScalarCell['coefficients'] {
  let q0 = 0,
    q1 = 0,
    q2 = 0,
    q3 = 0,
    q4 = 0;
  for (let j = 0; j < 5; j++) {
    const { poly, denominator } = required(QUARTIC_BASIS[j]);
    const y = values[j] ?? 0;
    q0 += (y * required(poly[0])) / denominator;
    q1 += (y * required(poly[1])) / denominator;
    q2 += (y * required(poly[2])) / denominator;
    q3 += (y * required(poly[3])) / denominator;
    q4 += (y * required(poly[4])) / denominator;
  }
  return [q0, q1, q2, q3, q4];
}
type SampleColumn<Row> = {
  project: (row: Row) => number;
  work: { fits: number };
  pieces: ScalarTrajectory['segments'][number][];
};
const readoutDepth = (span: number) => Math.max(20, halvingsToOneMs(span) + 1);

/** Quartic interpolation for closed readout algebra; refine by midpoint residual.
 * A kink (a clip or a max) is isolated by bisection down to the 1 ms floor, so the depth
 * limit scales with the span: 20 levels reach 1 ms only for spans up to 2^20 ms, and a
 * daily cell is hours wide. Work is bounded separately: one path fits at most 8192
 * intervals. Neither limit ever accepts a wider residual. */
export function sampledPath(
  from: number,
  to: number,
  f: (at: number) => number,
  depth = 0,
  maxDepth = readoutDepth(to - from),
  work = { fits: 0 },
  tolerance = 1e-12,
  beforeFit?: () => void,
): ScalarTrajectory['segments'] {
  const column: SampleColumn<number> = { project: (n) => n, work, pieces: [] };
  fitColumns(from, to, [column], f, tolerance, depth, maxDepth, beforeFit);
  return column.pieces;
}

/** Sample coincident paths once per time. Each path keeps its own subdivision
 * decisions, errors and work limit, exactly as if fitted in isolation. */
export function sampledColumns<Row>(
  from: number,
  to: number,
  columns: readonly ((row: Row) => number)[],
  evaluate: (at: number) => Row,
  tolerance: number,
): ScalarTrajectory['segments'][] {
  const paths = columns.map((project): SampleColumn<Row> => ({ project, work: { fits: 0 }, pieces: [] }));
  fitColumns(from, to, paths, evaluate, tolerance, 0, readoutDepth(to - from));
  return paths.map((column) => column.pieces);
}
function fitColumns<Row>(
  from: number,
  to: number,
  active: readonly SampleColumn<Row>[],
  evaluate: (at: number) => Row,
  tolerance: number,
  depth: number,
  maxDepth: number,
  beforeFit?: () => void,
): void {
  if (!active.length) return;
  if (to === from) {
    const row = evaluate(from);
    for (const { project, pieces } of active)
      pieces.push({ kind: 'constant', from, to, value: project(row) });
    return;
  }
  for (const { work } of active) {
    beforeFit?.();
    if (++work.fits > 8192) throw new EngineLimitError('limit-exceeded: readout interpolation');
  }
  const span = to - from;
  const a = evaluate(from),
    b = evaluate(from + 0.25 * span),
    c = evaluate(from + 0.5 * span),
    d = evaluate(from + 0.75 * span),
    e = evaluate(to);
  const minutes = span / 60000;
  const checks = [0.125, 0.375, 0.625, 0.875].map((x) => {
    const at = from + x * span;
    // Reconstruct the coordinate as evaluateCell does. Using x directly
    // would change rounded values near wide or fractional sample clocks.
    return { row: evaluate(at), t: (at - from) / 60000 / minutes };
  });
  const retry: SampleColumn<Row>[] = [];
  for (const column of active) {
    const project = column.project;
    const level = project(a);
    const values = [level, project(b), project(c), project(d), project(e)];
    let q = quarticCoefficients(values);
    let error = 0;
    for (const { row, t } of checks) {
      const predicted = (((q[4] * t + q[3]) * t + q[2]) * t + q[1]) * t + q[0];
      error = Math.max(error, Math.abs(project(row) - predicted));
    }
    // Large, steady stores (notably hours of sleep debt) can lose more
    // than the tolerance to cancellation in the quartic weights alone.
    // Subdivision cannot help when all nine samples are identical. Keep
    // accepted fits unchanged and require exact agreement at the checks.
    if (
      error > tolerance &&
      values.every((v) => v === level) &&
      checks.every(({ row }) => project(row) === level)
    ) {
      q = [level, 0, 0, 0, 0];
      error = 0;
    }
    if (error > tolerance && span > 1) {
      if (depth >= maxDepth) throw new EngineLimitError('limit-exceeded: readout interpolation');
      retry.push(column);
      continue;
    }
    const cell = {
      originMs: from,
      leftOffsetMinutes: 0,
      rightOffsetMinutes: minutes,
      coefficients: q,
      estimatedError: error,
    };
    column.pieces.push({ kind: 'quartic', from, to, cell });
  }
  if (retry.length) {
    const mid = from + Math.floor(span / 2);
    fitColumns(from, mid, retry, evaluate, tolerance, depth + 1, maxDepth, beforeFit);
    fitColumns(mid, to, retry, evaluate, tolerance, depth + 1, maxDepth, beforeFit);
  }
}
/** Detached data clone; DeepReadonly maps tuple arrays to readonly arrays in v3. */
export function copy<T>(value: DeepReadonly<T>): T {
  return cloneData(value) as T;
}
/** SCOPE: private proposal continuations use copy-on-write nested records. Owners
 * replace every changed clock, cell and threshold; they never mutate a shared child.
 * Public exports still detach all data. This assertion removes readonly only at
 * that internal ownership boundary, rather than recursively copying numerical cells.
 */
export function copyContinuation<T extends object>(value: DeepReadonly<T>): T {
  return { ...value } as T;
}
export function hazardIntegralAt(h: DeepReadonly<HazardContinuation>, at: number): number {
  return h.activeIntegralCell ? evaluateCell(h.activeIntegralCell, at) : h.acceptedIntegral;
}
/** A positive integral over the elapsed interval can trigger allocation even
 * if the instantaneous rate at this integer millisecond is zero. A changed
 * condition rebases the anchor and closes the old interval. Never look ahead
 * to the accepted end of a cell when revalidating an event at its prefix. */
export function positiveInterval(h: DeepReadonly<HazardContinuation>, at: number): boolean {
  return h.clock.conditionAnchorMs < at && hazardIntegralAt(h, at) > h.anchorIntegral;
}
export function advanceHazard(
  input: DeepReadonly<HazardContinuation>,
  from: number,
  to: number,
  lambda: (at: number) => number,
  coverageTo = Infinity,
  coverageAt: (at: number) => number = () => coverageTo,
): { hazard: HazardContinuation; at: number; boundary: import('../run-schema.ts').HazardBoundary | null } {
  let h = copyContinuation<HazardContinuation>(input),
    at = from,
    calls = 0,
    ownCells = 0,
    forcedCells = 0;
  // Endpoint stages and the next cell's opening sample coincide. Retain
  // only that exact time within this one proposal.
  let knownAt: number | undefined,
    knownRate = 0;
  const rate = (t: number) => {
    if (knownAt !== t) {
      knownRate = lambda(t);
      knownAt = t;
    }
    return knownRate;
  };
  // A threshold already reached needs no future quadrature cell. In particular,
  // zero-duration phase-two revalidation must still see that boundary.
  if (h.threshold && hazardIntegralAt(h, from) >= h.threshold.exponentialBudget)
    return {
      hazard: { ...h, materializedAtMs: from, clock: { ...h.clock, advancedThroughMs: from } },
      at: from,
      boundary: { key: h.key, at: from, operation: 'fire' },
    };
  if (!h.threshold && (positiveInterval(h, from) || rate(from) > 0))
    return {
      hazard: { ...h, materializedAtMs: from, clock: { ...h.clock, advancedThroughMs: from } },
      at: from,
      boundary: { key: h.key, at: from, operation: 'allocate' },
    };
  while (at < to) {
    let cell = h.activeIntegralCell,
      end = h.acceptedThroughMs;
    if (!cell || at >= end) {
      const start = cell ? end : h.clock.conditionAnchorMs;
      const trial = Math.max(1, h.nextTrialWidthMinutes * 60000),
        width = Math.min(trial, coverageAt(start) - start);
      if (width < trial) forcedCells++;
      else ownCells++;
      if (width < 1) throw new RangeError('missing canonical hazard forcing interval');
      if (start + width > coverageTo) throw new RangeError('trajectory does not cover canonical hazard cell');
      const r = integrateCell(start, [h.acceptedIntegral], width, { rate }, 1e-12, [1], [0]);
      calls += r.calls;
      if (spanBudgetExceeded(calls, ownCells, forcedCells))
        throw new EngineLimitError('limit-exceeded: hazard span');
      cell = required(r.cells[0]);
      end = r.to;
      h = {
        ...h,
        activeIntegralCell: cell,
        acceptedThroughMs: end,
        acceptedIntegral: required(r.values[0]),
        absoluteIntegralError: h.absoluteIntegralError + r.error,
        nextTrialWidthMinutes: r.nextWidth / 60000,
      };
    }
    const stop = Math.min(to, end),
      atIntegral = (t: number) => evaluateCell(required(cell), t);
    if (h.threshold && atIntegral(stop) >= h.threshold.exponentialBudget) {
      const eventAt = firstMs(at, stop, (t) => atIntegral(t) >= required(h.threshold).exponentialBudget);
      return {
        hazard: { ...h, materializedAtMs: eventAt, clock: { ...h.clock, advancedThroughMs: eventAt } },
        at: eventAt,
        boundary: { key: h.key, at: eventAt, operation: 'fire' },
      };
    }
    if (!h.threshold && atIntegral(stop) > h.anchorIntegral) {
      const eventAt = firstMs(at, stop, (t) => atIntegral(t) > h.anchorIntegral);
      return {
        hazard: { ...h, materializedAtMs: eventAt, clock: { ...h.clock, advancedThroughMs: eventAt } },
        at: eventAt,
        boundary: { key: h.key, at: eventAt, operation: 'allocate' },
      };
    }
    at = stop;
    h = {
      ...h,
      materializedAtMs: at,
      clock: { ...h.clock, advancedThroughMs: at },
      eligibility: rate(at) > 0 ? 'positive' : 'closed',
    };
    if (at === end) h = { ...h, anchorIntegral: atIntegral(end) };
  }
  return { hazard: h, at, boundary: null };
}
export function issue(path: string, message: string): ValidationIssue {
  return { path, code: 'invalid-schema', message };
}
export function numericalIssues(
  c: DeepReadonly<NumericalClock>,
  materialized: number,
  accepted: number,
): ValidationIssue[] {
  const out: ValidationIssue[] = [];
  for (const n of [c.advancedThroughMs, c.conditionAnchorMs, materialized, accepted])
    if (!Number.isSafeInteger(n)) out.push(issue('continuation.clock', 'safe integer milliseconds required'));
  if (c.conditionAnchorMs > materialized || c.advancedThroughMs !== materialized || materialized > accepted)
    out.push(issue('continuation.clock', 'incoherent continuation clocks'));
  return out;
}
export function hazardIssues(h: DeepReadonly<HazardContinuation>): ValidationIssue[] {
  // The enclosing owner checks every number in its continuation, including h.
  const out: ValidationIssue[] = [];
  if (h.anchorIntegral < 0 || h.acceptedIntegral < h.anchorIntegral || h.absoluteIntegralError < 0)
    out.push(issue('hazard.integral', 'nonnegative monotone integral required'));
  if (
    h.threshold &&
    (h.threshold.exponentialBudget < 0 ||
      !Number.isSafeInteger(h.threshold.drawOrdinal) ||
      h.threshold.drawOrdinal < 0)
  )
    out.push(issue('hazard.threshold', 'invalid budget/draw ordinal'));
  if (h.activeIntegralCell && h.activeIntegralCell.coefficients.length !== 5)
    out.push(issue('hazard.cell', 'five coefficients required'));
  if (!Number.isSafeInteger(h.episodeOrdinal) || h.episodeOrdinal < 0)
    out.push(issue('hazard.episode', 'nonnegative integer required'));
  return out;
}

export function required<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new RangeError('missing required owner datum');
  return value;
}
/**
 * Work budget for one integrated span. A cell cut short by a forcing boundary (a segment end of an upstream
 * trajectory) is bounded by that trajectory's own budget, so only cells whose width the integrator chose
 * count against `CELLS`; the call budget grows with every cell. A fixed cap on all cells failed ordinary
 * 24-hour fine steps whose needs and body paths carry several hundred segments.
 */
export const SPAN_CELLS = 1024;
export const spanBudgetExceeded = (calls: number, ownCells: number, forcedCells: number): boolean =>
  ownCells > SPAN_CELLS || calls > 8 * (SPAN_CELLS + forcedCells);
/** Canonical forcing segmentation, never the requested materialization target. */
export function nextPathBoundary(at: number, paths: readonly DeepReadonly<ScalarTrajectory>[]): number {
  let end = Infinity;
  for (const p of paths) {
    const segment = trajectorySegment(p, at, false);
    if (!segment) throw new RangeError('trajectory lacks next canonical forcing cell');
    end = Math.min(end, segment.to);
  }
  return end;
}
/** A first search locates each forcing interval. Later cells either reuse it
 * or advance to the next interval. A shared boundary belongs to the following
 * segment here, in contrast to a point sample at that same millisecond. */
export function boundaryReader(paths: readonly DeepReadonly<ScalarTrajectory>[]): (at: number) => number {
  const cursor = paths.map(() => 0);
  return (at) => {
    let end = Infinity;
    for (let i = 0; i < paths.length; i++) {
      const path = required(paths[i]);
      let index = required(cursor[i]);
      let segment = path.segments[index];
      if (segment && segment.to <= at) segment = path.segments[++index];
      if (!segment || !(segment.from <= at && at < segment.to)) {
        index = trajectoryIndex(path, at, false);
        segment = path.segments[index];
        if (!segment || !(segment.from <= at))
          throw new RangeError('trajectory lacks next canonical forcing cell');
      }
      cursor[i] = index;
      end = Math.min(end, segment.to);
    }
    return end;
  };
}
export function cellExtrema(c: DeepReadonly<ScalarCell>, from: number, to: number): number[] {
  const q = c.coefficients;
  if (q.length !== 5) throw new RangeError('invalid quartic');
  const a = 12 * required(q[4]),
    b = 6 * required(q[3]),
    d = 2 * required(q[2]);
  const duration = (c.rightOffsetMinutes - c.leftOffsetMinutes) * 60000,
    start = c.originMs + c.leftOffsetMinutes * 60000;
  const lo = (from - start) / duration,
    hi = (to - start) / duration,
    part = [lo, hi];
  if (a === 0) {
    if (b !== 0) part.push(-d / b);
  } else {
    const disc = b * b - 4 * a * d;
    if (disc >= 0) part.push((-b - Math.sqrt(disc)) / (2 * a), (-b + Math.sqrt(disc)) / (2 * a));
  }
  const breaks = part.filter((x) => x >= lo && x <= hi).sort((x, y) => x - y);
  const derivative = (x: number) =>
    required(q[1]) + 2 * required(q[2]) * x + 3 * required(q[3]) * x * x + 4 * required(q[4]) * x * x * x;
  const candidates = [...breaks];
  for (let j = 0; j < breaks.length - 1; j++) {
    let l = required(breaks[j]),
      r = required(breaks[j + 1]);
    if (derivative(l) * derivative(r) > 0) continue;
    for (let k = 0; k < 52; k++) {
      const m = (l + r) / 2;
      if (derivative(l) * derivative(m) <= 0) r = m;
      else l = m;
    }
    candidates.push((l + r) / 2);
  }
  return candidates.map((x) => start + x * duration);
}
export function maximumCell(c: DeepReadonly<ScalarCell>, from: number, to: number): number {
  return Math.max(...cellExtrema(c, from, to).map((t) => evaluateCell(c, t)));
}
export function thresholdTimes(
  c: DeepReadonly<ScalarCell>,
  from: number,
  to: number,
  threshold: number,
): number[] {
  const stops = [...new Set(cellExtrema(c, from, to))].sort((a, b) => a - b),
    roots: number[] = [];
  const f = (t: number) => evaluateCell(c, t) - threshold;
  for (const t of stops) if (f(t) === 0) roots.push(t);
  for (let j = 0; j < stops.length - 1; j++) {
    let lo = required(stops[j]),
      hi = required(stops[j + 1]);
    if (f(lo) * f(hi) >= 0) continue;
    for (let k = 0; k < 52; k++) {
      const mid = (lo + hi) / 2;
      if (f(lo) * f(mid) <= 0) hi = mid;
      else lo = mid;
    }
    roots.push((lo + hi) / 2);
  }
  return roots;
}
export function rebaseHazard(
  h: DeepReadonly<HazardContinuation>,
  at: number,
  id: string,
  hash: string,
): HazardContinuation {
  const integral = h.activeIntegralCell ? evaluateCell(h.activeIntegralCell, at) : h.acceptedIntegral;
  return {
    ...copyContinuation<HazardContinuation>(h),
    clock: clock(at, id, hash),
    anchorIntegral: integral,
    acceptedIntegral: integral,
    acceptedThroughMs: at,
    materializedAtMs: at,
    activeIntegralCell: null,
    crossing: null,
    pendingEvent: null,
  };
}
/** Hold a within-day hazard across a declared routine. The accepted cell may
 * extend past the opening. Preserve only its reached prefix and existing draw. */
export function holdHazard(
  h: DeepReadonly<HazardContinuation>,
  from: number,
  to: number,
  id: string,
  hash: string,
): HazardContinuation {
  const reached = rebaseHazard(h, from, id, hash);
  return {
    ...reached,
    clock: clock(to, id, hash),
    acceptedThroughMs: to,
    materializedAtMs: to,
    eligibility: 'closed',
  };
}
export function ageYearsAt(birthAt: number, at: number): number {
  if (!Number.isSafeInteger(birthAt) || !Number.isSafeInteger(at))
    throw new RangeError('safe authored age clocks required');
  // The difference of two safe integers is exact, or it rounds to a value outside the safe range.
  const delta = at - birthAt;
  if (!Number.isSafeInteger(delta)) throw new RangeError('unsupported age duration');
  return delta / YEAR;
}
export function addTime(at: number, durationMs: number): number {
  const end = BigInt(at) + BigInt(durationMs);
  if (end > BigInt(Number.MAX_SAFE_INTEGER) || end < -BigInt(Number.MAX_SAFE_INTEGER))
    throw new RangeError('time overflow');
  return Number(end);
}
/** Engine coefficient data are immutable, including nested arrays/part tables. */
export function freezeData<T>(value: T): DeepReadonly<T> {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freezeData(child);
    Object.freeze(value);
  }
  return value as DeepReadonly<T>;
}
