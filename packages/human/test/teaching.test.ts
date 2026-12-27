import { expect, test } from 'vitest';
import { lesson } from '../examples/traditions.ts';
import { createRun, exportRun, type Input, step } from '../src/index.ts';
import { authoredPerson, exampleSpec, START, setup } from './support.ts';

test('only a teacher who chooses the repair and an observer who stays for its outcome can pass on this practice', () => {
  expect(lesson(1, 1)).toMatchObject({
    teacher: 'patch',
    observer: 'watch',
    chosen: 'patch',
    effect: expect.any(Number),
  });
  expect(lesson(1, 5)).toMatchObject({ observer: 'walk', chosen: 'replace', effect: 0 });
  expect(lesson(5, 1)).toMatchObject({ teacher: 'carry', chosen: 'replace', effect: 0 });
  const failed = lesson(1, 1, false);
  expect(failed.chosen).toBe('replace');
  expect(failed.effect).toBeLessThan(0);
});
test('refuses a different action, conditions or source under the same named technique before consuming anything', () => {
  const spec = exampleSpec();
  const conditions = [{ cue: 'wood', value: 'dry' }];
  const method = { id: 'pitch', action: 'work', conditions };
  spec.definitions.methods = [method, { ...method, id: 'tar' }];
  expect(createRun(spec).ok).toBe(false);
  spec.definitions.methods = [method];
  const run = setup([authoredPerson('ada', 'Ada'), authoredPerson('bora', 'Bora')], spec);
  const input: Input<'method.demonstrated'> = {
    id: 'lesson',
    kind: 'method.demonstrated',
    at: START,
    source: { type: 'host', id: 'world' },
    payload: {
      methodId: 'pitch',
      action: 'work',
      teacher: 'bora',
      conditions,
      person: 'ada',
      evidenceId: 'seen',
      contextId: 'hull',
      demonstrationId: 'one',
      outcome: 'success',
      receivedAttention: 0.9,
    },
  };
  const before = exportRun(run);
  for (const patch of [
    { teacher: 'ada' },
    { teacher: 'missing' },
    { methodId: 'unknown' },
    { action: 'rest' },
    { conditions: [] },
    { conditions: [{ cue: 'wood', value: 'wet' }] },
  ]) {
    const result = step(run, {
      until: START,
      inputs: [{ ...input, payload: { ...input.payload, ...patch } }],
    });
    expect(result.ok).toBe(false);
  }
  expect(
    step(run, { until: START, inputs: [{ ...input, source: { type: 'voice', id: 'player' } }] }).ok,
  ).toBe(false);
  expect(exportRun(run)).toEqual(before);
});
