/**
 * A read of retained evidence. This host projection labels its sources. An
 * imagined scene is never a performed act, a memory, a prediction, or a report.
 * The dream, play and novelty rules are design assumptions for simulation.
 * Reading them consumes no time or random draws.
 */
import { YEAR } from '../body/span.ts';
import type {
  ActorState,
  DayRecord,
  DeepReadonly,
  Episode,
  Id,
  Time,
  Unit,
  YearRecord,
} from '../run-schema.ts';
import type { ExperienceState, HeldPurpose } from './experience.ts';
import { id, unit } from './guard.ts';

const day = 86_400_000;
export interface Humour {
  kind: 'humour';
  motif: Id;
  /** Heard mismatch, understood resolution and the listener's own safety cues. */
  surprise: Unit;
  understood: Unit;
  welcome: boolean;
  safe: boolean;
}
export interface PlayMemory {
  motif: Id;
  at: Time;
  evidence: Id;
  amusement: Unit;
}
export function hearHumour(state: DeepReadonly<ExperienceState>, heard: Humour, evidence: Id): PlayMemory[] {
  id(heard.motif);
  unit(heard.surprise);
  unit(heard.understood);
  if (typeof heard.welcome !== 'boolean' || typeof heard.safe !== 'boolean')
    throw new RangeError('Missing play context');
  const old = state.play.find((q) => q.motif === heard.motif);
  // Surprise recovers gradually over seven days. Pressure and vigilance
  // suppress play. Silence and unfamiliarity imply no safety or agreement.
  const novelty = old ? Math.min(1, (state.at - old.at) / (7 * day)) : 1;
  const strain = Math.max(state.vigilance, state.strain, state.conditions?.danger ?? 0);
  const amusement =
    heard.welcome && heard.safe ? 0.24 * heard.surprise * heard.understood * novelty * (1 - strain) : 0;
  const row = { motif: heard.motif, at: state.at, evidence, amusement };
  return [
    ...state.play
      .filter((q) => q.motif !== heard.motif)
      .slice(-7)
      .map((q) => ({ ...q })),
    row,
  ];
}

type Life = DeepReadonly<
  Pick<ActorState, 'chronicle' | 'chronicleYears' | 'experience' | 'life' | 'id' | 'memory' | 'body'>
>;
export interface Landmark {
  day: number;
  /** A close-of-day age is an interval estimate. Omit it for days before birth. */
  ageAtClose?: number;
  episode: Id;
  summary: string;
  valence: number;
  salience: Unit;
  source: 'day' | 'year';
}
export interface LifeStory {
  /** Folded and detailed days are disjoint. An absent day has no implied content. */
  routineDays: number;
  years: readonly DeepReadonly<YearRecord>[];
  days: readonly DeepReadonly<DayRecord>[];
  landmarks: readonly Landmark[];
  purposes: readonly HeldPurpose[];
}

type RetainedEpisode = Pick<Episode, 'id' | 'salience' | 'summary' | 'valence'>;
const order = (a: string, b: string) => (a === b ? 0 : a < b ? -1 : 1);
export function lifeStory(actor: Life): LifeStory {
  const candidates: Landmark[] = [];
  const add = (e: RetainedEpisode, when: number, source: Landmark['source']) => {
    const afterBirth = (when + 1) * day - actor.life.bornAt;
    candidates.push({
      day: when,
      ...(afterBirth > 0 ? { ageAtClose: Math.floor(afterBirth / YEAR) } : {}),
      episode: e.id,
      summary: e.summary,
      salience: e.salience,
      valence: e.valence,
      source,
    });
  };
  for (const year of actor.chronicleYears) for (const e of year.episodes) add(e, e.day, 'year');
  for (const row of actor.chronicle) for (const e of row.episodes) add(e, row.day, 'day');
  // Keep at most one episode per day. Preserve the first and last retained
  // days with an episode even if a later cluster has stronger salience.
  candidates.sort((a, b) => a.day - b.day || b.salience - a.salience || order(a.episode, b.episode));
  const unique = candidates.filter((e, i) => e.day !== candidates[i - 1]?.day);
  let landmarks = unique;
  if (unique.length > 12) {
    landmarks = [
      ...unique.slice(0, 1),
      ...unique
        .slice(1, -1)
        .sort((a, b) => b.salience - a.salience || a.day - b.day)
        .slice(0, 10),
      ...unique.slice(-1),
    ];
    landmarks.sort((a, b) => a.day - b.day);
  }
  return structuredClone({
    routineDays:
      actor.chronicleYears.reduce((n, y) => n + y.routineDays, 0) +
      actor.chronicle.filter((d) => d.routine).length,
    years: actor.chronicleYears,
    days: actor.chronicle,
    landmarks,
    purposes: actor.experience.purposes,
  });
}

export interface ImaginedScene {
  mode: 'dream' | 'variation';
  /** Transfer an action into a second episode's setting. Each input remains separately identifiable. */
  action: Id;
  place: Id;
  sources: readonly [Id, Id];
  purpose?: Id;
}
export interface Imagination {
  dream: ImaginedScene | null;
  variations: readonly ImaginedScene[];
}
/**
 * Explore unfamiliar settings for practised actions. An awake person can draw
 * on two of their own completed actions. Dreams can also draw on observations
 * from before sleep. At most 24 salient inputs enter the pairing pass.
 */
export function imagineScenes(actor: Life, at: Time): Imagination {
  const empty: Imagination = { dream: null, variations: [] };
  if (!Number.isSafeInteger(at) || at < actor.experience.at) throw new RangeError('Invalid reflection time');
  const sleep = actor.body.asleep,
    since = actor.body.since;
  if (!actor.body.alive || (sleep && at - since < 30 * 60_000)) return empty;
  const retained = actor.memory.episodes.filter((e) => e.at <= at && (!sleep || e.at < since));
  const sources = retained
    .filter((e) => sleep || (e.actorId === actor.id && e.kind === 'outcome' && e.tags.includes('completed')))
    .sort((a, b) => b.salience - a.salience || b.at - a.at || order(a.id, b.id))
    .slice(0, 24);
  const known = new Map<Id, Set<Id>>();
  for (const e of retained) {
    if (!e.action || !e.placeId) continue;
    const places = known.get(e.action) ?? new Set<Id>();
    places.add(e.placeId);
    known.set(e.action, places);
  }
  const result: ImaginedScene[] = [];
  const purposes = actor.experience.purposes
    .slice()
    .sort((a, b) => b.importance - a.importance || order(a.purpose, b.purpose));
  for (const a of sources) {
    const action = a.action;
    if (!action || (!sleep && a.valence < 0)) continue;
    const purpose = purposes.find((p) => p.actions.includes(action))?.purpose;
    if (!sleep && purposes.some((p) => p.conflicts.includes(action))) continue;
    for (const b of sources) {
      const place = b.placeId;
      if (!place || a.id === b.id || a.action === b.action || known.get(action)?.has(place)) continue;
      const scene: ImaginedScene = {
        mode: sleep ? 'dream' : 'variation',
        action,
        place,
        sources: [a.id, b.id],
        ...(purpose ? { purpose } : {}),
      };
      if (sleep) return { dream: scene, variations: [] };
      if (!result.some((r) => r.action === action && r.place === place)) result.push(scene);
      if (result.length === 4) return { dream: null, variations: result };
    }
  }
  return { dream: null, variations: result };
}
