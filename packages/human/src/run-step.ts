/** SCOPE: one reached-frame scheduler for all run calls. Proposals never consume
 * randomness. Only a reached hazard commits its owning stream. */

import { DAY } from './body/span.ts';
import { frozenCopy } from './core/clone.ts';
import { EngineLimitError } from './core/limit.ts';
import { checkBatchEnvelope } from './run-admission.ts';
import {
  materializePhysiology,
  materializeRetained,
  physiologyContinuation,
  physiologyView,
  probePhysiology,
  probeRetained,
  reachedHazardsQuiet,
} from './run-advance.ts';
import {
  canonicalJson,
  canonicalParsed,
  compareCodePoints,
  hashCanonical,
  hashCanonicalText,
} from './run-canonical.ts';
import { Frame } from './run-dispatch.ts';
import { validateActor } from './run-integrity.ts';
import { commitTransaction, RunLimitError, readKernel, stageTransaction } from './run-kernel.ts';
import { OWNERS } from './run-owners.ts';
import { checkPassage } from './run-passage.ts';
import { compareScheduled, frameEntries, nextDailyAt, queuedInputs } from './run-scheduler.ts';
import type * as T from './run-schema.ts';

// A quiet result is private derived data, never archived or shared between runs.
const quietActors = new WeakMap<T.Run, Map<T.PersonId, readonly unknown[]>>();

export function step(run: T.Run, input: T.DeepReadonly<T.StepBatch>): T.Result<T.DeepReadonly<T.StepResult>> {
  return stepWithParticipantIds(run, undefined, input);
}

export function stepWithParticipantIds(
  run: T.Run,
  participantIds: ReadonlySet<T.PersonId> | undefined,
  input: T.DeepReadonly<T.StepBatch>,
  recorder?: T.ChoiceRecorder,
): T.Result<T.DeepReadonly<T.StepResult>> {
  const record = readKernel(run),
    initial = record.current;
  const admitted = checkBatchEnvelope(
    {
      at: initial.at,
      closed: initial.cursor.closed,
      resolutionLane: initial.cursor.resolutionLane,
      worldRevision: initial.world.revision,
      hostId: record.spec.host.id,
      sources: record.spec.definitions.sources,
      skills: record.spec.definitions.skills,
      methods: record.spec.definitions.methods,
      people: initial.people,
      acceptedInputIds: record.inputIds,
      queued: initial.queue.flatMap((event) => (event.data.kind === 'input' ? [event.data.input] : [])),
      pending: initial.pending,
    },
    input,
    participantIds,
  );
  if (!admitted.ok) return admitted;
  const batch = admitted.value;
  const checked = checkPassage(initial, batch, record.spec.definitions.skills);
  if (!checked.ok) return checked;
  const passage = checked.value;
  const stage = stageTransaction(run),
    frame = new Frame(record, stage, recorder);
  // A batch that resolves pending requests continues the paused frame at its fidelity; a different one is refused.
  if (
    initial.pending.length &&
    batch.fidelity !== undefined &&
    canonicalJson(batch.fidelity) !== canonicalJson(initial.cursor.fidelity)
  )
    return {
      ok: false,
      error: {
        code: 'invalid-admission',
        path: '$.fidelity',
        message:
          'a batch that resolves pending requests keeps the paused fidelity; omit fidelity or repeat it',
      },
    };
  const fidelity: T.Fidelity = passage
    ? { mode: 'daily', dayMs: DAY, anchor: passage.anchor }
    : initial.pending.length
      ? initial.cursor.fidelity
      : (batch.fidelity ?? { mode: 'fine' });
  stage.current.cursor = { ...initial.cursor, fidelity };
  try {
    const texts = new Map<T.Id, string>();
    for (const entry of batch.inputs) {
      const ordinal = stage.current.counters.nextInput++;
      if (!Number.isSafeInteger(stage.current.counters.nextInput))
        throw new RunLimitError('Input counter exhausted');
      // One text serves the receipt and the detached queue copy.
      const text = canonicalParsed(entry);
      texts.set(entry.id, text);
      stage.receipts.inputs.push({ id: entry.id, ordinal, hash: hashCanonicalText('hf-run4/input', text) });
    }
    stage.current.queue = [...stage.current.queue, ...queuedInputs(record.spec.id, batch.inputs, texts)].sort(
      compareScheduled,
    );
    // Reuse only the absence of a reached hazard under identical physical inputs.
    // Narrative reviews can replace an actor without changing those inputs. The
    // same views feed the probe itself, keeping dependency selection in one place.
    // World revision is carrier provenance; these kernels read actor conditions,
    // never opaque host world data, so a revision alone cannot create a hazard.
    let quiet = quietActors.get(run);
    if (!quiet) {
      quiet = new Map();
      quietActors.set(run, quiet);
    }
    const drainReachedHazards = () => {
      for (let work = 0; work < 10000; work++) {
        let fired = false;
        for (const person of Object.keys(stage.current.people).sort(compareCodePoints)) {
          const state = stage.current;
          const actor = state.people[person];
          const continuation = state.continuations.find((item) => item.person === person);
          if (!actor || !continuation) throw new TypeError('Missing reached actor continuation');
          if (reachedHazardsQuiet(actor, continuation, state.at, record.parameters.effective)) continue;
          const fidelity = state.cursor.fidelity;
          const key = [
            state.at,
            passage !== undefined,
            fidelity.mode,
            fidelity.mode === 'daily' ? fidelity.anchor : null,
            ...Object.values(physiologyView(actor)),
            ...Object.values(physiologyContinuation(continuation)),
          ];
          const prior = quiet.get(person);
          if (prior?.length === key.length && prior.every((value, index) => value === key[index])) continue;
          const probe = probePhysiology(
            { at: state.at, people: { [person]: actor }, continuations: [continuation], world: state.world },
            state.at,
            fidelity,
            record.parameters.effective,
            record.parameters.hash,
            { [person]: frame.references(person) },
            { [person]: [hashCanonical('hf-run4/reached-hazard', person, state.at)] },
            OWNERS,
            passage,
          );
          const reached = probe.boundaries.find(
            (boundary) => boundary.kind === 'hazard' && boundary.at === state.at,
          );
          if (reached?.kind !== 'hazard') {
            quiet.set(person, key);
            continue;
          }
          frame.hazard(reached.person, reached.boundary, probe.proposals[0]?.affect?.trajectory);
          fired = true;
          break; // Person order, then doze/crisis/life order, matches the combined probe.
        }
        if (!fired) return;
      }
      throw new RunLimitError('Reached hazard work limit exceeded');
    };
    const initialRequests = new Set(initial.pending.map((request) => request.id));
    const unresolvedIngress = () => stage.current.pending.some((request) => initialRequests.has(request.id));
    let processedAt: T.Time | undefined;
    let work = 0;
    while (true) {
      if (++work > 100000) throw new RunLimitError('Reached-frame work limit exceeded');
      const at = stage.current.at;
      const entries = frameEntries(stage.current.queue, at);
      if (entries.length || (processedAt !== at && !stage.current.cursor.closed)) {
        stage.current.queue = stage.current.queue.filter((event) => event.at !== at);
        stage.current.cursor = { ...stage.current.cursor, at, phase: 0, closed: false };
        for (const event of entries) if (event.data.kind === 'input') frame.receive(event.data.input);
        for (const phase of [0, 1, 2, 3, 4, 5, 6] as const) {
          frame.runIngress(phase);
          if (phase === 3) frame.flushContacts();
          if (phase === 2 && !unresolvedIngress()) drainReachedHazards();
          const emitted = stage.current.queue.filter((event) => event.at === at && event.phase === phase);
          if (emitted.length !== 0) {
            stage.current.queue = stage.current.queue.filter(
              (event) => !(event.at === at && event.phase === phase),
            );
          }
          const phaseEntries = [
            ...entries.filter((event) => event.data.kind !== 'input' && event.phase === phase),
            ...emitted,
          ].sort(compareScheduled);
          for (const event of phaseEntries) {
            const data = event.data;
            if (data.kind === 'effect')
              frame.effect(data.effect, frame.context(data.effect.person, phase, [event.causalId]));
            else if (data.kind === 'activity-finish') {
              const actor = frame.actor(data.person);
              if (actor.activity?.id === data.activityId && !actor.activity.interrupt)
                frame.issueAction(data.person, 'finish', frame.context(data.person, phase, [event.causalId]));
            } else if (data.kind === 'activity-review') {
              if (frame.actor(data.person).activity?.id === data.activityId)
                frame.requestDecision(data.person, 'reconsider', event.causalId);
            } else if (data.kind === 'owner-boundary' && data.owner === 'review')
              frame.review(data.person, frame.context(data.person, phase, [event.causalId]));
            else if (data.kind === 'owner-boundary' && data.owner === 'chronicle')
              frame.closeDay(data.person, event.causalId, !!passage);
            else if (data.kind === 'owner-boundary' && data.owner === 'will')
              frame.requestDecision(data.person, 'ordinary', event.causalId);
            else if (data.kind === 'hazard-boundary') {
              /* Revalidated from actual phase-two conditions below. */
            } else if (data.kind === 'calendar') {
              for (const id of Object.keys(stage.current.people).sort()) {
                if (data.commitmentIds.length === 0) frame.closeDay(id, event.causalId, !!passage);
                frame.requestDecision(id, 'ordinary', event.causalId);
              }
            } else if (data.kind === 'routine-opportunity') {
              const routine = stage.current.routines.find(
                (routine) => routine.person === data.person && routine.id === data.scheduleId,
              );
              const entry = routine?.entries.find((entry) => entry.id === data.entryId);
              if (entry) frame.routine(data.person, entry, event.causalId);
            }
          }
          if (phase === 2 && !unresolvedIngress()) drainReachedHazards();
          if (phase === 4 && !unresolvedIngress())
            for (const person of Object.keys(stage.current.people).sort())
              frame.review(person, frame.context(person, 4, []));
          if (phase === 5 && unresolvedIngress()) {
            for (const [person, decision] of frame.decisions) {
              const id = hashCanonical('hf-run4/deferred-assent', person, at, decision);
              if (!stage.current.queue.some((event) => event.id === id))
                stage.current.queue = [
                  ...stage.current.queue,
                  {
                    id,
                    at,
                    phase: 5,
                    person,
                    causalId: decision.causes[0] ?? id,
                    localOrdinal: 0,
                    data: { kind: 'owner-boundary', owner: 'will', person, boundary: 'threshold' },
                  },
                ];
            }
            frame.decisions.clear();
          }
          if (phase === 5 && !unresolvedIngress()) {
            for (const [person, decision] of [...frame.decisions].sort(([a], [b]) =>
              a < b ? -1 : a > b ? 1 : 0,
            ))
              frame.choose(person, decision.treatment, decision.causes);
            frame.decisions.clear();
          }
          stage.current.cursor = { ...stage.current.cursor, phase };
        }
        processedAt = at;
        stage.current.cursor = {
          ...stage.current.cursor,
          closed: stage.current.pending.length === 0,
          frameOrdinal: stage.current.cursor.frameOrdinal + 1,
          resolutionLane: stage.current.pending.map((request) => request.id),
        };
      }
      if (stage.current.pending.length) {
        if (passage) throw new RangeError('World requests require ordinary time');
        break;
      }
      if (stage.current.queue.some((event) => event.at === stage.current.at)) continue;
      if (stage.current.at === batch.until) break;
      const allocations = Object.fromEntries(
        Object.keys(stage.current.people).map((person) => [person, frame.references(person)]),
      );
      const causes = Object.fromEntries(
        Object.keys(stage.current.people).map((person) => [
          person,
          [hashCanonical('hf-run4/span', person, stage.current.at)],
        ]),
      );
      let to = stage.current.queue.reduce((next, event) => Math.min(next, event.at), batch.until);
      const midnight = nextDailyAt(stage.current.at, 0);
      if (!midnight.ok) return midnight;
      to = Math.min(to, midnight.value);
      if (fidelity.mode === 'daily') {
        const daily = nextDailyAt(stage.current.at, fidelity.anchor);
        if (!daily.ok) return daily;
        to = Math.min(to, daily.value);
      }
      const physics = (until: T.Time) =>
        probePhysiology(
          stage.current,
          until,
          fidelity,
          record.parameters.effective,
          record.parameters.hash,
          allocations,
          causes,
          OWNERS,
          passage,
        );
      const retained = (until: T.Time) =>
        probeRetained(
          stage.current,
          until,
          fidelity,
          record.parameters.effective,
          record.parameters.hash,
          record.spec.definitions.norms,
          allocations,
          causes,
          OWNERS,
        );
      let physical = physics(to);
      const currentHazard = physical.boundaries.find(
        (boundary) => boundary.kind === 'hazard' && boundary.at === stage.current.at,
      );
      if (currentHazard?.kind === 'hazard') {
        frame.hazard(
          currentHazard.person,
          currentHazard.boundary,
          physical.proposals.find((proposal) => proposal.person === currentHazard.person)?.affect?.trajectory,
        );
        continue;
      }
      // The retained owners' boundaries do not depend on how far a probe asks, so ask no further than
      // physiology reaches. When they reach as far, this is already the proposal to commit.
      let asked = Math.min(to, physical.through);
      let mental = retained(asked);
      let reached = Math.min(asked, mental.through);
      // Keep the crossing from the original proposal: restaging to the crossing
      // can fit the final readout cell differently at its endpoint.
      let bodyReviews = physical.boundaries.filter(
        (boundary) => boundary.kind === 'body-review' && boundary.at === reached,
      );
      // Each shorter proposal may reveal an earlier boundary. Commit only a
      // common endpoint. Exhaustion refuses the batch before the journal append.
      for (let attempts = 0; reached < to; attempts++) {
        if (attempts >= 64) throw new EngineLimitError('Owner span did not converge');
        to = reached;
        physical = physics(to);
        const next = Math.min(to, physical.through);
        if (next !== asked) mental = retained(next);
        asked = next;
        reached = Math.min(asked, mental.through);
        if (reached < to) {
          bodyReviews = physical.boundaries.filter(
            (boundary) => boundary.kind === 'body-review' && boundary.at === reached,
          );
        }
      }
      const boundary = physical.boundaries.find(
        (boundary) => boundary.at === stage.current.at && boundary.kind === 'hazard',
      );
      if (boundary?.kind === 'hazard') {
        frame.hazard(
          boundary.person,
          boundary.boundary,
          physical.proposals.find((proposal) => proposal.person === boundary.person)?.affect?.trajectory,
        );
        continue;
      }
      if (to === stage.current.at) {
        // An admitted body can already be due to fall, stand or clear a
        // depleted store. Require an actual correction before committing
        // the same instant. A passage may never earn practice at offset zero.
        if (
          passage ||
          !physical.proposals.some(
            ({ person, body }) =>
              body.nextBoundary === to &&
              canonicalJson(body.state) !== canonicalJson(stage.current.people[person]?.body),
          )
        )
          throw new EngineLimitError('Owner span failed to make progress');
      }
      const physicalResult = materializePhysiology(stage.current, physical);
      stage.current = physicalResult.state;
      const mentalResult = materializeRetained(stage.current, mental);
      stage.current = mentalResult.state;
      for (const allocation of mentalResult.allocations)
        frame.allocate(
          allocation.scope.kind === 'person' ? allocation.scope.person : record.spec.id,
          allocation.reference,
        );
      // What a span delivers is caused by reaching `to`, not by where the step call
      // began, so its cause names the reached time and stays the same under any chunking.
      const reachedIds = new Map<T.PersonId, string>();
      const reachedCauses = (person: T.PersonId) => {
        let id = reachedIds.get(person);
        if (id === undefined) {
          id = hashCanonical('hf-run4/reached-span', person, to);
          reachedIds.set(person, id);
        }
        return [id];
      };
      for (const delivery of [...physicalResult.deliveries, ...mentalResult.deliveries]) {
        const context = frame.context(delivery.person, 1, reachedCauses(delivery.person));
        for (const event of delivery.events) frame.emit(delivery.person, event, context);
        if (
          delivery.owner === 'body' &&
          delivery.events.some((event) => event.kind === 'body-change' && event.change.kind === 'died')
        )
          frame.physicalDeath(delivery.person, reachedCauses(delivery.person)[0] ?? delivery.person);
        for (const effect of [
          ...delivery.effects.terms,
          ...delivery.effects.modifiers,
          ...delivery.effects.appraisals,
        ])
          frame.effect(effect, context);
      }
      for (const receipt of mentalResult.upbringing)
        frame.upbringing(
          receipt.person,
          receipt.receipts,
          frame.context(receipt.person, 3, reachedCauses(receipt.person)),
        );
      for (const receipt of mentalResult.willReceipts)
        frame.willReceipts(
          receipt.person,
          receipt.output,
          frame.context(receipt.person, 1, reachedCauses(receipt.person)),
        );
      for (const receipt of physicalResult.lifeReceipts)
        frame.lifeReceipts(
          receipt.person,
          receipt.receipts,
          frame.context(receipt.person, 1, reachedCauses(receipt.person)),
        );
      if (passage && (to - initial.at) % DAY === 0)
        for (const [person, account] of passage.people) {
          if (!account.practice || !stage.current.people[person]?.body.alive) continue;
          frame.skills(
            person,
            { kind: 'recorded-practice', data: account.practice },
            frame.context(person, 1, [hashCanonical('hf-run5/recorded-practice', person, to)]),
          );
        }
      for (const boundary of physical.boundaries)
        if (boundary.kind === 'hazard' && boundary.at === to)
          stage.current.queue = [
            ...stage.current.queue,
            {
              id: hashCanonical('hf-run4/hazard', boundary),
              at: to,
              phase: 2,
              person: boundary.person,
              causalId: boundary.boundary.key.channelId,
              localOrdinal: 0,
              data: { kind: 'hazard-boundary', person: boundary.person, boundary: boundary.boundary },
            },
          ];
      for (const boundary of bodyReviews) {
        if (boundary.kind !== 'body-review') continue;
        const activity = stage.current.people[boundary.person]?.activity;
        if (!activity || activity.id !== boundary.activityId || activity.interrupt) continue;
        frame.armReview(boundary.person, activity, to, hashCanonical('hf-run4/body-review', boundary));
      }
      if (to === midnight.value)
        for (const person of Object.keys(stage.current.people).sort()) {
          const cause = hashCanonical('hf-run4/day-boundary', record.spec.id, person, to);
          stage.current.queue = [
            ...stage.current.queue,
            {
              id: cause,
              at: to,
              phase: 4,
              person,
              causalId: cause,
              localOrdinal: 0,
              data: { kind: 'owner-boundary', owner: 'chronicle', person, boundary: 'day' },
            },
          ];
        }
      stage.current.cursor = { ...stage.current.cursor, at: to, closed: false, phase: 0 };
      processedAt = undefined;
    }
    const state = stage.current;
    for (const person of Object.keys(state.people)) {
      const actor = state.people[person],
        continuation = state.continuations.find((item) => item.person === person);
      if (!actor || !continuation) throw new TypeError('Missing reached actor continuation');
      const issues = validateActor(
        actor,
        continuation,
        frame.references(person),
        state.at,
        record.parameters.hash,
        OWNERS,
      );
      if (issues[0]) throw new RangeError(`${issues[0].path}: ${issues[0].message}`);
    }
    const boundary: T.StepResult['boundary'] = state.pending.length
      ? { type: 'world-required', requests: state.pending }
      : { type: 'until' };
    const nextAt = state.pending.length
      ? state.at
      : state.queue.reduce<T.Time | null>(
          (next, event) => (next === null || event.at < next ? event.at : next),
          null,
        );
    const result = frozenCopy({
      at: state.at,
      reachedUntil: state.at === batch.until,
      events: stage.events,
      ...(frame.learning ? { learning: frame.learning } : {}),
      boundary,
      nextAt,
    });
    const ordinal = state.counters.nextTransaction++;
    if (!Number.isSafeInteger(state.counters.nextTransaction))
      throw new RunLimitError('Transaction counter exhausted');
    const transaction: T.DeepReadonly<T.AcceptedTransaction> = {
      ordinal,
      until: batch.until,
      inputs: batch.inputs,
      fidelity,
      ...(batch.passage ? { passage: batch.passage } : {}),
      reachedAt: state.at,
      cursor: state.cursor,
      boundary,
    };
    commitTransaction(run, stage, true, transaction);
    return { ok: true, value: result };
  } catch (error) {
    // An engine budget (numerical cell, work, segment or counter limit) is limit-exceeded; any other
    // RangeError is a host input the engine refuses. A TypeError is an engine fault, not a host error.
    if (!(error instanceof RangeError)) throw error;
    const limit = error instanceof EngineLimitError;
    return {
      ok: false,
      error: {
        code: limit ? 'limit-exceeded' : 'invalid-admission',
        path: '$.runtime',
        message: error.message,
      },
    };
  }
}
