/** SCOPE: always-present body owner. Continuous engineering laws replace the 3.x
 * ordered 15-minute recurrence. Parameters are run-local; no clinical calibration.
 * See W1 METHOD-INTERFACE.md for equation provenance and numerical limits. */

import { cloneData } from '../core/clone.ts';
import { dcos, dexp, dlog } from '../core/libm.ts';
import { EngineLimitError } from '../core/limit.ts';
import { keyOf } from '../core/memo.ts';
import { maxFitnessForAge, metabolismForAge, modifiersForAge } from '../lifecourse/lifecourse.ts';
import { hashCanonical } from '../run-canonical.ts';
import type * as T from '../run-schema.ts';
import { bladderMotivation } from './bladder.ts';
import {
  DAILY_NUMERICAL_POLICY,
  dailyPolicy,
  numericalPath,
  numericalTolerance,
  numericalWidth,
} from './daily-policy.ts';
import { dozeIntensity } from './doze.ts';
import { downedAllows, readCapacities } from './injury.ts';
import {
  ageYearsAt,
  arm,
  clip,
  clock,
  copy,
  copyContinuation,
  DAY,
  draw,
  evaluateCell,
  firstMs,
  freezeData,
  hazardIntegralAt,
  hazardIssues,
  holdHazard,
  initialWidth,
  integrateCell,
  issue,
  LN2,
  maximumCell,
  minutes,
  newHazard,
  numericalIssues,
  output,
  positiveInterval,
  rebaseHazard,
  required,
  sampledColumns,
  sampledPath,
  scalarAt,
  smooth,
  thresholdTimes,
  validateNumbers,
  YEAR,
} from './span.ts';

const MINUTES_PER_DAY = 1440,
  MINUTES_PER_YEAR = 365.25 * 1440;
export const BODY_DEFAULTS = freezeData({
  /**
   * Satiety lost per minute awake at rest (adult): from 0.8 to hunger threshold 0.3 in ~10 h. Recalibrated
   * 2026-10-03 (was 0.0015, ~5.5 h): with the old pace a dawn-to-dusk fast from a full stomach reached the
   * necessity bound by mid-afternoon, which no person does; see docs/findings.md.
   */
  satietyPerMinute: 0.0008,
  /** Extra satiety loss per minute at effort 1. */
  satietyEffortPerMinute: 0.001,
  /** Hydration lost per minute awake at rest: from 0.85 to thirst threshold 0.3 in ~11 h (was 0.002, ~4.5 h). */
  hydrationPerMinute: 0.0008,
  hydrationEffortPerMinute: 0.0012,
  /** Multiplier on satiety and hydration loss while asleep. */
  sleepMetabolism: 0.5,
  /** Process S time constant awake (min): 0.2 -> ~0.75 after 16 h. */
  wakeTau: 825,
  /** Process S time constant asleep (min): 0.75 -> ~0.2 after 8 h. */
  sleepTau: 363,
  /** Sleep debt (hours) gained per hour awake with sleep pressure above debtThreshold (~16 h of wake). */
  debtPerHourAbove: 0.5,
  debtThreshold: 0.75,
  /** Sleep debt repaid (hours per hour asleep) once sleep pressure is below repayThreshold. */
  debtRepayPerHour: 0.5,
  repayThreshold: 0.2,
  maxSleepDebt: 48,
  /** Exertion target = effort * (1 - 0.5 * fitness) * exertionGain. */
  exertionGain: 1.3,
  exertionRiseHalfLife: 40,
  exertionRecoverHalfLife: 45,
  exertionRecoverHalfLifeAsleep: 25,
  /** Fatigue store: depletion per hour at full effort (× (1 - 0.5 fitness) × (1 - depletion)). */
  depletionPerHour: 0.3,
  /** Effort below which the store does not fill and recovers while awake. */
  depletionFloor: 0.3,
  /** Half-life of depletion at rest awake and asleep (minutes, divided by the life-course recovery factor). */
  depletionRestHalfLife: 8 * 60,
  depletionSleepHalfLife: 3 * 60,
  /** How much a full store adds to felt fatigue: fatigue = 1 - (1 - exertion)(1 - 0.5 s)(1 - weight × depletion). */
  depletionFatigueWeight: 1,
  /** Effort above which fitness trains. */
  trainingEffort: 0.4,
  /** Detraining half-life (min) toward fitnessFloor. */
  detrainHalfLife: 90 * MINUTES_PER_DAY,
  fitnessFloor: 0.25,
  /** Training rate relative to detraining at effort 1. */
  trainingRatio: 48,
  /** Starvation/dehydration health loss per day at satiety/hydration 0. */
  starvationPerDay: 0.06,
  dehydrationPerDay: 0.35,
  /** Health loss per day per unit illness severity. */
  illnessHealthPerDay: 0.08,
  healthRecoveryPerDay: 0.03,
  /** Rate at which an illness trend moves toward recovery (per day, per day). */
  immuneResponsePerDay: 0.15,
  minIllnessTrend: -0.3,
  /** Extra illness worsening per day under starvation, dehydration or exhaustion. */
  illnessStressPerDay: 0.1,
  /** Stored pain relaxes toward its sources with this half-life (min); lets relief act for a while. */
  painHalfLife: 20,
  maxInjuries: 16,
  maxIllnesses: 8,
  /** Weights of the sleepiness readout. */
  sleepinessPressureWeight: 0.7,
  sleepinessCircadianWeight: 0.3,
  sleepinessDebtWeight: 0.25,
  /** Fraction of the debt contribution to sleepiness that the person does not feel. */
  debtUnderperception: 0.8,
  /** Fraction of pain from long-standing injuries no longer noticed after ~3 days. */
  painAdaptation: 0.15,
  // --- fasting perception (N2b) ---
  /** Maximum fraction of hunger not felt while fasting, once adapted. */
  fastingHungerDamp: 0.35,
  /** Thirst is not damped: thirst rose during Ramadan in Fleischmann et al. 2026. */
  fastingThirstDamp: 0,
  /** Share of the maximum damping present on the first fasting day. */
  fastingOnsetShare: 0.4,
  /** Time constant (days) of the remaining adaptation (~94% by day 7). */
  fastingAdaptDays: 2.5,
  /** Damping fades out as true satiety falls from `fastingBreakthrough[1]` to `[0]`. */
  fastingBreakthrough: [0.03, 0.12],
  // --- illness and behaviour (N12) ---
  /** Satiety/hydration below which an acute illness feels the lack of fuel (graded down to underfedFull). */
  underfedFrom: 0.3,
  underfedFull: 0.1,
  /** Fraction of immune drift lost when fully underfed. */
  underfedDriftLoss: 0.4,
  /** Extra acute worsening per day when fully underfed. */
  underfedWorsenPerDay: 0.04,
  /** Effort at or below which the person counts as resting. */
  restEffort: 0.15,
  /** Extra immune drift while resting awake. */
  restDriftBonus: 0.2,
  /** Effort above which drift is lost; fraction lost at effort 1. */
  heavyEffort: 0.4,
  heavyEffortDriftLoss: 0.4,
  /** Sleep debt (hours) range over which up to `debtDriftLoss` of drift is lost. */
  debtDriftRange: [4, 16],
  debtDriftLoss: 0.3,
  // --- chronic conditions and exposures ---
  /** Half-life (min) of a chronic condition's relaxation toward its target. */
  chronicHalfLife: 5 * MINUTES_PER_DAY,
  /** Severity added to a chronic target at full sleep debt (smoothstep 0..16 h). */
  chronicDebtGain: 0.15,
  /** Severity added per unit of recent exposure load for each aggravating exposure. */
  chronicExposureGain: 0.2,
  /** Health loss per day per unit chronic severity (slow: 0.3 severity costs ~0.04 in 30 days). */
  chronicHealthPerDay: 0.004,
  /** Pain weight of a chronic condition relative to an acute one's 0.6 (largely silent). */
  chronicPainWeight: 0.1,
  maxExposures: 16,
  /** Recent load gained per exposure unit (saturating: recent += gain × amount × (1 - recent)). */
  exposureRecentGain: 0.1,
  exposureRecentHalfLife: 3 * MINUTES_PER_DAY,
  /** Cumulative dose decays very slowly (risk declines over years after cessation). */
  exposureCumulativeHalfLife: 5 * MINUTES_PER_YEAR,
  // --- contagion ---
  /** Transmission rate per contact minute at source severity 1 (60 min at severity 0.5 ≈ 11%). */
  transmissionPerMinute: 0.004,
  contractedSeverity: 0.1,
  contractedTrendPerDay: 0.15,
});

export function circadianAlertness(at: number, peakMs: number): number {
  const m = (((at % DAY) + DAY) % DAY) / 60000,
    peak = peakMs / 60000;
  const d = ((((m - (peak - 120) + 720) % 1440) + 1440) % 1440) - 720;
  return clip(0.5 + 0.5 * dcos((2 * Math.PI * (m - peak)) / 1440) - 0.12 * dexp((-d * d) / (2 * 60 * 60)));
}
type SleepAndBladder = Pick<
  T.BodyState,
  'asleep' | 'circadianPeakMs' | 'sleepPressure' | 'sleepDebtHours' | 'bladder'
>;
function readSleep(
  b: T.DeepReadonly<SleepAndBladder>,
  at: number,
  p: T.DeepReadonly<T.Effective_BODY_DEFAULTS>,
) {
  const alertness = circadianAlertness(at, b.circadianPeakMs),
    debt = p.sleepinessDebtWeight * (1 - dexp(-b.sleepDebtHours / 8));
  const sleepiness = clip(
    p.sleepinessPressureWeight * b.sleepPressure + p.sleepinessCircadianWeight * (1 - alertness) + debt,
  );
  return { alertness, debt, sleepiness };
}
function perceivedSleepiness(
  sleep: ReturnType<typeof readSleep>,
  p: T.DeepReadonly<T.Effective_BODY_DEFAULTS>,
) {
  return clip(sleep.sleepiness - p.debtUnderperception * sleep.debt);
}
export function readBody(
  b: T.DeepReadonly<T.BodyState>,
  at: number,
  p: T.DeepReadonly<T.Effective_BODY_DEFAULTS>,
  perception: T.DeepReadonly<T.BodyPerceptionContext> = { fasting: false, fastingDays: 0 },
): T.BodyReadout {
  const sleep = readSleep(b, at, p);
  const { alertness, sleepiness } = sleep;
  const fatigueOf = (s: number) =>
    clip(1 - (1 - b.exertion) * (1 - 0.5 * s) * (1 - p.depletionFatigueWeight * clip(b.depletion)));
  const fatigue = fatigueOf(sleepiness),
    capacity = b.alive
      ? clip(
          (1 - 0.5 * fatigue) *
            (1 - 0.6 * b.pain) *
            (0.4 + 0.6 * b.health) *
            (1 - 0.3 * (1 - dexp(-b.sleepDebtHours / 16))) *
            (1 - 0.2 * smooth(0.2, 0, b.satiety)),
        )
      : 0;
  const oldest = b.injuries
    .filter((i) => i.severity > 0.05)
    .reduce((a, i) => Math.max(a, (at - i.since) / 60000), 0);
  const adapt = p.painAdaptation * smooth(0, 4320, oldest);
  const fa = perception.fasting
    ? p.fastingOnsetShare +
      (1 - p.fastingOnsetShare) * (1 - dexp(-Math.max(0, perception.fastingDays) / p.fastingAdaptDays))
    : 0;
  const damp = (v: number, k: number) =>
    clip(k * fa * smooth(required(p.fastingBreakthrough[0]), required(p.fastingBreakthrough[1]), v));
  const ps = perceivedSleepiness(sleep, p);
  return {
    hunger: 1 - b.satiety,
    thirst: 1 - b.hydration,
    sleepiness,
    fatigue,
    pain: b.pain,
    capacity,
    alertness,
    perceived: {
      hunger: clip((1 - b.satiety) * (1 - damp(b.satiety, p.fastingHungerDamp))),
      thirst: clip((1 - b.hydration) * (1 - damp(b.hydration, p.fastingThirstDamp))),
      sleepiness: ps,
      fatigue: fatigueOf(ps),
      pain: clip(b.pain * (1 - adapt)),
    },
  };
}
export function bodyVector(b: T.DeepReadonly<T.BodyState>): T.BodyVector {
  return {
    satiety: b.satiety,
    hydration: b.hydration,
    sleepPressure: b.sleepPressure,
    sleepDebtHours: b.sleepDebtHours,
    fitness: b.fitness,
    exertion: b.exertion,
    depletion: b.depletion,
    health: b.health,
    pain: b.pain,
    bladderFill: b.bladder.fill,
    bladderPending: b.bladder.pending,
    injuries: b.injuries.map((i) => ({ id: i.id, severity: i.severity, bleedingPerDay: i.bleeding ?? null })),
    illnesses: b.illnesses.map((i) => ({
      id: i.id,
      severity: i.severity,
      trendPerDay: i.trendPerDay,
      baseline: i.baseline ?? null,
      chronic: i.chronic ?? false,
    })),
    exposures: Object.entries(b.exposures)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([kind, e]) => ({ kind, recent: e.recent, cumulativeDose: e.cumulative })),
  };
}
const components = [
  'satiety',
  'hydration',
  'sleep-pressure',
  'sleep-debt-hours',
  'fitness',
  'exertion',
  'depletion',
  'health',
  'pain',
  'bladder-fill',
  'bladder-pending',
] as const;
function flatten(v: T.DeepReadonly<T.BodyVector>): { keys: T.BodyFieldKey[]; values: number[] } {
  const keys: T.BodyFieldKey[] = components.map((component) => ({ component, recordId: null }));
  const values = [
    v.satiety,
    v.hydration,
    v.sleepPressure,
    v.sleepDebtHours,
    v.fitness,
    v.exertion,
    v.depletion,
    v.health,
    v.pain,
    v.bladderFill,
    v.bladderPending,
  ];
  const add = (component: T.BodyComponent, recordId: string, n: number) => {
    keys.push({ component, recordId });
    values.push(n);
  };
  for (const i of v.injuries) {
    add('injury-severity', i.id, i.severity);
    if (i.bleedingPerDay !== null) add('injury-bleeding-per-day', i.id, i.bleedingPerDay);
  }
  for (const i of v.illnesses) {
    add('illness-severity', i.id, i.severity);
    add('illness-trend-per-day', i.id, i.trendPerDay);
  }
  for (const e of v.exposures) {
    add('exposure-recent', e.kind, e.recent);
    add('exposure-cumulative-dose', e.kind, e.cumulativeDose);
  }
  return { keys, values };
}
function materialize(
  b: T.BodyState,
  keys: readonly T.DeepReadonly<T.BodyFieldKey>[],
  y: readonly number[],
): T.BodyState {
  // The span already owns a detached body. Copy the records written by the
  // numerical laws and share their read-only metadata between sample views.
  const o: T.BodyState = {
    ...b,
    doze: { ...b.doze },
    injuries: b.injuries.map((i) => ({ ...i })),
    illnesses: b.illnesses.map((i) => ({ ...i })),
    exposures: cloneData(b.exposures),
  };
  let cursor = 0;
  const get = (component: T.BodyComponent, recordId: string | null = null) => {
    // flatten emits the same sequence, except for exposures sorted by ID.
    const key = keys[cursor];
    const n =
      key?.component === component && key.recordId === recordId
        ? cursor
        : keys.findIndex((k) => k.component === component && k.recordId === recordId);
    if (n < 0) throw new RangeError('missing body component');
    cursor = n + 1;
    return y[n] ?? 0;
  };
  o.satiety = clip(get('satiety'));
  o.hydration = clip(get('hydration'));
  o.sleepPressure = clip(get('sleep-pressure'));
  o.sleepDebtHours = Math.max(0, get('sleep-debt-hours'));
  o.fitness = clip(get('fitness'));
  o.exertion = clip(get('exertion'));
  o.depletion = clip(get('depletion'));
  o.health = clip(get('health'));
  o.pain = clip(get('pain'));
  o.bladder = { fill: clip(get('bladder-fill')), pending: Math.max(0, get('bladder-pending')) };
  for (const i of o.injuries) {
    i.severity = clip(get('injury-severity', i.id));
    if (i.bleeding !== undefined) i.bleeding = Math.max(0, get('injury-bleeding-per-day', i.id));
  }
  for (const i of o.illnesses) {
    i.severity = clip(get('illness-severity', i.id));
    // The floor ends a cell at its crossing; the last millisecond may step a hair past it.
    const trend = get('illness-trend-per-day', i.id);
    i.trendPerDay = i.chronic ? trend : Math.max(BODY_DEFAULTS.minIllnessTrend, trend);
  }
  for (const [id, e] of Object.entries(o.exposures)) {
    e.recent = clip(get('exposure-recent', id));
    e.cumulative = Math.max(0, get('exposure-cumulative-dose', id));
  }
  return o;
}
function sourcePain(b: T.DeepReadonly<T.BodyState>, p: T.DeepReadonly<T.Effective_BODY_DEFAULTS>) {
  let safe = 1;
  for (const i of b.injuries) safe *= 1 - i.severity;
  for (const i of b.illnesses) safe *= 1 - (i.chronic ? p.chronicPainWeight : 0.6) * i.severity;
  safe *= 1 - 0.4 * smooth(0.15, 0, b.satiety);
  safe *= 1 - 0.5 * smooth(0.15, 0, b.hydration);
  return clip(1 - safe);
}
const storeComponents: Partial<Record<T.BodyComponent, (b: SleepAndBladder) => number>> = {
  'sleep-pressure': (b) => b.sleepPressure,
  'sleep-debt-hours': (b) => b.sleepDebtHours,
  'bladder-fill': (b) => b.bladder.fill,
  'bladder-pending': (b) => b.bladder.pending,
};
const analyticComponents: Partial<Record<T.BodyComponent, (b: T.BodyState, id: string | null) => number>> = {
  ...storeComponents,
  'exposure-recent': (b, id) => required(b.exposures[required(id)]).recent,
  'exposure-cumulative-dose': (b, id) => required(b.exposures[required(id)]).cumulative,
  'injury-bleeding-per-day': (b, id) => required(b.injuries.find((i) => i.id === id)?.bleeding),
};
const readoutNames = [
  'hunger',
  'thirst',
  'sleepiness',
  'fatigue',
  'pain',
  'capacity',
  'alertness',
  'perceived-hunger',
  'perceived-thirst',
  'perceived-sleepiness',
  'perceived-fatigue',
  'perceived-pain',
  'moving',
  'manipulation',
  'sight',
] as const;
type CellPaths = {
  fields: readonly (readonly T.ScalarTrajectory['segments'][number][] | null)[];
  readout: readonly (readonly T.ScalarTrajectory['segments'][number][])[];
};
/** What the integration of one canonical cell set leaves in the continuation. */
type CellStep = {
  anchor: T.BodyVector;
  start: number;
  end: number;
  nextTrialWidthMinutes: number;
  errors: T.BodyContinuation['errors'];
  cells: T.BodyContinuation['cells'];
  hazardCell: T.ScalarCell | null;
  calls: number;
};
/** The inputs of a step that its predecessor's identity does not carry; `premises` prints the rest. */
type CellSource = Pick<CellStep, 'anchor' | 'end' | 'nextTrialWidthMinutes' | 'errors'> & {
  premises: string;
  integral: number;
};
/** SCOPE: a probe integrates every cell up to its requested end, but only the span actually reached is kept, so the
 * next probe of an undisturbed body needs the same later cells again. Each cell set follows from the one before it
 * and never from the caller's endpoint. These tables remember, by the identity of a cell set, the one that follows
 * and the paths read from it. Every other input is compared before reuse; anything else is integrated afresh.
 * Cell records are replaced, never changed in place (see copyContinuation). This is a cache, not state. */
const followingCells = new WeakMap<object, { from: CellSource; step: CellStep }>();
const firstCells = new WeakMap<object, { anchor: string; at: number; from: CellSource; step: CellStep }>();
const pathsOfCells = new WeakMap<
  object,
  { premises: string; anchor: object; end: number; paths: CellPaths }
>();
const sameSource = (a: CellSource, b: CellSource): boolean =>
  a.premises === b.premises &&
  a.end === b.end &&
  a.nextTrialWidthMinutes === b.nextTrialWidthMinutes &&
  a.integral === b.integral;
/**
 * Components whose bound clamp the right-hand side decides at the cell anchor. Satiety
 * and hydration fall at a state-independent rate; health moves at a rate that does not
 * depend on health. Clamping them per stage would put a derivative jump inside one
 * millisecond that no integer-ms cell can resolve, so integrateCell ends the cell where
 * the branch set (`branchGate`) changes instead.
 */
const anchorClamped = new Set<T.BodyComponent>(['satiety', 'hydration', 'health']);
/** The discrete branches of `rhs` that the anchor decides: bound clamps, fed, acute. */
function branches(satiety: number, hydration: number, health: number, acute: number): number {
  return (
    (satiety <= 0 ? 1 : 0) |
    (hydration <= 0 ? 2 : 0) |
    (health <= 0 ? 4 : 0) |
    (health >= 1 ? 8 : 0) |
    (satiety > 0.3 && hydration > 0.3 ? 16 : 0) |
    (acute < 0.3 ? 32 : 0)
  );
}
const branchGate = (
  keys: readonly T.DeepReadonly<T.BodyFieldKey>[],
  base: T.DeepReadonly<T.BodyState>,
  minTrend: number,
) => {
  const at = (c: T.BodyComponent) => keys.findIndex((k) => k.component === c && k.recordId === null);
  const satiety = at('satiety'),
    hydration = at('hydration'),
    health = at('health');
  const acute = keys.flatMap((k, i) =>
    k.component === 'illness-severity' && base.illnesses.some((x) => x.id === k.recordId && !x.chronic)
      ? [i]
      : [],
  );
  const read = (v: readonly number[]) =>
    branches(
      v[satiety] ?? 0,
      v[hydration] ?? 0,
      v[health] ?? 0,
      acute.reduce((s, i) => s + clip(v[i] ?? 0), 0),
    );
  // A bound clamp the anchor already applies only zeroes motion past the bound, so
  // leaving the bound changes no branch; only arriving at one does. Masking the
  // anchor's held bounds keeps a slow departure from cutting millisecond cells.
  const held = branches(
    base.satiety,
    base.hydration,
    base.health,
    base.illnesses.filter((i) => !i.chronic).reduce((s, i) => s + i.severity, 0),
  );
  const mask = ~(held & 15);
  // An illness trend held at its floor is a bound clamp too: one digit per acute trend, arrivals only.
  const trends = keys.flatMap((k, i) =>
    k.component === 'illness-trend-per-day'
      ? [{ i, held: (base.illnesses.find((x) => x.id === k.recordId)?.trendPerDay ?? 0) <= minTrend }]
      : [],
  );
  return (v: readonly number[]) => {
    let code = read(v) & mask,
      digit = 64;
    for (const t of trends) {
      if (!t.held && (v[t.i] ?? 0) <= minTrend) code += digit;
      digit *= 2;
    }
    return code;
  };
};
function exactStores(
  b: SleepAndBladder,
  base: T.DeepReadonly<T.BodyVector>,
  t: number,
  ctx: T.DeepReadonly<T.BodyKernelSpan>,
): SleepAndBladder {
  const p = ctx.effective.builtins.BODY_DEFAULTS,
    e = ctx.effective.builtins.ENVIRONMENT_DEFAULTS,
    q = ctx.effective.builtins.BLADDER_DEFAULTS;
  const tau = b.asleep
    ? p.sleepTau * (1 + e.coldSleep * (ctx.environment.cold ?? 0))
    : p.wakeTau * (1 - e.darkWake * (ctx.environment.dark ?? 0));
  const s0 = base.sleepPressure;
  b.sleepPressure = b.asleep ? s0 * dexp(-t / tau) : 1 - (1 - s0) * dexp(-t / tau);
  if (b.asleep) {
    const crossing = s0 <= p.repayThreshold ? 0 : tau * dlog(s0 / p.repayThreshold);
    b.sleepDebtHours = Math.max(
      0,
      base.sleepDebtHours - (p.debtRepayPerHour * Math.max(0, t - crossing)) / 60,
    );
  } else {
    const crossing = s0 >= p.debtThreshold ? 0 : tau * dlog((1 - s0) / (1 - p.debtThreshold));
    b.sleepDebtHours = Math.min(
      p.maxSleepDebt,
      base.sleepDebtHours + (p.debtPerHourAbove * Math.max(0, t - crossing)) / 60,
    );
  }
  b.bladder.pending = base.bladderPending * dexp((-LN2 * t) / q.halfLife);
  b.bladder.fill = clip(base.bladderFill + q.basePerMinute * t + base.bladderPending - b.bladder.pending);
  return b;
}
function exactState(
  b: T.BodyState,
  base: T.DeepReadonly<T.BodyVector>,
  start: number,
  at: number,
  ctx: T.DeepReadonly<T.BodyKernelSpan>,
): T.BodyState {
  const t = (at - start) / 60000,
    p = ctx.effective.builtins.BODY_DEFAULTS;
  const age = ageYearsAt(ctx.life.birthAt, start) + (at - start) / YEAR;
  b.fitness = Math.min(b.fitness, maxFitnessForAge(age, ctx.effective.builtins.LIFE_DEFAULTS));
  exactStores(b, base, t, ctx);
  for (const i of b.injuries) {
    const x = base.injuries.find((x) => x.id === i.id);
    if (x?.bleedingPerDay !== null && x?.bleedingPerDay !== undefined)
      i.bleeding =
        x.bleedingPerDay *
        dexp(
          (-LN2 * t) /
            (i.tendedAt === undefined
              ? ctx.effective.builtins.INJURY_DEFAULTS.clotHalfLife
              : ctx.effective.builtins.INJURY_DEFAULTS.tendedClotHalfLife),
        );
  }
  for (const [kind, x] of Object.entries(b.exposures)) {
    const a = base.exposures.find((x) => x.kind === kind);
    if (a) {
      x.recent = a.recent * dexp((-LN2 * t) / p.exposureRecentHalfLife);
      x.cumulative = a.cumulativeDose * dexp((-LN2 * t) / p.exposureCumulativeHalfLife);
    }
  }
  return b;
}
/** Interpolation and boundary searches in one canonical cell can share
 * read-only samples. The retained state always gets a fresh bodyAt(stop). */
function cellReader(
  source: T.BodyState,
  keys: readonly T.BodyFieldKey[],
  cells: readonly T.DeepReadonly<T.ScalarCell>[],
  base: T.DeepReadonly<T.BodyVector>,
  start: number,
  end: number,
  ctx: T.DeepReadonly<T.BodyKernelSpan>,
) {
  type Sample = {
    at: number;
    body?: T.BodyState;
    stores?: SleepAndBladder;
    sleep?: ReturnType<typeof readSleep>;
    readout?: T.BodyReadout;
    capacities?: ReturnType<typeof readCapacities>;
  };
  const samples = new Map<number, Sample>();
  const sample = (at: number) => {
    let row = samples.get(at);
    if (!row) {
      row = { at };
      samples.set(at, row);
    }
    return row;
  };
  const bodyAt = (at: number) =>
    exactState(
      materialize(
        source,
        keys,
        cells.map((cell) => evaluateCell(cell, at)),
      ),
      base,
      start,
      at,
      ctx,
    );
  const body = (row: Sample) => (row.body ??= bodyAt(row.at));
  const viewAt = (at: number) => body(sample(at));
  const buildPaths = (): CellPaths => {
    const p = ctx.effective.builtins.BODY_DEFAULTS;
    const fixedCapacity = source.injuries.length ? undefined : readCapacities(source);
    // After other fields meet tolerance, sleep and bladder need no numerical
    // body or record copies. They use the same analytic law as exactState.
    const stores = (row: Sample) => {
      if (row.body) return row.body;
      row.stores ??= exactStores(
        {
          asleep: source.asleep,
          circadianPeakMs: source.circadianPeakMs,
          sleepPressure: 0,
          sleepDebtHours: 0,
          bladder: { fill: 0, pending: 0 },
        },
        base,
        (row.at - start) / 60000,
        ctx,
      );
      return row.stores;
    };
    const sleep = (row: Sample) => (row.sleep ??= readSleep(stores(row), row.at, p));
    const read = (row: Sample) => (row.readout ??= readBody(body(row), row.at, p, ctx.perception));
    type Name = (typeof readoutNames)[number];
    type Column = (row: Sample) => number;
    const project = (name: Name): Column => {
      if (name === 'moving' || name === 'manipulation' || name === 'sight')
        return (row) => {
          row.capacities ??= fixedCapacity ?? readCapacities(body(row));
          return row.capacities[name];
        };
      if (name === 'sleepiness' || name === 'alertness')
        return (row) => row.readout?.[name] ?? sleep(row)[name];
      if (name === 'perceived-sleepiness')
        return (row) => row.readout?.perceived.sleepiness ?? perceivedSleepiness(sleep(row), p);
      if (name.startsWith('perceived-')) {
        const field = name.slice(10) as keyof T.BodyReadout['perceived'];
        return (row) => read(row).perceived[field];
      }
      return (row) => read(row)[name as Exclude<keyof T.BodyReadout, 'perceived'>];
    };
    const columns: Column[] = [];
    const indices: Partial<Record<Name, number>> = {};
    const readout = readoutNames.map((name) => {
      // These clipped source laws coincide over the entire cell.
      if (!ctx.perception.fasting && name === 'perceived-hunger') name = 'hunger';
      if (!ctx.perception.fasting && name === 'perceived-thirst') name = 'thirst';
      if (fixedCapacity && name === 'perceived-pain') name = 'pain';
      if (fixedCapacity && (name === 'manipulation' || name === 'sight')) name = 'moving';
      indices[name] ??= columns.push(project(name)) - 1;
      return required(indices[name]);
    });
    const fields = keys.map(({ component, recordId }) => {
      const store = storeComponents[component];
      if (store) return columns.push((row) => store(stores(row))) - 1;
      const field = analyticComponents[component];
      return field ? columns.push((row) => field(body(row), recordId)) - 1 : null;
    });
    const paths = sampledColumns(start, end, columns, sample, numericalTolerance(ctx.fidelity));
    return {
      fields: fields.map((i) => (i === null ? null : required(paths[i]))),
      readout: readout.map((i) => required(paths[i])),
    };
  };
  return { bodyAt, viewAt, buildPaths };
}
const trainingRate = (effort: number, kd: number, p: T.DeepReadonly<T.Effective_BODY_DEFAULTS>) =>
  effort > p.trainingEffort ? (kd * p.trainingRatio * (effort - p.trainingEffort)) / 0.6 : 0;
function rhs(
  base: T.BodyState,
  keys: readonly T.BodyFieldKey[],
  ctx: T.DeepReadonly<T.BodyKernelSpan>,
  start: number,
  budget?: ProjectionBudget,
) {
  const P = ctx.effective.builtins.BODY_DEFAULTS,
    I = ctx.effective.builtins.INJURY_DEFAULTS,
    B = ctx.effective.builtins.BLADDER_DEFAULTS,
    E = ctx.effective.builtins.ENVIRONMENT_DEFAULTS;
  const vector = bodyVector(base),
    age = ageYearsAt(ctx.life.birthAt, start),
    fed = base.satiety > 0.3 && base.hydration > 0.3,
    acuteGate = base.illnesses.filter((i) => !i.chronic).reduce((s, i) => s + i.severity, 0) < 0.3;
  // Posture, stimulation and eligibility remain fixed until a physical boundary.
  const canDoze =
    dozeIntensity(
      1,
      base.doze.context,
      base.alive && !base.asleep && !base.downed,
      ctx.effective.builtins.DOZE_DEFAULTS,
      ctx.effective.doze.hazardScale,
    ) > 0;
  return (at: number, y: readonly number[]) => {
    budget?.debit('rhs');
    const b = exactState(materialize(base, keys, y), vector, start, at, ctx),
      mods = modifiersForAge(age + (at - start) / YEAR, ctx.effective.builtins.LIFE_DEFAULTS);
    const cold = ctx.environment.cold ?? 0,
      dark = ctx.environment.dark ?? 0;
    const effort = b.asleep ? 0 : clip(ctx.load.effort),
      recovery = Math.max(0.05, mods.recovery);
    const pregnancy =
      ctx.pregnancy && at - ctx.pregnancy.conceivedAt >= 13 * 7 * DAY
        ? ctx.effective.builtins.FAMILY_DEFAULTS.pregnancyMetabolism
        : 1;
    const meta =
      (b.asleep ? P.sleepMetabolism : 1) * mods.metabolism * (1 + E.coldMetabolism * cold) * pregnancy;
    const tau = b.asleep ? P.sleepTau * (1 + E.coldSleep * cold) : P.wakeTau * (1 - E.darkWake * dark);
    const starve = clip((0.1 - b.satiety) / 0.1),
      dry = clip((0.1 - b.hydration) / 0.1),
      exhausted = Math.max(smooth(0.8, 1, b.exertion), smooth(16, 32, b.sleepDebtHours));
    const underfed = smooth(P.underfedFrom, P.underfedFull, Math.min(b.satiety, b.hydration)),
      stress = Math.max(starve, dry, exhausted);
    const target = clip(effort * (1 - 0.5 * b.fitness) * P.exertionGain);
    const half =
      target > b.exertion
        ? P.exertionRiseHalfLife
        : ((b.asleep ? P.exertionRecoverHalfLifeAsleep : P.exertionRecoverHalfLife) *
            (1 + E.coldRecovery * cold)) /
          recovery;
    const kd = LN2 / P.detrainHalfLife,
      kt = trainingRate(effort, kd, P);
    const acute = b.illnesses.filter((i) => !i.chronic).reduce((s, i) => s + i.severity, 0),
      chronic = b.illnesses.filter((i) => i.chronic).reduce((s, i) => s + i.severity, 0);
    const derivative = (key: T.BodyFieldKey): number => {
      const id = key.recordId;
      switch (key.component) {
        case 'satiety':
          return -meta * (P.satietyPerMinute + P.satietyEffortPerMinute * effort);
        case 'hydration':
          return -meta * (P.hydrationPerMinute + P.hydrationEffortPerMinute * effort);
        case 'sleep-pressure':
          return (b.asleep ? -b.sleepPressure : 1 - b.sleepPressure) / tau;
        case 'sleep-debt-hours':
          return b.asleep
            ? b.sleepPressure < P.repayThreshold
              ? -P.debtRepayPerHour / 60
              : 0
            : b.sleepPressure > P.debtThreshold
              ? P.debtPerHourAbove / 60
              : 0;
        case 'fitness': {
          const normal =
            -kd * (b.fitness - Math.min(P.fitnessFloor, mods.maxFitness)) +
            kt * (mods.maxFitness - b.fitness);
          const age = mods.ageYears;
          const q = clip(age / 20);
          const limitRate =
            age < 20
              ? (0.7 * 6 * q * (1 - q)) / (20 * (YEAR / 60000))
              : age > ctx.effective.builtins.LIFE_DEFAULTS.fitnessPlateauEnd && mods.maxFitness > 0.15
                ? -ctx.effective.builtins.LIFE_DEFAULTS.fitnessDeclinePerYear / (YEAR / 60000)
                : 0;
          return b.fitness >= mods.maxFitness ? Math.min(normal, limitRate) : normal;
        }
        case 'exertion':
          return (LN2 * (target - b.exertion)) / half;
        case 'depletion': {
          // Assumption for game time: full focus fills 3% of the remaining store per hour.
          // Low-effort work still recovers at the existing awake rest half-life; sleep has no focus load.
          const focusLoad = b.asleep ? 0 : (0.03 * clip(ctx.load.focus) * (1 - b.depletion)) / 60;
          const physical =
            effort > P.depletionFloor
              ? (((P.depletionPerHour * (effort - P.depletionFloor)) / (1 - P.depletionFloor)) *
                  (1 - 0.5 * b.fitness) *
                  (1 - b.depletion)) /
                60
              : (-LN2 * b.depletion) /
                ((b.asleep ? P.depletionSleepHalfLife : P.depletionRestHalfLife) / recovery);
          return physical + focusLoad;
        }
        case 'health':
          return (
            ((fed && acuteGate ? P.healthRecoveryPerDay * recovery * (b.asleep ? 1.5 : 1) : 0) -
              P.starvationPerDay * starve -
              P.dehydrationPerDay * dry -
              P.illnessHealthPerDay * acute -
              P.chronicHealthPerDay * chronic -
              b.injuries.reduce((s, i) => s + (i.bleeding ?? 0), 0)) /
            1440
          );
        case 'pain':
          return (LN2 * (sourcePain(b, P) - b.pain)) / P.painHalfLife;
        case 'bladder-fill':
          return B.basePerMinute + (LN2 * b.bladder.pending) / B.halfLife;
        case 'bladder-pending':
          return (-LN2 * b.bladder.pending) / B.halfLife;
        case 'injury-severity': {
          const i = b.injuries.find((i) => i.id === id);
          return i
            ? (-i.healRatePerDay *
                recovery *
                (b.asleep ? 1.5 : 1) *
                (fed ? 1 : 0.5) *
                (1 - 0.5 * exhausted) *
                (i.tendedAt === undefined ? 1 : I.tendedHeal)) /
                1440
            : 0;
        }
        case 'injury-bleeding-per-day': {
          const i = b.injuries.find((i) => i.id === id);
          return i
            ? (-LN2 * (i.bleeding ?? 0)) / (i.tendedAt === undefined ? I.clotHalfLife : I.tendedClotHalfLife)
            : 0;
        }
        case 'illness-trend-per-day': {
          const i = b.illnesses.find((i) => i.id === id),
            anchorTrend = base.illnesses.find((x) => x.id === id)?.trendPerDay;
          // The trend floor is decided at the cell anchor, like the other bound clamps.
          if (!i || i.chronic || (anchorTrend ?? i.trendPerDay) <= P.minIllnessTrend) return 0;
          const behaviour =
            (!b.asleep && effort <= P.restEffort ? 1 + P.restDriftBonus : 1) *
            (1 - P.underfedDriftLoss * underfed) *
            (1 - P.heavyEffortDriftLoss * clip((effort - P.heavyEffort) / (1 - P.heavyEffort))) *
            (1 -
              P.debtDriftLoss *
                smooth(required(P.debtDriftRange[0]), required(P.debtDriftRange[1]), b.sleepDebtHours));
          return (
            (-P.immuneResponsePerDay * recovery * (1 - 0.7 * stress) * (b.asleep ? 1.3 : 1) * behaviour) /
            1440
          );
        }
        case 'illness-severity': {
          const i = b.illnesses.find((i) => i.id === id);
          if (!i) return 0;
          if (i.chronic) {
            const q = clip(
              (i.baseline ?? i.severity) +
                P.chronicDebtGain * smooth(0, 16, b.sleepDebtHours) +
                P.chronicExposureGain *
                  (i.aggravatedBy ?? []).reduce((s, k) => s + (b.exposures[k]?.recent ?? 0), 0),
            );
            return (LN2 * (q - i.severity)) / P.chronicHalfLife + i.trendPerDay / 1440;
          }
          return (i.trendPerDay + P.illnessStressPerDay * stress + P.underfedWorsenPerDay * underfed) / 1440;
        }
        case 'exposure-recent':
          return (-LN2 * (b.exposures[id ?? '']?.recent ?? 0)) / P.exposureRecentHalfLife;
        case 'exposure-cumulative-dose':
          return (-LN2 * (b.exposures[id ?? '']?.cumulative ?? 0)) / P.exposureCumulativeHalfLife;
      }
    };
    const d = keys.map((k, j) => {
      if (analyticComponents[k.component]) return 0;
      let v = derivative(k);
      // Anchor-clamped components take their bound clamp from the anchor (see
      // `anchorClamped`); integrateCell ends the cell at the crossing.
      const raw = anchorClamped.has(k.component)
        ? k.component === 'satiety'
          ? base.satiety
          : k.component === 'hydration'
            ? base.hydration
            : base.health
        : k.component === 'illness-trend-per-day'
          ? (base.illnesses.find((x) => x.id === k.recordId)?.trendPerDay ?? y[j] ?? 0)
          : (y[j] ?? 0);
      const unbounded = [
        'illness-trend-per-day',
        'injury-bleeding-per-day',
        'exposure-cumulative-dose',
        'bladder-pending',
        'sleep-debt-hours',
      ].includes(k.component);
      const lo = k.component === 'illness-trend-per-day' ? P.minIllnessTrend : 0;
      const hi =
        k.component === 'sleep-debt-hours'
          ? P.maxSleepDebt
          : k.component === 'bladder-pending'
            ? B.maxPending
            : unbounded
              ? Infinity
              : 1;
      if ((raw <= lo && v < 0) || (raw >= hi && v > 0)) v = 0;
      return v;
    });
    budget?.debit('reads');
    d.push(
      canDoze
        ? dozeIntensity(
            readSleep(b, at, P).sleepiness,
            b.doze.context,
            b.alive && !b.asleep && !b.downed,
            ctx.effective.builtins.DOZE_DEFAULTS,
            ctx.effective.doze.hazardScale,
          )
        : 0,
    );
    return d;
  };
}
// A local analytic upper bound prevents a narrow positive doze window from being
// discarded merely because all Runge–Kutta samples were closed. This is local
// branch isolation, not a global error certificate.
function possibleDoze(
  base: T.BodyState,
  start: number,
  end: number,
  ctx: T.DeepReadonly<T.BodyKernelSpan>,
): boolean {
  const p = ctx.effective.builtins.BODY_DEFAULTS,
    d = ctx.effective.builtins.DOZE_DEFAULTS;
  if (
    !base.alive ||
    base.asleep ||
    base.downed ||
    base.doze.context.posture === 'upright' ||
    base.doze.context.stimulation >= d.stimulation
  )
    return false;
  const v = bodyVector(base),
    a = readBody(base, start, p),
    b = readBody(exactState(copy<T.BodyState>(base), v, start, end, ctx), end, p);
  const phase = (((start - base.circadianPeakMs) % DAY) + DAY) % DAY;
  const width = end - start;
  const c0 = dcos((2 * Math.PI * phase) / DAY),
    c1 = dcos((2 * Math.PI * (phase + width)) / DAY);
  const nextTrough = phase <= DAY / 2 ? DAY / 2 - phase : DAY * 1.5 - phase;
  const minCos = width >= DAY || nextTrough <= width ? -1 : Math.min(c0, c1);
  const dip = (((base.circadianPeakMs - 120 * 60000) % DAY) + DAY) % DAY;
  const dayStart = start - (((start % DAY) + DAY) % DAY);
  let distance = Infinity;
  for (const shift of [-1, 0, 1, 2]) {
    const center = dayStart + dip + shift * DAY;
    distance = Math.min(distance, center < start ? start - center : center > end ? center - end : 0);
  }
  const minimumAlert = clip(
    0.5 + 0.5 * minCos - 0.12 * dexp((-distance * distance) / (2 * 3600000 * 3600000)),
  );
  const last = exactState(copy<T.BodyState>(base), v, start, end, ctx);
  const upper = clip(
    p.sleepinessPressureWeight * Math.max(base.sleepPressure, last.sleepPressure) +
      p.sleepinessCircadianWeight * (1 - minimumAlert) +
      p.sleepinessDebtWeight * (1 - dexp(-Math.max(base.sleepDebtHours, last.sleepDebtHours) / 8)),
  );
  return upper > d.sleepiness || a.sleepiness > d.sleepiness || b.sleepiness > d.sleepiness;
}
function continuation(
  b: T.DeepReadonly<T.BodyState>,
  at: number,
  id: string,
  hash: string,
): T.BodyContinuation {
  return {
    clock: clock(at, id, hash),
    anchor: bodyVector(b),
    acceptedThroughMs: at,
    materializedAtMs: at,
    nextTrialWidthMinutes: initialWidth(20) / 60000,
    cells: [],
    errors: [],
    circadian: { epochMs: 0, peakOffsetMs: b.circadianPeakMs },
    sleep: {
      asleep: b.asleep,
      sinceMs: b.since,
      dozeSinceMs: b.doze.since ?? null,
      lastSleep: b.lastSleep ? { fromMs: b.lastSleep.from, toMs: b.lastSleep.to } : null,
    },
    clipping: [],
    pendingRoots: [],
  };
}
function init(
  input: T.DeepReadonly<T.InitialBody>,
  c: T.DeepReadonly<Pick<T.BodyKernelFrame, 'person' | 'at' | 'effectiveParametersHash'>>,
): ReturnType<T.BodyOwner['initialize']> {
  const b: T.BodyState = {
    satiety: input.satiety,
    hydration: input.hydration,
    sleepPressure: input.sleepPressure,
    exertion: input.exertion,
    fitness: input.fitness,
    health: input.health,
    pain: input.pain,
    sleepDebtHours: input.sleepDebtHours,
    depletion: input.depletion,
    circadianPeakMs: input.circadianPeakMs,
    asleep: input.asleep,
    since: input.since,
    alive: input.health > 0,
    nextId: 0,
    doze: cloneData(input.doze),
    bladder: cloneData(input.bladder),
    injuries: cloneData(input.injuries) as T.Injury[],
    illnesses: cloneData(input.illnesses) as T.Illness[],
    exposures: Object.fromEntries(
      input.exposures.map((e) => [e.agent, { recent: e.recent, cumulative: e.cumulative, lastAt: e.lastAt }]),
    ),
  };
  if (input.downed) b.downed = cloneData(input.downed);
  for (const i of b.illnesses) if (i.chronic && i.baseline === undefined) i.baseline = i.severity;
  const id = `body:${c.person}:${c.at}`;
  const d: T.DozeContinuation = {
    hazard: newHazard({ kind: 'doze', channelId: 'onset' }, c.at, id, c.effectiveParametersHash),
    context: { ...b.doze.context, basis: 'authored', atMs: b.doze.basis.at, conditionId: id },
  };
  return {
    state: b,
    continuation: continuation(b, c.at, id, c.effectiveParametersHash),
    dozeContinuation: d,
  };
}
/** Satiety and hydration loss per minute at `at`: the rhs law without its floor clamp. */
function floorRates(
  b: T.DeepReadonly<T.BodyState>,
  at: number,
  ctx: T.DeepReadonly<T.BodyKernelSpan>,
  upperBound = false,
) {
  const P = ctx.effective.builtins.BODY_DEFAULTS,
    E = ctx.effective.builtins.ENVIRONMENT_DEFAULTS;
  // Metabolism decreases from 1.5 at birth. A pregnancy can enter its
  // higher-load interval partway through a numerical cell.
  const metabolism = upperBound
    ? 1.5
    : metabolismForAge(ageYearsAt(ctx.life.birthAt, Math.floor(at)) + (at - Math.floor(at)) / YEAR);
  const effort = b.asleep ? 0 : clip(ctx.load.effort);
  const pregnancy = upperBound
    ? Math.max(1, ctx.effective.builtins.FAMILY_DEFAULTS.pregnancyMetabolism)
    : ctx.pregnancy && at - ctx.pregnancy.conceivedAt >= 13 * 7 * DAY
      ? ctx.effective.builtins.FAMILY_DEFAULTS.pregnancyMetabolism
      : 1;
  const meta =
    (b.asleep ? P.sleepMetabolism : 1) *
    metabolism *
    (1 + E.coldMetabolism * (ctx.environment.cold ?? 0)) *
    pregnancy;
  return {
    satiety: meta * (P.satietyPerMinute + P.satietyEffortPerMinute * effort),
    hydration: meta * (P.hydrationPerMinute + P.hydrationEffortPerMinute * effort),
  };
}
/** Engineering law at the 1 ms time resolution: a store that would empty within the
 * next 2 ms of decline empties now. This drops at most 2 ms of loss (about 3e-8 at
 * default rates) so the emptying lands on an integer millisecond and starts a new
 * condition, instead of a sub-millisecond kink that no cell or readout can fit. */
function floorsDue(b: T.DeepReadonly<T.BodyState>, at: number, ctx: T.DeepReadonly<T.BodyKernelSpan>) {
  if (!b.alive) return [];
  const rates = floorRates(b, at, ctx);
  return (['satiety', 'hydration'] as const).filter((k) => b[k] > 0 && b[k] <= (2 * rates[k]) / 60000);
}
function snapFloors(b: T.BodyState, at: number, ctx: T.DeepReadonly<T.BodyKernelSpan>): void {
  for (const k of floorsDue(b, at, ctx)) b[k] = 0;
}
function eventPredicate(b: T.DeepReadonly<T.BodyState>, ctx: T.DeepReadonly<T.BodyKernelSpan>): boolean {
  const p = ctx.effective.builtins;
  return (
    b.health <= 0 ||
    floorsDue(b, ctx.to, ctx).length > 0 ||
    b.injuries.some(
      (i) => i.severity <= 0.001 || (i.bleeding !== undefined && i.bleeding <= p.INJURY_DEFAULTS.bleedStops),
    ) ||
    b.illnesses.some((i) => !i.chronic && i.severity <= 0.001 && i.trendPerDay <= 0) ||
    Object.values(b.exposures).some((e) => e.recent < 0.001 && e.cumulative < 0.001) ||
    (!b.downed &&
      (b.health < ctx.effective.fixedPriors.downing.health ||
        readCapacities(b).moving < ctx.effective.fixedPriors.downing.moving)) ||
    !!(
      b.downed &&
      (b.downed.until !== undefined
        ? b.downed.until <= ctx.to
        : (b.downed.reason === 'health' || b.downed.reason === 'capacity') &&
          b.health >= ctx.effective.fixedPriors.downing.health + p.INJURY_DEFAULTS.standMargin &&
          readCapacities(b).moving >=
            ctx.effective.fixedPriors.downing.moving + p.INJURY_DEFAULTS.standMargin)
    )
  );
}
function applyPhysical(
  b: T.BodyState,
  at: number,
  ctx: T.DeepReadonly<Pick<T.BodyKernelSpan, 'effective'>>,
): T.EventData[] {
  const e: T.EventData[] = [];
  const emit = (change: T.BodyChange) => e.push({ kind: 'body-change', change });
  if (b.health <= 0 && b.alive) {
    b.alive = false;
    b.asleep = false;
    delete b.doze.since;
    emit({ kind: 'died', discoveredAt: at });
  }
  b.injuries = b.injuries.filter((i) => i.severity > 0.001);
  for (const i of b.injuries)
    if (i.bleeding !== undefined && i.bleeding <= ctx.effective.builtins.INJURY_DEFAULTS.bleedStops)
      delete i.bleeding;
  b.illnesses = b.illnesses.filter((i) => i.chronic || i.severity > 0.001 || i.trendPerDay > 0);
  for (const [k, v] of Object.entries(b.exposures))
    if (v.recent < 0.001 && v.cumulative < 0.001) delete b.exposures[k];
  if (b.alive && !b.downed) {
    const reason =
      b.health < ctx.effective.fixedPriors.downing.health
        ? 'health'
        : readCapacities(b).moving < ctx.effective.fixedPriors.downing.moving
          ? 'capacity'
          : null;
    if (reason) {
      b.downed = { since: at, reason };
      emit({ kind: 'downed', since: at, reason });
    }
  } else if (
    b.alive &&
    b.downed &&
    ((b.downed.until !== undefined && b.downed.until <= at) ||
      ((b.downed.reason === 'health' || b.downed.reason === 'capacity') &&
        b.health >= ctx.effective.fixedPriors.downing.health + 0.05 &&
        readCapacities(b).moving >= ctx.effective.fixedPriors.downing.moving + 0.05))
  ) {
    const ended = { from: b.downed.since, to: at };
    b.lastDowned = ended;
    delete b.downed;
    emit({ kind: 'stood', ended });
  }
  return e;
}
function firstPhysicalBoundary(
  at: number,
  stop: number,
  cells: readonly T.ScalarCell[],
  keys: readonly T.BodyFieldKey[],
  base: T.DeepReadonly<T.BodyState>,
  bodyAt: (t: number) => T.BodyState,
  ctx: T.DeepReadonly<T.BodyKernelSpan>,
): number | null {
  // With no records to remove and intact mobility, only health and the two
  // store floors can trigger eventPredicate. Bound each whole dense cell before
  // materializing it at several sample clocks. A loose bound just falls through.
  const limits = ctx.effective.fixedPriors.downing;
  if (
    base.alive &&
    !base.downed &&
    limits.moving <= 1 &&
    limits.health < 1 &&
    base.injuries.length === 0 &&
    base.illnesses.length === 0 &&
    Object.keys(base.exposures).length === 0
  ) {
    const rates = floorRates(base, at, ctx, true);
    const clear = (component: 'health' | 'satiety' | 'hydration', floor: number) => {
      const c = cells[keys.findIndex((k) => k.component === component && k.recordId === null)];
      if (
        c?.leftOffsetMinutes !== 0 ||
        c.originMs > at ||
        !(c.rightOffsetMinutes > 0) ||
        (stop - c.originMs) / 60000 > c.rightOffsetMinutes ||
        c.coefficients.length !== 5
      )
        return false;
      const [a, b, d, e, f] = c.coefficients;
      // For 0 <= x <= 1 the tail cannot exceed the sum of its absolute
      // coefficients. Allow for rounding in both that sum and Horner evaluation.
      const tail = Math.abs(b) + Math.abs(d) + Math.abs(e) + Math.abs(f);
      const margin = 16 * Number.EPSILON * (1 + Math.abs(a) + tail);
      if (component !== 'health' && a === 0 && tail === 0) return true;
      return a - tail - margin > floor;
    };
    if (
      clear('health', Math.max(0, limits.health)) &&
      clear('satiety', (2 * rates.satiety) / 60000) &&
      clear('hydration', (2 * rates.hydration) / 60000)
    )
      return null;
  }
  const pred = (t: number) => eventPredicate(bodyAt(t), { ...ctx, to: t });
  if (pred(at)) return at;
  const points = [at, stop];
  for (let i = 0; i < keys.length; i++) {
    const k = required(keys[i]),
      cell = required(cells[i]);
    const thresholds =
      k.component === 'health'
        ? [
            0,
            ctx.effective.fixedPriors.downing.health,
            ctx.effective.fixedPriors.downing.health + ctx.effective.builtins.INJURY_DEFAULTS.standMargin,
          ]
        : k.component === 'illness-severity'
          ? [0.001]
          : k.component === 'illness-trend-per-day'
            ? [0]
            : k.component === 'injury-severity'
              ? [0.001]
              : [];
    for (const value of thresholds) points.push(...thresholdTimes(cell, at, stop, value));
  }
  if (bodyAt(at).downed) {
    const moving = numericalPath(at, stop, (t) => readCapacities(bodyAt(t)).moving, ctx.fidelity);
    for (const segment of moving)
      if (segment.kind === 'quartic')
        for (const value of [
          ctx.effective.fixedPriors.downing.moving,
          ctx.effective.fixedPriors.downing.moving + ctx.effective.builtins.INJURY_DEFAULTS.standMargin,
        ])
          points.push(...thresholdTimes(segment.cell, segment.from, segment.to, value));
    const until = bodyAt(at).downed?.until;
    if (until !== undefined && until >= at && until <= stop) points.push(until);
  }
  const sorted = [...new Set(points)].sort((a, b) => a - b),
    probes = [...sorted, ...sorted.slice(0, -1).map((t, i) => (t + required(sorted[i + 1])) / 2)].sort(
      (a, b) => a - b,
    );
  let previous = at;
  for (const t of probes) {
    if (t < at || t > stop) continue;
    if (pred(t)) {
      const hi = Math.min(stop, Math.ceil(t));
      if (!pred(hi)) {
        const floor = Math.max(at, Math.floor(t));
        if (!pred(floor)) throw new EngineLimitError('limit-exceeded: unresolved sub-ms physical transition');
        return firstMs(Math.max(at, Math.floor(previous)), floor, pred);
      }
      return firstMs(Math.max(at, Math.floor(previous)), hi, pred);
    }
    previous = t;
  }
  return null;
}
function constantBodyTrajectory(
  b: T.DeepReadonly<T.BodyState>,
  from: number,
  to: number,
  clock: T.NumericalClock,
  ctx: T.DeepReadonly<T.BodyKernelSpan>,
): T.BodyTrajectory {
  const v = flatten(bodyVector(b));
  return {
    // A zero-length probe follows the same condition as the full span.
    // Only the trajectory ID includes the anchor. Changing the condition
    // here would discard elapsed crisis pressure at its first crossing.
    id: `${clock.conditionId}:${clock.conditionAnchorMs}`,
    conditionId: clock.conditionId,
    from,
    to,
    fields: v.keys.map((field, i) => ({
      field,
      path: { from, to, segments: [{ kind: 'constant', from, to, value: required(v.values[i]) }] },
    })),
    readout: readoutNames.map((field) => {
      const f = (at: number) => {
        if (field === 'moving' || field === 'manipulation' || field === 'sight')
          return readCapacities(b)[field];
        const r = readBody(b, at, ctx.effective.builtins.BODY_DEFAULTS, ctx.perception);
        return field.startsWith('perceived-')
          ? r.perceived[field.slice(10) as keyof T.BodyReadout['perceived']]
          : r[field as Exclude<keyof T.BodyReadout, 'perceived'>];
      };
      return { field, path: { from, to, segments: numericalPath(from, to, f, ctx.fidelity) } };
    }),
  };
}
/** Keep the ordinary healing, illness and health laws coupled. A daily account
 * provides time shares, no order of activities. Weight the rates at the same
 * trial state, using the reached age, stores and exposures for each share. */
function passRecovery(
  next: T.BodyState,
  ctx: T.DeepReadonly<T.BodyKernelSpan>,
  work: number,
  sleep: number,
  effort: number,
  end: number,
  fields: T.BodyTrajectory['fields'][number][],
) {
  const { from, to } = ctx;
  const { keys } = flatten(bodyVector(next));
  const changing = keys.flatMap(({ component: c }, i) =>
    c === 'health' || c === 'injury-severity' || c === 'illness-severity' || c === 'illness-trend-per-day'
      ? [i]
      : [],
  );
  const watched = keys.flatMap((field, i) =>
    field.component === 'health' || field.component === 'illness-severity'
      ? [{ i, field, segments: [] as T.ScalarTrajectory['segments'][number][] }]
      : [],
  );
  let at = from,
    base = next,
    calls = 0;
  while (at < to) {
    const phases: { share: number; rates: ReturnType<typeof rhs> }[] = [];
    const load = (share: number, asleep: boolean, demand: number) => {
      if (share > 0)
        phases.push({
          share,
          rates: rhs(
            { ...base, asleep },
            keys,
            { ...ctx, load: { ...ctx.load, effort: demand, focus: 0 } },
            from,
          ),
        });
    };
    load(1 - work - sleep, false, 0);
    load(work, false, effort);
    load(sleep, true, 0);
    // Canonical coverage keeps a shorter reprobe on the same numerical path.
    const cell = integrateCell(
      at,
      flatten(bodyVector(base)).values,
      end - at,
      (_time, y) => {
        const rates: number[] = new Array(y.length).fill(0);
        for (const phase of phases) {
          // Calling at the opening phase holds sleep debt and the other daily rhythms.
          const sample = phase.rates(from, y);
          for (const i of changing) rates[i] = required(rates[i]) + phase.share * required(sample[i]);
        }
        return rates;
      },
      numericalTolerance(ctx.fidelity),
      undefined,
      [],
      branchGate(keys, base, ctx.effective.builtins.BODY_DEFAULTS.minIllnessTrend),
    );
    calls += cell.calls * phases.length;
    if (calls > 8192) throw new EngineLimitError('Daily recovery work limit exceeded');
    for (const row of watched)
      row.segments.push({ kind: 'quartic', from: at, to: cell.to, cell: required(cell.cells[row.i]) });
    base = materialize(
      base,
      keys,
      cell.cells.map((c) => evaluateCell(c, Math.min(to, cell.to))),
    );
    const limits = ctx.effective.fixedPriors.downing;
    if (base.health <= 0 || base.health < limits.health || readCapacities(base).moving < limits.moving)
      throw new RangeError('Physical emergency needs ordinary time');
    at = cell.to;
  }
  for (const row of watched)
    fields.push({ field: row.field, path: { from, to: at, segments: row.segments } });
  return { state: base, through: at };
}
/** SCOPE: whole days of host-attested routine. Keep daily stores at the
 * reported phase. Age-dependent rates and the three loads are sampled at
 * each reached boundary (at most one day apart). Life still integrates
 * over the resulting paths and owns all chronic and mortality draws. */
export function passBody(
  state: T.DeepReadonly<T.BodyState>,
  ctx: T.DeepReadonly<T.BodyKernelSpan>,
  account: T.DeepReadonly<T.TimePassage['people'][number]> | undefined,
) {
  const { from, to, effectiveParametersHash: hash } = ctx;
  const elapsed = minutes(from, to);
  if (to - from > DAY || (state.alive && !account)) throw new RangeError('Incomplete daily account');
  const p = ctx.effective.builtins.BODY_DEFAULTS;
  const life = ctx.effective.builtins.LIFE_DEFAULTS;
  const id = `passage:body:${ctx.person}:${from}`;
  // A shorter reprobe must see exactly the same paths through this interval.
  const end = Math.min(from + DAY, Number.MAX_SAFE_INTEGER);
  type Segment = T.ScalarTrajectory['segments'][number];
  const fields: T.BodyTrajectory['fields'][number][] = [];
  const value = (component: T.BodyComponent, segments: Segment[], recordId: string | null = null) => {
    const path = { from, to: end, segments };
    fields.push({ field: { component, recordId }, path });
    return scalarAt(path, to);
  };
  const constant = (n: number): Segment[] => [{ kind: 'constant', from, to: end, value: n }];
  let next = copy<T.BodyState>(state);
  const work = (account?.workMs ?? 0) / DAY,
    sleep = (account?.sleepMs ?? 0) / DAY;
  const ageLimit = maxFitnessForAge(ageYearsAt(ctx.life.birthAt, from), life);
  const kd = LN2 / p.detrainHalfLife,
    kt = work * trainingRate(account?.effort ?? 0, kd, p);
  const target = (kd * Math.min(p.fitnessFloor, ageLimit) + kt * ageLimit) / (kd + kt);
  const fitness = value(
    'fitness',
    state.alive
      ? [
          {
            kind: 'exponential',
            from,
            to: end,
            initial: Math.min(state.fitness, ageLimit),
            target,
            ratePerMinute: kd + kt,
          },
        ]
      : constant(state.fitness),
  );
  value('sleep-debt-hours', constant(state.sleepDebtHours));

  let through = end;
  if (
    elapsed > 0 &&
    state.alive &&
    (state.health < 1 ||
      state.satiety < 0.1 ||
      state.hydration < 0.1 ||
      state.injuries.length ||
      state.illnesses.length)
  ) {
    const recovery = passRecovery(next, ctx, work, sleep, account?.effort ?? 0, end, fields);
    next = recovery.state;
    through = recovery.through;
  } else {
    value('health', constant(state.health));
    for (const illness of state.illnesses) value('illness-severity', constant(illness.severity), illness.id);
  }
  if (state.alive) {
    next.fitness = Math.min(fitness, maxFitnessForAge(ageYearsAt(ctx.life.birthAt, to), life));
    for (const item of Object.values(next.exposures)) {
      item.recent *= dexp((-LN2 * elapsed) / p.exposureRecentHalfLife);
      item.cumulative *= dexp((-LN2 * elapsed) / p.exposureCumulativeHalfLife);
    }
    if (applyPhysical(next, to, ctx).length) throw new RangeError('Physical emergency needs ordinary time');
  }
  return {
    ...output(next, to),
    continuation: continuation(next, to, id, hash),
    dozeContinuation: {
      ...copyContinuation<T.DozeContinuation>(ctx.dozeContinuation),
      hazard: holdHazard(ctx.dozeContinuation.hazard, from, to, id, hash),
    },
    randomBoundary: null,
    trajectory: { id, fields, to: through },
  };
}
const advance: T.BodyOwner['advance'] = (state, ctx) => {
  minutes(ctx.from, ctx.to);
  let b: T.BodyState = cloneData(state) as T.BodyState,
    c: T.BodyContinuation = copyContinuation<T.BodyContinuation>(ctx.continuation),
    d: T.DozeContinuation = copyContinuation<T.DozeContinuation>(ctx.dozeContinuation);
  if (!b.alive)
    return {
      ...output(b, ctx.to),
      continuation: {
        ...c,
        clock: { ...c.clock, advancedThroughMs: ctx.to },
        materializedAtMs: ctx.to,
        acceptedThroughMs: ctx.to,
      },
      // A dead body covers this elapsed span with zero doze hazard and no draw.
      dozeContinuation: {
        ...d,
        hazard: {
          ...d.hazard,
          clock: { ...d.hazard.clock, advancedThroughMs: ctx.to },
          materializedAtMs: ctx.to,
          acceptedThroughMs: ctx.to,
          eligibility: 'closed',
        },
      },
      randomBoundary: null,
      trajectory: constantBodyTrajectory(b, ctx.from, ctx.to, c.clock, ctx),
    };
  // Voluntary sleep takes over an existing doze without restarting sleep time.
  if (ctx.load.mode === 'sleep' && b.asleep) delete b.doze.since;
  if (
    (ctx.load.mode === 'sleep' && !b.asleep) ||
    (ctx.load.mode === 'awake' && b.asleep && b.doze.since === undefined)
  ) {
    if (b.asleep) b.lastSleep = { from: b.since, to: ctx.from };
    b.asleep = ctx.load.mode === 'sleep';
    b.since = ctx.from;
    delete b.doze.since;
    c = continuation(b, ctx.from, `body:${ctx.person}:mode:${ctx.from}`, ctx.effectiveParametersHash);
    const h = d.hazard;
    const integral = h.activeIntegralCell ? evaluateCell(h.activeIntegralCell, ctx.from) : h.acceptedIntegral;
    d = {
      ...d,
      hazard: {
        ...h,
        clock: clock(ctx.from, c.clock.conditionId, ctx.effectiveParametersHash),
        activeIntegralCell: null,
        anchorIntegral: integral,
        acceptedIntegral: integral,
        acceptedThroughMs: ctx.from,
      },
    };
  }
  const conditionId = JSON.stringify([
    'body',
    ...(dailyPolicy(ctx.fidelity) ? [DAILY_NUMERICAL_POLICY] : []),
    ctx.effectiveParametersHash,
    ctx.life.birthAt,
    ctx.load.effort,
    ctx.load.focus,
    ctx.load.mode,
    ctx.environment.cold ?? null,
    ctx.environment.dark ?? null,
    ctx.environment.crowding ?? null,
    ctx.environment.beauty ?? null,
    ctx.environment.weather ?? null,
    ctx.environment.dayLengthHours ?? null,
    ctx.environment.outdoors ?? null,
    ctx.pregnancy?.id ?? null,
    ctx.pregnancy?.conceivedAt ?? null,
    ctx.perception.fasting,
    ctx.perception.fastingDays,
    b.doze.context.posture,
    b.doze.context.stimulation,
  ]);
  if (c.clock.conditionId !== conditionId) {
    c = continuation(b, ctx.from, conditionId, ctx.effectiveParametersHash);
    d = { ...d, hazard: rebaseHazard(d.hazard, ctx.from, conditionId, ctx.effectiveParametersHash) };
  }
  let at = ctx.from;
  let boundary: T.HazardBoundary | null = null;
  const events: T.EventData[] = [];
  // A physical event ends the span. Until then component order and IDs are
  // fixed, and every field covers the full canonical cell, including its end.
  type Segments = T.ScalarTrajectory['segments'][number][];
  const paths: { field: T.BodyFieldKey; segments: Segments }[] = [];
  const readSegments = readoutNames.map((): Segments => []);
  let coverageTo = ctx.from;
  let calls = 0,
    segments = 0;
  const lambda = (body: T.DeepReadonly<T.BodyState>, t: number) =>
    dozeIntensity(
      readSleep(body, t, ctx.effective.builtins.BODY_DEFAULTS).sleepiness,
      body.doze.context,
      body.alive && !body.asleep && !body.downed,
      ctx.effective.builtins.DOZE_DEFAULTS,
      ctx.effective.doze.hazardScale,
    );
  if (b.alive && eventPredicate(b, { ...ctx, to: at })) {
    snapFloors(b, at, ctx);
    const physicalEvents = applyPhysical(b, at, ctx);
    c = continuation(b, at, conditionId, ctx.effectiveParametersHash);
    d = { ...d, hazard: rebaseHazard(d.hazard, at, conditionId, ctx.effectiveParametersHash) };
    return {
      ...output(b, at),
      events: physicalEvents,
      nextBoundary: at,
      continuation: c,
      dozeContinuation: d,
      randomBoundary: null,
      trajectory: constantBodyTrajectory(b, at, at, c.clock, ctx),
    };
  }
  if (!d.hazard.threshold && (positiveInterval(d.hazard, at) || lambda(b, at) > 0)) {
    boundary = { key: d.hazard.key, at, operation: 'allocate' };
    return {
      ...output(b, at),
      continuation: c,
      dozeContinuation: d,
      randomBoundary: boundary,
      trajectory: constantBodyTrajectory(b, at, at, c.clock, ctx),
    };
  }
  if (d.hazard.threshold && hazardIntegralAt(d.hazard, at) >= d.hazard.threshold.exponentialBudget)
    return {
      ...output(b, at),
      continuation: c,
      dozeContinuation: d,
      randomBoundary: { key: d.hazard.key, at, operation: 'fire' },
      trajectory: constantBodyTrajectory(b, at, at, c.clock, ctx),
    };
  if (ctx.to === ctx.from)
    return {
      ...output(b, ctx.from),
      continuation: c,
      dozeContinuation: d,
      randomBoundary: null,
      trajectory: constantBodyTrajectory(b, ctx.from, ctx.to, c.clock, ctx),
    };
  // Integrated fields are read from the cells and the anchor; a physical event, which changes others, ends the loop.
  let premises: string | undefined;
  const premisesOf = (keys: readonly T.BodyFieldKey[]): string => {
    premises ??= JSON.stringify([
      materialize(
        b,
        keys,
        keys.map(() => 0),
      ),
      conditionId,
      c.clock.conditionAnchorMs,
      ctx.environment,
      ctx.life.birthAt,
      ctx.perception,
      ctx.pregnancy ?? null,
      keyOf(ctx.effective.builtins),
    ]);
    return premises;
  };
  while (at < ctx.to) {
    const flat = flatten(c.anchor);
    let cells = c.cells.map((x) => x.cell);
    let end = c.acceptedThroughMs;
    let start = cells[0]?.originMs ?? at;
    let hazardCell = d.hazard.activeIntegralCell;
    if (!cells.length || at >= end) {
      const source: CellSource = {
        premises: premisesOf(flat.keys),
        anchor: c.anchor,
        end,
        nextTrialWidthMinutes: c.nextTrialWidthMinutes,
        errors: c.errors,
        integral: d.hazard.acceptedIntegral,
      };
      const opening = cells.length === 0;
      const followed = opening ? undefined : followingCells.get(c.cells);
      const opened = opening ? firstCells.get(state) : undefined;
      const anchorText = opening ? JSON.stringify(c.anchor) : '';
      let known: CellStep | undefined;
      if (
        followed &&
        followed.from.anchor === c.anchor &&
        followed.from.errors === c.errors &&
        sameSource(followed.from, source)
      )
        known = followed.step;
      else if (
        opened &&
        opened.at === c.clock.conditionAnchorMs &&
        at === opened.at &&
        opened.anchor === anchorText &&
        c.errors.length === 0 &&
        opened.from.errors.length === 0 &&
        sameSource(opened.from, source)
      )
        known = opened.step;
      const priorCells = c.cells;
      if (known) {
        calls += known.calls;
        if (calls > 8192 || ++segments > 1024)
          throw new EngineLimitError('limit-exceeded: body span; use shorter span');
        cells = known.cells.map((x) => x.cell) as T.ScalarCell[];
        hazardCell = known.hazardCell;
        start = known.start;
        end = known.end;
        c = {
          ...c,
          anchor: known.anchor,
          acceptedThroughMs: end,
          nextTrialWidthMinutes: known.nextTrialWidthMinutes,
          errors: known.errors,
          cells: known.cells,
        };
        d = { ...d, hazard: { ...d.hazard, activeIntegralCell: hazardCell, acceptedThroughMs: end } };
      } else {
        const baseAt = cells.length ? end : c.clock.conditionAnchorMs;
        const values = cells.length ? cells.map((x) => evaluateCell(x, end)) : flat.values;
        const base = exactState(materialize(b, flat.keys, values), c.anchor, start, baseAt, ctx);
        c = { ...c, anchor: bodyVector(base) };
        const f = flatten(c.anchor);
        const initial = d.hazard.acceptedIntegral;
        let trialWidth = numericalWidth(
          Math.min(
            Math.max(1, c.nextTrialWidthMinutes * 60000),
            dailyPolicy(ctx.fidelity) ? DAY : initialWidth(1440),
          ),
          ctx.fidelity,
          !cells.length,
        );
        let isolation = 0;
        while (
          possibleDoze(base, baseAt, baseAt + trialWidth, ctx) &&
          [0, 0.2, 0.3, 0.5, 0.8, 8 / 9, 1].every(
            (q) =>
              lambda(
                exactState(copy<T.BodyState>(base), c.anchor, baseAt, baseAt + q * trialWidth, ctx),
                baseAt + q * trialWidth,
              ) === 0,
          )
        ) {
          if (trialWidth <= 1 || ++isolation > 32)
            throw new EngineLimitError('limit-exceeded: unresolved positive doze eligibility');
          trialWidth = Math.max(1, Math.floor(trialWidth / 2));
        }
        const result = integrateCell(
          baseAt,
          [...f.values, initial],
          trialWidth,
          rhs(base, f.keys, ctx, baseAt),
          numericalTolerance(ctx.fidelity),
          f.values
            .map((_, i) =>
              f.keys[i]?.component === 'sleep-debt-hours'
                ? ctx.effective.builtins.BODY_DEFAULTS.maxSleepDebt
                : 1,
            )
            .concat(1),
          [f.values.length],
          branchGate(f.keys, base, ctx.effective.builtins.BODY_DEFAULTS.minIllnessTrend),
        );
        calls += result.calls;
        if (calls > 8192 || ++segments > 1024)
          throw new EngineLimitError('limit-exceeded: body span; use shorter span');
        cells = result.cells.slice(0, -1);
        hazardCell = result.cells.at(-1) ?? null;
        start = baseAt;
        end = result.to;
        c = {
          ...c,
          acceptedThroughMs: end,
          nextTrialWidthMinutes: result.nextWidth / 60000,
          errors: f.keys.map((field) => ({
            field,
            absoluteNormalizedErrorEstimate:
              (c.errors.find(
                (x) => x.field.component === field.component && x.field.recordId === field.recordId,
              )?.absoluteNormalizedErrorEstimate ?? 0) + result.error,
          })),
          cells: f.keys.map((field, i) => ({ field, cell: required(cells[i]) })),
        };
        d = { ...d, hazard: { ...d.hazard, activeIntegralCell: hazardCell, acceptedThroughMs: end } };
        const step: CellStep = {
          anchor: c.anchor,
          start,
          end,
          nextTrialWidthMinutes: c.nextTrialWidthMinutes,
          errors: c.errors,
          cells: c.cells,
          hazardCell,
          calls: result.calls,
        };
        if (opening)
          firstCells.set(state, { anchor: anchorText, at: c.clock.conditionAnchorMs, from: source, step });
        else followingCells.set(priorCells, { from: source, step });
      }
    }
    const keys = c.cells.map((x) => x.field);
    const { bodyAt, viewAt, buildPaths } = cellReader(b, keys, cells, c.anchor, start, end, ctx);
    const integral = (t: number) => (hazardCell ? evaluateCell(hazardCell, t) : d.hazard.acceptedIntegral);
    let stop = Math.min(ctx.to, end);
    let physical = false;
    const physicalAt = firstPhysicalBoundary(at, stop, cells, keys, b, viewAt, ctx);
    if (physicalAt !== null) {
      stop = physicalAt;
      physical = true;
    }
    const h = d.hazard;
    if (h.threshold) {
      if (integral(stop) >= h.threshold.exponentialBudget) {
        const time = firstMs(at, stop, (t) => integral(t) >= required(h.threshold).exponentialBudget);
        if (time < stop) physical = false;
        stop = time;
        boundary = { key: h.key, at: time, operation: 'fire' };
      }
    } else if (integral(stop) > h.anchorIntegral) {
      const eligibleAt = firstMs(at, stop, (t) => integral(t) > h.anchorIntegral);
      if (eligibleAt < stop) physical = false;
      stop = eligibleAt;
      boundary = { key: h.key, at: stop, operation: 'allocate' };
    }
    // A full cell has no suffix for the next probe. Reuse any existing
    // fit. Only a partial cell needs to keep a new fit, keyed by the
    // immutable cell set and all its non-numerical premises.
    const whole = at === start && stop === end;
    const seen = pathsOfCells.get(c.cells);
    const derived =
      seen && seen.anchor === c.anchor && seen.end === end && seen.premises === premisesOf(keys)
        ? seen.paths
        : whole
          ? buildPaths()
          : freezeData(buildPaths());
    if (!whole && derived !== seen?.paths)
      pathsOfCells.set(c.cells, { premises: premisesOf(keys), anchor: c.anchor, end, paths: derived });
    coverageTo = end;
    for (let i = 0; i < keys.length; i++) {
      const field = required(keys[i]);
      paths[i] ??= { field, segments: [] };
      const entry = required(paths[i]);
      const analytic = derived.fields[i];
      if (analytic) entry.segments.push(...analytic);
      else entry.segments.push({ kind: 'quartic', from: start, to: end, cell: required(cells[i]) });
    }
    readSegments.forEach((list, i) => {
      list.push(...required(derived.readout[i]));
    });
    b = bodyAt(stop);
    at = stop;
    c = { ...c, clock: { ...c.clock, advancedThroughMs: at }, materializedAtMs: at };
    d = {
      ...d,
      hazard: {
        ...d.hazard,
        clock: { ...d.hazard.clock, advancedThroughMs: at },
        materializedAtMs: at,
        acceptedIntegral: integral(end),
      },
    };
    if (physical) {
      snapFloors(b, at, ctx);
      events.push(...applyPhysical(b, at, ctx));
      c = continuation(b, at, `${c.clock.conditionId}:event:${at}`, ctx.effectiveParametersHash);
      d = {
        ...d,
        hazard: {
          ...d.hazard,
          clock: clock(at, c.clock.conditionId, ctx.effectiveParametersHash),
          anchorIntegral: integral(at),
          acceptedIntegral: integral(at),
          activeIntegralCell: null,
          acceptedThroughMs: at,
        },
      };
      break;
    }
    if (boundary) break;
    if (at === end) {
      d = { ...d, hazard: { ...d.hazard, anchorIntegral: integral(end) } };
    }
  }
  const trajectory: T.BodyTrajectory = {
    id: `${c.clock.conditionId}:${c.clock.conditionAnchorMs}`,
    conditionId: c.clock.conditionId,
    from: ctx.from,
    to: coverageTo,
    fields: paths.map(({ field, segments }) => ({
      field,
      path: { from: ctx.from, to: coverageTo, segments },
    })),
    readout: readoutNames.map((field, i) => ({
      field,
      path: { from: ctx.from, to: coverageTo, segments: required(readSegments[i]) },
    })),
  };
  return {
    ...output(b, at),
    events,
    nextBoundary: boundary?.at ?? (at < ctx.to ? at : null),
    continuation: c,
    dozeContinuation: d,
    randomBoundary: boundary,
    trajectory,
  };
};
const receive: T.BodyOwner['receive'] = (state, input, ctx) => {
  const b: T.BodyState = cloneData(state) as T.BodyState;
  const events: T.EventData[] = [];
  const emit = (change: T.BodyChange) => events.push({ kind: 'body-change', change });
  const id = (prefix: string) => {
    let v: string;
    do {
      v = `${prefix}:${ctx.at}:${b.nextId++}`;
    } while (b.injuries.some((i) => i.id === v) || b.illnesses.some((i) => i.id === v));
    return v;
  };
  const receipt = (
    r: T.DeepReadonly<Exclude<T.BodyReceipt, { type: 'physical-contact' }>>,
    receiptId: string,
  ) => {
    if (!b.alive) return;
    switch (r.type) {
      case 'consumed': {
        const q = r.received;
        for (const x of Object.values(q))
          if (!Number.isFinite(x)) throw new RangeError('invalid consumed amount');
        if (q.food) b.satiety = clip(b.satiety + q.food);
        if (q.water) {
          b.hydration = clip(b.hydration + q.water);
          if (q.water > 0)
            b.bladder.pending = Math.min(
              ctx.effective.builtins.BLADDER_DEFAULTS.maxPending,
              b.bladder.pending + ctx.effective.builtins.BLADDER_DEFAULTS.intakeScale * clip(q.water),
            );
        }
        if (q.relief) b.pain = clip(b.pain - q.relief);
        emit({ kind: 'consumed', received: cloneData(q), receiptId });
        break;
      }
      case 'exerted':
        for (const k of ['sleepPressure', 'exertion'] as const) {
          const v = r.costs[k];
          if (v !== undefined && Number.isFinite(v) && v > 0) b[k] = clip(b[k] + v);
        }
        emit({ kind: 'exerted', costs: cloneData(r.costs), receiptId });
        break;
      case 'injured': {
        const injury: T.Injury = { ...cloneData(r.injury), id: id('injury'), since: ctx.at };
        b.injuries.push(injury);
        if (b.injuries.length > ctx.effective.builtins.BODY_DEFAULTS.maxInjuries) {
          let min = 0;
          for (let j = 1; j < b.injuries.length; j++)
            if (required(b.injuries[j]).severity < required(b.injuries[min]).severity) min = j;
          b.injuries.splice(min, 1);
        }
        b.pain = Math.max(b.pain, sourcePain(b, ctx.effective.builtins.BODY_DEFAULTS));
        emit({ kind: 'injured', injury });
        break;
      }
      case 'illness': {
        // The deep copy detaches aggravating agents when present. Keep an
        // absent field absent so the state and the event are both JSON.
        const illness = copy<T.Illness>({
          ...r.illness,
          id: id('illness'),
          since: ctx.at,
        });
        if (illness.chronic && illness.baseline === undefined) illness.baseline = illness.severity;
        b.illnesses.push(illness);
        if (b.illnesses.length > ctx.effective.builtins.BODY_DEFAULTS.maxIllnesses) {
          const acute = b.illnesses.filter((i) => !i.chronic);
          const drop = [...(acute.length ? acute : b.illnesses)].sort((a, b) => a.severity - b.severity)[0];
          b.illnesses = b.illnesses.filter((i) => i !== drop);
        }
        emit({ kind: 'illness', illness });
        break;
      }
      case 'exposed': {
        if (!Number.isFinite(r.amount) || r.amount <= 0)
          throw new RangeError('positive actual exposure required');
        const e = b.exposures[r.agent] ?? { recent: 0, cumulative: 0, lastAt: ctx.at };
        e.recent = clip(
          e.recent + ctx.effective.builtins.BODY_DEFAULTS.exposureRecentGain * r.amount * (1 - e.recent),
        );
        e.cumulative += r.amount;
        e.lastAt = ctx.at;
        b.exposures[r.agent] = e;
        const keys = Object.keys(b.exposures);
        if (keys.length > ctx.effective.builtins.BODY_DEFAULTS.maxExposures) {
          const drop = keys
            .filter((k) => k !== r.agent)
            .sort((a, c) => required(b.exposures[a]).cumulative - required(b.exposures[c]).cumulative)[0];
          if (drop) delete b.exposures[drop];
        }
        break;
      }
      case 'treated': {
        const i = b.injuries.find((i) => i.id === r.injuryId);
        if (i) {
          i.tendedAt = ctx.at;
          if (i.bleeding !== undefined)
            i.bleeding *= 1 - ctx.effective.builtins.INJURY_DEFAULTS.tendBleedCut * r.quality;
        }
        break;
      }
      case 'fallen':
        b.downed = {
          since: ctx.at,
          reason: r.cause,
          ...(r.observedUntil === undefined ? {} : { until: r.observedUntil }),
        };
        emit({ kind: 'downed', ...b.downed });
        break;
      case 'stood':
        if (b.downed) {
          b.lastDowned = { from: b.downed.since, to: ctx.at };
          delete b.downed;
          emit({ kind: 'stood', ended: b.lastDowned });
        }
        break;
      case 'voided':
        if (!b.asleep) {
          b.bladder.fill = 0;
          emit({ kind: 'voided', receiptId });
        }
        break;
    }
  };
  if (input.kind === 'receipt') receipt(input.receipt, input.id);
  else if (input.kind === 'activity-started') {
    // All span owners read this mode at the opening clock. Waiting for
    // body.advance would leave needs and crisis awake for the first span.
    if (input.activityMode === 'sleep' && b.alive) {
      if (!b.asleep) b.since = ctx.at;
      b.asleep = true;
      delete b.doze.since;
    } else if (input.activityMode === 'awake' && b.alive && b.asleep) {
      const slept = { from: b.since, to: ctx.at };
      b.asleep = false;
      delete b.doze.since;
      b.lastSleep = slept;
      b.since = ctx.at;
      emit({ kind: 'woke', slept, evidenceId: input.evidenceId });
    }
  } else if (input.kind === 'actual-death') {
    if (b.alive) {
      b.alive = false;
      b.health = 0;
      b.asleep = false;
      delete b.doze.since;
      emit({ kind: 'died', discoveredAt: ctx.at });
    }
  } else if (input.kind === 'ambient-context') {
    b.doze = { ...b.doze, context: cloneData(input.context), basis: cloneData(input.basis) };
  } else if (input.kind === 'wake') {
    const e = input.evidence;
    if (
      b.doze.since !== undefined &&
      e.occurredAt >= b.doze.since &&
      e.occurredAt <= ctx.at &&
      e.salience >= ctx.effective.builtins.DOZE_DEFAULTS.wakeSalience &&
      e.near !== false &&
      (e.targetId === ctx.person || e.near === true) &&
      ['heard', 'felt', 'social'].includes(e.channel)
    ) {
      const slept = { from: b.since, to: ctx.at };
      delete b.doze.since;
      b.asleep = false;
      b.lastSleep = slept;
      b.since = ctx.at;
      emit({ kind: 'woke', slept, evidenceId: e.id });
    }
  } else {
    const a = input.outcome.actual;
    const rid = input.outcome.evidenceId;
    if (a.consumed) receipt({ type: 'consumed', actionReceipt: rid, received: a.consumed }, rid);
    if (a.exerted) receipt({ type: 'exerted', actionReceipt: rid, costs: a.exerted }, rid);
    if (a.injury) receipt({ type: 'injured', injury: a.injury }, rid);
    if (a.illness) receipt({ type: 'illness', illness: a.illness }, rid);
    for (const e of a.exposures) receipt({ type: 'exposed', ...e }, rid);
    if (a.voidedBladder && input.outcome.status === 'completed')
      receipt({ type: 'voided', actionReceipt: rid }, rid);
    // Receipts describe the elapsed interval; keep its sleep state until they are applied.
    // An actual terminal outcome ends voluntary sleep. An unrelated awake
    // activity's outcome cannot supply the percept needed to end involuntary doze.
    if (
      input.activityMode === 'sleep' &&
      input.outcome.end === ctx.at &&
      b.alive &&
      b.asleep &&
      b.doze.since === undefined
    ) {
      const slept = { from: b.since, to: ctx.at };
      b.asleep = false;
      b.lastSleep = slept;
      b.since = ctx.at;
      emit({ kind: 'woke', slept, evidenceId: input.outcome.evidenceId });
    }
  }
  events.push(...applyPhysical(b, ctx.at, ctx));
  const c = continuation(
    b,
    ctx.at,
    `body:${ctx.person}:${ctx.at}:${ctx.causes.join(':')}`,
    ctx.effectiveParametersHash,
  );
  const old = ctx.dozeContinuation.hazard;
  const integral = old.activeIntegralCell
    ? evaluateCell(old.activeIntegralCell, ctx.at)
    : old.acceptedIntegral;
  const d: T.DozeContinuation = {
    ...copy<T.DozeContinuation>(ctx.dozeContinuation),
    context: {
      ...b.doze.context,
      basis: b.doze.basis.kind,
      atMs: b.doze.basis.at,
      conditionId: c.clock.conditionId,
    },
    hazard: {
      ...cloneData(old),
      clock: clock(ctx.at, c.clock.conditionId, ctx.effectiveParametersHash),
      anchorIntegral: integral,
      acceptedIntegral: integral,
      acceptedThroughMs: ctx.at,
      materializedAtMs: ctx.at,
      activeIntegralCell: null,
    },
  };
  return { ...output(b, ctx.at), events, continuation: c, dozeContinuation: d };
};
const commitHazard: T.BodyOwner['commitHazard'] = (state, boundary, ctx) => {
  let b: T.BodyState = cloneData(state) as T.BodyState;
  let d: T.DozeContinuation = copy<T.DozeContinuation>(ctx.dozeContinuation),
    rng: T.ActorRandomCursor = cloneData(ctx.rng);
  const c = ctx.continuation;
  const intensity = dozeIntensity(
    readSleep(b, ctx.at, ctx.effective.builtins.BODY_DEFAULTS).sleepiness,
    b.doze.context,
    true,
    ctx.effective.builtins.DOZE_DEFAULTS,
    ctx.effective.doze.hazardScale,
  );
  const eligibleInterval = positiveInterval(d.hazard, ctx.at);
  if (boundary.at !== ctx.at || !b.alive || b.asleep || b.downed || (intensity <= 0 && !eligibleInterval))
    throw new RangeError('ineligible doze boundary');
  if (boundary.operation === 'allocate') {
    if (d.hazard.threshold) throw new RangeError('duplicate doze budget');
    const a = arm(d.hazard, rng, ctx.at);
    d = { ...d, hazard: a.hazard };
    rng = a.rng;
    return { ...output(b, ctx.at), continuation: copy<T.BodyContinuation>(c), dozeContinuation: d, rng };
  }
  if (!d.hazard.threshold) throw new RangeError('missing doze budget');
  const reached = d.hazard.activeIntegralCell
    ? evaluateCell(d.hazard.activeIntegralCell, ctx.at)
    : d.hazard.acceptedIntegral;
  if (reached < d.hazard.threshold.exponentialBudget) throw new RangeError('unreached doze threshold');
  b = { ...b, asleep: true, since: ctx.at, doze: { ...b.doze, since: ctx.at } };
  d = {
    ...d,
    hazard: {
      ...newHazard(d.hazard.key, ctx.at, c.clock.conditionId, ctx.effectiveParametersHash),
      episodeOrdinal: d.hazard.episodeOrdinal + 1,
    },
  };
  return {
    ...output(b, ctx.at),
    events: [{ kind: 'body-change', change: { kind: 'dozed', since: ctx.at } }],
    continuation: continuation(b, ctx.at, `doze:${ctx.person}:${ctx.at}`, ctx.effectiveParametersHash),
    dozeContinuation: d,
    rng,
  };
};
/** Actual one-shot physical contact. Parent/C0 freezes the closed receipt route.
 * No future/contact-free roll, and no host RNG. */
export const receiveContact: T.BodyOwner['receiveContact'] = (
  state: T.DeepReadonly<T.BodyState>,
  input: T.DeepReadonly<T.PhysicalContactReceipt>,
  ctx: T.DeepReadonly<
    T.FrameContext & {
      continuation: T.BodyContinuation;
      dozeContinuation: T.DozeContinuation;
      rng: T.ActorRandomCursor;
    }
  >,
) => {
  const rng = copy<T.ActorRandomCursor>(ctx.rng);
  if (!Number.isSafeInteger(input.durationMs) || input.durationMs < 0)
    throw new RangeError('invalid physical contact duration');
  if (
    !state.alive ||
    state.illnesses.some((i) => i.kind === input.carrier.kind) ||
    !input.carrier.contagious ||
    input.carrier.severity <= 0 ||
    input.durationMs <= 0
  )
    return {
      ...output(copy<T.BodyState>(state), ctx.at),
      continuation: copy<T.BodyContinuation>(ctx.continuation),
      dozeContinuation: copy<T.DozeContinuation>(ctx.dozeContinuation),
      rng,
    };
  const p = ctx.effective.builtins.BODY_DEFAULTS;
  const probability =
    1 - dexp((-p.transmissionPerMinute * clip(input.carrier.severity) * input.durationMs) / 60000);
  if (probability <= 0)
    return {
      ...output(copy<T.BodyState>(state), ctx.at),
      continuation: copy<T.BodyContinuation>(ctx.continuation),
      dozeContinuation: copy<T.DozeContinuation>(ctx.dozeContinuation),
      rng,
    };
  const d = draw(rng);
  if (d.value >= probability)
    return {
      ...output(copy<T.BodyState>(state), ctx.at),
      continuation: copy<T.BodyContinuation>(ctx.continuation),
      dozeContinuation: copy<T.DozeContinuation>(ctx.dozeContinuation),
      rng: d.rng,
    };
  return {
    ...receive(
      state,
      {
        kind: 'receipt',
        id: input.contactId,
        receipt: {
          type: 'illness',
          illness: {
            kind: input.carrier.kind,
            severity: p.contractedSeverity,
            trendPerDay: p.contractedTrendPerDay,
            contagious: true,
          },
        },
      },
      ctx,
    ),
    rng: d.rng,
  };
};

export const bodyOwner: T.BodyOwner = {
  initialize: init,
  capacities: (state) => readCapacities(state),
  downedAllows,
  bladderMotivation: (state, offer, success, ctx) =>
    bladderMotivation(state.bladder, offer, success, ctx.effective.builtins.BLADDER_DEFAULTS),
  receiveContact,
  read: (state, ctx) => readBody(state, ctx.at, ctx.effective.builtins.BODY_DEFAULTS, ctx.perception),
  forecast,
  advance,
  receive,
  commitHazard,
  validate(state, c, d) {
    const issues = validateNumbers({ state, c, d });
    for (const key of [
      'satiety',
      'hydration',
      'sleepPressure',
      'exertion',
      'fitness',
      'health',
      'pain',
      'depletion',
    ] as const)
      if (state[key] < 0 || state[key] > 1)
        issues.push({ path: `body.${key}`, code: 'invalid-schema', message: 'Unit required' });
    issues.push(
      ...numericalIssues(c.clock, c.materializedAtMs, c.acceptedThroughMs),
      ...hazardIssues(d.hazard),
    );
    if (
      state.sleepDebtHours < 0 ||
      state.bladder.fill < 0 ||
      state.bladder.fill > 1 ||
      state.bladder.pending < 0 ||
      state.bladder.pending > 4
    )
      issues.push(issue('body.storage', 'invalid physical storage bounds'));
    const ids = [...state.injuries.map((i) => i.id), ...state.illnesses.map((i) => i.id)];
    if (new Set(ids).size !== ids.length) issues.push(issue('body.records', 'duplicate record id'));
    for (const i of [...state.injuries, ...state.illnesses])
      if (i.severity < 0 || i.severity > 1 || !Number.isSafeInteger(i.since))
        issues.push(issue('body.records', 'invalid severity/time'));
    for (const i of state.illnesses)
      if (
        (i.chronic && i.baseline === undefined) ||
        (!i.chronic && i.trendPerDay < BODY_DEFAULTS.minIllnessTrend)
      )
        issues.push(issue('body.illnesses', 'missing chronic baseline or invalid acute trend'));
    for (const e of Object.values(state.exposures))
      if (e.recent < 0 || e.recent > 1 || e.cumulative < 0)
        issues.push(issue('body.exposures', 'invalid exposure'));
    for (const x of c.cells)
      if (x.cell.coefficients.length !== 5 || x.cell.rightOffsetMinutes <= x.cell.leftOffsetMinutes)
        issues.push(issue('body.cells', 'invalid dense cell'));
    // BodyComponent is a fixed set of names without NUL. A record ID may
    // itself contain any character. Object key order cannot change identity.
    const fields = new Set<string>();
    for (const {
      field: { component, recordId },
    } of c.cells)
      fields.add(recordId === null ? component : `${component}\0${recordId}`);
    if (fields.size !== c.cells.length) issues.push(issue('body.cells', 'duplicate continuous component'));
    if (!Number.isSafeInteger(state.nextId) || state.nextId < 0)
      issues.push(issue('body.nextId', 'invalid allocation counter'));
    return issues;
  },
};
// A single decision may consider several routes that begin with the same
// job and differ only in how long the final load lasts. Never share state
// between decisions or observers.
type ForecastAnchor = {
  at: number;
  through: number;
  body: T.BodyState;
  calls: number;
  width: number;
  worst: number;
  worstOf: T.BodyForecastSpan['worstOf'];
};

export function forecastsAt(
  state: T.DeepReadonly<T.BodyState>,
  ctx: T.DeepReadonly<T.BodyKernelFrame & T.BodyProjectionContext>,
) {
  type Loads = T.DeepReadonly<readonly T.BodyForecastLoad[]>;
  let last: Loads = [];
  const anchors: ForecastAnchor[] = [];
  return (spans: Loads) => {
    if (
      last.length !== spans.length ||
      !last.every((span, i) => {
        const other = required(spans[i]);
        return (
          (i === spans.length - 1 || span.durationMs === other.durationMs) &&
          span.load.mode === other.load.mode &&
          Object.is(span.load.focus, other.load.focus) &&
          Object.is(span.load.effort, other.load.effort)
        );
      })
    ) {
      anchors.length = 0;
      // A caller may reuse its schedule array when considering an alternative.
      last = spans.map((s) => ({ ...s, load: { ...s.load } }));
    }
    return forecast(state, spans, ctx, undefined, undefined, anchors);
  };
}

/** Conditional physical forecast: declared loads and held evidence, without a
 * prediction of future autonomous onset, illness or successful host actions.
 * Same exactState/rhs/DP cells as advance; this detached read commits no RNG/events.
 */
function forecast(
  state: T.DeepReadonly<T.BodyState>,
  spans: T.DeepReadonly<readonly { label: string; durationMs: number; load: T.BodyLoad }[]>,
  ctx: T.DeepReadonly<T.BodyKernelFrame & T.BodyProjectionContext>,
  budget?: ProjectionBudget,
  endpoints?: { fatigue: number; sleepiness: number }[],
  anchors?: ForecastAnchor[],
): ReturnType<T.BodyOwner['forecast']> {
  const failure = (message: string): ReturnType<T.BodyOwner['forecast']> => ({
    ok: false,
    error: { code: 'limit-exceeded', path: 'body.forecast', message },
  });
  const p = ctx.effective.builtins.FORECAST_DEFAULTS;
  if (
    spans.length > p.maxSpans ||
    spans.reduce((s, x) => s + x.durationMs, 0) > Math.min(7 * DAY, p.maxMinutes * 60000)
  )
    return failure('unsupported forecast span; maximum is the bounded source horizon');
  if (spans.some((s) => !Number.isSafeInteger(s.durationMs) || s.durationMs < 0))
    return {
      ok: false,
      error: { code: 'invalid-schema', path: 'body.forecast', message: 'safe nonnegative duration required' },
    };
  let b = copy<T.BodyState>(state),
    at = ctx.at,
    calls = 0;
  const out: T.BodyForecastSpan[] = [];
  try {
    for (const span of spans) {
      const end = at + span.durationMs;
      if (!Number.isSafeInteger(end)) return failure('forecast time overflow');
      b.asleep = span.load.mode === 'sleep';
      const result: T.BodyForecastSpan = {
        label: span.label,
        endsAt: end,
        worst: 0,
        worstOf: 'fatigue',
        basis: 'conditional-load-projection',
      };
      let width = initialWidth(20);
      let shared = out.length + 1 === spans.length ? anchors : undefined;
      let cellsSeen = 0,
        through = at;
      // Recompute the endpoint with the exact declared horizon. Only
      // complete cells strictly before both horizons can be reused.
      const resume = shared?.findLast((q) => q.at < end && q.through <= end);
      if (resume) {
        b = copy<T.BodyState>(resume.body);
        at = resume.at;
        through = resume.through;
        width = resume.width;
        calls = resume.calls;
        result.worst = resume.worst;
        result.worstOf = resume.worstOf;
      }
      while (at < end && b.alive) {
        // Each sample materializes a detached body. Hold the preceding endpoint and
        // the caller's read-only frame while we solve this cell, including its boundary search.
        const base = b,
          anchor = bodyVector(base),
          flat = flatten(anchor);
        const context: T.DeepReadonly<T.BodyKernelSpan> = {
          ...ctx,
          from: at,
          to: end,
          phase: 1,
          priorWorldRevision: ctx.worldRevision,
          load: span.load,
        };
        const r = integrateCell(
          at,
          [...flat.values, 0],
          width,
          rhs(base, flat.keys, context, at, budget),
          1e-12,
          undefined,
          [],
          branchGate(flat.keys, base, context.effective.builtins.BODY_DEFAULTS.minIllnessTrend),
        );
        calls += r.calls;
        if (calls > 8192) return failure('forecast numerical work exhausted; shorten the declared spans');
        const start = at;
        const cells = r.cells.slice(0, -1);
        let stop = Math.min(end, r.to);
        const bodyAt = (t: number) =>
          exactState(
            materialize(
              base,
              flat.keys,
              cells.map((c) => evaluateCell(c, t)),
            ),
            anchor,
            start,
            t,
            context,
          );
        // As in `advance`, views that are only read share one body for each sample time: the boundary search and the
        // four readings sample the same cells, mostly at the same times. The budget still counts every reading.
        const views = new Map<number, { body: T.BodyState; read?: T.BodyReadout }>();
        const viewAt = (t: number) => {
          let view = views.get(t);
          if (!view) {
            view = { body: bodyAt(t) };
            views.set(t, view);
          }
          return view;
        };
        const physicalAt = firstPhysicalBoundary(
          start,
          stop,
          cells,
          flat.keys,
          base,
          (t) => viewAt(t).body,
          context,
        );
        const physical = physicalAt !== null;
        if (physicalAt !== null) stop = physicalAt;
        for (const key of ['fatigue', 'sleepiness', 'hunger', 'thirst'] as const) {
          const segments = sampledPath(
            start,
            stop,
            (t) => {
              budget?.debit('reads');
              const view = viewAt(t);
              view.read ??= readBody(view.body, t, ctx.effective.builtins.BODY_DEFAULTS, ctx.perception);
              return view.read.perceived[key];
            },
            0,
            undefined,
            undefined,
            1e-12,
            budget ? () => budget.debit('fits') : undefined,
          );
          const worst = Math.max(
            ...segments.map((s) =>
              s.kind === 'quartic'
                ? maximumCell(s.cell, s.from, s.to)
                : s.kind === 'constant'
                  ? s.value
                  : Math.max(
                      scalarAt({ from: s.from, to: s.to, segments: [s] }, s.from),
                      scalarAt({ from: s.from, to: s.to, segments: [s] }, s.to),
                    ),
            ),
          );
          if (worst > result.worst) {
            result.worst = clip(worst);
            result.worstOf = key;
          }
        }
        // No reader survives the cell. Reuse its detached endpoint when already sampled.
        b = viewAt(stop).body;
        at = stop;
        width = physical ? initialWidth(20) : r.nextWidth;
        if (b.health <= 0) {
          b.alive = false;
          result.worst = 1;
        }
        snapFloors(b, at, context);
        applyPhysical(b, at, context);
        // A physical boundary can occur before the numerical cell ends.
        // Reuse its search result only when both horizons include that
        // whole cell. Never reuse a search cut short by an endpoint.
        if (shared) {
          if (r.to > end) shared = undefined;
          else {
            through = Math.max(through, r.to);
            // Sparse checkpoints bound temporary storage. Restore the
            // actual call count too, including rejected integration trials.
            if (
              shared.length < 64 &&
              at < end &&
              ++cellsSeen % 24 === 0 &&
              at > (shared.at(-1)?.at ?? -Infinity)
            ) {
              shared.push({
                at,
                through,
                width,
                calls,
                body: copy<T.BodyState>(b),
                worst: result.worst,
                worstOf: result.worstOf,
              });
            }
          }
        }
      }
      at = end;
      if (endpoints) {
        budget?.debit('reads');
        const reading = readBody(b, end, ctx.effective.builtins.BODY_DEFAULTS, ctx.perception);
        endpoints.push({ fatigue: reading.perceived.fatigue, sleepiness: reading.perceived.sleepiness });
      }
      out.push(result);
    }
    return { ok: true, value: out };
  } catch (error) {
    return failure(error instanceof Error ? error.message : 'unsupported numerical forecast');
  }
}

/** Shared request/sample accounting; debit before work, including failed trials.
 * These counters bound numerical calls, not total CPU or boundary searches. */
type ProjectionWork = { rhs: number; fits: number; reads: number };
class ProjectionBudget {
  private readonly sample: ProjectionWork = { rhs: 0, fits: 0, reads: 0 };
  private readonly request: ProjectionWork;
  constructor(request: ProjectionWork) {
    this.request = request;
  }
  debit(kind: keyof ProjectionWork) {
    const cap = kind === 'reads' ? 131072 : 8192;
    if (this.sample[kind] >= cap || this.request[kind] >= cap * 2)
      throw new EngineLimitError(`limit-exceeded: observer body ${kind}`);
    this.sample[kind]++;
    this.request[kind]++;
  }
}

export const observerBodyAssumptions = [
  'Two assumed bodies use pressure 0.2 and 0.8; exertion solves the raw held fatigue exactly. These are neither target truth, probabilities nor a bracket of compatible bodies.',
  'Both assume age 30 years, awake and alive, satiety/hydration 0.7, fitness 0.5, health 1, pain/debt/depletion 0, circadian peak 15 hours, empty bladder and no injury, illness, exposure or pregnancy.',
  'Both use fresh undrawn body/doze continuation, upright posture, stimulation 0.5, no fasting, and explicit neutral surroundings: cold/dark/crowding/beauty/weather 0, day length 12 hours, indoors.',
  'Confidence below 0.12 and evidence older than 12 hours refuse by engineering policy. Confidence is not an error radius; queries never refresh evidence.',
  'Only declared loads are projected. Sampled peak estimates and endpoints do not predict autonomous sleep onset, departure, action admission or future evidence. Numerical tolerance 1e-12 and the 1 ms floor are not prediction accuracy.',
] as const;

/** SCOPE: body-only initialization and the existing forecast kernel. No actor,
 * ambient proxy, RunSpec, motives, continuation or RNG can enter this boundary. */
export function projectObserverBody(
  fatigue: number,
  now: number,
  spans: T.DeepReadonly<readonly T.BodyForecastLoad[]>,
  physical: T.DeepReadonly<T.BodyKernelEffective>,
): T.Result<T.ObserverBodyProjection> {
  const effective = freezeData(copy<T.BodyKernelEffective>(physical));
  const hash = hashCanonical('hf-run4/observer-body-physical/v1', effective);
  const birthAt = now - 30 * YEAR;
  if (!Number.isSafeInteger(now) || !Number.isSafeInteger(birthAt))
    return { ok: true, value: { status: 'unavailable', reason: 'unrepresentable-time' } };
  const frame: T.DeepReadonly<T.BodyKernelFrame> = {
    effective,
    effectiveParametersHash: hash,
    person: 'observer-body-sample',
    at: now,
    priorAt: now,
    phase: 0,
    fidelity: { mode: 'fine' },
    worldRevision: 0,
    causes: [],
  };
  const request: ProjectionWork = { rhs: 0, fits: 0, reads: 0 };
  const samples: Extract<T.ObserverBodyProjection, { status: 'available' }>['samples'][number][] = [];
  const initialized = [];
  try {
    for (const [name, pressure] of [
      ['lower-pressure', 0.2],
      ['higher-pressure', 0.8],
    ] as const) {
      const budget = new ProjectionBudget(request);
      const p = effective.builtins.BODY_DEFAULTS;
      const sleepiness = clip(
        p.sleepinessPressureWeight * pressure +
          p.sleepinessCircadianWeight * (1 - circadianAlertness(now, 15 * 3600000)),
      );
      const exertion = 1 - (1 - fatigue) / (1 - 0.5 * sleepiness);
      if (!Number.isFinite(exertion) || exertion < 0 || exertion > 1)
        return {
          ok: true,
          value: { status: 'unavailable', reason: 'unrepresentable-exertion', sample: name },
        };
      const body = init(
        {
          satiety: 0.7,
          hydration: 0.7,
          sleepPressure: pressure,
          exertion,
          fitness: 0.5,
          health: 1,
          pain: 0,
          sleepDebtHours: 0,
          depletion: 0,
          circadianPeakMs: 15 * 3600000,
          asleep: false,
          since: now,
          doze: {
            context: { posture: 'upright', stimulation: 0.5 },
            basis: { kind: 'authored', author: 'observer-body-assumptions', at: now },
          },
          bladder: { fill: 0, pending: 0 },
          injuries: [],
          illnesses: [],
          exposures: [],
        },
        frame,
      );
      budget.debit('reads');
      const reading = readBody(body.state, now, p, { fasting: false, fastingDays: 0 });
      if (reading.perceived.fatigue !== fatigue)
        return {
          ok: true,
          value: { status: 'unavailable', reason: 'unrepresentable-readout', sample: name },
        };
      initialized.push({ name, pressure, exertion, body, reading, budget });
    }
    for (const { name, pressure, exertion, body, reading, budget } of initialized) {
      const endpoints: { fatigue: number; sleepiness: number }[] = [];
      const result = forecast(
        body.state,
        spans,
        {
          ...frame,
          continuation: body.continuation,
          dozeContinuation: body.dozeContinuation,
          life: { birthAt },
          perception: { fasting: false, fastingDays: 0 },
          environment: {
            cold: 0,
            dark: 0,
            crowding: 0,
            beauty: 0,
            weather: 0,
            dayLengthHours: 12,
            outdoors: false,
          },
        },
        budget,
        endpoints,
      );
      if (!result.ok) return result;
      samples.push({
        name,
        initial: {
          fatigue: reading.perceived.fatigue,
          sleepiness: reading.perceived.sleepiness,
          pressure,
          exertion,
        },
        spans: result.value.map((span, i) => ({ ...span, endpoint: required(endpoints[i]) })),
      });
    }
    return { ok: true, value: { status: 'available', samples } };
  } catch (error) {
    return {
      ok: false,
      error: {
        code: 'limit-exceeded',
        path: '$.bodyForecast',
        message: error instanceof Error ? error.message : 'observer body numerical work exhausted',
      },
    };
  }
}
