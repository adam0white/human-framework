import { expect, test } from 'vitest';
import { random } from '../src/core/random.ts';
import { selectEventWording } from '../src/narrate/variants.ts';
import {
  appendHistory,
  commitTransaction,
  forkKernel,
  historyEntries,
  makeKernel,
  readKernel,
  stageTransaction,
} from '../src/run-kernel.ts';
import { buildParameters } from '../src/run-parameters.ts';
import type { RunEvent } from '../src/run-schema.ts';
import { actorStream, constructionStream } from '../src/run-state.ts';
import { emptyRunSpec } from './run-fixture.ts';

test('discarded staging leaves live journals unchanged and committed deltas preserve their identity', () => {
  const parameters = buildParameters();
  if (!parameters.ok) throw new Error(parameters.error.message);
  const run = makeKernel(emptyRunSpec(), parameters.value);
  const record = readKernel(run);
  const inputs = record.current.receipts.inputs;
  const discarded = stageTransaction(run);
  const event: RunEvent = {
    id: 'wording',
    at: 0,
    phase: 5,
    person: 'ada',
    causeIds: [],
    narration: [],
    data: {
      kind: 'decision',
      decision: {
        id: 'choice',
        at: 0,
        considered: [],
        intention: '',
        chosenAction: null,
        chosenAffordanceId: null,
      },
    },
  };
  selectEventWording(event, record.spec.definitions.lexicon, record.spec.seed, discarded.current);
  expect(record.current.wording).toEqual({});
  expect(record.current.events).toEqual([]);
  discarded.current.at = 10;
  discarded.receipts.inputs.push({ id: 'discarded', hash: '0'.repeat(64), ordinal: 1 });
  expect(record.current.at).toBe(0);
  expect(inputs).toHaveLength(0);
  expect(record.inputIds.has('discarded')).toBe(false);

  const accepted = stageTransaction(run);
  const acceptedEvent = { ...event, wording: undefined };
  selectEventWording(acceptedEvent, record.spec.definitions.lexicon, record.spec.seed, accepted.current);
  expect(acceptedEvent.wording).toEqual(event.wording);
  accepted.events.push(acceptedEvent);
  accepted.receipts.inputs.push({ id: 'accepted', hash: '1'.repeat(64), ordinal: 1 });
  for (let i = 0; i < 120; i++)
    accepted.receipts.allocated.push({
      scope: { kind: 'person', person: 'ada' },
      allocatedAt: 0,
      reference: { kind: 'episode', id: `e${i}` },
    });
  commitTransaction(run, accepted);
  expect(record.current.receipts.inputs).toBe(inputs);
  expect(inputs.map((input) => input.id)).toEqual(['accepted']);
  expect(record.inputIds.has('accepted')).toBe(true);
  expect(record.current.receipts.allocated).toHaveLength(120);
  expect(record.allocations.get('ada')).toEqual([{ kind: 'episode', id: 'e119' }]);
  expect(() => commitTransaction(run, discarded)).toThrow('stale transaction stage');
  expect(inputs).toHaveLength(1);

  // A preview gets private append arrays and shares only immutable evidence.
  const branch = forkKernel(run);
  const draft = readKernel(branch);
  expect(draft.current.events).not.toBe(record.current.events);
  expect(draft.current.receipts.inputs).not.toBe(inputs);
  expect(draft.current.events[0]).toBe(record.current.events[0]);
  expect(draft.current.receipts.inputs[0]).toBe(inputs[0]);
  const prior = draft.current.events[0];
  if (!prior) throw new Error('lost fork history');
  expect(Reflect.set(prior.data, 'kind', 'rewritten')).toBe(false);
  const change = stageTransaction(branch);
  change.receipts.inputs.push({ id: 'branch', hash: '2'.repeat(64), ordinal: 2 });
  commitTransaction(branch, change);
  expect(draft.current.receipts.inputs).toHaveLength(2);
  expect(inputs).toHaveLength(1);
  expect(record.inputIds.has('branch')).toBe(false);
});

// Catches source/caller aliasing or a process-wide tuning write during interleaved construction.
test('interleaved parameter construction keeps each frozen run copy independent', () => {
  const authored = { assent: { minStrength: 0.5, pressure: 0.05 }, promptings: { practiceHalfLifeDays: 30 } };
  const first = buildParameters(authored);
  expect(first.ok).toBe(true);
  if (!first.ok) throw new Error(first.error.message);
  const before = first.value.hash;
  authored.assent.pressure = 0.15;
  const second = buildParameters(authored);
  const repeated = buildParameters({
    assent: { minStrength: 0.5, pressure: 0.05 },
    promptings: { practiceHalfLifeDays: 30 },
  });
  if (!second.ok || !repeated.ok) throw new Error('valid tuning rejected');
  expect(first.value.effective.assent.pressure).toBe(0.05);
  expect(second.value.effective.assent.pressure).toBe(0.15);
  expect(first.value.hash).toBe(before);
  expect(repeated.value.hash).toBe(before);
  expect(second.value.hash).not.toBe(before);
  expect(Reflect.set(first.value.effective.builtins.PROMPTINGS_DEFAULTS, 'practiceHalfLifeDays', 99)).toBe(
    false,
  );
  expect(first.value.effective.builtins.PROMPTINGS_DEFAULTS.practiceHalfLifeDays).toBe(30);
});

test('tuning reuse preserves authored default provenance and validates every submission', () => {
  const plain = buildParameters();
  const explicit = buildParameters({ doze: { hazardScale: 1 } });
  if (!plain.ok || !explicit.ok) throw new Error('valid tuning rejected');
  expect(explicit.value.effective).toEqual(plain.value.effective);
  expect(explicit.value.provenance).not.toEqual(plain.value.provenance);
  expect(explicit.value.hash).not.toBe(plain.value.hash);
  expect(buildParameters({ doze: { hazardScale: 1 } })).toEqual(explicit);
  expect(buildParameters({ doze: { hazardScale: 1, extra: undefined } }).ok).toBe(false);
  expect(buildParameters({ doze: { hazardScale: 0 } }).ok).toBe(false);
  expect(buildParameters({})).toEqual(plain);
});

test('named actor and construction streams stay independent of creation and draw order', () => {
  const first = actorStream(12, 'ada');
  const other = actorStream(12, 'ben');
  const child = constructionStream(12, { kind: 'inheritance', child: 'child' });
  const original = JSON.stringify(first);
  random({ ...other.words });
  random(child.words);
  expect(JSON.stringify(actorStream(12, 'ada'))).toBe(original);
  expect(first.identity.uniformDraws).toBe(12);
  expect(first.identity.initializationDraws).toBe(12);
  expect(first.identity.id).not.toBe(other.identity.id);
  expect(first.identity.id).not.toBe(actorStream(13, 'ada').identity.id);
  expect(child.id).not.toBe(
    constructionStream(12, { kind: 'gestation', mother: 'ada', pregnancyId: 'child' }).id,
  );
});

test('opaque runs expose no mutable state or methods and preview history stays private', () => {
  const parameters = buildParameters();
  if (!parameters.ok) throw new Error(parameters.error.message);
  const run = makeKernel(emptyRunSpec(), parameters.value);
  expect(Object.getPrototypeOf(run)).toBe(null);
  expect(Object.keys(run)).toEqual([]);
  expect(Object.isFrozen(run)).toBe(true);
  const branch = forkKernel(run);
  const draft = readKernel(branch);
  const transaction = {
    ordinal: 1,
    until: 0,
    inputs: [],
    fidelity: { mode: 'fine' as const },
    reachedAt: 0,
    cursor: draft.current.cursor,
    boundary: { type: 'until' as const },
  };
  appendHistory(branch, transaction);
  expect(historyEntries(run)).toEqual([]);
  expect(historyEntries(branch)).toHaveLength(1);
  draft.current.world.hostState = { hypothetical: true };
  expect(readKernel(run).current.world.hostState).toBe(null);
});
