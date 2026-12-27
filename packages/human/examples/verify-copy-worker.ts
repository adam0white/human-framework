/**
 * Continue a whole, host-owned save immediately. Verify that checkpoint in
 * a separate Node thread. Keep the last verified save until the audit passes.
 * Build the package first, then run node packages/human/examples/verify-copy-worker.ts.
 */
import { strict as assert } from 'node:assert';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import {
  createPerson,
  createRun,
  exportRun,
  exportRunCopy,
  type Result,
  type RunCopy,
  type RunCopyVerification,
  restoreRunCopy,
  step,
  verifyRunCopy,
} from '@adam0white/human-framework';
import { authoredPerson, exampleSpec, isMain, MINUTE, need, START } from './minimal.ts';

/** The worker receives a structured clone. No opaque live run crosses threads.
 * Invalid history returns a refusal. Worker failure rejects the promise. */
export async function verifyInBackground(
  copy: RunCopy,
  signal?: AbortSignal,
): Promise<Result<RunCopyVerification>> {
  signal?.throwIfAborted();
  const digest = copy.digest;
  const worker = new Worker(new URL(import.meta.url), { workerData: copy });
  let cancel: (() => void) | undefined;
  try {
    const result = await new Promise<Result<RunCopyVerification>>((resolve, reject) => {
      worker.once('message', resolve);
      worker.once('error', reject);
      worker.once('messageerror', reject);
      worker.once('exit', (code) => reject(new Error(`Verification exited without a report (${code})`)));
      cancel = () => reject(signal?.reason);
      signal?.addEventListener('abort', cancel, { once: true });
      signal?.throwIfAborted();
    });
    signal?.throwIfAborted();
    if (result.ok && result.value.copyDigest !== digest)
      throw new Error('Worker verified a different checkpoint');
    return result;
  } finally {
    if (cancel) signal?.removeEventListener('abort', cancel);
    await worker.terminate();
  }
}

if (isMain(import.meta.url)) {
  if (!isMainThread) {
    if (!parentPort) throw new Error('No host awaiting verification');
    parentPort.postMessage(verifyRunCopy(workerData));
  } else {
    const run = need(createRun(exampleSpec()));
    need(createPerson(run, authoredPerson('ada', 'Ada')));
    need(step(run, { until: START + MINUTE, inputs: [] }));
    const checkpoint = exportRunCopy(run);
    const expected = exportRun(run).hashes.full;

    const live = need(restoreRunCopy(checkpoint));
    const audit = verifyInBackground(checkpoint);
    need(step(live, { until: START + 2 * MINUTE, inputs: [] }));
    const report = need(await audit);
    assert.equal(report.fullHash, expected);
    assert.equal(report.transactions, 1);
    assert.equal(report.copyDigest, checkpoint.digest);
    assert.notEqual(report.fullHash, exportRun(live).hashes.full);

    // Never replace a verified save on refusal, worker failure or a stale
    // digest. The damaged copy here must fail in the real worker.
    const bad = await verifyInBackground({ ...checkpoint, body: `${checkpoint.body} ` });
    assert(!bad.ok && bad.error.code === 'hash-mismatch');
    console.log('Verified the original checkpoint after continuing play. Rejected a damaged copy.');
    const session = new AbortController();
    const abandoned = verifyInBackground(checkpoint, session.signal);
    session.abort(new Error('Another save opened'));
    await assert.rejects(abandoned, /Another save opened/);
    await assert.rejects(verifyInBackground(checkpoint, session.signal), /Another save opened/);
    console.log('Cancelled the abandoned replay. The live branch is unchanged.');
    assert.equal(exportRun(live).current.at, START + 2 * MINUTE);
  }
}
