/** Closed shapes shared by actor snapshots and evidence admission. */
import type { DataShape } from '../run-validation.ts';

const scalar = (name: string): DataShape => ({ kind: 'scalar', name });
const time = scalar('Time'),
  unit = scalar('Unit'),
  signed = scalar('Signed'),
  id = scalar('Id');
const literal = (value: string | null): DataShape => ({ kind: 'literal', value });
const object = (fields: Record<string, DataShape>, optional: string[] = []): DataShape => ({
  kind: 'object',
  fields: Object.fromEntries(
    Object.entries(fields).map(([key, shape]) => [key, { optional: optional.includes(key), shape }]),
  ),
});
const union = (...options: DataShape[]): DataShape => ({ kind: 'union', options });
const list = (element: DataShape): DataShape => ({ kind: 'array', element });
const nullable = (shape: DataShape) => union(literal(null), shape);
const conditions = object({
  thermal: signed,
  protein: unit,
  variety: unit,
  sleepQuality: unit,
  workload: unit,
  noise: unit,
  danger: unit,
  autonomy: unit,
  companionship: unit,
});
const bool: DataShape = { kind: 'boolean' };
const premise = object({ prop: id, value: bool });
const rule = {
  rule: id,
  given: list(premise),
  conclude: premise,
  confidence: unit,
  preference: object({ wanted: bool, influence: unit }),
};
export const contingentMaterial = object({ prop: id, value: bool, material: { kind: 'number' } });
const recallCue = union(literal('action'), literal('place'), literal('record'), literal('person'));
const experience = union(
  object({ kind: literal('humour'), motif: id, surprise: unit, understood: unit, welcome: bool, safe: bool }),
  object({ kind: literal('recollection'), cue: recallCue, episode: id }),
  object({ kind: literal('rule'), ...rule }, ['preference']),
  object({ kind: literal('forget-rule'), rule: id }),
  object({ kind: literal('conditions'), conditions }),
  object({ kind: literal('appraisal'), reframe: unit, appreciate: unit }),
  object({ kind: literal('purpose'), purpose: id, actions: list(id), conflicts: list(id), importance: unit }),
  object(
    { kind: literal('practice'), action: id, outcome: unit, difficulty: unit, danger: unit, conflict: id },
    ['conflict'],
  ),
  object(
    {
      kind: literal('example'),
      action: id,
      model: id,
      endorsement: signed,
      credibility: unit,
      observedAt: time,
    },
    ['observedAt'],
  ),
  object({
    kind: literal('credential'),
    skill: id,
    issuer: id,
    status: union(literal('issued'), literal('withdrawn')),
    until: time,
  }),
  object({ kind: literal('resolution'), action: id, cue: id, strength: unit }),
  object({ kind: literal('encounter'), other: id, help: signed, control: unit, repaired: unit }),
);
export const experiencePayload = object({ person: scalar('PersonId'), evidenceId: id, experience });
export const experienceInput = object({
  id: scalar('InputId'),
  at: time,
  source: object({ type: literal('host'), id }),
  kind: literal('experience.received'),
  payload: experiencePayload,
});
export const experienceState = object({
  at: time,
  conditions: nullable(conditions),
  appraisal: nullable(object({ reframe: unit, appreciate: unit, evidence: id })),
  heat: signed,
  acclimation: signed,
  nutrition: unit,
  sleepLoss: unit,
  vigilance: unit,
  strain: unit,
  isolation: unit,
  rules: list(object({ ...rule, evidence: id, at: time }, ['preference'])),
  attempts: list(
    object({
      context: id,
      observedAt: time,
      action: id,
      cues: list(object({ cue: id, value: { kind: 'string' } })),
      start: time,
      end: time,
      success: bool,
      evidence: id,
    }),
  ),
  play: list(object({ motif: id, at: time, evidence: id, amusement: unit })),
  recollections: list(
    object(
      {
        episode: id,
        retrieved: id,
        cue: recallCue,
        action: id,
        place: id,
        target: id,
        valence: signed,
        clarity: unit,
        at: time,
        evidence: id,
      },
      ['place', 'target'],
    ),
  ),
  practices: list(
    object({
      action: id,
      confidence: unit,
      calibrationError: unit,
      aversion: unit,
      familiarity: unit,
      examples: list(
        object({ model: id, observedAt: time, endorsement: signed, credibility: unit, evidence: id }),
      ),
      cue: nullable(id),
      resolve: unit,
      evidence: id,
    }),
  ),
  encounters: list(object({ other: id, goodwill: signed, pressure: unit, grievance: unit, evidence: id })),
  purposes: list(
    object({
      purpose: id,
      actions: list(id),
      conflicts: list(id),
      importance: unit,
      since: time,
      evidence: id,
      servedMs: scalar('DurationMs'),
      opposedMs: scalar('DurationMs'),
      last: nullable(object({ action: id, at: time, evidence: id })),
    }),
  ),
  credentials: list(object({ skill: id, issuer: id, until: time, evidence: id })),
});
