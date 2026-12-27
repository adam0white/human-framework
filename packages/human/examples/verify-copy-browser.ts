/**
 * A dedicated module worker audits one trusted whole checkpoint. The host
 * starts the worker with its bundler and aborts when the player leaves.
 * The worker entry imports verifyRunCopy from @adam0white/human-framework
 * and sends back verifyRunCopy(event.data). See examples/README.md.
 */
import type { Result, RunCopy, RunCopyVerification } from '@adam0white/human-framework';

type Reply = Result<RunCopyVerification>;
interface AuditWorker {
  addEventListener(type: 'message', receive: (event: { data: Reply }) => void): void;
  addEventListener(type: 'messageerror' | 'error', fail: () => void): void;
  postMessage(copy: RunCopy): void;
  terminate(): void;
}

export async function verifyInBrowser(
  copy: RunCopy,
  start: () => AuditWorker,
  signal?: AbortSignal,
): Promise<Reply> {
  signal?.throwIfAborted();
  const digest = copy.digest;
  const worker = start();
  let cancel: (() => void) | undefined;
  try {
    const result = await new Promise<Reply>((resolve, reject) => {
      cancel = () => reject(signal?.reason);
      signal?.addEventListener('abort', cancel, { once: true });
      worker.addEventListener('message', (event) => resolve(event.data));
      worker.addEventListener('error', () => reject(new Error('Replay worker failed')));
      worker.addEventListener('messageerror', () => reject(new Error('Unreadable replay report')));
      signal?.throwIfAborted();
      worker.postMessage(copy);
    });
    signal?.throwIfAborted();
    if (result.ok && result.value.copyDigest !== digest)
      throw new Error('Worker verified a different checkpoint');
    return result;
  } finally {
    if (cancel) signal?.removeEventListener('abort', cancel);
    worker.terminate();
  }
}
