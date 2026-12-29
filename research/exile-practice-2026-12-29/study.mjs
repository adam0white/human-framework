import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [games, dist, runName] = process.argv.slice(2);
assert(games && dist && runName, 'node study.mjs <games-root> <human-dist> <new-run-name>');
assert.match(runName, /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/);
const dir = join(import.meta.dirname,runName);
mkdirSync(dir,{mode:0o700});
function run(version) {
  const result = spawnSync(process.execPath,[join(import.meta.dirname,'arm.mjs'), version, resolve(games),
    resolve(dist), runName], {stdio:'inherit'});
  if (result.error) throw result.error;
  assert.equal(result.status,0,version+' failed');
  return JSON.parse(readFileSync(join(dir,version,'study.json'),'utf8'));
}
const baseline = run('5.1.3');
const candidate = run('5.2.0');
const comparable = report => report.scenarios.map(({seats,frames,acceptedWork}) => ({seats,frames,acceptedWork}));
assert.deepEqual(comparable(candidate),comparable(baseline),'host-facing practice changed across engines');
assert.deepEqual(baseline.source.game,candidate.source.game);
const evidence = {
  runtime: process.version, game: candidate.source.game,
  engines: [baseline,candidate].map(({engine,source,scenarios})=>({
    ...engine, files:source.engine, receipts:scenarios.map(s=>s.receipts.length)})),
  seed:1, difficulty:'hearth', runTicks:375, resumeTick:169,
  totalExecutedTicks:4*(375+375-169),
  scenarios:candidate.scenarios.map(({seats,frames,acceptedWork,receipts,rejected}) => ({
    seats, acceptedWork, receipts, rejected,
    retainedMs: Object.fromEntries(frames.map(frame => [frame.tick,
      Object.fromEntries(Object.entries(frame.people).map(([id,person])=>[id,person.elapsed]))])),
    artisanOpen:frames.filter(frame=>frame.artisan).map(frame=>frame.tick),
  })),
};
writeFileSync(join(dir,'evidence.json'),JSON.stringify(evidence,null,2)+'\n',{flag:'wx'});
console.log('Stepped '+evidence.totalExecutedTicks+' ticks. Matched both branches and both engines. '+runName+'/evidence.json');
