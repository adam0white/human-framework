/**
 * SCOPE: Needs as concurrent pulls. Physiological needs (food, water, sleep, rest, relief) are read each
 * time from the body's *perceived* readout; psychological needs (safety, belonging, esteem, autonomy,
 * competence, leisure, meaning) are stored reservoirs that drift toward context-dependent targets by
 * exponential relaxation, which is closed form, so one 600-minute step equals 600 one-minute steps.
 * Urgency is a convex (super-linear) function of the deficit below a per-person comfort threshold, with a
 * small residual tail above it. Borrowed shapes: concurrent need satisfaction without a sequential lock
 * (Tay & Diener 2011, rejecting obligatory Maslow stages), the SDT trio autonomy/competence/relatedness
 * (belonging here), and HEXACO/Schwartz scores used only as threshold and rate coefficients. The 'rest'
 * need reads perceived fatigue minus a share of sleepiness so that sleepiness is not counted twice (the
 * body's fatigue already folds it in). Parameters are engineering defaults for game time scales; this does
 * not claim an exhaustive need list, calibrated rates, or a universal weighting between needs.
 */

import {
  DAILY_NUMERICAL_POLICY,
  dailyPolicy,
  numericalTolerance,
  numericalWidth,
} from '../body/daily-policy.ts';

import {
  evaluateCell,
  initialWidth,
  integrateCell,
  LN2,
  output,
  quarticCoefficients,
  required,
  scalarAt,
  scalarReader,
} from '../body/span.ts';
import {
  characterTraitSegments,
  readCharacterTrait,
  readCharacterTrajectory,
  scoreNeedInputs,
  traitLine,
} from '../character/character.ts';
import { cloneData } from '../core/clone.ts';
import { clamp, clamp01, dexp, dpow } from '../core/index.ts';
import { EngineLimitError } from '../core/limit.ts';
import { keyOf, Memo, serial } from '../core/memo.ts';
import { readEnvironmentTrajectory } from '../environment/environment.ts';
import { hashCanonical } from '../run-canonical.ts';
import type {
  ActorState,
  NeedId,
  NeedReading,
  NeedReservoirs,
  PsychologicalNeed,
  ScalarCell,
  Unit,
} from '../run-schema.ts';

const PHYSIOLOGICAL_NEEDS = ['food', 'water', 'sleep', 'rest', 'relief'] as const;
const PSYCHOLOGICAL_NEEDS = [
  'safety',
  'belonging',
  'esteem',
  'autonomy',
  'competence',
  'leisure',
  'meaning',
] as const;
const NEED_ORDER = [...PHYSIOLOGICAL_NEEDS, ...PSYCHOLOGICAL_NEEDS] as const;

export const NEEDS_DEFAULTS = {
  /** Exponent on the relative deficit below threshold (2 = quadratic). */
  urgencySteepness: 2,
  /** Share of urgency from a gentle (1 - level)^2 tail that keeps a weak pull above threshold. */
  urgencyTail: 0.08,
  /** Base comfort thresholds before trait modulation. */
  thresholds: {
    food: 0.5,
    water: 0.55,
    sleep: 0.45,
    rest: 0.5,
    relief: 0.6,
    safety: 0.5,
    belonging: 0.45,
    esteem: 0.4,
    autonomy: 0.4,
    competence: 0.4,
    leisure: 0.4,
    meaning: 0.35,
  } satisfies Record<NeedId, Unit>,
  /** Threshold shift per unit of (trait - 0.5); 0.2 gives ±0.1 at the trait extremes. */
  traitCoefficient: 0.2,
  thresholdRange: [0.15, 0.85] as const,
  /** How much perceived sleepiness is subtracted from perceived fatigue to get the exertion part. */
  restSleepinessOverlap: 0.5,
  /** Rate multiplier on all reservoir drift while asleep. */
  asleepRate: 0.1,
  /** Half-lives in minutes and targets for reservoir drift. */
  belongingAloneHalfLife: 2160, // at extraversion 0.5; scaled by 1 / (0.5 + extraversion)
  belongingAloneTarget: 0,
  belongingTogetherHalfLife: 180,
  belongingSocialHalfLife: 90,
  belongingTogetherTarget: 1,
  leisureWorkHalfLife: 600,
  leisureWorkTarget: 0,
  leisureRecoverHalfLife: 90,
  leisureRecoverTarget: 1,
  leisureIdleHalfLife: 720,
  leisureIdleTarget: 0.6,
  autonomyHalfLife: 720,
  autonomyTarget: 0.7,
  competenceHalfLife: 2880,
  competenceTarget: 0.5,
  esteemHalfLife: 2880,
  esteemTarget: 0.5,
  meaningDecayHalfLife: 7200,
  meaningDecayTarget: 0,
  meaningRecoverHalfLife: 120,
  meaningRecoverTarget: 1,
  safetyHalfLife: 720,
  safetyTarget: 0.8,
  socialTags: ['social', 'chat', 'talk', 'family', 'visit', 'shared-work'],
  workTags: ['work'],
  leisureTags: ['leisure', 'play'],
  meaningTags: ['worship', 'service', 'charity', 'meaningful'],
  /** Minimum half-life so trait-scaled half-lives never hit decay()'s instant path. */
  minHalfLife: 1,
  /** Floor weight in meanSatisfaction so a well-satisfied person degrades to a plain mean. */
  meanFloorWeight: 0.1,
};

export const DEFAULT_NEEDS: NeedReservoirs = {
  safety: 0.8,
  belonging: 0.7,
  esteem: 0.6,
  autonomy: 0.7,
  competence: 0.6,
  leisure: 0.6,
  meaning: 0.6,
};

/**
 * Super-linear urgency: exactly 1 at level 0, rising convexly as level falls below `threshold`, and only a
 * small residual tail above it (≈0.003 at level 0.8 with defaults).
 */
export function urgency(level: Unit, threshold = 0.5, steepness = NEEDS_DEFAULTS.urgencySteepness): Unit {
  const l = clamp01(level);
  const t = clamp(threshold, 0.05, 0.95);
  const deficit = clamp01((t - l) / t);
  const tail = NEEDS_DEFAULTS.urgencyTail;
  return clamp01((1 - tail) * dpow(deficit, steepness) + tail * dpow(1 - l, 2));
}

/** Per-person comfort threshold for a need: base plus trait/value coefficients. */
export function needThreshold(
  p: Pick<ActorState, 'traits' | 'values'>,
  id: NeedId,
  defaults: import('../run-schema.ts').DeepReadonly<
    import('../run-schema.ts').Effective_NEEDS_DEFAULTS
  > = NEEDS_DEFAULTS,
): Unit {
  const base = defaults.thresholds[id];
  const k = defaults.traitCoefficient;
  const t = p.traits;
  let shift = 0;
  switch (id) {
    case 'belonging':
      shift = k * (t.extraversion - 0.5);
      break;
    case 'safety':
      shift = k * (t.emotionality - 0.5);
      break;
    case 'leisure':
      shift = k * (0.5 * (t.openness - 0.5) + 0.5 * (p.values.stimulation - 0.5));
      break;
    case 'competence':
      shift = k * (t.conscientiousness - 0.5);
      break;
    case 'meaning':
      shift = k * (p.values.tradition - 0.5);
      break;
    case 'autonomy':
      shift = k * (p.values.selfDirection - 0.5);
      break;
    case 'esteem':
      shift = k * (p.values.achievement - 0.5);
      break;
    case 'relief':
      shift = k * 0.5 * (t.emotionality - 0.5);
      break;
    default:
      shift = 0;
  }
  const [lo, hi] = defaults.thresholdRange;
  if (lo === undefined || hi === undefined) throw new RangeError('Invalid need threshold range');
  return clamp(base + shift, lo, hi);
}

/** A need's level in a reading (1 when absent). @internal */
export const levelOf = (needs: readonly NeedReading[], id: NeedId): number =>
  needs.find((n) => n.id === id)?.level ?? 1;
/** A need's urgency in a reading (0 when absent). @internal */
export const urgencyOf = (needs: readonly NeedReading[], id: NeedId): number =>
  needs.find((n) => n.id === id)?.urgency ?? 0;

const hasAny = (tags: readonly string[], set: readonly string[]): boolean =>
  tags.some((t) => set.includes(t));

/** Internal ms trajectory projection. Missing body evidence is a contract error. */
export const readNeedScalar = scalarAt;

type NeedSpan = Parameters<import('../run-schema.ts').NeedsOwner['advance']>[1];
type NeedKernelContext = Pick<
  NeedSpan,
  | 'person'
  | 'traits'
  | 'values'
  | 'character'
  | 'environment'
  | 'activity'
  | 'continuation'
  | 'body'
  | 'forcingPerMinute'
  | 'asleep'
> & {
  fidelity?: NeedSpan['fidelity'];
  effective: {
    builtins: Pick<
      import('../run-schema.ts').DeepReadonly<import('../run-schema.ts').EffectiveBuiltins>,
      'NEEDS_DEFAULTS' | 'ENVIRONMENT_DEFAULTS'
    >;
  };
};
/** Integrate the clipped affine rate. Keep the anchor and first boundary
 * for one proposal. Longer reads follow every subsequent trait segment. */
function belongingReader(context: NeedKernelContext, anchorValue: number) {
  const d = context.effective.builtins.NEEDS_DEFAULTS;
  const from = context.continuation.anchor.at;
  const scale = LN2 * (context.asleep ? d.asleepRate : 1);
  const { line, until } = traitLine(context.character, 'extraversion', from);
  const cap = 1 / d.minHalfLife;
  const accumulate = (integral: number, duration: number, initial: number, slope: number) => {
    const a = (0.5 + initial) / d.belongingAloneHalfLife;
    const b = slope / d.belongingAloneHalfLife;
    const split = b === 0 ? duration : Math.max(0, Math.min(duration, (cap - a) / b));
    // Preserve the left-to-right sum across both sides and every segment.
    const left = a + b * (split / 2);
    const right = a + b * (split + (duration - split) / 2);
    integral += left >= cap ? cap * split : split * left;
    integral += right >= cap ? cap * (duration - split) : (duration - split) * right;
    return integral;
  };
  return (at: number) => {
    if (at >= from && at <= until)
      return scale * accumulate(0, (at - from) / 60000, anchorValue, at === from ? 0 : line(at));
    const path = characterTraitSegments(context.character, 'extraversion', from, at);
    let integral = 0;
    for (const segment of path.segments) {
      if (segment.kind !== 'linear' && segment.kind !== 'constant')
        throw new RangeError('Expected affine Character law');
      const duration = (segment.to - segment.from) / 60000;
      const initial = segment.kind === 'constant' ? segment.value : segment.initial;
      const slope = segment.kind === 'constant' ? 0 : segment.ratePerMinute;
      integral = accumulate(integral, duration, initial, slope);
    }
    return scale * integral;
  };
}
/** Every interpolation sample in a proposal uses the same semantic anchor.
 * Keep the canonical cells already integrated for varying forcing. A read
 * inside a cell never resets its endpoint, width, or work budget. This reader
 * lives for one proposal and cannot carry premises into another one. */
function reservoirReader(context: NeedKernelContext) {
  const d = context.effective.builtins.NEEDS_DEFAULTS;
  const from = context.continuation.anchor.at;
  if (!Number.isSafeInteger(from)) throw new RangeError('Invalid need clock');
  const tags = context.activity?.offer.tags ?? [];
  const social = hasAny(tags, d.socialTags);
  const together = context.activity?.offer.participants.some((id) => id !== context.person) ?? false;
  const work = hasAny(tags, d.workTags),
    leisure = hasAny(tags, d.leisureTags),
    meaning = hasAny(tags, d.meaningTags);
  const live = readCharacterTrajectory(context.character, context.continuation.anchor.at);
  const settings: Record<PsychologicalNeed, [number, number]> = {
    belonging:
      together || social
        ? [social ? d.belongingSocialHalfLife : d.belongingTogetherHalfLife, d.belongingTogetherTarget]
        : [d.belongingAloneHalfLife / (0.5 + clamp01(live.traits.extraversion)), d.belongingAloneTarget],
    leisure:
      leisure && !work
        ? [d.leisureRecoverHalfLife, d.leisureRecoverTarget]
        : work && !leisure
          ? [d.leisureWorkHalfLife, d.leisureWorkTarget]
          : [d.leisureIdleHalfLife, d.leisureIdleTarget],
    meaning: meaning
      ? [d.meaningRecoverHalfLife, d.meaningRecoverTarget]
      : [d.meaningDecayHalfLife, d.meaningDecayTarget],
    safety: [d.safetyHalfLife, d.safetyTarget],
    autonomy: [d.autonomyHalfLife, d.autonomyTarget],
    competence: [d.competenceHalfLife, d.competenceTarget],
    esteem: [d.esteemHalfLife, d.esteemTarget],
  };
  const environment = readEnvironmentTrajectory(context.environment, from, context.effective);
  const laws = PSYCHOLOGICAL_NEEDS.map((id) => {
    const [halfLife, target] = settings[id];
    const rate = (LN2 / Math.max(d.minHalfLife, halfLife)) * (context.asleep ? d.asleepRate : 1);
    const force = (environment.needsPerMinute[id] ?? 0) + (context.forcingPerMinute.command[id] ?? 0);
    const varyingRate = id === 'belonging' && !together && !social;
    const varyingForce = id === 'autonomy' && (context.environment.percept.crowding ?? 0) > 0;
    const initial = context.continuation.state[id];
    if (varyingRate && force === 0) {
      const exposure = belongingReader(context, live.traits.extraversion);
      return {
        id,
        read: (at: number) => target + (initial - target) * dexp(-exposure(at)),
      };
    }
    if (!varyingRate && !varyingForce) {
      const equilibrium = target + force / rate;
      return {
        id,
        read: (_: number, minutes: number) => equilibrium + (initial - equilibrium) * dexp(-rate * minutes),
      };
    }
    const cells: { to: number; cell: ScalarCell }[] = [];
    let left = from,
      y = initial,
      calls = 0;
    let width = context.fidelity
      ? numericalWidth(initialWidth(halfLife), context.fidelity, true)
      : initialWidth(halfLife);
    const read = (at: number) => {
      if (at === from) return initial;
      while (left < at) {
        const next = integrateCell(
          left,
          [y],
          width,
          (t, values) => {
            const h = varyingRate
              ? d.belongingAloneHalfLife /
                (0.5 + clamp01(readCharacterTrait(context.character, t, 'extraversion')))
              : halfLife;
            const k = (LN2 / Math.max(d.minHalfLife, h)) * (context.asleep ? d.asleepRate : 1);
            const forcing =
              (readEnvironmentTrajectory(context.environment, t, context.effective).needsPerMinute[id] ?? 0) +
              (context.forcingPerMinute.command[id] ?? 0);
            return [k * (target - (values[0] ?? 0)) + forcing];
          },
          numericalTolerance(context.fidelity),
        );
        calls += next.calls;
        if (calls > 8192) throw new EngineLimitError('Need forced relaxation work limit exceeded');
        cells.push({ to: next.to, cell: required(next.cells[0]) });
        y = required(next.values[0]);
        left = next.to;
        width = next.nextWidth;
      }
      // Samples can arrive out of order. At a join the earlier cell owns the endpoint.
      let lo = 0,
        hi = cells.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (required(cells[mid]).to < at) lo = mid + 1;
        else hi = mid;
      }
      return evaluateCell(required(cells[lo]).cell, at);
    };
    return { id, read };
  });
  return (at: number, reservoirs = { ...context.continuation.state }): NeedReservoirs => {
    const whole = Math.floor(at);
    if (!Number.isSafeInteger(whole)) throw new RangeError('Invalid need clock');
    const elapsed = whole - from;
    if (elapsed < 0 || !Number.isSafeInteger(elapsed)) throw new RangeError('Invalid need duration');
    const minutes = (elapsed + (at - whole)) / 60000;
    for (const law of laws) reservoirs[law.id] = clamp01(law.read(at, minutes));
    return reservoirs;
  };
}

export function materializeNeeds(context: NeedKernelContext, at: number): NeedReservoirs {
  return reservoirReader(context)(at);
}

/** Both perceived physiological paths and psychological reservoirs force affect. */
export function needSatisfactionAt(context: NeedKernelContext, at: number): number {
  return satisfactionReader(context)(at);
}
// Use one list of readouts for the value and for every interval cache key.
function perceivedPaths(context: NeedKernelContext) {
  const path = (field: import('../run-schema.ts').BodyTrajectory['readout'][number]['field']) => {
    const row = context.body.readout.find((r) => r.field === field);
    if (!row) throw new RangeError(`Need trajectory lacks ${field}`);
    return row.path;
  };
  return {
    sleep: path('perceived-sleepiness'),
    hunger: path('perceived-hunger'),
    thirst: path('perceived-thirst'),
    fatigue: path('perceived-fatigue'),
    pain: path('perceived-pain'),
  };
}
function satisfactionReader(
  context: NeedKernelContext,
  read = reservoirReader(context),
  paths = perceivedPaths(context),
) {
  const d = context.effective.builtins.NEEDS_DEFAULTS;
  const sleep = scalarReader(paths.sleep),
    hunger = scalarReader(paths.hunger),
    thirst = scalarReader(paths.thirst),
    fatigue = scalarReader(paths.fatigue),
    pain = scalarReader(paths.pain);
  const [lowThreshold, highThreshold] = d.thresholdRange;
  if (lowThreshold === undefined || highThreshold === undefined)
    throw new RangeError('Invalid need threshold range');
  const scratch = { ...context.continuation.state };
  return (at: number) => {
    const sleepy = sleep(at);
    const current = read(at, scratch);
    const { traits: t, values: v } = scoreNeedInputs(context.character, at),
      k = d.traitCoefficient;
    let num = 0,
      den = 0;
    const add = (base: number, value: number, shift = 0) => {
      const threshold = clamp(base + k * shift, lowThreshold, highThreshold);
      const level = clamp01(value),
        deficit = clamp01((threshold - level) / threshold);
      const u = clamp01(
        (1 - d.urgencyTail) * dpow(deficit, d.urgencySteepness) + d.urgencyTail * dpow(1 - level, 2),
      );
      const weight = d.meanFloorWeight + u;
      num += weight * level;
      den += weight;
    };
    // Accumulate in NEED_ORDER. The trajectory read makes no temporary
    // level or threshold records for the twelve terms at each sample.
    const b = d.thresholds;
    add(b.food, 1 - clamp01(hunger(at)));
    add(b.water, 1 - clamp01(thirst(at)));
    add(b.sleep, 1 - clamp01(sleepy));
    add(b.rest, 1 - clamp01(fatigue(at) - d.restSleepinessOverlap * sleepy));
    add(b.relief, 1 - clamp01(pain(at)), 0.5 * (t.emotionality - 0.5));
    add(b.safety, current.safety, t.emotionality - 0.5);
    add(b.belonging, current.belonging, t.extraversion - 0.5);
    add(b.esteem, current.esteem, v.achievement - 0.5);
    add(b.autonomy, current.autonomy, v.selfDirection - 0.5);
    add(b.competence, current.competence, t.conscientiousness - 0.5);
    add(b.leisure, current.leisure, 0.5 * (t.openness - 0.5) + 0.5 * (v.stimulation - 0.5));
    add(b.meaning, current.meaning, v.tradition - 0.5);
    return clamp01(num / den);
  };
}

/** Deterministic adaptive quartic projection; error values are estimates, not certificates. */
export function projectNeedTrajectory(context: NeedKernelContext): import('../run-schema.ts').NeedTrajectory {
  return projection(context);
}
function projection(context: NeedKernelContext, read?: ReturnType<typeof reservoirReader>) {
  // Pure in the inputs below; frozen trajectory pieces (memo products) enter by identity.
  // body.id names only the condition, so the readout segments themselves are keyed.
  const d = context.effective.builtins;
  const premises = JSON.stringify([
    context.person,
    keyOf(context.character),
    keyOf(context.environment),
    context.body.id,
    numericalTolerance(context.fidelity),
    context.continuation,
    context.activity,
    context.forcingPerMinute.command,
    context.asleep,
    keyOf(d.NEEDS_DEFAULTS),
    keyOf(d.ENVIRONMENT_DEFAULTS),
  ]);
  // A field name is a string, a frozen segment serial a number and a
  // mutable segment an object. Their JSON encodings cannot overlap.
  const daily = dailyPolicy(context.fidelity);
  const readout: (string | number | object)[] = [];
  for (const { field, path } of context.body.readout) {
    readout.push(field);
    for (const s of path.segments) {
      // A complete daily cell has no reusable readout identity. A shallow
      // freeze cannot give a quartic one either, at any resolution.
      const frozen = Object.isFrozen(s);
      if (
        (!frozen && daily) ||
        (frozen &&
          s.kind === 'quartic' &&
          (!Object.isFrozen(s.cell) || !Object.isFrozen(s.cell.coefficients)))
      )
        return buildNeedTrajectory(context, premises, read, false);
      readout.push(frozen ? serial(s) : s);
    }
  }
  return needPaths.get(`${premises}${JSON.stringify(readout)}`, () =>
    buildNeedTrajectory(context, premises, read),
  );
}
type NeedSegments = import('../run-schema.ts').ScalarTrajectory['segments'];
const needPaths = new Memo<import('../run-schema.ts').NeedTrajectory>(256);
/** SCOPE: the fit of one interval between body breakpoints. It reads the premises and the body segments that touch
 * the interval, ends included: a sample at a shared end reads the earlier segment. A later probe whose body path
 * starts or stops elsewhere keeps the fits of the intervals both have. */
const needFits = new Memo<{ segments: NeedSegments; evaluations: number }>(1024);
const needIds = new Memo<{ id: import('../run-schema.ts').Hash }>(256);
function buildNeedTrajectory(
  context: NeedKernelContext,
  premises: string,
  read?: ReturnType<typeof reservoirReader>,
  reuseFits = true,
): import('../run-schema.ts').NeedTrajectory {
  // Body descriptors retain full canonical cells even when materialized inside one.
  // Fit those cells, never a caller-clipped subinterval under the same identity.
  const from = Math.max(
      context.continuation.anchor.at,
      context.character.continuation.state.character.agedTo,
      ...context.body.readout.map((r) => Math.min(...r.path.segments.map((s) => s.from))),
    ),
    to = Math.min(...context.body.readout.map((r) => Math.max(...r.path.segments.map((s) => s.to))));
  if (!Number.isFinite(from) || !Number.isFinite(to) || to < from)
    throw new RangeError('Need trajectory lacks canonical body coverage');
  const segments: NeedSegments[number][] = [];
  let evaluations = 0;
  const inputs = perceivedPaths(context);
  const satisfaction = satisfactionReader(context, read, inputs);
  const sampled = new Map<number, number>();
  const sample = (at: number) => {
    // Adjacent intervals and bisections share abscissae. The work contract
    // still counts every request, including a repeated endpoint.
    if (++evaluations > 8192) throw new EngineLimitError('Need trajectory work limit exceeded');
    const known = sampled.get(at);
    if (known !== undefined) return known;
    const value = satisfaction(at);
    sampled.set(at, value);
    return value;
  };
  const fit = (left: number, right: number): void => {
    if (segments.length >= 1024) throw new EngineLimitError('Need trajectory segment limit exceeded');
    const values = [0, 0.25, 0.5, 0.75, 1].map((x) => sample(left + (right - left) * x));
    const c = quarticCoefficients(values);
    let error = 0;
    for (const x of [0.125, 0.375, 0.625, 0.875])
      error = Math.max(
        error,
        Math.abs(
          sample(left + (right - left) * x) - ((((c[4] * x + c[3]) * x + c[2]) * x + c[1]) * x + c[0]),
        ),
      );
    // A kink (a pain or injury threshold) is isolated by bisection to one millisecond and kept there with
    // its estimated error, as body readouts are (span.ts sampledPath); no wider residual is accepted.
    if (error > numericalTolerance(context.fidelity) && right - left > 1) {
      const mid = left + Math.floor((right - left) / 2);
      fit(left, mid);
      fit(mid, right);
      return;
    }
    segments.push({
      kind: 'quartic',
      from: left,
      to: right,
      cell: {
        originMs: left,
        leftOffsetMinutes: 0,
        rightOffsetMinutes: (right - left) / 60000,
        coefficients: c,
        estimatedError: error,
      },
    });
  };
  if (from === to) segments.push({ kind: 'constant', from, to, value: sample(from) });
  else {
    // Every body readout contributes breakpoints to the mesh. Once an
    // interval [a, b] is fixed, only the five perceived paths above can
    // affect its samples. Their order is fixed by perceivedPaths.
    const cuts = new Set([from, to]);
    for (const row of context.body.readout)
      for (const s of row.path.segments) {
        if (s.from > from && s.from < to) cuts.add(s.from);
        if (s.to > from && s.to < to) cuts.add(s.to);
      }
    const boundaries = [...cuts].sort((a, b) => a - b);
    // Samples at a shared endpoint read the earlier segment.
    const readers =
      reuseFits &&
      Object.values(inputs).map((path) => {
        const ids = path.segments.map((s) => keyOf(s));
        let first = 0;
        return (a: number, b: number) => {
          while (first < ids.length && required(path.segments[first]).to < a) first++;
          let limit = first;
          while (limit < ids.length && required(path.segments[limit]).from <= b) limit++;
          return ids.slice(first, limit);
        };
      });
    for (let i = 1; i < boundaries.length; i++) {
      const a = boundaries[i - 1],
        b = boundaries[i];
      if (a === undefined || b === undefined) continue;
      if (!readers) {
        fit(a, b);
        continue;
      }
      const read = readers.map((scan) => scan(a, b));
      let fitted = false;
      const known = needFits.get(`${premises}${a},${b}${JSON.stringify(read)}`, () => {
        fitted = true;
        const first = segments.length,
          before = evaluations;
        fit(a, b);
        return { segments: segments.slice(first), evaluations: evaluations - before };
      });
      if (fitted) continue;
      // The limits count a reused fit too; past one, fitting again refuses where it always did.
      if (evaluations + known.evaluations > 8192 || segments.length + known.segments.length > 1024) fit(a, b);
      else {
        evaluations += known.evaluations;
        segments.push(...known.segments);
      }
    }
  }
  return {
    id: needIds.get(`${premises}${JSON.stringify([context.character.id, context.environment.id])}`, () => ({
      id: hashCanonical(
        'need-path',
        context.person,
        context.continuation,
        context.character.id,
        context.environment.id,
        context.body.id,
        context.activity,
        context.forcingPerMinute.command,
        context.asleep,
        context.effective.builtins.NEEDS_DEFAULTS,
      ),
    })).id,
    from,
    to,
    satisfaction: { from, to, segments },
  };
}

/** The declaration holds psychological stores at this phase of the day.
 * Rebase future relaxation at the end, after any reached appraisals. */
export function passNeeds(state: Readonly<NeedReservoirs>, person: string, to: number) {
  return {
    ...output({ ...state }, to),
    continuation: {
      anchor: { at: to, conditionId: `passage:needs:${person}:${to}` },
      state: { ...state },
      numericalPolicy: DAILY_NUMERICAL_POLICY as typeof DAILY_NUMERICAL_POLICY,
    },
  };
}

export const needsOwner: import('../run-schema.ts').NeedsOwner = {
  read(state, context) {
    const d = context.effective.builtins.NEEDS_DEFAULTS,
      perceived = context.body.perceived;
    const levels: Record<NeedId, number> = {
      ...state,
      food: 1 - clamp01(perceived.hunger),
      water: 1 - clamp01(perceived.thirst),
      sleep: 1 - clamp01(perceived.sleepiness),
      rest: 1 - clamp01(perceived.fatigue - d.restSleepinessOverlap * perceived.sleepiness),
      relief: 1 - clamp01(perceived.pain),
    };
    return NEED_ORDER.map((id) => {
      const level = clamp01(levels[id]),
        threshold = needThreshold(context, id, d),
        deficit = clamp01((threshold - level) / threshold);
      return {
        id,
        level,
        urgency: clamp01(
          (1 - d.urgencyTail) * dpow(deficit, d.urgencySteepness) + d.urgencyTail * dpow(1 - level, 2),
        ),
      };
    });
  },
  initialize(input) {
    return { ...input };
  },
  advance(priorState, context) {
    const wasDaily = context.continuation.numericalPolicy === DAILY_NUMERICAL_POLICY;
    const isDaily = dailyPolicy(context.fidelity);
    // Rebase only a fidelity transition from the state already reached. In
    // particular, daily accuracy must never be applied to a preceding fine span.
    const kernel: typeof context =
      wasDaily === isDaily
        ? context
        : {
            ...context,
            continuation: {
              anchor: {
                at: context.from,
                conditionId: context.continuation.anchor.conditionId,
              },
              state: cloneData(priorState),
              ...(isDaily ? { numericalPolicy: DAILY_NUMERICAL_POLICY } : {}),
            },
          };
    const read = reservoirReader(kernel);
    const state = read(context.to);
    // Every daily boundary is already a semantic scheduler boundary. Retaining
    // its reached reservoir values bounds varying-force integration to one day
    // instead of reintegrating the entire chapter at every trajectory sample.
    const atDailyBoundary =
      context.fidelity.mode === 'daily' &&
      (context.to - context.fidelity.anchor) % context.fidelity.dayMs === 0;
    const continuation =
      atDailyBoundary && context.to > kernel.continuation.anchor.at
        ? {
            ...kernel.continuation,
            anchor: { at: context.to, conditionId: kernel.continuation.anchor.conditionId },
            state: cloneData(state),
          }
        : cloneData(kernel.continuation);
    return {
      state,
      continuation,
      trajectory: projection(kernel, read),
      effects: { terms: [], modifiers: [], appraisals: [] },
      events: [],
      nextBoundary: null,
      advancedThrough: context.to,
    };
  },
  receive(previous, input, context) {
    const state = { ...previous };
    if (input.kind === 'curiosity-reward') {
      state.leisure = clamp01(state.leisure + input.leisure);
      state.competence = clamp01(state.competence + input.competence);
    } else if (input.kind === 'realized-outcome') {
      for (const id of PSYCHOLOGICAL_NEEDS) {
        const delta = input.needs[id];
        if (delta !== undefined) state[id] = clamp01(state[id] + delta);
      }
    } else state.autonomy = clamp01(state.autonomy + input.autonomy);
    return {
      state,
      continuation: {
        anchor: { at: context.at, conditionId: input.evidenceId },
        state: { ...state },
        ...(dailyPolicy(context.fidelity) ? { numericalPolicy: DAILY_NUMERICAL_POLICY } : {}),
      },
      effects: { terms: [], modifiers: [], appraisals: [] },
      events: [],
      nextBoundary: null,
      advancedThrough: context.at,
    };
  },
  validate(state) {
    return PSYCHOLOGICAL_NEEDS.filter(
      (id) => !Number.isFinite(state[id]) || state[id] < 0 || state[id] > 1,
    ).map((id) => ({
      path: `needs.${id}`,
      code: 'invalid-schema' as const,
      message: 'Invalid need reservoir',
    }));
  },
};
