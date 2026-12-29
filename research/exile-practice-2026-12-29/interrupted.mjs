// Run beside study.mjs. The optional third path points at a separate study directory.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [games, dist, study = import.meta.dirname, version] = process.argv.slice(2);
assert(games && dist, 'node interrupted.mjs <games-root> <human-dist> [study-dir]');
const path = file => pathToFileURL(resolve(study, file));
const pins = JSON.parse(readFileSync(path('check01/evidence.json')));
if (!version) {
  const run = v => JSON.parse(execFileSync(process.execPath, [import.meta.filename, games, dist, study, v]));
  const baseline = run('5.1.3'), candidate = run('5.2.0');
  assert.deepEqual(baseline.frames, candidate.frames, 'host or owner result changed across engines');
  console.log(JSON.stringify({runtime: process.version, game: pins.game, frames: candidate.frames,
    engines: [baseline, candidate].map(({frames, ...result}) => result)}, null, 2));
  process.exit(0);
}
const {load, hash} = await import(path('host.mjs'));
const {open, advance, bake} = await import(path('setup.mjs'));
const {audit} = await import(path('verify.mjs'));
const api = await load(version, games, dist);
const pin = pins.engines.find(e => e.package === '@adam0white/human-framework@'+version);
const {files, build: stamp, schema} = pin;
const engine = {package:pin.package, build:stamp, schema};
assert.deepEqual(api.pin(), {game: pins.game, engine: files});
assert.deepEqual([api.interval, api.unit], [125, 14_400]);
const build = {kind:'build', id:'field', rank:0, material:'wood', amount:3};
function play(w, action) {
  const result = api.command(w, 'p1', action);
  assert.ok(result.ok, result.message);
  return result.message;
}

// Inspect all nine private skill counters and independently read the owner's projection.
function frame(w, fitted, target, queued) {
  const {copy, h} = api.snapshot(w).travellers.p1;
  assert.deepEqual(copy.engine, engine);
  assert.equal(h.at + h.pending * api.unit, api.at(w.tick));
  assert.deepEqual(h.study, queued ? {bench:queued} : {});
  const run = api.restoreRunCopy(copy);
  assert.ok(run.ok);
  const view = api.inspect(run.value, {perspective:{kind:'host'}, people:['p1'], select:['skills']});
  assert.ok(view.ok);
  assert.equal(view.value.at, h.at);
  const skills = view.value.people[0].parts[0].value;
  assert.equal(skills.length, 9);
  for (const s of skills) assert.equal(s.practicedMs, target[s.id] ?? 0);
  const active = skills.filter(s => s.practicedMs > 0);
  const elapsed = Object.fromEntries(active.map(s => [s.id, s.practicedMs]));
  assert.deepEqual(elapsed, target);
  const seat = api.forSeat(w, 'p1'), p = seat.players.p1;
  assert.doesNotMatch(JSON.stringify(seat), /"(?:learning|practicedMs(?:Delta)?|travellers)"\s*:/);
  const displayed = p.training.skills;
  assert.deepEqual(displayed, Object.fromEntries(active.map(s => [s.id, {
    minutes: Math.max(1, Math.round(s.practicedMs/60_000)), ability: Math.round(1000*s.competence)}])));
  const state = [p.bag.wood, p.xp, seat.sites?.field?.done?.wood ?? 0, seat.built.field];
  assert.deepEqual(state, fitted ? [1,19,3,0] : [4,11,0,0]);
  assert.equal(!!p.practiceWaiting, !!queued);
  return {tick:w.tick, wood:p.bag.wood, xp:p.xp, fitted:state[2], queued,
    pending:p.pendingPractice ?? [], people:{p1:{at:h.at, elapsed, displayed}}};
}

// First span loses 1 ms at close. Each subsequent span also loses 1 ms at open.
const ms = (ticks, first = false) => ticks * 14_400 - (first ? 1 : 2);
function finish(w, cancel) {
  const before = frame(w, false, {}, 36);
  assert.equal(w.players.p1.work.build, 'field');
  assert.equal(w.players.p1.until, 125);
  if (cancel) assert.equal(play(w, {kind:'cancel'}), 'Stopped.');
  advance(api, w, 125);
  const first = api.take();
  assert.equal(w.players.p1.work, null);
  const after = frame(w, !cancel, cancel ? {bench:ms(1,true)} : {works:ms(56,true)}, cancel ? 35 : 36);
  const rows = audit(version, before, after, first);
  assert.equal(first.length, 1);
  assert.equal(first[0].work[0].start, api.at(0));
  assert(first[0].work[0].end < api.at(69), 'the first span is packed before the input');
  if (cancel) play(w, build);
  advance(api, w, 181);
  const retry = frame(w, true, after.people.p1.elapsed, cancel ? 35 : 0);
  assert.deepEqual(retry.pending, cancel ? ['bench','works'] : ['bench']);
  assert.deepEqual(api.take(), []);
  advance(api, w, 250);
  const second = api.take();
  const end = frame(w, true, cancel ? {works:ms(56), bench:ms(1,true)+ms(35)} :
    {works:ms(56,true), bench:ms(36)}, 0);
  rows.push(...audit(version, retry, end, second));
  assert.deepEqual(end.pending, []);
  assert.equal(second.length, cancel ? 2 : 1);
  return {frames:[before,after,retry,end], first, second, rows, final:hash(JSON.stringify(api.snapshot(w)))};
}

function trial(cancel) {
  const w = open(api, 1);
  play(w, {kind:'choice', npc:'mara', choice:'0.mara.rope.grain'});
  advance(api, w, 69);
  bake(api, w);
  play(w, build);
  advance(api, w, 124);
  const saved = JSON.stringify(api.snapshot(w));
  assert.deepEqual(api.take(), []);
  const continuous = finish(w, cancel);
  const resumed = finish(api.reopen(JSON.parse(saved)), cancel);
  assert.deepEqual(resumed, continuous, 'same-engine reload changed results');
  return {...resumed, start:hash(saved)};
}
const success = trial(false), retry = trial(true);
assert.equal(success.start, retry.start, 'world states differ before cancellation');
const id = branch => branch.first[0].work[0].evidenceId;
assert.match(id(success), /^work:.+/);
assert.equal(id(success), id(retry));
assert.deepEqual(success.frames.at(-1).people.p1.displayed, retry.frames.at(-1).people.p1.displayed);
if (version === '5.2.0') {
  // Same person and evidence ID. Swapping the receipt must still fail.
  const wrong = structuredClone(retry.first);
  wrong[0].learning = structuredClone(success.first[0].learning);
  // Even a matched pair from the other branch fails against the inspected skill record.
  for (const sample of [wrong, success.first])
    assert.throws(() => audit(version, retry.frames[0], retry.frames[1], sample), assert.AssertionError);
}
assert.deepEqual(api.pin(), {game:pins.game, engine:files});
const summary = ({rows,final}) => ({receipts:rows, finalSha256:final});
console.log(JSON.stringify({version, build:engine.build, saveSha256:success.start,
  sameFirstEvidenceId:id(success) === id(retry), bakeAndBuildAt:api.at(69), frames:{success:success.frames, retry:retry.frames},
  success:summary(success), retry:summary(retry)}));
