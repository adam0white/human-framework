/** SCOPE: map the sole versioned portable route into an ordinary authored opening.
 * Unmapped duties and unsupported active work refuse the whole admission. Calendar
 * and norm provenance remain replay inputs; none of these data compute a ruling.
 */
import { cloneData } from './core/clone.ts';
import { actionKey, resolveActionKey } from './memory/action-key.ts';
import {
  admitPortablePerson,
  type PortableAdmission,
  type PortableRetainedState,
  validatePortablePerson,
} from './portable-person.ts';
import { canonicalJson } from './run-canonical.ts';
import { type ConstructedActor, restoreAfterActionCue } from './run-person.ts';
import type * as T from './run-schema.ts';

const refuse = (): never => {
  throw new TypeError(
    'This person cannot continue here with this saved history. Keep the source chapter or export it. Your saved history has not been replaced.',
  );
};
const same = (a: unknown, b: unknown) => canonicalJson(a) === canonicalJson(b);
export function preparePortable(
  input: T.DeepReadonly<T.PersonAuthoring>,
  definitions: T.DeepReadonly<T.Definitions>,
  at: number,
  knownEntities: readonly string[] = [],
): { authored: T.PersonAuthoring; retained?: PortableRetainedState } {
  const authored = cloneData(input) as T.PersonAuthoring;
  delete authored.portable;
  if (!input.portable) {
    const actions = new Set(definitions.actions.map((a) => a.id));
    for (const entry of authored.state.expectations) {
      // Offer targets can be host objects outside the cast.
      const { action, target } = resolveActionKey(
        entry,
        (id) => actions.has(id),
        () => true,
      );
      delete entry.actionLength;
      Object.assign(entry, actionKey(action, target));
    }
    return { authored };
  }
  const admission = input.portable as PortableAdmission;
  const passport = validatePortablePerson(admission.person);
  if (authored.identity.castId !== undefined && authored.identity.castId !== passport.castId) refuse();
  authored.identity.castId = passport.castId;
  if (passport.version === 1) return { authored: admitPortablePerson(passport, authored) };
  const retained = cloneData(passport.retained) as PortableRetainedState;
  const offset = admission.mapping.offsetMs;
  if (!Number.isSafeInteger(offset) || retained.at + offset !== at) refuse();
  const source = retained.calendar.definition,
    target = definitions.calendar;
  if (source.dayMs !== target.dayMs) refuse();
  const maps = new Map<string, string>();
  const declaredTargets = new Set<string>();
  const resolvedTargets = new Map<string, string>();
  // Self is fixed by the arrival, even if the retained records happen not to
  // mention the person. A neighbour sharing the new id needs an explicit map.
  const isSelf = (id: string) => id === passport.source.personId || id === 'self';
  const checkIdentity = (kind: string, id: string, mapped: string) => {
    if (kind !== 'entity' && kind !== 'source') return;
    if (isSelf(id) ? mapped !== authored.id : mapped === authored.id || mapped === 'self') refuse();
  };
  for (const binding of admission.mapping.references) {
    const key = `${binding.kind}:${binding.source}`;
    const destination = `${binding.kind}:${binding.target}`;
    if (maps.has(key) || declaredTargets.has(destination)) refuse();
    checkIdentity(binding.kind, binding.source, binding.target);
    declaredTargets.add(destination);
    maps.set(key, binding.target);
  }
  const people = new Set([
    authored.id,
    ...definitions.sources.filter((x) => x.type === 'person').map((x) => x.id),
  ]);
  const individuals = new Map<string, string>();
  const allowed = {
    action: new Set(definitions.actions.map((x) => x.id)),
    skill: new Map(definitions.skills.map((x) => [x.id, x.domain])),
    source: new Set([authored.id, ...definitions.sources.map((x) => x.id)]),
    norm: new Set(definitions.norms.map((x) => x.id)),
    entity: new Set([...knownEntities, ...people]),
    proposition: undefined,
  };
  const voices = new Set(
    definitions.sources.filter((x) => x.type === 'voice' || x.type === 'person').map((x) => x.id),
  );
  // A held interpretation is personal. Its referenced catalogue entry still
  // has to be present for the source and destination claims to be compared.
  const catalogue = new Set(retained.calendar.norms.map((n) => n.id));
  if (catalogue.size !== retained.calendar.norms.length) refuse();
  const mappedId = (kind: keyof typeof allowed, id: string): string =>
    maps.get(`${kind}:${id}`) ?? ((kind === 'entity' || kind === 'source') && isSelf(id) ? authored.id : id);
  const resolve = (kind: keyof typeof allowed | 'cue', id: string, mapped: string) => {
    const identity = kind === 'entity' || kind === 'source';
    const source = identity && id === 'self' ? passport.source.personId : id;
    // A declared person can be both an observed contact and a source.
    // Both roles must preserve the same one-to-one identity. Unrelated
    // objects and non-person sources keep their separate namespaces.
    const personal = identity && people.has(mapped);
    if (personal) {
      if (individuals.has(source) && individuals.get(source) !== mapped) refuse();
      individuals.set(source, mapped);
    }
    const destination = `${personal ? 'person' : kind}:${mapped}`;
    if (resolvedTargets.has(destination) && resolvedTargets.get(destination) !== source) refuse();
    resolvedTargets.set(destination, source);
    return mapped;
  };
  const map = (kind: keyof typeof allowed, id: string): string => {
    const mapped = mappedId(kind, id);
    checkIdentity(kind, id, mapped);
    if (kind === 'norm' && !catalogue.has(id)) refuse();
    if (allowed[kind] && !allowed[kind]?.has(mapped)) refuse();
    return resolve(kind, id, mapped);
  };
  // A host can bind an object, location, method context or shared duty
  // outside the cast. Such a binding never registers an actor. People
  // named elsewhere in the very same record still go through map().
  const hostReference = (id: string) => {
    const target = maps.get(`entity:${id}`);
    return target === undefined ? map('entity', id) : resolve('entity', id, target);
  };
  const ownOutcome = (episode: T.Episode | undefined) =>
    episode?.kind === 'outcome' &&
    episode.action !== undefined &&
    episode.actorId !== undefined &&
    isSelf(episode.actorId);
  // A resolution matches either an offer's place or one of its tags.
  // Both vocabularies must agree if the host supplied both bindings.
  const cue = (id: string) => {
    const place = maps.get(`entity:${id}`);
    const tag = maps.get(`proposition:${id}`);
    if (place !== undefined && tag !== undefined && place !== tag) refuse();
    return resolve('cue', id, place !== undefined ? hostReference(id) : map('proposition', id));
  };
  const clock = (time: number) => {
    const shifted = time + offset;
    if (!Number.isSafeInteger(shifted)) refuse();
    return shifted;
  };
  // Restore only the competence actually acquired. The receiving owner
  // reads decay from the shifted practice time and its own current clock.
  if (retained.skills?.length) {
    const levels = [...authored.state.skills];
    const aptitudes = authored.state.family.aptitudes;
    const occupied = new Set([...levels.map((s) => s.id), ...Object.keys(aptitudes)]);
    for (const { id, domain, learned, aptitude } of retained.skills) {
      const key = map('skill', id);
      if (occupied.has(key) || allowed.skill.get(key) !== domain) refuse();
      if (learned) levels.push({ id: key, ...learned, lastPracticed: clock(learned.lastPracticed) });
      if (aptitude !== undefined) aptitudes[key] = aptitude;
    }
    authored.state.skills = levels;
  }
  // Credentials can also name external certificates without a skill record.
  // Only explicit mappings change those labels, never the evidence.
  if (retained.experience) {
    const life = retained.experience;
    life.at = clock(life.at);
    for (const attempt of life.attempts) {
      attempt.action = map('action', attempt.action);
      attempt.context = hostReference(attempt.context);
      attempt.start = clock(attempt.start);
      attempt.end = clock(attempt.end);
      attempt.observedAt = clock(attempt.observedAt);
    }
    for (const heard of life.play) heard.at = clock(heard.at);
    for (const r of life.recollections) {
      r.at = clock(r.at);
      r.action = map('action', r.action);
      if (r.target) {
        const anchor = retained.memory.episodes.find((e) => e.id === r.episode);
        r.target =
          r.cue !== 'person' && ownOutcome(anchor) ? hostReference(r.target) : map('entity', r.target);
      }
      if (r.place) r.place = hostReference(r.place);
    }
    for (const q of life.rules) {
      q.at = clock(q.at);
      q.given = q.given.map((p) => ({ ...p, prop: map('proposition', p.prop) }));
      q.conclude.prop = map('proposition', q.conclude.prop);
    }
    for (const q of life.practices) {
      q.action = map('action', q.action);
      q.examples = q.examples.map((e) => ({
        ...e,
        observedAt: clock(e.observedAt),
        model: map('entity', e.model),
      }));
      if (q.examples.some((e) => e.model === authored.id)) refuse();
      if (q.cue !== null) q.cue = cue(q.cue);
    }
    for (const q of life.encounters) {
      q.other = map('entity', q.other);
      if (q.other === authored.id) refuse();
    }
    for (const q of life.purposes) {
      q.since = clock(q.since);
      q.actions = q.actions.map((a) => map('action', a));
      q.conflicts = q.conflicts.map((a) => map('action', a));
      if (q.last) q.last = { ...q.last, at: clock(q.last.at), action: map('action', q.last.action) };
    }
    for (const q of life.credentials) {
      q.issuer = map('source', q.issuer);
      q.skill = maps.has(`skill:${q.skill}`) ? map('skill', q.skill) : resolve('skill', q.skill, q.skill);
      q.until = clock(q.until);
    }
  }
  for (const belief of retained.memory.beliefs) {
    belief.prop = map('proposition', belief.prop);
    belief.updatedAt = clock(belief.updatedAt);
    for (const source of belief.sources) source.id = map('source', source.id);
    if (belief.provenance) {
      belief.provenance.at = clock(belief.provenance.at);
      belief.provenance.origin = map('source', belief.provenance.origin);
      belief.provenance.firstFrom = map('source', belief.provenance.firstFrom);
    }
  }
  const trust: Record<string, number> = {};
  for (const [id, value] of Object.entries(retained.memory.sourceTrust)) {
    const target = map('source', id);
    if (Object.hasOwn(trust, target)) refuse();
    trust[target] = value;
  }
  retained.memory.sourceTrust = trust;
  for (const episode of [...retained.memory.episodes, ...retained.memory.gists]) {
    episode.at = clock(episode.at);
    if (episode.recalledAt !== undefined) episode.recalledAt = clock(episode.recalledAt);
    if (episode.action !== undefined) episode.action = map('action', episode.action);
    if (episode.placeId !== undefined) episode.placeId = hostReference(episode.placeId);
    // A completed offer can name a tool or a work site. A witnessed act,
    // family event or other person's target still needs a known entity.
    if (episode.targetId !== undefined)
      episode.targetId = ownOutcome(episode)
        ? hostReference(episode.targetId)
        : map('entity', episode.targetId);
    if (episode.actorId !== undefined) episode.actorId = map('entity', episode.actorId);
    if (episode.voiceId !== undefined) {
      episode.voiceId = map('source', episode.voiceId);
      if (!voices.has(episode.voiceId)) refuse();
    }
  }
  for (const gist of retained.memory.gists) {
    gist.firstAt = clock(gist.firstAt);
    gist.lastAt = clock(gist.lastAt);
  }
  for (const expectation of retained.memory.expectations) {
    const { action, target } = resolveActionKey(
      expectation,
      (id) => allowed.action.has(mappedId('action', id)),
      (id) => maps.has(`entity:${id}`) || allowed.entity.has(mappedId('entity', id)),
    );
    delete expectation.actionLength;
    Object.assign(
      expectation,
      actionKey(map('action', action), target === undefined ? undefined : hostReference(target)),
    );
  }
  for (const contradiction of retained.memory.contradictions) {
    contradiction.sourceId = map('source', contradiction.sourceId);
    contradiction.prop = map('proposition', contradiction.prop);
    contradiction.at = clock(contradiction.at);
  }
  for (const norm of retained.heldNorms) norm.normId = map('norm', norm.normId);
  for (const norm of retained.calendar.norms) {
    const mapped = definitions.norms.find((n) => n.id === map('norm', norm.id));
    if (!mapped || !same({ ...norm, id: mapped.id }, mapped)) refuse();
  }
  for (const commitment of retained.agenda.commitments) {
    commitment.actions = commitment.actions.map((id) => map('action', id));
    if (commitment.violatedBy) commitment.violatedBy = commitment.violatedBy.map((id) => map('action', id));
    if (commitment.sharedDutyId !== undefined)
      commitment.sharedDutyId = hostReference(commitment.sharedDutyId);
    if (commitment.coveredBy !== undefined) {
      commitment.coveredBy = map('entity', commitment.coveredBy);
      if (commitment.coveredBy === authored.id) refuse();
    }
    if (commitment.toId !== undefined) commitment.toId = map('entity', commitment.toId);
    if (commitment.targetId !== undefined) commitment.targetId = hostReference(commitment.targetId);
    if (commitment.normId !== undefined) commitment.normId = map('norm', commitment.normId);
    commitment.from = clock(commitment.from);
    commitment.until = clock(commitment.until);
    if (commitment.recurUntil !== undefined) commitment.recurUntil = clock(commitment.recurUntil);
    if (commitment.exempt) commitment.exempt.at = clock(commitment.exempt.at);
  }
  for (const owed of retained.agenda.owed) {
    owed.actions = owed.actions.map((id) => map('action', id));
    if (owed.violatedBy) owed.violatedBy = owed.violatedBy.map((id) => map('action', id));
    if (owed.normId !== undefined) owed.normId = map('norm', owed.normId);
    owed.at = clock(owed.at);
    if (owed.lapseSince !== undefined) owed.lapseSince = clock(owed.lapseSince);
  }
  if (retained.agenda.lapse) retained.agenda.lapse.since = clock(retained.agenda.lapse.since);
  authored.identity.birthAt = clock(retained.bornAt);
  authored.identity.sex = retained.sex;
  if (authored.identity.birthAt > at) refuse();
  const opening = authored.state;
  // Apply the same active family exclusions as the source projection.
  // A receiving opening cannot replace the remembered life or duties,
  // or stand in for personal decisions to court or marry.
  if (
    authored.biography.length ||
    opening.beliefs.length ||
    opening.expectations.length ||
    opening.sourceTrust.length ||
    opening.heldNorms.length ||
    opening.family.pregnancy !== undefined ||
    (opening.bonds.mourning !== undefined && at < opening.bonds.mourning.until) ||
    opening.bonds.courtships.length ||
    opening.bonds.marriages.some((marriage) => marriage.endedAt === undefined) ||
    opening.agenda.commitments.length ||
    opening.agenda.owed.length ||
    opening.agenda.goals.length ||
    opening.agenda.precommitments.length
  )
    refuse();
  const { retained: _retained, ...base } = passport;
  const approximate = { ...base, version: 1 as const };
  const arrival = admitPortablePerson(approximate, authored);
  if (retained.agenda.exemptions.validUntil !== undefined)
    retained.agenda.exemptions.validUntil = clock(retained.agenda.exemptions.validUntil);
  arrival.state.agenda.exemptions = retained.agenda.exemptions;
  arrival.state.beliefs = retained.memory.beliefs;
  arrival.state.sourceTrust = Object.entries(retained.memory.sourceTrust).map(([sourceId, trust]) => ({
    sourceId,
    trust,
  }));
  arrival.state.heldNorms = retained.heldNorms;
  arrival.state.agenda.commitments = retained.agenda.commitments.map(
    ({ status: _status, exempt: _exempt, coveredBy: _covered, ...data }) => data,
  );
  arrival.state.agenda.owed = retained.agenda.owed;
  // The full memory passes the memory owner validator below; do not manufacture
  // authored salience metadata just to force it through the biography constructor.
  return { authored: arrival, retained };
}
export function installPortable(built: ConstructedActor, retained: PortableRetainedState): void {
  if (retained.experience) built.actor.experience = cloneData(retained.experience);
  built.actor.memory = cloneData(retained.memory);
  restoreAfterActionCue(built.actor);
  built.actor.agenda.commitments = cloneData(retained.agenda.commitments);
  built.actor.agenda.owed = cloneData(retained.agenda.owed);
  built.actor.agenda.nextId = retained.agenda.nextId;
  if (retained.agenda.lapse) built.actor.agenda.lapse = cloneData(retained.agenda.lapse);
  const { beliefs, sourceTrust, contradictions, ...memory } = built.actor.memory;
  built.continuation.deliberation.beliefs.state = { beliefs, sourceTrust, contradictions };
  built.continuation.narrative.memory.state = memory;
  built.continuation.deliberation.agenda.state = cloneData(built.actor.agenda);
  built.allocations = [
    ...built.allocations,
    ...retained.memory.episodes.map((e) => ({ kind: 'episode' as const, id: e.id })),
    ...retained.memory.gists.map((e) => ({ kind: 'gist' as const, id: e.id })),
  ];
}
