import type { ChoiceBoundary, DeepReadonly } from '../run-schema.ts';

type Task = DeepReadonly<NonNullable<ChoiceBoundary['task']>>;

/** Host offer slots may be reused. Compare the same task coordinates that
 * replay records, without treating refreshed wording or estimates as a switch. */
export function sameTask(a: Task, b: Task | undefined): boolean {
  return (
    b !== undefined &&
    a.id === b.id &&
    a.actionId === b.actionId &&
    a.place === b.place &&
    a.target === b.target &&
    a.durationMs === b.durationMs &&
    a.jointId === b.jointId &&
    a.methodContext === b.methodContext &&
    a.participants.length === b.participants.length &&
    a.participants.every((id, i) => id === b.participants[i])
  );
}
