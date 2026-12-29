import assert from 'node:assert/strict';
import { resolve, join } from 'node:path';
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { load, hash } from './host.mjs';
import { open, order, bake, advance } from './setup.mjs';
import { audit, inspectAll, controls } from './verify.mjs';

const [version, games, dist, runName] = process.argv.slice(2);
assert.match(runName, /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/);
const api = await load(version, games, dist);
const source = api.pin();
const pin = {
  '5.1.3': {
    build:'bad8c4a2d849898de111f2649608a6816b1cbc5e86bc34eca321b41a178ddcb5',
    files:'0bca4906fce4eb66741660d9a038a4cdc2a31e31fa711958f964363fdb30fad4',
  },
  '5.2.0': {
    build:'de01e48707afd9f350d12e2bd3e599bdc479a7b272c5d74a24bd55fce629833b',
    files:'1b4fa77e355acafed2393ed21053431de29f7503765c3258f6004c4d6bc2f851',
  },
}[version];
assert.equal(source.game.sha256, '387e4c8559c636691d25d5fef081851362b3fb9e3f8cd84af013c621535e987f');
assert.equal(source.engine.sha256, pin.files);
assert.equal(api.interval, 125);
assert.equal(api.unit, 14400);
const out = resolve(import.meta.dirname, runName, version);
mkdirSync(out, {mode:0o700});
const write = (name, value) => writeFileSync(join(out, name), value, {flag:'wx', mode:0o600});
const json = (name, value) => write(name+'.json', JSON.stringify(value, null, 2)+'\n');
json('sources', api.sources);

let engine;
function exercise(seats) {
  const w = open(api, seats);
  const snapshot = host => api.snapshot(host);
  const store = (name, save) => {
    const path = seats+'-'+name+'.json.gz';
    const bytes = gzipSync(JSON.stringify(save), {level:1});
    write(path, bytes);
    return {path, bytes:bytes.length, sha256:hash(bytes)};
  };
  const checkpoints = {};
  const initial = snapshot(w);
  engine ??= initial.travellers.p1.copy.engine;
  assert.equal(engine.package, '@adam0white/human-framework@'+version);
  assert.equal(engine.build, pin.build);
  const start = inspectAll(api, w, initial, engine);
  const buys = order(api, w);
  assert.equal(buys, 3);
  const paid = snapshot(w);
  assert.deepEqual(paid.travellers.p1.h.study, {trade:36, bench:144});
  assert.deepEqual(inspectAll(api,w,paid,engine), start);
  assert.deepEqual(api.take(), []);
  checkpoints.paid = store('paid', paid);

  advance(api,w,125);
  const firstCalls = api.take();
  const firstSave = snapshot(w);
  const first = inspectAll(api,w,firstSave,engine);
  assert.deepEqual(firstSave.travellers.p1.h.study, {bench:55});
  const receipts = audit(version, start, first, firstCalls);
  assert.equal(firstCalls.length, seats === 6 ? 4 : 2);
  const rejected = version === '5.2.0' ? controls(start, first, firstCalls) : [];
  if (seats === 6) assert(api.connect(w,'p2',false));
  advance(api,w,169);
  const mid = snapshot(w);
  assert.deepEqual(mid.travellers.p1.h.work, {bench:44});
  assert.deepEqual(mid.travellers.p1.h.study, {bench:11});
  if (seats === 6) {
    assert.equal(w.players.p2.online,false);
    assert.deepEqual(mid.travellers.p2.copy,firstSave.travellers.p2.copy);
    assert.deepEqual(mid.travellers.p2.h,firstSave.travellers.p2.h);
  }
  const paused = inspectAll(api,w,mid,engine);
  assert.deepEqual(api.take(), []);
  checkpoints.return = store('return',mid);

  function finish(host, label) {
    assert.deepEqual(inspectAll(api,host,snapshot(host),engine),paused);
    if (seats === 6) {
      assert.equal(host.players.p2.online,false);
      assert(api.connect(host,'p2',true));
    }
    bake(api,host);
    assert.deepEqual(snapshot(host).travellers.p1.h.study, {bench:47});
    assert.deepEqual(api.take(), []);
    advance(api,host,250);
    const calls = api.take();
    const earned = inspectAll(api,host,snapshot(host),engine);
    const rows = audit(version,paused,earned,calls);
    assert.equal(calls.length,1);
    assert.equal(calls[0].work[0].skill,'bench');
    advance(api,host,375);
    const end = snapshot(host);
    const idle = inspectAll(api,host,end,engine);
    assert.deepEqual(api.take(), []);
    audit(version,earned,idle,[]);
    checkpoints[label] = store(label,end);
    return {earned,idle,calls,rows,travellers:hash(JSON.stringify(end.travellers))};
  }

  const uninterrupted = finish(w,'continuous');
  const reopened = api.reopen(JSON.parse(gunzipSync(readFileSync(join(out,checkpoints.return.path)))));
  const resumed = finish(reopened,'resumed');
  assert.deepEqual(resumed,uninterrupted,'reload changed receipt, practice or private traveller copy');
  const {earned,idle,rows} = resumed;
  if (version === '5.2.0') {
    const bad = structuredClone(resumed.calls);
    bad[0].learning[0].practicedMsDelta = earned.people.p1.elapsed.bench;
    assert.throws(() => audit(version,paused,earned,bad), assert.AssertionError);
    rejected.push('cumulative ms presented as a new delta');
  }
  json('private-'+seats,{firstCalls,secondCalls:resumed.calls,checkpoints});
  return {seats, frames:[start,first,paused,earned,idle], acceptedWork:firstCalls.length+resumed.calls.length,
    receipts:[...receipts,...rows], rejected};
}

const scenarios = [1,6].map(exercise);
assert.deepEqual(api.pin(),source);
json('study',{engine, source, scenarios});
console.log(version+' validated, '+scenarios.map(s=>s.receipts.length).join('/')+' receipt rows (solo/six)');
