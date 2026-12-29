// Only the traveller clock imports this facade. Every HF call goes through
// the same physical module in this process, including the resident clocks.
export * from 'bridge:engine';
import { step as advance } from 'bridge:engine';

let settled = [];
export function take() {
  const batch = settled;
  settled = [];
  return batch;
}
export function step(run, input) {
  const result = advance(run, input);
  if (result.ok) {
    const work = [];
    for (const {kind, payload} of input.inputs) {
      if (kind !== 'action.resolved' || !payload.outcome?.actual?.practice) continue;
      const {start, end, status, evidenceId, actionId: skill} = payload.outcome;
      work.push({person: payload.person, skill, start, end, status, evidenceId});
    }
    // Copy at the successful step boundary, before the caller resumes.
    // An omitted learning property and an empty list are distinguishable.
    const present = Object.hasOwn(result.value, 'learning');
    if (work.length || present) settled.push({work, ...(present ? {
      learning: structuredClone(result.value.learning),
    } : {})});
  }
  return result;
}
