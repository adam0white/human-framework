/** One source entry for native Node, browser modules and a local Worker. */
export { verifyInBrowser } from '../packages/human/examples/verify-copy-browser.ts';

import {
  createPerson,
  createRun,
  exportRun,
  exportRunCopy,
  type RunCopy,
  replay,
  restoreRunCopy,
  step,
  verifyRunCopy,
} from '../packages/human/src/index.ts';
import { hashCanonical } from '../packages/human/src/run-canonical.ts';
import { authoredPerson, DAY, exampleSpec, need, START } from './bench-g7-child-host.ts';

export { verifyRunCopy };

export function probe(background?: (copy: RunCopy) => void) {
  const run = need(createRun(exampleSpec(5)));
  need(createPerson(run, authoredPerson('ana', 'Ana 🔭')));
  const first = need(step(run, { until: START + 15_000, inputs: [] }));
  const declared = need(
    step(run, {
      until: first.at + 2 * DAY,
      inputs: [],
      passage: { days: 2, people: [{ person: 'ana', workMs: 0, effort: 0, sleepMs: 8 * 3_600_000 }] },
    }),
  );
  const archive = exportRun(run);
  const copy = exportRunCopy(run);
  const revived = need(restoreRunCopy(copy));
  background?.(copy);
  const next = { until: declared.at + 30_000, inputs: [] };
  const direct = need(step(run, next));
  const resumed = need(step(revived, next));
  const a = exportRunCopy(run);
  const b = exportRunCopy(revived);
  const audit = need(verifyRunCopy(copy));
  const verified = need(replay(archive));
  if (
    !first.reachedUntil ||
    !declared.reachedUntil ||
    !direct.reachedUntil ||
    !resumed.reachedUntil ||
    !verified.verified ||
    audit.fullHash !== archive.hashes.full ||
    audit.copyDigest !== copy.digest ||
    verified.fullHash !== archive.hashes.full ||
    a.body !== b.body
  )
    throw new Error('Replay or continuation differed inside this runtime');
  return {
    large: hashCanonical('test', ['é🔭 \n\ud834'.repeat(17_000), 55, -900]),
    first: first.at,
    declared: declared.at,
    hashes: archive.hashes,
    copy: copy.digest,
    resumed: b.digest,
  };
}

export default { fetch: () => Response.json(probe()) };
