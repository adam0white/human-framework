/** SCOPE: a host attests to a whole cast's quiet interval. This declaration
 * belongs to one accepted transaction. It cannot backdate inputs, settle an
 * action, choose for a person, or cross a birth awaiting host evidence. */
import { DAY } from './body/span.ts';
import { compareCodePoints } from './run-canonical.ts';
import type * as T from './run-schema.ts';

export type DailyAccount = T.DeepReadonly<T.TimePassage['people'][number]>;
export type PassagePlan = {
  anchor: number;
  people: ReadonlyMap<T.PersonId, DailyAccount>;
};

export function checkPassage(
  state: T.DeepReadonly<T.RunState>,
  batch: T.DeepReadonly<T.StepBatch>,
  skills: T.DeepReadonly<T.Definitions['skills']>,
): T.Result<PassagePlan | undefined> {
  const input = batch.passage;
  if (!input) return { ok: true, value: undefined };
  const fail = (message: string, path = '$.passage'): T.Result<never> => ({
    ok: false,
    error: { code: 'invalid-admission', path, message },
  });
  if (!Number.isSafeInteger(input.days) || input.days < 1 || batch.until - state.at !== input.days * DAY)
    return fail('Passage must cover exactly the declared positive whole days', '$.passage.days');
  const anchor = ((state.at % DAY) + DAY) % DAY;
  if (batch.fidelity && (batch.fidelity.mode !== 'daily' || batch.fidelity.anchor !== anchor))
    return fail('A passage fixes its daily clock at the opening time of day', '$.fidelity');
  if (batch.inputs.length || state.pending.length)
    return fail('Settle host requests and deliver inputs separately before passing time');
  if (
    state.queue.some(
      (event) =>
        event.at <= batch.until && (event.data.kind === 'input' || event.data.kind === 'routine-opportunity'),
    )
  )
    return fail('A queued input or routine choice falls inside the proposed passage');
  const people = new Map<T.PersonId, DailyAccount>();
  for (const [i, entry] of input.people.entries()) {
    const path = `$.passage.people[${i}]`;
    const actor = state.people[entry.person];
    if (!actor?.body?.alive || people.has(entry.person))
      return fail('Passage requires one account per living person', path);
    const book = Object.hasOwn(state.offers, entry.person) ? state.offers[entry.person] : undefined;
    if (actor.activity || actor.body.asleep || book?.offers.length)
      return fail('Finish current activities, wake and close outstanding offers before a passage', path);
    if (
      actor.body.downed ||
      actor.affect.crisis.active ||
      actor.body.injuries.some((i) => (i.bleeding ?? 0) > 0)
    )
      return fail('Bleeding, incapacity or an active crisis needs ordinary time', path);
    if (actor.family.pregnancy && actor.family.pregnancy.dueAt <= batch.until)
      return fail('Delivery is due during the proposed passage', path);
    if (entry.workMs + entry.sleepMs > DAY || (entry.workMs === 0 && entry.effort > 0))
      return fail('The daily workload and sleep must fit one day', path);
    const p = entry.practice;
    if (p && (p.durationMs < 1 || p.durationMs > entry.workMs || !skills.some((s) => s.id === p.skill)))
      return fail('Practice needs a known skill and positive time within the daily work', path);
    people.set(entry.person, entry);
  }
  if (Object.values(state.people).some((actor) => actor.body.alive && !people.has(actor.id)))
    return fail('Passage requires one account per living person');
  return {
    ok: true,
    value: { anchor, people: new Map([...people].sort(([a], [b]) => compareCodePoints(a, b))) },
  };
}
