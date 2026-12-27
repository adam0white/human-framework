/**
 * Resume the exact reduced Child archive after its native replay controls.
 * Use --import ./packages/human/vitest.source.ts so the public package
 * imports in the example worker resolve to the same source as this script.
 */
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { verifyInBackground } from '../packages/human/examples/verify-copy-worker.ts';
import {
  exportRunCopy,
  forkRun,
  type RunArchive,
  restoreRun,
  restoreRunCopy,
  step,
} from '../packages/human/src/index.ts';
import { DAY, MINUTE, need, START } from './bench-g7-child-host.ts';
import { measure, report, type Timings } from './bench-timing.ts';

const path = process.argv[2];
const rounds = Number(process.argv[3] ?? 5);
if (!path || !Number.isSafeInteger(rounds) || rounds < 1)
  throw new Error('Provide a reduced Child archive path and a positive repetition count');
const raw = readFileSync(path, 'utf8');
const archive: RunArchive = JSON.parse(raw);
assert.equal(archive.host.edition, 'child-g7-budget-1');
const run = need(restoreRun(archive));
const times: Timings = new Map();
const whole = measure(times, 'wholeExport', () => exportRunCopy(run));
const packed = measure(times, 'wholeEncode', () => JSON.stringify(whole));
const short = measure(times, 'recentExport', () => exportRunCopy(run, { recent: true }));
const tail = measure(times, 'recentEncode', () => JSON.stringify(short));
const next = { until: archive.current.at + MINUTE, inputs: [] };
const direct = forkRun(run);
const expected = need(step(direct, next));
assert(expected.reachedUntil && expected.boundary.type === 'until');
const control = {
  whole: JSON.stringify(exportRunCopy(direct)),
  recent: JSON.stringify(exportRunCopy(direct, { recent: true })),
};
function play(timing: Timings, kind: 'whole' | 'recent') {
  const recent = kind === 'recent';
  const { reached, saved } = measure(timing, `${kind}Resume`, () => {
    const decoded = measure(timing, `${kind}Parse`, () => JSON.parse(recent ? tail : packed));
    const restored = measure(timing, `${kind}Restore`, () => need(restoreRunCopy(decoded)));
    const reached = measure(timing, `${kind}Step`, () => need(step(restored, next)));
    const saved = measure(timing, `${kind}Save`, () => JSON.stringify(exportRunCopy(restored, { recent })));
    return { reached, saved };
  });
  assert.deepEqual(reached, expected);
  assert(saved === control[kind], 'Checkpoint bytes changed after restoring and continuing');
}
// Include the first resume. Alternate order to avoid pairing one
// operation with garbage from the same predecessor every time.
for (let i = 0; i < rounds; i++) {
  play(times, i % 2 ? 'recent' : 'whole');
  play(times, i % 2 ? 'whole' : 'recent');
}
// A separate control starts a real worker replay. The measurements above
// exclude worker startup, replay and scheduling contention.
const session = new AbortController();
const start = performance.now();
const audit = verifyInBackground(whole, session.signal);
try {
  play(new Map(), 'whole');
  const resumedAfterMs = performance.now() - start;
  const proof = need(await audit);
  const workerMs = performance.now() - start;
  assert(proof.verified && proof.fullHash === archive.hashes.full && proof.copyDigest === whole.digest);
  assert.equal(proof.transactions, archive.current.counters.nextTransaction - 1);
  report('checkpoint', times, {
    engine: whole.engine,
    days: (archive.current.at - START) / DAY,
    bytes: {
      archive: Buffer.byteLength(raw),
      whole: Buffer.byteLength(packed),
      recent: Buffer.byteLength(tail),
    },
    proof,
    resumedAfterMs,
    workerMs,
    reached: expected.at,
  });
} finally {
  session.abort();
  await audit.catch(() => undefined);
}
