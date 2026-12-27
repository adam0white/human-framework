// Check partial daily cells, fidelity switches and a birthday. Run
// node scripts/bench-transitions.ts under the shared simulation lock.
// The two untimed copies must agree even when caches are already warm.
import assert from 'node:assert/strict';
import { createPerson, createRun, exportRun, replay, restoreRun, step } from '../packages/human/src/index.ts';
import { authoredPerson, DAY, exampleSpec, MINUTE, need, START } from './bench-g7-child-host.ts';
import { measure, report, type Timings } from './bench-timing.ts';

function scenario(index: number, times: Timings) {
  const run = need(createRun(exampleSpec(6284 + index)));
  const cast = [
    ['teen', 18],
    ['worker', 37],
    ['elder', 72],
  ] as const;
  for (const [i, [id, age]] of cast.entries()) {
    const p = authoredPerson(id, id.toUpperCase());
    p.identity.birthAt = START - age * DAY * 365.25 + (180 - index) * MINUTE;
    p.state.body.satiety = 0.87 - i * 0.041 - index * 0.003;
    p.state.body.sleepPressure = 0.37 + i * 0.017 + index * 0.01;
    p.state.body.hydration = 0.85 + i * 0.032 - index * 0.01;
    if (id === 'worker')
      p.state.body.injuries = [
        { id: 'bruise', part: 'arm', severity: 0.2, healRatePerDay: 0.04, since: START },
      ];
    need(createPerson(run, p));
  }
  const daily = { mode: 'daily', dayMs: DAY, anchor: START } as const;
  let at = START;
  const clocks = [];
  for (const [label, fidelity, repeats, stride] of [
    ['partialDaily', daily, 72, 1],
    ['switchFine', { mode: 'fine' }, 24, 1],
    ['backDaily', daily, 18, 5],
    ['ageCrossed', daily, 10, 3],
  ] as const) {
    for (let i = 0; i < repeats; i++) {
      at += stride * MINUTE;
      const r = measure(times, label, () => need(step(run, { until: at, fidelity, inputs: [] })));
      assert(r.reachedUntil && r.boundary.type === 'until');
      clocks.push(at);
    }
  }
  assert.equal(clocks.length, 124);
  const save = exportRun(run);
  assert.deepEqual(exportRun(need(restoreRun(structuredClone(save)))), save);
  assert.equal(need(replay(save)).fullHash, save.hashes.full);
  return { clocks, hashes: save.hashes, bytes: Buffer.byteLength(JSON.stringify(save)) };
}
const control = scenario(0, new Map());
const measured = new Map();
const samples = Array.from({ length: 6 }, (_, i) => scenario(i + 1, measured));
assert.deepEqual(scenario(0, new Map()), control);
report('shortTransitions', measured, { control, samples });
