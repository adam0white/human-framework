/** SCOPE: perceived conditional body forecasts through the body owner's exact numerical kernel.
 * No independent physiology, hidden context inference or competing narration path. */

import * as bodyModule from '../body/body.ts';
import { clamp01, round } from '../core/index.ts';
import type {
  BodyForecastLoad,
  BodyForecastSpan,
  BodyProjectionContext,
  BodyState,
  DeepReadonly,
  FrameContext,
  Offer,
  TermData,
} from '../run-schema.ts';
export const FORECAST_DEFAULTS = {
  comfortAt: 0.8,
  spentAt: 0.97,
  forecastScale: 1.2,
  maxSpans: 4,
  maxMinutes: 1440,
};
export function bodyForecastFor(
  state: DeepReadonly<BodyState>,
  offer: DeepReadonly<Offer>,
  context: DeepReadonly<FrameContext & BodyProjectionContext>,
  project?: ReturnType<typeof bodyModule.forecastsAt>,
): readonly BodyForecastSpan[] {
  if (offer.expected.followedBy.length === 0 || !state.alive) return [];
  const d = context.effective.builtins.FORECAST_DEFAULTS;
  const first = Math.min(d.maxMinutes * 60000, offer.durationMs);
  const spans: {
    label: string;
    durationMs: number;
    load: { effort: number; focus: number; mode: 'awake' | 'sleep' };
  }[] = [
    {
      label: offer.label,
      durationMs: first,
      load: { effort: offer.demands.effort, focus: offer.demands.focus, mode: offer.demands.mode },
    },
  ];
  let total = first;
  for (const follow of offer.expected.followedBy.slice(0, Math.max(0, d.maxSpans - 1))) {
    if (total + follow.durationMs > d.maxMinutes * 60000) break;
    total += follow.durationMs;
    spans.push({
      label: follow.label ?? 'after',
      durationMs: follow.durationMs,
      load: { effort: follow.effort, focus: follow.focus ?? 0, mode: 'awake' },
    });
  }
  const result = project ? project(spans) : bodyModule.bodyOwner.forecast(state, spans, context);
  if (!result.ok) throw new RangeError(result.error.message);
  return result.value;
}
export function compareForecasts(state: DeepReadonly<BodyState>, context: Projection) {
  const project = bodyModule.forecastsAt(state, context);
  return (offer: DeepReadonly<Offer>) => bodyForecastTerm(state, offer, context, project);
}

export function bodyForecastTerm(
  state: DeepReadonly<BodyState>,
  offer: DeepReadonly<Offer>,
  context: DeepReadonly<FrameContext & BodyProjectionContext>,
  project?: ReturnType<typeof bodyModule.forecastsAt>,
): TermData | undefined {
  const spans = bodyForecastFor(state, offer, context, project).slice(1);
  if (spans.length === 0) return undefined;
  const value = forecastPenalty(offer, context, spans);
  return value < 0 ? { source: 'forecast:body', value } : undefined;
}

type Projection = DeepReadonly<FrameContext & BodyProjectionContext>;
function forecastPenalty(
  offer: DeepReadonly<Offer>,
  context: Projection,
  spans: readonly BodyForecastSpan[],
) {
  const d = context.effective.builtins.FORECAST_DEFAULTS,
    at = offer.expected.forecastAt ?? d;
  let worst = 0;
  for (const span of spans) worst = Math.max(worst, span.worst);
  const t = clamp01((worst - at.comfortAt) / (at.spentAt - at.comfortAt));
  return round(-d.forecastScale * t * t * (3 - 2 * t));
}

/** Extra cost of this successor conditional on reaching it. Account for
 * occupied waiting as awake time. A declared follow-on schedule takes
 * precedence over inferred loads. Earlier extrema are already priced.
 * The owner caps one query at four spans over one day. Outside its verified
 * horizon the planner still prices effort, time and material, without claiming
 * a bodily forecast. This projection never spends the person's RNG. */
export function receivedBodyCost(
  state: DeepReadonly<BodyState>,
  offer: DeepReadonly<Offer>,
  steps: readonly import('./prospection.ts').PlanStep[],
  context: Projection,
): number {
  if (!state.alive || offer.expected.followedBy.length || !steps.length) return 0;
  const d = context.effective.builtins.FORECAST_DEFAULTS;
  const { effort, focus, mode } = offer.demands;
  const spans: BodyForecastLoad[] = [
    { label: offer.label, durationMs: offer.durationMs, load: { effort, focus, mode } },
  ];
  let time = context.at + offer.durationMs;
  let prior = 1;
  for (const step of steps) {
    if (step.end - context.at > d.maxMinutes * 60000 || step.start < time) return 0;
    prior = spans.length;
    if (step.start > time)
      spans.push({
        label: 'wait',
        durationMs: step.start - time,
        load: { mode: 'awake', effort: 0, focus: 0 },
      });
    const next = step.successor;
    spans.push({
      label: next.action,
      durationMs: next.durationMs,
      load: { mode: 'awake', effort: next.effort, focus: next.focus ?? 0 },
    });
    if (spans.length > d.maxSpans) return 0;
    time = step.end;
  }
  const result = bodyModule.bodyOwner.forecast(state, spans, context);
  if (!result.ok) return 0;
  return (
    forecastPenalty(offer, context, result.value.slice(1)) -
    forecastPenalty(offer, context, result.value.slice(1, prior))
  );
}
