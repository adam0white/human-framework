/** SCOPE: HF4 always-present owner. Source equations use immutable run parameters; no legacy continuation. */
import { cloneData } from '../core/clone.ts';
import { clamp01, decay, dexp, dlog, sigmoid } from '../core/index.ts';
import { learningMultiplier } from '../lifecourse/development.ts';
import type { EffectiveParameters, Skill, SkillChange, Time } from '../run-schema.ts';

const MINUTES_PER_DAY = 1440;
export const SKILL_DEFAULTS = {
  /** Level of an unknown/untrained skill. */
  base: 0.05,
  /** Fraction of the highest gain above `base` that survives indefinite disuse. */
  retentionFloor: 0.6,
  /** Half-life (minutes) of the forgettable part of a gain during non-practice. */
  forgetHalfLife: 180 * MINUTES_PER_DAY,
  /** Initial learning rate per practice hour on (1 - level) with ideal challenge. */
  rate0: 0.02,
  /** Practice hours over which the rate halves (power-law scale). */
  rateScaleHours: 20,
  /** difficulty - level at which practice teaches most (desirable difficulty). */
  challengeOptimum: 0.1,
  /** Width (sd) of the challenge bell in level units. */
  challengeWidth: 0.2,
  /** Learning fraction retained when practice is far too easy or far too hard. */
  challengeFloor: 0.15,
  /** Learning multiplier on failed attempts relative to successes. */
  failureLearning: 0.6,
  /** Logistic slope on (effective skill - difficulty). */
  successSlope: 10,
  /** Logistic offset: at effective skill == difficulty, chance = sigmoid(bias) ≈ 0.73. */
  successBias: 1,
  /** Effective skill multiplier at zero capacity (1 at full capacity). */
  capacityFloor: 0.5,
  /** Effective skill added by full support (tools, help, instruction). */
  supportBonus: 0.15,
  /** Learning multiplier at practice quality 0 and 1 (0.5 → 1). Engineering assumption (see SCOPE). */
  qualityLow: 0.5,
  qualityHigh: 1.5,
  /** Extra learning from a fully engaged teacher at least `instructionGapScale` above the learner (1 = twice). */
  instructionGain: 1,
  instructionGapScale: 0.3,
  /** Observation learns at this fraction of practice's rate, toward `observeCeiling` × the model's level. */
  observeRate: 0.3,
  observeCeiling: 0.6,
  /**
   * Practice hours that double the forgetting half-life through consolidation:
   * half-life = forgetHalfLife × (1 + hours / consolidationHours). Engineering assumption (see SCOPE).
   */
  consolidationHours: 300,
} as const;

type SkillDefaults = EffectiveParameters['builtins']['SKILL_DEFAULTS'];

// Read competence at one instant. Inspection, direct practice and transfer
// must all start on the same forgetting curve.
function retainedAt(
  s: Readonly<Skill> | undefined,
  at: Time,
  d: SkillDefaults,
  consolidationHours = d.consolidationHours,
): number {
  if (!s) return d.base;
  const gained = Math.max(0, (s.peakLevel ?? s.level) - d.base);
  const floor = Math.min(s.level, d.base + d.retentionFloor * gained);
  return clamp01(
    decay(
      s.level,
      Math.max(0, at - s.lastPracticed) / 60000,
      d.forgetHalfLife * (1 + s.practicedMs / 3600000 / Math.max(1, consolidationHours)),
      floor,
    ),
  );
}

// A short refresher may leave the learner below an earlier peak. Keep
// its contribution to the floor without restoring lost competence.
function anchor(prior: Readonly<Skill> | undefined, level: number, practicedMs: number, at: Time): Skill {
  const next: Skill = { level, practicedMs, lastPracticed: Math.max(at, prior?.lastPracticed ?? at) };
  const peak = prior?.peakLevel ?? prior?.level;
  if (peak !== undefined && peak > level) next.peakLevel = peak;
  return next;
}

/** HF4 learning and retention. Practice durations are milliseconds in state, minutes in equations. */
export const skillsOwner: import('../run-schema.ts').SkillsOwner = {
  initialize(input, context) {
    return {
      skills: Object.fromEntries(input.map(({ id, ...skill }) => [id, skill])),
      skillRetention: { consolidationHours: context.effective.builtins.SKILL_DEFAULTS.consolidationHours },
    };
  },
  advance(_state, context) {
    // Levels remain anchored at lastPracticed. Rust is read at use, never compounded at call targets.
    return {
      state: cloneData(context.continuation.state) as Record<string, import('../run-schema.ts').Skill>,
      continuation: cloneData(
        context.continuation,
      ) as import('../run-schema.ts').DeliberationContinuation['skills'],
      consolidationHours: context.consolidationHours,
      effects: { terms: [], modifiers: [], appraisals: [] },
      events: [],
      nextBoundary: null,
      advancedThrough: context.to,
    };
  },
  learn(previous, input, context) {
    const state = cloneData(previous) as Record<string, import('../run-schema.ts').Skill>;
    const d = context.effective.builtins.SKILL_DEFAULTS;
    const changes: (SkillChange & { fromSkill?: string })[] = [];
    const witness = input.kind === 'witness';
    const skill = input.kind === 'practice' ? input.activity.offer.demands.skill?.id : input.data.skill;
    if (skill !== undefined) {
      const existing = state[skill];
      const prior = existing?.practicedMs ?? 0;
      const before = retainedAt(existing, context.at, d);
      const rawDuration =
        input.kind === 'practice' ? input.outcome.end - input.outcome.start : input.data.durationMs;
      if (!Number.isSafeInteger(rawDuration) || rawDuration < 0)
        throw new RangeError('Invalid learning duration');
      const minutes = rawDuration / 60000;
      const domain = witness
        ? input.data.domain
        : input.kind === 'recorded-practice'
          ? context.skills.find((definition) => definition.id === skill)?.domain
          : (input.activity.offer.demands.skill?.domain ?? 'general');
      if (domain === undefined) throw new RangeError('Unknown practice skill');
      const learning =
        Math.max(0, learningMultiplier(context.ageYears, domain)) * (context.aptitude[skill] ?? 1);
      const hours = prior / 3600000;
      const exposure =
        d.rate0 *
        d.rateScaleHours *
        dlog((1 + (hours + minutes / 60) / d.rateScaleHours) / (1 + hours / d.rateScaleHours));
      let after = before;
      let practiceExposure = 0;
      if (witness) {
        const ceiling = d.observeCeiling * clamp01(input.data.modelLevel);
        if (ceiling > before && minutes > 0)
          after = clamp01(before + (ceiling - before) * (1 - dexp(-learning * d.observeRate * exposure)));
      } else {
        const routine = input.kind === 'recorded-practice';
        const difficulty = routine ? input.data.difficulty : input.activity.offer.demands.skill?.difficulty;
        const gap = (difficulty ?? before) - before;
        const z = (gap - d.challengeOptimum) / d.challengeWidth;
        const challenge = d.challengeFloor + (1 - d.challengeFloor) * dexp(-0.5 * z * z);
        let k =
          learning *
          challenge *
          (routine || input.outcome.status === 'completed' ? 1 : d.failureLearning) *
          exposure;
        const practice = routine ? undefined : input.outcome.actual.practice;
        const quality = routine ? input.data.quality : practice?.quality;
        if (quality !== undefined) {
          const q = clamp01(quality);
          k *=
            q <= 0.5
              ? d.qualityLow + (1 - d.qualityLow) * (q / 0.5)
              : 1 + (d.qualityHigh - 1) * ((q - 0.5) / 0.5);
        }
        if (practice?.instruction)
          k *=
            1 +
            d.instructionGain *
              clamp01(practice.instruction.engagement ?? 1) *
              clamp01((clamp01(practice.instruction.level) - before) / d.instructionGapScale);
        const remaining = dexp(-k);
        if (remaining < 1) after = Math.max(before, clamp01(1 - (1 - before) * remaining));
        practiceExposure = k;
      }
      if (witness ? after > before : rawDuration > 0) {
        const practicedMsDelta = witness ? 0 : rawDuration;
        state[skill] = anchor(existing, after, prior + practicedMsDelta, context.at);
        changes.push({ skill, before, after, practicedMsDelta });
      }
      if (!witness && practiceExposure > 0)
        for (const transfer of [...context.transfers]
          .filter((t) => t.from === skill)
          .sort((a, b) => (a.to < b.to ? -1 : a.to > b.to ? 1 : 0))) {
          const remaining = dexp(-clamp01(transfer.fraction) * practiceExposure);
          // A zero contribution cannot restart the destination's forgetting
          // clock. Avoid cancellation in 1 - (1 - level) when it rounds to 1.
          if (remaining === 1) continue;
          const held = state[transfer.to];
          const level = retainedAt(held, context.at, d);
          const retained = clamp01(1 - (1 - level) * remaining);
          if (retained <= level) continue;
          changes.push({
            skill: transfer.to,
            fromSkill: skill,
            before: level,
            after: retained,
            practicedMsDelta: 0,
          });
          state[transfer.to] = anchor(held, retained, held?.practicedMs ?? 0, context.at);
        }
    }
    return {
      state,
      changes,
      effects: { terms: [], modifiers: [], appraisals: [] },
      events: [],
      nextBoundary: null,
      advancedThrough: context.at,
    };
  },
  successChance(state, input, context) {
    const d = context.effective.builtins.SKILL_DEFAULTS;
    const cap = clamp01(input.capacity);
    const effective =
      skillLevel({ ...state, effective: context.effective }, input.skill) *
        (d.capacityFloor + (1 - d.capacityFloor) * cap) +
      d.supportBonus * clamp01(input.support);
    return clamp01(sigmoid(d.successSlope * (effective - clamp01(input.difficulty)) + d.successBias));
  },
  validate(state) {
    const issues: import('../run-schema.ts').ValidationIssue[] = [];
    for (const [id, s] of Object.entries(state))
      if (
        !id ||
        !Number.isFinite(s.level) ||
        s.level < 0 ||
        s.level > 1 ||
        (s.peakLevel !== undefined &&
          (!Number.isFinite(s.peakLevel) || s.peakLevel < s.level || s.peakLevel > 1)) ||
        !Number.isSafeInteger(s.practicedMs) ||
        s.practicedMs < 0 ||
        !Number.isSafeInteger(s.lastPracticed)
      )
        issues.push({ path: `skills.${id}`, code: 'invalid-schema', message: 'Invalid skill state' });
    return issues;
  },
};

/** Pure retained competence. The stored level remains anchored at actual practice. */
export function skillLevel(
  p: Pick<import('../run-schema.ts').ActorState, 'skills' | 'now' | 'skillRetention'> & {
    effective: import('../run-schema.ts').EffectiveParameters;
  },
  id: string,
): number {
  return retainedAt(
    p.skills[id],
    p.now,
    p.effective.builtins.SKILL_DEFAULTS,
    p.skillRetention.consolidationHours,
  );
}
