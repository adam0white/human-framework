// Independent, read-only checks on the saved records. No engine imports.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';

const name = process.argv[2];
assert.match(name, /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/);
const path = join(import.meta.dirname, name);
const bytes = (...parts) => readFileSync(join(path,...parts));
const json = (...parts) => JSON.parse(bytes(...parts));
const {engines, scenarios, runTicks, resumeTick} = json('evidence.json');
const sha = data => createHash('sha256').update(data).digest('hex');
const findings = [];
for (const {package:pkg,build} of engines) {
  const version = pkg.split('@').at(-1);
  for (const {seats,receipts} of scenarios) {
    const {checkpoints, firstCalls, secondCalls} = json(version,'private-'+seats+'.json');
    const rows = [...firstCalls,...secondCalls].flatMap(c=>c.learning ?? []);
    assert.equal(rows.length,version === '5.2.0' ? receipts.length : 0);
    const ticks = {paid:0, return:resumeTick, continuous:runTicks, resumed:runTicks};
    for (const [branch,tick] of Object.entries(ticks)) {
      const meta = checkpoints[branch];
      assert.equal(meta.path,seats+'-'+branch+'.json.gz');
      const compressed = bytes(version,meta.path);
      assert.equal(compressed.length,meta.bytes);
      assert.equal(sha(compressed),meta.sha256);
      const plain = gunzipSync(compressed);
      const archive = JSON.parse(plain);
      // Node distributions can ship different zlib builds. Compare the exact saved JSON across machines.
      if (branch === 'resumed') findings.push({version,seats,finalSnapshotSha256:sha(plain)});
      const world = JSON.parse(archive.world);
      assert.equal(world.tick,tick);
      assert.equal(world.dayTime,tick);
      assert.equal(Object.keys(archive.travellers).length,seats);
      for (const [id,{copy,h}] of Object.entries(archive.travellers)) {
        assert.equal(copy.engine.build,build);
        assert.doesNotMatch(copy.body,/"(?:learning|practicedMsDelta)"\s*:/);
        const onlineTicks = tick - (id === 'p2' && tick >= resumeTick ? 44 : 0);
        assert.equal(h.at + 14400*h.pending, 28_800_000 + onlineTicks*14400);
      }
    }
    assert.equal(checkpoints.continuous.sha256,checkpoints.resumed.sha256);
  }
}
assert.equal(findings.length,4);
console.log(JSON.stringify(findings,null,2));
