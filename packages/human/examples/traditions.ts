/**
 * An adult may choose to teach. Another may watch or take the next paying job.
 * The host checks both actual receipts before reporting a demonstration.
 */
import { strict as assert } from 'node:assert';
import {
  createPerson,
  createRun,
  exportRun,
  type Input,
  type Offer,
  replay,
  step,
} from '@adam0white/human-framework';
import {
  authoredPerson,
  exampleOffers,
  exampleSpec,
  freshHost,
  isMain,
  MINUTE,
  need,
  openingInputs,
  resolveRequest,
  START,
  serve,
} from './minimal.ts';

const conditions = [{ cue: 'wood', value: 'dry' }];
const method = { id: 'pitch', action: 'patch', conditions };
const end = START + 15 * MINUTE;
export function lesson(teacherWage: number, observerWage: number, successful = true) {
  const spec = exampleSpec(7);
  const first = exampleOffers('ada', ['work'])[0];
  assert(first);
  const base: Offer = first;
  function job(person: string, actionId: string, material: number): Offer {
    return {
      ...base,
      person,
      id: actionId,
      label: actionId,
      actionId,
      place: 'quay',
      demands: { ...base.demands, focus: 0.5 },
      expected: { ...base.expected, material },
      methodContext: 'hull',
    };
  }
  const choices = [
    { id: 'ada', offers: [job('ada', 'watch', 3), job('ada', 'walk', observerWage)] },
    { id: 'bora', offers: [job('bora', 'patch', 3), job('bora', 'carry', teacherWage)] },
  ];
  const repair = [job('ada', 'patch', 1), job('ada', 'replace', 1.6)];
  const actions = [...choices.flatMap((c) => c.offers), repair[1]].filter((q): q is Offer => !!q);
  spec.definitions.actions = actions.map((q) => ({
    id: q.id,
    label: q.id,
    demands: q.demands,
    tags: [],
    norms: [],
  }));
  spec.definitions.methods = [method];
  const run = need(createRun(spec));
  need(createPerson(run, authoredPerson('ada', 'Ada')));
  need(createPerson(run, authoredPerson('bora', 'Bora', 'male')));
  const host = freshHost();
  const source = { type: 'host' as const, id: 'world' };
  const cues: Input<'method.cues'> = {
    id: 'look',
    at: START,
    source,
    kind: 'method.cues',
    payload: { person: 'ada', contextId: 'hull', evidenceId: 'wood', cues: conditions },
  };
  const book = new Map(choices.map((p) => [p.id, p.offers]));
  // Close both offer books before work finishes so the next job waits for the new evidence.
  const stop = choices.map(
    (c): Input => ({
      id: `close-${c.id}`,
      source,
      kind: 'offers.received',
      at: end - 1,
      payload: { person: c.id, revision: 2, offers: [] },
    }),
  );
  let inputs: readonly Input[] = [...openingInputs(choices), ...stop, cues];
  const settled = new Map<string, { action: string; start: number; end: number; status: string }>();
  for (let i = 0; i < 8; i++) {
    const result = need(step(run, { until: end, inputs }));
    if (result.boundary.type === 'until') break;
    const seen = new Set<string>();
    inputs = [...result.boundary.requests]
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
      .map((request) => {
        const entry = resolveRequest(host, request, book, seen);
        if (entry.kind === 'action.resolved' && entry.payload.outcome) {
          const outcome = entry.payload.outcome;
          if (!successful && entry.payload.person === 'bora' && outcome.status === 'completed') {
            entry.payload.disposition = 'failed';
            outcome.status = 'failed';
            host.completed--;
            if (entry.payload.worldChange)
              entry.payload.worldChange.hostState = {
                completed: host.completed,
                active: structuredClone(host.active),
              };
          }
          settled.set(entry.payload.person, {
            action: outcome.actionId,
            start: outcome.start,
            end: outcome.end,
            status: outcome.status,
          });
        }
        return entry;
      });
  }
  const showing = settled.get('bora'),
    watching = settled.get('ada');
  assert(showing && watching);
  const joint =
    showing.action === 'patch' &&
    watching.action === 'watch' &&
    watching.status === 'completed' &&
    (showing.status === 'completed' || showing.status === 'failed') &&
    showing.start === watching.start &&
    showing.end === watching.end;
  if (joint) {
    const input: Input<'method.demonstrated'> = {
      id: 'lesson',
      at: end + 1,
      source,
      kind: 'method.demonstrated',
      payload: {
        person: 'ada',
        teacher: 'bora',
        action: 'patch',
        contextId: 'hull',
        conditions,
        methodId: 'pitch',
        evidenceId: 'lesson',
        demonstrationId: 'first-boat',
        outcome: showing.status === 'completed' ? 'success' : 'failure',
        receivedAttention: 0.9,
      },
    };
    need(step(run, { until: end + 1, inputs: [input] }));
  }
  const next = end + 2;
  const trial = openingInputs([{ id: 'ada', offers: repair }]);
  for (const input of trial) {
    input.at = next;
    input.id = `own-${input.id}`;
    if (input.kind === 'offers.received') input.payload.revision = 3;
    if (input.kind === 'decision.requested') input.payload.offerRevision = 3;
  }
  const result = need(step(run, { until: next, inputs: trial }));
  const decision = result.events.find((e) => e.data.kind === 'decision' && e.person === 'ada')?.data;
  assert(decision?.kind === 'decision');
  serve(run, host, new Map([['ada', repair]]), next, [], result);
  const saved = exportRun(run);
  assert.equal(need(replay(saved)).fullHash, saved.hashes.full);
  return {
    teacher: showing.action,
    observer: watching.action,
    chosen: decision.decision.chosenAction,
    effect:
      decision.decision.considered
        .find((c) => c.action === 'patch')
        ?.terms.find((t) => t.source.startsWith('method:'))?.value ?? 0,
  };
}
if (isMain(import.meta.url)) console.log(lesson(1, 1), lesson(5, 1), lesson(1, 5), lesson(1, 1, false));
