// Assemble the two repositories' inputs in a new temporary directory.
// Do not run any program from the games checkout during assembly.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const [games, ...extra] = process.argv.slice(2);
assert(games && !extra.length, 'node stage.mjs /path/to/games');
const host = resolve(games, 'docs/research/exile-hf-2026-12-29');
const sources = {
  'fixture.json': '0f02cf1d1b5b3a4a621647decace2bee81b9d59240d4b87c817d9041a93e1db9',
  'fixture.mjs': '48e5a80a5c5e6bd8f9b35dc8fb55258a87ddf71aefc9d4c32f64f3895e3098ea',
  'fixture.patch': '4b6a0391663dc4d817496c357ff00661780889a5b43b829016284d2771b3ea3c',
  'paired.mjs': '30af60afa1fb46f643f20d6f39013e72eeafad8db305ed76fcaef4cd84ff579e',
};
const files = Object.entries(sources).map(([name, hash]) => {
  const bytes = readFileSync(join(host, name));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), hash, name);
  return [name, bytes];
});
const local = [
  'bundle.mjs', 'samples.patch', 'repeat.sh', 'results.mjs', 'data/digests.json',
  ...['first', 'reverse'].flatMap(block =>
    ['1.ndjson', '6.ndjson', 'utc.tsv'].map(name => 'data/' + block + '/' + name)),
];
for (const name of local) files.push([name, readFileSync(join(import.meta.dirname, name))]);
const study = mkdtempSync(join(tmpdir(), 'hf-forecast-'));
for (const [name, bytes] of files) {
  const path = join(study, name);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, bytes, { flag: 'wx' });
}
console.log(study);
