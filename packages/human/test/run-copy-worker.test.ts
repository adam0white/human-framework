/** Run the public example in native Node so both worker replies cross the
 * structured clone boundary. Child workers inherit the source resolver. */
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';

test('the host resumes while another thread verifies the exact whole checkpoint', () => {
  const example = fileURLToPath(new URL('../examples/verify-copy-worker.ts', import.meta.url));
  const resolver = new URL('../vitest.source.ts', import.meta.url).href;
  const result = execFileSync(process.execPath, ['--import', resolver, example], {
    encoding: 'utf8',
    timeout: 30_000,
  });
  expect(result).toContain(
    'Verified the original checkpoint after continuing play. Rejected a damaged copy.',
  );
  expect(result).toContain('Cancelled the abandoned replay. The live branch is unchanged.');
});
