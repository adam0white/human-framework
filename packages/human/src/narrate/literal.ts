/** SCOPE: one pure renderer. Visibility is checked before deriving wording or variation.
 * All live variation uses the event’s recorded choice; synthetic events use the first template.
 * Neither path advances actor RNG or read counts.
 * Authored names/actions remain data. No legacy packs or stored-text rewrites.
 */
import { cloneData } from '../core/clone.ts';
import type {
  DeepReadonly,
  EventData,
  Lexicon,
  Perspective,
  RendererOwner,
  RunEvent,
  SuggestionVerdict,
} from '../run-schema.ts';
import { actionForms, authoredWordings, displayName } from './lexicon.ts';
import { fillTemplate, NARRATION_TEMPLATES } from './templates.ts';

const LABELS: Readonly<Record<string, string>> = {
  Fajr: 'the dawn prayer',
  Dhuhr: 'the midday prayer',
  Asr: 'the afternoon prayer',
  Maghrib: 'the sunset prayer',
  Isha: 'the night prayer',
  suhoor: 'the meal before dawn',
  iftar: 'the meal to end the fast',
  'Eid prayer': 'the Eid holiday prayer',
  'make-friend': 'making a friend',
  'master-skill': 'learning a skill',
  'earn-respect': 'earning respect',
  serve: 'helping others',
  'make-up': 'a missed commitment to complete later',
};
export const SUGGESTION_VERDICTS: Readonly<Record<SuggestionVerdict, string>> = {
  assented: 'accepted the advice',
  complied: 'decided to follow the advice',
  deferred: 'put off acting on the advice',
  modified: 'adapted the advice',
  refused: 'refused the advice',
  commanded: 'decided to follow the order',
};
export function labelLine(label: string): string {
  const known = Object.hasOwn(LABELS, label) ? LABELS[label] : undefined;
  if (known !== undefined) return known;
  if (label.startsWith('make-up ')) {
    const name = label.slice(8);
    if (Object.hasOwn(LABELS, name)) return `completing ${LABELS[name]} after missing it`;
  }
  return label;
}
export const REASONS: Readonly<Record<string, string>> = {
  dead: 'The person has died.',
  invalid: 'That action does not make sense.',
  break: 'I cannot do that during this breakdown.',
  downed: 'I cannot get up.',
  asleep: 'I am asleep.',
  'not-sleepy': 'I am not sleepy enough.',
  capacity: 'I cannot manage that physically.',
  contact: 'We do not have enough time together for this.',
  credential: 'This requires a current credential from the specified issuer.',
  unavailable: 'I cannot do that here.',
  distrust: 'I do not trust this advice.',
  commanded: 'I am following an order.',
  command: 'I am following an order.',
  busy: 'I am doing something else right now.',
  'need:food': 'I need to eat first.',
  'need:water': 'I need to drink first.',
  'need:sleep': 'I need to sleep first.',
  'need:rest': 'I need to rest first.',
  'need:bladder': 'I need to use the toilet first.',
  'need:survival': 'I need to meet an urgent bodily need first.',
};
export const EXTRA_REASON_KEYS = [
  'need:relief',
  'need:safety',
  'need:belonging',
  'need:autonomy',
  'need:esteem',
  'need:competence',
  'need:leisure',
  'need:meaning',
  'forecast:body',
  'commitment',
  'goal',
] as const;
export function reasonLine(reason: string): string {
  const known = Object.hasOwn(REASONS, reason) ? REASONS[reason] : undefined;
  if (known !== undefined) return known;
  const key = reason.split(':')[0];
  switch (key) {
    case 'duty':
      return 'I need to keep this duty.';
    case 'norm':
      return 'This conflicts with a rule I hold.';
    case 'rule':
      return 'This conflicts with a personal rule I set.';
    case 'capacity':
      return 'I cannot manage that physically.';
    case 'skill':
      return 'I do not have enough skill for that.';
    case 'voice':
      return 'I am following another person’s request.';
    default:
      return '';
  }
}
/** Closed semantic reply fragment catalog; each entry states its required authored slots. */
export const NARRATION_FRAGMENTS: Readonly<Record<string, Readonly<{ slots: readonly string[] }>>> =
  Object.freeze(
    Object.fromEntries([
      ...Object.keys(SUGGESTION_VERDICTS).map((key) => [
        `verdict.${key}`,
        Object.freeze({
          slots: Object.freeze(key === 'deferred' || key === 'modified' ? ['alternative'] : []),
        }),
      ]),
      ['verdict.cannot', Object.freeze({ slots: Object.freeze([]) })],
      ['verdict.deferred.later', Object.freeze({ slots: Object.freeze([]) })],
      ['verdict.deferred.promise', Object.freeze({ slots: Object.freeze(['promise']) })],
      ...[
        ...Object.keys(REASONS),
        ...EXTRA_REASON_KEYS,
        'duty',
        'norm',
        'rule',
        'skill',
        'voice',
        'memory',
      ].map((key) => [`reason.${key}`, Object.freeze({ slots: Object.freeze([]) })]),
    ]),
  );
/** Closed projection meanings. Callers must pass only the admitted perspective's evidence. */
export type ProjectionMeaning =
  | { kind: 'maternal-birth' }
  | {
      kind: 'chronicle-change';
      change: 'unprompted' | 'still-prompted' | 'started' | 'stopped' | 'trust' | 'mood';
      subject: string;
      before: number;
      after: number;
    }
  | {
      kind: 'forecast';
      spans: readonly {
        label: string;
        fatigue: number;
        sleepiness: number;
        hunger: number;
        thirst: number;
      }[];
    }
  | { kind: 'attention'; retained: boolean }
  | { kind: 'held-norm'; label: string; conviction: number }
  | { kind: 'mood'; valence: number; arousal?: number }
  | {
      kind: 'trust';
      subject: string;
      store: 'person' | 'advising voice' | 'information source';
      trust: number;
    }
  | { kind: 'no-evidence'; subject: 'held rules' | 'learned trust' };
export function renderProjection(meaning: ProjectionMeaning): string {
  switch (meaning.kind) {
    case 'chronicle-change': {
      const m = meaning;
      switch (m.change) {
        case 'unprompted':
          return `By the end, I ${labelLine(m.subject)} without being told.`;
        case 'still-prompted':
          return `I still ${labelLine(m.subject)} after being prompted.`;
        case 'started':
          return `I began ${labelLine(m.subject)}.`;
        case 'stopped':
          return `I stopped ${labelLine(m.subject)}.`;
        case 'trust':
          return `My trust in ${m.subject} grew ${m.after > m.before ? 'stronger' : 'weaker'}.`;
        case 'mood':
          return `My recorded mood became ${m.after > m.before ? 'more pleasant' : 'less pleasant'}.`;
      }
      throw new RangeError('Unknown chronicle change');
    }
    case 'maternal-birth':
      return 'I gave birth.';
    case 'forecast':
      return meaning.spans
        .map(
          (s) =>
            `During ${s.label}, I expect ${s.fatigue >= 0.8 ? 'to feel very tired' : s.sleepiness >= 0.8 ? 'to feel very sleepy' : s.thirst >= 0.8 ? 'to need water' : s.hunger >= 0.8 ? 'to need food' : 'to manage my bodily needs'}.`,
        )
        .join(' ');
    case 'attention':
      return meaning.retained
        ? 'Their memories retain some experiences. These do not show everything they noticed.'
        : 'Their records contain no retained experiences. This does not show what they noticed.';
    case 'held-norm':
      return meaning.conviction === 0
        ? `They have a recorded rule, “${labelLine(meaning.label)}”, with no stated conviction.`
        : `They hold an understanding of the rule “${labelLine(meaning.label)}”. This is their view.`;
    case 'mood':
      return meaning.arousal !== undefined
        ? meaning.arousal === 0
          ? 'Their recorded mood is calm.'
          : 'Their recorded mood is stirred.'
        : `Their recorded mood feels ${meaning.valence < 0 ? 'unpleasant' : meaning.valence > 0 ? 'pleasant' : 'neutral'}.`;
    case 'trust':
      return `Their trust in the ${meaning.store} ${meaning.subject} is ${meaning.trust < 0.5 ? 'below' : meaning.trust > 0.5 ? 'above' : 'at'} the middle of its range.`;
    case 'no-evidence':
      return `Their records contain no ${meaning.subject}.`;
  }
}
const list = (items: readonly string[]): string => {
  const xs = items.map(labelLine);
  return xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`;
};
function visible(e: DeepReadonly<RunEvent>, p: DeepReadonly<Perspective>): boolean {
  if (p.kind === 'host') return true;
  if (e.data.kind === 'claim-told') return e.data.listener === p.observer || e.data.speaker === p.observer;
  return e.person === p.observer;
}
type WordingKey = keyof typeof NARRATION_TEMPLATES;
export function describeWording(
  d: DeepReadonly<EventData>,
  lex: DeepReadonly<Lexicon>,
  person?: string,
  fragments: Readonly<Record<string, number>> = {},
  used?: Set<string>,
): { key: string; slots: Record<string, string>; templates: readonly string[] } | undefined {
  const describe = (key: WordingKey, slots: Record<string, string> = {}) => ({
    key,
    slots,
    templates: NARRATION_TEMPLATES[key],
  });
  // Semantic fragments use recorded event choices; rendering draws no randomness.
  const fragment = (key: string, fallback: string) => {
    const variants = authoredWordings(lex, person, key);
    if (!variants) return fallback;
    used?.add(key);
    return variants[fragments[key] ?? 0] ?? fallback;
  };
  const reason = (value: string) => {
    const key =
      Object.hasOwn(REASONS, value) || (EXTRA_REASON_KEYS as readonly string[]).includes(value)
        ? value
        : (value.split(':')[0] ?? value);
    return fragment(`reason.${key}`, reasonLine(value));
  };
  switch (d.kind) {
    case 'review': {
      const r = d.record;
      if (!r.missed.length)
        return r.kept.length ? describe('review.kept', { items: list(r.kept) }) : undefined;
      return describe(r.resolved.length ? 'review.resolved' : 'review.unresolved', { items: list(r.missed) });
    }
    case 'prompting': {
      const action = actionForms(d.record.action, lex).base;
      const reading = d.record.reading;
      if (reading && reading !== 'none') {
        const view = {
          whisper: 'I took it for a whisper.',
          inclination: 'I saw it as an inclination of my own.',
          intrusion: 'It felt like an intrusive thought.',
          fault: 'I blamed myself for the thought.',
        }[reading];
        return describe(
          d.record.outcome === 'assented'
            ? 'prompting.reading.assented'
            : d.record.outcome === 'turned'
              ? 'prompting.reading.turned'
              : 'prompting.reading.passed',
          { action, view },
        );
      }
      return describe(
        d.record.outcome === 'assented'
          ? 'prompting.assented'
          : d.record.outcome === 'turned'
            ? 'prompting.turned'
            : 'prompting.other',
        { action },
      );
    }
    case 'decision': {
      const r = d.decision;
      if (!r.chosenAction) return describe('decision.wait');
      const action = actionForms(r.chosenAction, lex).base;
      const chosen = r.considered.find((c) => c.affordanceId === r.chosenAffordanceId);
      const motive = chosen?.terms.filter((t) => t.value > 0).sort((a, b) => b.value - a.value)[0];
      const why = motive?.source.startsWith('need:')
        ? ` ${reasonLine(motive.source)}`
        : motive?.source.startsWith('norm:')
          ? ' I want to act according to a rule I hold.'
          : motive?.source === 'memory'
            ? ' I remember what happened before.'
            : '';
      return describe('decision.act', { action, why });
    }
    case 'claim-told':
      return describe('claim.told', {
        speaker: displayName(d.speaker, lex),
        prop: d.claim.prop,
        value: d.claim.value ? 'true' : 'false',
      });
    case 'conversation':
      return describe('conversation', {
        speaker: displayName(d.conversation.speaker, lex),
        listener: displayName(d.conversation.listener, lex),
      });
    case 'suggestion-resolved': {
      const r = d.resolution;
      // A commitment label is a promise, not an action's base verb phrase.
      // No winning action means no alternative slot: never invent an action.
      const promised =
        r.verdict === 'deferred' &&
        r.commitmentId &&
        r.commitmentLabel?.trim() &&
        authoredWordings(lex, person, 'verdict.deferred.promise')
          ? labelLine(r.commitmentLabel)
          : null;
      const hasAlternative = !!r.insteadAffordanceId && !r.commitmentId && !!r.counterOffer?.label;
      const key =
        r.verdict === 'refused' && r.kind === 'cannot'
          ? 'verdict.cannot'
          : promised
            ? 'verdict.deferred.promise'
            : r.verdict === 'deferred' && !hasAlternative
              ? 'verdict.deferred.later'
              : `verdict.${r.verdict}`;
      const predicate = fragment(
        key,
        key === 'verdict.cannot' ? 'could not follow the advice' : SUGGESTION_VERDICTS[r.verdict],
      );
      const explanation = reason(r.reason);
      return describe('suggestion.resolved', {
        verdict: fillTemplate(predicate, {
          promise: promised ?? '',
          alternative:
            hasAlternative && r.counterOffer?.label ? labelLine(r.counterOffer.label) : 'do something else',
        }),
        reason: explanation ? ` ${explanation}` : '',
      });
    }
    case 'commitment-changed':
      return describe('commitment.changed', {
        label: labelLine(d.after.label ?? d.after.kind),
        status: d.after.status,
      });
    case 'goal-changed':
      return describe('goal.changed', {
        label: labelLine(d.after.label),
        status: d.after.status,
      });
    case 'day-closed': {
      const r = d.record,
        parts = [`Day ${r.day}.`];
      if (r.kept.length)
        parts.push(
          `I kept ${r.kept.length === 1 ? 'this commitment' : 'these commitments'}: ${list(r.kept.map((n) => n.label ?? n.action ?? n.kind))}.`,
        );
      if (r.broken.length)
        parts.push(
          `I did not keep ${r.broken.length === 1 ? 'this commitment' : 'these commitments'}: ${list(r.broken.map((n) => n.label ?? n.action ?? n.kind))}.`,
        );
      if (r.released.length)
        parts.push(
          `I understood that I was released from ${r.released.length === 1 ? 'this commitment' : 'these commitments'}: ${list(r.released.map((n) => n.label ?? n.action ?? n.kind))}.`,
        );
      for (const a of r.actions)
        parts.push(
          `I ${actionForms(a.action, lex).past}${a.prompted === 0 ? ' without being told' : a.prompted === a.done ? ' after being prompted' : ''}.`,
        );
      for (const v of r.verdicts)
        parts.push(
          `I ${SUGGESTION_VERDICTS[v.verdict]} from ${displayName(v.voiceId, lex)}${v.count > 1 ? ` ${v.count} times` : ''}.`,
        );
      for (const h of r.habits)
        parts.push(
          `My habit of ${actionForms(h.action, lex).gerund} grew ${h.direction === 'up' ? 'stronger' : 'weaker'}.`,
        );
      for (const t of r.trust)
        parts.push(`I trusted ${displayName(t.voiceId, lex)} ${t.delta > 0 ? 'more' : 'less'}.`);
      if (r.illness.onset.length) parts.push(`I became ill with ${list(r.illness.onset)}.`);
      if (r.illness.recovered.length) parts.push(`I recovered from ${list(r.illness.recovered)}.`);
      if (r.illness.worse.length)
        parts.push(`My illness record shows worsening of ${list(r.illness.worse)}.`);
      if (r.illness.better.length)
        parts.push(`My illness record shows improvement in ${list(r.illness.better)}.`);
      if (r.breaches.length) parts.push('I acted against rules I hold.');
      if (r.repairs.length) parts.push('I made repairs for past harm.');
      if (r.material !== 0)
        parts.push(
          `My recorded material balance ${r.material > 0 ? 'rose' : 'fell'} by ${Math.abs(r.material)}.`,
        );
      parts.push(...r.episodes.map((e) => e.summary));
      if (!r.alive) parts.push('My life ended during this day.');
      return describe('day.closed', { summary: parts.join(' ') });
    }
    case 'year-closed':
      return describe('year.closed', {
        days: String(d.record.days),
        kept: `${d.record.kept} commitment${d.record.kept === 1 ? '' : 's'}`,
        broken: `${d.record.broken} commitment${d.record.broken === 1 ? '' : 's'}`,
      });
    case 'body-change': {
      const kind = d.change.kind;
      switch (kind) {
        case 'died':
        case 'dozed':
        case 'woke':
        case 'downed':
        case 'stood':
        case 'injured':
        case 'illness':
          return describe(`body.${kind}`);
        default:
          return undefined;
      }
    }
    case 'crisis':
      return describe(d.change === 'onset' ? 'crisis.onset' : 'crisis.other');
    case 'voice-promise':
      return describe('voice.promise', {
        voice: displayName(d.voiceId, lex),
        outcome: d.kept ? 'kept' : 'broke',
      });
    case 'observation-attended':
      if (d.summary) return describe('observation.summary', { summary: d.summary });
      return d.died === undefined
        ? undefined
        : describe('observation.death', { person: displayName(d.died, lex) });
    default:
      return undefined;
  }
}
export const rendererOwner: RendererOwner = {
  render(event, perspective, lexicon) {
    if (!visible(event, perspective)) return [];
    const descriptor = describeWording(event.data, lexicon, event.person, event.wording?.fragments);
    if (!descriptor) return [];
    const authored =
      event.wording?.key === descriptor.key
        ? authoredWordings(lexicon, event.person, descriptor.key)
        : undefined;
    const variants = authored ?? descriptor.templates;
    const slot = event.wording?.key === descriptor.key ? event.wording.index : 0;
    const template = variants[slot];
    if (template === undefined) return [];
    const text = fillTemplate(template, descriptor.slots);
    return [
      {
        eventId: event.id,
        audience: cloneData(perspective),
        text,
        variantId: `wording:${descriptor.key}:${slot}`,
      },
    ];
  },
};
