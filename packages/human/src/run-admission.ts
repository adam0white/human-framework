/** SCOPE: transactional envelope preflight. This module reads an admitted run
 * snapshot and returns detached canonical inputs. It never mutates run state.
 * Faculty/reference and lifecycle admission remains in the owning validators.
 */

import { observanceIssue } from './agenda/calendar.ts';
import { prayerWindows } from './agenda/prayer.ts';
import { validRetellingLimit } from './conversation/conversation.ts';
import { validMethodConditions } from './methods/methods.ts';
import { wordingIssue } from './narrate/variants.ts';
import { compareCodePoints } from './run-canonical.ts';
import { PERSON_DEFAULTS } from './run-person-priors.ts';
import type {
  ActorState,
  ContractError,
  DeepReadonly,
  HostRequest,
  Id,
  Input,
  InputDisposition,
  KinScope,
  LearningDomain,
  MethodDefinition,
  Offer,
  PerceptData,
  Result,
  RoutineEntry,
  SkillDefinition,
  Source,
  StepBatch,
  Time,
  WorldChange,
} from './run-schema.ts';
import { validateData } from './run-validation.ts';
import { REPUTATION_TRAITS } from './social/social.ts';

export type BoundaryAdmission = {
  at: Time;
  closed: boolean;
  resolutionLane: readonly Id[];
  worldRevision: number;
  hostId: Id;
  sources: readonly Source[];
  skills?: readonly SkillDefinition[];
  methods?: readonly MethodDefinition[];
  people: Readonly<Record<Id, Pick<ActorState, 'activity'>>>;
  acceptedInputIds: ReadonlySet<Id>;
  queued: readonly Input[];
  pending: readonly HostRequest[];
};
function fail(code: ContractError['code'], path: string, message: string): Result<never> {
  return { ok: false, error: { code, path, message } };
}
export function compareInputs(a: DeepReadonly<Input>, b: DeepReadonly<Input>): number {
  return (
    a.at - b.at ||
    compareCodePoints(a.source.type, b.source.type) ||
    compareCodePoints(a.source.id, b.source.id) ||
    compareCodePoints(a.id, b.id)
  );
}

/** The archived hf-person/4 DTO and chapter projection remain unsupported.
 * Retained people use the versioned PortablePerson route through createPerson.
 */
export const PORTABLE_ADMISSION_REJECTED =
  'Archived persona admission and chapter projection are unsupported; use the versioned portable route through createPerson';

/** C0 constructor admission. Faculty validators still check their own retained
 * state. Known external identities permit forward cast ties without fake actors.
 */
export function checkPersonAuthoring(
  state: DeepReadonly<Pick<import('./run-schema.ts').RunState, 'at' | 'people' | 'lifecycle'>>,
  definitions: DeepReadonly<import('./run-schema.ts').Definitions>,
  started: boolean,
  input: unknown,
): Result<DeepReadonly<import('./run-schema.ts').PersonAuthoring>> {
  const parsed = validateData('PersonAuthoring', input);
  if (!parsed.ok) return parsed;
  const person = parsed.value;
  if (person.portable !== undefined)
    return fail(
      'invalid-admission',
      '$.portable',
      'Portable admission uses createPerson before the first step',
    );
  if (
    !Number.isSafeInteger(person.state.retention.trace) ||
    person.state.retention.trace < 0 ||
    person.state.retention.trace > PERSON_DEFAULTS.maxTrace ||
    !Number.isSafeInteger(person.state.retention.chronicleDays) ||
    person.state.retention.chronicleDays < 31
  )
    return fail(
      'invalid-admission',
      '$.state.retention',
      'trace must be within the source bound and chronicleDays must retain at least31 days',
    );
  if (started) return fail('closed-time', '$', 'authored people must be constructed before the first step');
  if (Object.hasOwn(state.people, person.id)) return fail('duplicate-id', '$.id', 'person already exists');
  if (person.identity.birthAt > state.at || !Number.isSafeInteger(state.at - person.identity.birthAt))
    return fail(
      'invalid-admission',
      '$.identity.birthAt',
      'birth must precede construction within exact clock range',
    );
  const entities = new Set([
    person.id,
    ...Object.keys(state.people),
    ...state.lifecycle.entities.map((entity) => entity.id),
  ]);
  const skills = new Set(definitions.skills.map((skill) => skill.id));
  const norms = new Set(definitions.norms.map((norm) => norm.id));
  const actions = new Set(definitions.actions.map((action) => action.id));
  const voices = new Set(
    definitions.sources
      .filter((source) => source.type === 'voice' || source.type === 'person')
      .map((source) => source.id),
  );
  const sources = new Set(definitions.sources.map((source) => source.id));
  const refs: { id: Id; path: string; known: ReadonlySet<Id> }[] = [];
  for (const [index, tie] of person.state.relationships.entries())
    refs.push({ id: tie.otherId, path: `$.state.relationships[${index}].otherId`, known: entities });
  for (const [index, skill] of person.state.skills.entries())
    refs.push({ id: skill.id, path: `$.state.skills[${index}].id`, known: skills });
  for (const [index, norm] of person.state.heldNorms.entries())
    refs.push({ id: norm.normId, path: `$.state.heldNorms[${index}].normId`, known: norms });
  for (const [index, habit] of person.state.habits.entries())
    refs.push({ id: habit.action, path: `$.state.habits[${index}].action`, known: actions });
  for (const [index, voice] of person.state.voices.entries())
    refs.push({ id: voice.voiceId, path: `$.state.voices[${index}].voiceId`, known: voices });
  for (const [index, source] of person.state.sourceTrust.entries())
    refs.push({ id: source.sourceId, path: `$.state.sourceTrust[${index}].sourceId`, known: sources });
  const episodeIds = new Set<Id>();
  for (const [index, episode] of person.biography.entries()) {
    const path = `$.biography[${index}]`;
    if (episodeIds.has(episode.id)) return fail('duplicate-id', `${path}.id`, 'duplicate authored episode');
    episodeIds.add(episode.id);
    if (episode.at > state.at || (episode.recalledAt !== undefined && episode.recalledAt > state.at))
      return fail('invalid-admission', `${path}.at`, 'biography cannot contain future experience');
    if (episode.action !== undefined)
      refs.push({ id: episode.action, path: `${path}.action`, known: actions });
    for (const key of ['actorId', 'targetId', 'placeId'] as const) {
      const id = episode[key];
      if (id !== undefined) refs.push({ id, path: `${path}.${key}`, known: entities });
    }
    if (episode.voiceId !== undefined)
      refs.push({ id: episode.voiceId, path: `${path}.voiceId`, known: voices });
  }
  for (const reference of refs)
    if (!reference.known.has(reference.id))
      return fail('unknown-id', reference.path, 'reference must name a declared definition or known entity');
  return parsed;
}
function changedRevision(
  change: DeepReadonly<WorldChange>,
  revision: number,
  path: string,
  at: Time,
): Result<number> {
  if (
    !Number.isSafeInteger(change.expectedRevision) ||
    !Number.isSafeInteger(change.revision) ||
    change.expectedRevision !== revision ||
    change.revision !== revision + 1
  )
    return fail('world-revision', path, 'world changes must form a successive revision chain');
  const puts = new Set<Id>();
  for (const fact of change.put) {
    if (puts.has(fact.id)) return fail('duplicate-id', path, 'duplicate world fact');
    if (fact.at > at) return fail('invalid-admission', path, 'world change contains future evidence');
    puts.add(fact.id);
  }
  const removes = new Set<Id>();
  for (const id of change.remove) {
    if (removes.has(id) || puts.has(id)) return fail('duplicate-id', path, 'ambiguous world change');
    removes.add(id);
  }
  return { ok: true, value: change.revision };
}
function personTarget(input: DeepReadonly<Input>): Id | undefined {
  const p = input.payload;
  if ('person' in p && typeof p.person === 'string') return p.person;
  if ('speaker' in p) return p.speaker;
  if ('teller' in p) return p.teller;
  return undefined;
}
function resolution(
  input: DeepReadonly<Input>,
): input is DeepReadonly<Input<'action.resolved' | 'communication.resolved'>> {
  return input.kind === 'action.resolved' || input.kind === 'communication.resolved';
}
function learningChecks(definitions: DeepReadonly<readonly SkillDefinition[]>) {
  function skill(
    ref: { id: Id; domain: LearningDomain } | { skill: Id; domain: LearningDomain } | undefined,
    path: string,
  ) {
    if (!ref) return;
    const key = 'id' in ref ? 'id' : 'skill';
    const id = 'id' in ref ? ref.id : ref.skill;
    const declared = definitions.find((d) => d.id === id);
    if (!declared) return fail('unknown-id', `${path}.${key}`, 'undeclared skill');
    if (declared.domain !== ref.domain)
      return fail('invalid-admission', `${path}.domain`, 'learning domain differs from skill definition');
  }
  function checkOffer(offer: DeepReadonly<Offer>, path: string) {
    if (
      offer.contact &&
      (offer.contact.from >= offer.contact.until ||
        !offer.target ||
        offer.target === offer.person ||
        !offer.participants.includes(offer.target))
    )
      return fail(
        'invalid-admission',
        path,
        'A meeting needs a nonempty shared window and a participating counterpart',
      );
    if (
      offer.investigation &&
      (offer.durationMs <= 0 || offer.demands.mode === 'sleep' || !(offer.demands.focus > 0))
    )
      return fail('invalid-admission', path, 'An investigation requires time and waking attention');
    return skill(offer.demands.skill, `${path}.demands.skill`);
  }
  function percepts(items: DeepReadonly<readonly PerceptData[]>, path: string, settlement = false) {
    for (const [i, item] of items.entries()) {
      if (item.signal) {
        const signalPath = `${path}[${i}].signal`;
        if (!['saw', 'told', 'heard'].includes(item.channel))
          return fail(
            'invalid-admission',
            signalPath,
            'Only a sight, sound or message has signal conditions',
          );
        if (item.signal.language !== undefined) {
          const issue = skill({ id: item.signal.language, domain: 'language' }, signalPath);
          if (issue) return issue;
        }
      }
      if (item.investigated && !settlement)
        return fail('invalid-admission', path, 'Deliver inspection evidence with the completed action');
      if (item.threat?.cue && !item.deedId)
        return fail('invalid-admission', path, 'A named threat cue needs a deed identity');
      if (item.threatOutcome && (item.threat || !['felt', 'outcome', 'saw'].includes(item.channel)))
        return fail('invalid-admission', path, 'Threat outcomes require a separate direct observation');
      if (item.witnessedAlive && (!item.actorId || item.channel !== 'saw' || item.kind === 'death'))
        return fail(
          'invalid-admission',
          `${path}[${i}].witnessedAlive`,
          'A sighting requires direct observation of the living actor',
        );
      if (
        item.modelsPractice &&
        (!item.actorId || !['saw', 'heard', 'told', 'social'].includes(item.channel))
      )
        return fail(
          'invalid-admission',
          `${path}[${i}].modelsPractice`,
          'A practice needs an identifiable model and external evidence',
        );
      const issue = skill(item.demonstrates, `${path}[${i}].demonstrates`);
      if (issue) return issue;
    }
  }
  function routine(entries: DeepReadonly<readonly RoutineEntry[]>, path: string) {
    for (const [i, entry] of entries.entries()) {
      const issue =
        checkOffer(entry.offer, `${path}[${i}].offer`) ??
        (entry.received && percepts(entry.received.percepts, `${path}[${i}].received.percepts`));
      if (issue) return issue;
    }
  }
  return { checkOffer, skill, percepts, routine };
}

export function checkBatchEnvelope(
  state: DeepReadonly<Omit<BoundaryAdmission, 'acceptedInputIds'>> & {
    readonly acceptedInputIds: ReadonlySet<Id>;
  },
  input: unknown,
  participantIds?: ReadonlySet<Id>,
): Result<DeepReadonly<StepBatch>> {
  const parsed = validateData('StepBatch', input);
  if (!parsed.ok) return parsed;
  const batch = parsed.value;
  if (batch.until < state.at) return fail('past-input', '$.until', 'until precedes run time');
  if (!Number.isSafeInteger(batch.until - state.at))
    return fail('invalid-schema', '$.until', 'elapsed duration exceeds exact integer range');
  const seen = new Set<Id>();
  // Queued IDs were accepted already. The ledger and queue deliberately overlap.
  for (const queued of state.queued) seen.add(queued.id);
  const learning = learningChecks(state.skills ?? []);
  const sorted = [...batch.inputs].sort(compareInputs);
  for (const [index, entry] of sorted.entries()) {
    const path = `$.inputs[${index}]`;
    if (entry.kind === 'conversation.requested' || entry.kind === 'retelling.requested') {
      const c = entry.payload.contact;
      if (c && (entry.at < c.from || entry.at >= c.until))
        return fail('invalid-admission', path, 'The conversation lies outside the supplied overlap');
    }
    if (
      entry.kind === 'conversation.requested' &&
      entry.payload.confidentMin !== undefined &&
      entry.payload.confidentMin > 0.5
    )
      return fail(
        'invalid-schema',
        `${path}.payload.confidentMin`,
        'confidence distance must be between 0 and 0.5',
      );
    if (entry.kind === 'retelling.requested' && !validRetellingLimit(entry.payload.limit))
      return fail('invalid-schema', `${path}.payload.limit`, 'limit must be an integer from 0 through 3');
    if (entry.kind === 'experience.received') {
      const event = entry.payload.experience;
      if (event.kind === 'practice' && event.action === event.conflict)
        return fail(
          'invalid-admission',
          `${path}.payload.experience.conflict`,
          'A method cannot interfere with itself',
        );
      if (event.kind === 'credential' && event.status === 'issued' && event.until <= entry.at)
        return fail(
          'invalid-admission',
          `${path}.payload.experience.until`,
          'A credential must have a future expiry',
        );
      if (event.kind === 'example' && (event.model === entry.payload.person || event.model === 'self'))
        return fail(
          'invalid-admission',
          `${path}.payload.experience.model`,
          'A practice needs another model',
        );
      if (event.kind === 'encounter' && (event.other === entry.payload.person || event.other === 'self'))
        return fail(
          'invalid-admission',
          `${path}.payload.experience.other`,
          'An encounter needs another person',
        );
    }
    if (entry.kind === 'voice.evidence-received') {
      const { evidence, evidenceId, voiceId } = entry.payload;
      if (entry.id !== evidenceId || evidenceId !== evidence.id)
        return fail(
          'invalid-admission',
          `${path}.id`,
          'use the stable outcome identity as input and evidence id',
        );
      if (evidence.occurredAt > entry.at)
        return fail(
          'invalid-admission',
          `${path}.payload.evidence.occurredAt`,
          'actual evidence cannot occur in the future',
        );
      if (!state.sources.some((source) => source.type === 'voice' && source.id === voiceId))
        return fail('unknown-id', `${path}.payload.voiceId`, 'evidence requires a registered voice');
    }
    if (entry.kind === 'social.received' && entry.payload.sourceTrustResponse) {
      const response = entry.payload.sourceTrustResponse;
      if (response.sourceId !== entry.payload.other)
        return fail(
          'invalid-admission',
          `${path}.payload.sourceTrustResponse.sourceId`,
          'response source must be the other person',
        );
      if (response.sourceId === entry.payload.person || response.sourceId === 'self')
        return fail(
          'invalid-admission',
          `${path}.payload.sourceTrustResponse.sourceId`,
          'authored source trust responses cannot target self',
        );
      if (!state.sources.some((source) => source.id === response.sourceId))
        return fail(
          'unknown-id',
          `${path}.payload.sourceTrustResponse.sourceId`,
          'source trust response requires a registered source',
        );
    }
    if (seen.has(entry.id) || state.acceptedInputIds.has(entry.id))
      return fail('duplicate-id', `${path}.id`, 'input ID already accepted');
    seen.add(entry.id);
    if (entry.at < state.at) return fail('past-input', `${path}.at`, 'input precedes run time');
    if (entry.at > batch.until) return fail('invalid-schema', `${path}.at`, 'input exceeds until');
    if (
      entry.at === state.at &&
      (state.closed || state.resolutionLane.length > 0) &&
      !(resolution(entry) && state.resolutionLane.includes(entry.payload.requestId))
    )
      return fail('closed-time', `${path}.at`, 'timestamp accepts only its pending resolution lane');
    if (
      entry.source.type === 'host'
        ? entry.source.id !== state.hostId
        : !state.sources.some((source) => source.type === entry.source.type && source.id === entry.source.id)
    )
      return fail('unknown-id', `${path}.source`, 'source is not registered in this run');
    const target = personTarget(entry);
    if (target !== undefined && !Object.hasOwn(state.people, target))
      return fail('unknown-id', `${path}.payload`, 'recipient is not an admitted person');
    if (entry.kind === 'method.cues' && !validMethodConditions(entry.payload.cues, false))
      return fail('invalid-schema', path, 'Invalid or repeated method observations');
    if (entry.kind === 'method.demonstrated') {
      const row = entry.payload;
      const method = state.methods?.find((d) => d.id === row.methodId);
      if (!method) return fail('unknown-id', path, 'Unknown teaching method');
      if (
        row.teacher === row.person ||
        row.teacher === 'self' ||
        !(
          Object.hasOwn(state.people, row.teacher) ||
          participantIds?.has(row.teacher) ||
          state.sources.some((s) => s.id === row.teacher)
        ) ||
        (entry.source.type !== 'host' && entry.source.id !== row.teacher)
      )
        return fail(
          'invalid-admission',
          path,
          'A demonstration needs a known separate teacher and matching source',
        );
      if (
        method.action !== row.action ||
        !validMethodConditions(row.conditions, true) ||
        row.conditions.length !== method.conditions.length ||
        method.conditions.some((c) => !row.conditions.some((v) => v.cue === c.cue && v.value === c.value))
      )
        return fail('invalid-admission', path, 'Demonstration differs from the declared method');
    }
    if (entry.kind === 'skill.witnessed') {
      if (entry.payload.teacher === entry.payload.person || entry.payload.teacher === 'self')
        return fail(
          'invalid-admission',
          `${path}.payload.teacher`,
          'A demonstration needs a separate teacher',
        );
      const issue = learning.skill(entry.payload, `${path}.payload`);
      if (issue) return issue;
    }
    if (entry.kind === 'observation.received') {
      if (entry.payload.percepts.some((p) => p.occurredAt > entry.at))
        return fail('invalid-admission', `${path}.payload.percepts`, 'Cannot observe a future event');
      const issue = learning.percepts(entry.payload.percepts, `${path}.payload.percepts`);
      if (issue) return issue;
    }
    if (entry.kind === 'action.resolved') {
      const teacher = entry.payload.outcome?.actual.practice?.instruction?.teacherId;
      if (teacher === entry.payload.person || teacher === 'self')
        return fail(
          'invalid-admission',
          `${path}.payload.outcome.actual.practice.instruction.teacherId`,
          'An instructor must be someone other than the learner',
        );
      for (const [i, observation] of entry.payload.observations.entries()) {
        if (!Object.hasOwn(state.people, observation.person))
          return fail('unknown-id', `${path}.payload.observations[${i}].person`, 'Unknown witness');
        if (observation.percepts.some((p) => p.occurredAt > entry.at))
          return fail(
            'invalid-admission',
            `${path}.payload.observations[${i}].percepts`,
            'Cannot observe a future event',
          );
        const issue = learning.percepts(
          observation.percepts,
          `${path}.payload.observations[${i}].percepts`,
          true,
        );
        if (issue) return issue;
      }
    }
    if (entry.kind === 'routine.authored') {
      const issue = learning.routine(entry.payload.entries, `${path}.payload.entries`);
      if (issue) return issue;
    }
    if (entry.kind === 'offers.received') {
      if (!Number.isSafeInteger(entry.payload.revision) || entry.payload.revision < 0)
        return fail('invalid-admission', `${path}.payload.revision`, 'invalid offer revision');
      for (const [offerIndex, offer] of entry.payload.offers.entries()) {
        const forecast = offer.expected.forecastAt;
        if (forecast && forecast.spentAt <= forecast.comfortAt)
          return fail(
            'invalid-admission',
            `${path}.payload.offers[${offerIndex}].expected.forecastAt`,
            'Spent threshold must exceed the comfort threshold',
          );
        const issue = learning.checkOffer(offer, `${path}.payload.offers[${offerIndex}]`);
        if (issue) return issue;
        if (offer.participants.some((id) => !(participantIds?.has(id) ?? Object.hasOwn(state.people, id))))
          return fail(
            'unknown-id',
            `${path}.payload.offers[${offerIndex}].participants`,
            'offer participant is not an admitted person',
          );
      }
    }
    if (entry.source.type === 'person' && target !== entry.source.id)
      return fail('invalid-admission', `${path}.source`, 'person source may act only as itself');
    if (entry.source.type === 'voice') {
      if (entry.kind === 'suggestion.received') {
        const received = entry.payload.received;
        const ordinary = received.kind === 'ordinary';
        const voice = ordinary ? received.suggestion.voiceId : received.voiceId;
        if (voice !== entry.source.id)
          return fail(
            'invalid-admission',
            `${path}.payload.received.${ordinary ? 'suggestion.' : ''}voiceId`,
            'voice source may name only itself',
          );
      }
      const p = entry.payload;
      for (const [key, value] of Object.entries(p))
        if (
          ['voiceId', 'sourceId', 'teacher', 'teller', 'reporter', 'reporterId'].includes(key) &&
          value !== entry.source.id
        )
          return fail('invalid-admission', `${path}.payload.${key}`, 'voice source may name only itself');
    }
  }
  // Include queued changes: later accepted input must respect their future chain.
  let revision = state.worldRevision;
  const settled = new Set<Id>();
  for (const entry of [...state.queued, ...sorted].sort(compareInputs)) {
    const path = `$.input:${entry.id}`;
    if (entry.kind === 'world.changed') {
      // A previously accepted future snapshot can become superseded while the
      // run waits at an earlier host boundary. Consumption records its refusal.
      if (state.acceptedInputIds.has(entry.id) && entry.payload.expectedRevision !== revision) continue;
      const next = changedRevision(entry.payload, revision, path, entry.at);
      if (!next.ok) return next;
      revision = next.value;
    } else if (entry.kind === 'action.resolved' || entry.kind === 'communication.resolved') {
      const receipt = entry.payload;
      if (settled.has(receipt.requestId)) return fail('already-resolved', path, 'request settled twice');
      settled.add(receipt.requestId);
      const request = state.pending.find((r) => r.id === receipt.requestId);
      if (!request || request.boundaryAt !== entry.at || request.requestHash !== receipt.requestHash)
        return fail('request-mismatch', path, 'resolution does not match an existing pending request');
      if (receipt.worldRevision !== revision)
        return fail('world-revision', path, 'resolution uses a stale world revision');
      if (entry.kind === 'action.resolved') {
        const r = entry.payload;
        if (
          request.kind !== 'action' ||
          r.person !== request.person ||
          r.activityId !== request.activityId ||
          r.stage !== request.stage
        )
          return fail('request-mismatch', path, 'action identity or stage mismatch');
        const allowed =
          r.stage === 'start'
            ? r.disposition === 'accepted' || r.disposition === 'rejected'
            : r.stage === 'finish'
              ? r.disposition === 'completed' || r.disposition === 'failed'
              : r.disposition === 'interrupted' || r.disposition === 'failed';
        if (!allowed || (r.stage === 'start' ? r.outcome !== undefined : r.outcome === undefined))
          return fail('request-mismatch', path, 'invalid stage disposition or outcome presence');
        const activity = state.people[r.person]?.activity;
        for (const observation of r.observations)
          for (const pc of observation.percepts) {
            if (!pc.investigated) continue;
            if (
              !activity ||
              r.stage !== 'finish' ||
              r.disposition !== 'completed' ||
              observation.person !== r.person ||
              activity.offer.investigation?.prop !== pc.investigated ||
              pc.occurredAt < activity.startedAt ||
              pc.occurredAt > entry.at ||
              entry.at - activity.startedAt < activity.offer.durationMs ||
              !pc.claims.some((c) => c.prop === pc.investigated)
            )
              return fail(
                'request-mismatch',
                path,
                'Inspection evidence needs the addressed question, observer and full completed span',
              );
          }
        if (
          r.outcome &&
          (activity?.id !== request.activityId ||
            r.outcome.actionId !== activity.offer.actionId ||
            r.outcome.start !== activity.startedAt ||
            r.outcome.activityId !== request.activityId ||
            r.outcome.offerId !== request.offerId ||
            r.outcome.end !== entry.at ||
            r.outcome.start > r.outcome.end ||
            !Number.isSafeInteger(r.outcome.end - r.outcome.start) ||
            r.outcome.status !== r.disposition)
        )
          return fail('request-mismatch', path, 'outcome clock, status or identity mismatch');
      } else {
        const r = entry.payload;
        if (request.kind !== 'communication' || request.speaker !== r.speaker)
          return fail('request-mismatch', path, 'communication speaker mismatch');
        const emitted = new Set(r.emittedItemIds);
        if (
          emitted.size !== r.emittedItemIds.length ||
          r.emittedItemIds.some((id) => !request.items.some((item) => item.id === id))
        )
          return fail('request-mismatch', path, 'unknown or repeated emitted communication item');
        const received = new Set<Id>();
        const evidence = new Set<Id>();
        for (const reception of r.received) {
          if (
            received.has(reception.recipient) ||
            evidence.has(reception.evidenceId) ||
            !request.recipients.includes(reception.recipient) ||
            new Set(reception.itemIds).size !== reception.itemIds.length ||
            reception.itemIds.some((id) => !emitted.has(id))
          )
            return fail('request-mismatch', path, 'unknown or duplicate communication reception');
          received.add(reception.recipient);
          evidence.add(reception.evidenceId);
        }
      }
      if (receipt.worldChange) {
        const next = changedRevision(receipt.worldChange, revision, path, entry.at);
        if (!next.ok) return next;
        revision = next.value;
      }
    }
  }
  return { ok: true, value: Object.freeze({ ...batch, inputs: Object.freeze(sorted) }) };
}

export type ConsumptionPremises = {
  alive: boolean;
  worldRevision?: number;
  activity?: { id: Id } | null;
  offerAvailable?: boolean;
  contextAvailable?: boolean;
  goalActive?: boolean;
  pregnancyOpen?: boolean;
  bondOpen?: boolean;
};
export function classifyQueuedInput(
  input: DeepReadonly<Input>,
  premises: DeepReadonly<ConsumptionPremises>,
): Pick<InputDisposition, 'kind' | 'reason'> {
  if (
    input.kind === 'world.changed' &&
    premises.worldRevision !== undefined &&
    input.payload.expectedRevision !== premises.worldRevision
  )
    return { kind: 'inapplicable', reason: 'world-revision-changed' };
  // Lifecycle/arrival/world/settlements have their own factual admission. A dead
  // recipient cannot carry out an ordinary queued intention or attend new evidence.
  if (
    !resolution(input) &&
    input.kind !== 'lifecycle.received' &&
    input.kind !== 'person.arrived' &&
    input.kind !== 'world.changed' &&
    input.kind !== 'chapter.elapsed' &&
    !premises.alive
  )
    return { kind: 'inapplicable', reason: 'actor-dead' };
  if (input.kind === 'activity.interrupted' && premises.activity?.id !== input.payload.activityId)
    return { kind: 'inapplicable', reason: 'activity-ended' };
  if (premises.offerAvailable === false) return { kind: 'inapplicable', reason: 'offer-withdrawn' };
  if (premises.contextAvailable === false) return { kind: 'inapplicable', reason: 'context-ended' };
  if (premises.goalActive === false) return { kind: 'inapplicable', reason: 'goal-closed' };
  if (premises.pregnancyOpen === false) return { kind: 'inapplicable', reason: 'pregnancy-ended' };
  if (premises.bondOpen === false) return { kind: 'inapplicable', reason: 'bond-ended' };
  return { kind: 'consumed', reason: 'applied' };
}

export function validKinScope(
  scope: DeepReadonly<KinScope>,
  at: Time,
  revision: number,
  premises: ReadonlySet<Id>,
): boolean {
  return (
    scope.at <= at &&
    Number.isSafeInteger(scope.kinRevision) &&
    scope.kinRevision >= 0 &&
    scope.kinRevision <= revision &&
    scope.premiseIds.every((id) => premises.has(id))
  );
}

// Run definition membership is fixed before any person or input can enter.
export function checkRunSpec(input: unknown): Result<DeepReadonly<import('./run-schema.ts').RunSpec>> {
  const admitted = validateData('RunSpec', input);
  if (!admitted.ok) return admitted;
  const spec = admitted.value;
  const reputationIds = new Set(Object.keys(REPUTATION_TRAITS));
  for (const trait of spec.definitions.reputationTraits ?? []) {
    if (reputationIds.has(trait.id))
      return fail('duplicate-id', '$.definitions.reputationTraits', 'duplicate or builtin reputation trait');
    if (trait.id.includes(':'))
      return fail(
        'invalid-schema',
        '$.definitions.reputationTraits',
        'reputation trait IDs cannot contain a colon',
      );
    reputationIds.add(trait.id);
  }
  const wordingError = wordingIssue(spec.definitions.lexicon);
  if (wordingError)
    return fail(wordingError.code, `$.definitions.lexicon${wordingError.path}`, wordingError.message);
  if (!Number.isSafeInteger(spec.seed) || spec.seed < 0 || spec.seed > 0xffffffff)
    return fail('invalid-schema', '$.seed', 'seed must be an unsigned 32-bit integer');
  if (!Number.isSafeInteger(spec.world.revision) || spec.world.revision < 0)
    return fail('world-revision', '$.world.revision', 'world revision must be a nonnegative integer');
  const groups = [
    ['actions', spec.definitions.actions],
    ['norms', spec.definitions.norms],
    ['marriageCustoms', spec.definitions.marriageCustoms],
    ['skills', spec.definitions.skills],
    ['methods', spec.definitions.methods],
    ['routines', spec.definitions.routines],
    ['facts', spec.world.facts],
    ['kinPremises', spec.lifecycle.kinPremises],
    ['kinScopes', spec.lifecycle.kinScopes],
  ] as const;
  for (const [name, rows] of groups) {
    const ids = new Set<Id>();
    for (const row of rows) {
      if (ids.has(row.id)) return fail('duplicate-id', `$.${name}`, 'duplicate definition ID');
      ids.add(row.id);
    }
  }
  const premises = new Set(spec.lifecycle.kinPremises.map((premise) => premise.id));
  for (const scope of spec.lifecycle.kinScopes)
    if (!validKinScope(scope, spec.start, 0, premises))
      return fail(
        'invalid-admission',
        '$.lifecycle.kinScopes',
        'invalid opening kin scope time, revision or premise',
      );
  const learning = learningChecks(spec.definitions.skills);
  for (const [index, routine] of spec.definitions.routines.entries()) {
    const issue = learning.routine(routine.entries, `$.definitions.routines[${index}].entries`);
    if (issue) return issue;
    const person = routine.entries[0]?.offer.person,
      ids = new Set<Id>();
    for (const entry of routine.entries) {
      if (
        ids.has(entry.id) ||
        entry.offer.person !== person ||
        entry.at < spec.start ||
        entry.offer.durationMs < 1 ||
        !Number.isSafeInteger(entry.offer.durationMs) ||
        !spec.definitions.actions.some((action) => action.id === entry.offer.actionId)
      )
        return fail(
          'invalid-admission',
          '$.definitions.routines',
          'Each routine belongs to one actor and has distinct valid future entries',
        );
      ids.add(entry.id);
    }
  }
  const sources = new Set<string>();
  for (const source of spec.definitions.sources) {
    const key = JSON.stringify([source.type, source.id]);
    if (sources.has(key)) return fail('duplicate-id', '$.definitions.sources', 'duplicate source');
    if (source.type === 'host' && source.id !== spec.host.id)
      return fail(
        'invalid-admission',
        '$.definitions.sources',
        'only the declared host may own world receipts',
      );
    sources.add(key);
  }
  const skills = new Set(spec.definitions.skills.map((skill) => skill.id));
  const transfers = new Set<string>();
  for (const transfer of spec.definitions.skillTransfers) {
    if (!skills.has(transfer.from) || !skills.has(transfer.to) || transfer.from === transfer.to)
      return fail(
        'unknown-id',
        '$.definitions.skillTransfers',
        'transfer must name two distinct declared skills',
      );
    const key = JSON.stringify([transfer.from, transfer.to]);
    if (transfers.has(key))
      return fail('duplicate-id', '$.definitions.skillTransfers', 'duplicate skill transfer');
    transfers.add(key);
  }
  const actions = new Set(spec.definitions.actions.map((action) => action.id));
  for (const [index, action] of spec.definitions.actions.entries()) {
    const issue = learning.skill(action.demands.skill, `$.definitions.actions[${index}].demands.skill`);
    if (issue) return issue;
  }
  const combinations = new Set<string>();
  for (const method of spec.definitions.methods) {
    if (!actions.has(method.action))
      return fail('unknown-id', '$.definitions.methods', 'method names an undeclared action');
    if (method.id.length > 96 || method.action.length > 96 || !validMethodConditions(method.conditions, true))
      return fail(
        'invalid-schema',
        '$.definitions.methods',
        'Invalid teaching method or ambiguous conditions',
      );
    const signature = JSON.stringify([
      method.action,
      [...method.conditions].sort((a, b) => compareCodePoints(a.cue, b.cue)),
    ]);
    if (combinations.has(signature))
      return fail('duplicate-id', '$.definitions.methods', 'Multiple names for one teaching method');
    combinations.add(signature);
  }
  for (const fact of spec.world.facts)
    if (fact.at > spec.start)
      return fail('invalid-admission', '$.world.facts', 'initial fact is future evidence');
  const calendar = spec.definitions.calendar;
  if (!Number.isSafeInteger(calendar.epoch.dayIndex) || calendar.epoch.msOfDay >= calendar.dayMs)
    return fail('invalid-schema', '$.definitions.calendar.epoch', 'invalid calendar epoch');
  // 4.0 reads time of day from simulation time: day boundaries fall on multiples of 86400000 ms.
  if (
    calendar.dayMs !== 86400000 ||
    (BigInt(calendar.epoch.msOfDay) - BigInt(calendar.epoch.simulationAt)) % 86400000n !== 0n
  )
    return fail(
      'invalid-admission',
      '$.definitions.calendar.epoch',
      'calendar days must be 86400000 ms and simulation time 0 must fall at midnight',
    );
  const days = new Map<number, (typeof calendar.days)[number]>();
  for (const day of calendar.days) {
    const issue = observanceIssue(day, spec.definitions);
    if (issue) return fail('invalid-admission', '$.definitions.calendar.days', issue);
    const elapsed = day.start - calendar.epoch.simulationAt;
    if (
      !Number.isSafeInteger(day.dayIndex) ||
      days.has(day.dayIndex) ||
      !Number.isSafeInteger(elapsed) ||
      BigInt(day.start) - BigInt(calendar.epoch.simulationAt) + BigInt(calendar.epoch.msOfDay) !==
        (BigInt(day.dayIndex) - BigInt(calendar.epoch.dayIndex)) * BigInt(calendar.dayMs)
    )
      return fail('invalid-schema', '$.definitions.calendar.days', 'duplicate or inconsistent calendar day');
    days.set(day.dayIndex, day);
    try {
      prayerWindows(day);
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      return fail('invalid-schema', '$.definitions.calendar.days', error.message);
    }
    for (const window of day.windows)
      if (window.until < window.from)
        return fail('invalid-schema', '$.definitions.calendar.days', 'reversed commitment window');
  }
  for (const day of days.values()) {
    const next = days.get(day.dayIndex + 1);
    if (day.prayers && next?.prayers && day.nextFajrMs !== next.prayers.fajrMs)
      return fail('invalid-schema', '$.definitions.calendar.days', 'adjacent prayer days disagree on dawn');
  }
  return admitted;
}
