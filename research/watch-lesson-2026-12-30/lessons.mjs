import {strict as assert} from 'node:assert';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
// Run with the Watch workspace's pinned Node. Pass the game directory as argv[2].
const game = file => import(pathToFileURL(resolve(process.argv[2]||'games/watch','src/watch/sim',file+'.ts')).href);
const {publicFixture, requirePerson} = await game('public-fixture');
const {WatchRun,ruleHash,WATCH_SCENARIO_VERSION} = await game('run');
const {dayOfYear,FIRST_DAY,LESSON_DAY,routineFor,gone,starve}=await game('life');
const {DAY}=await game('config');
const {buildFrame}=await game('view');
const {physicalLedger}=await game('actor-world');

// The public opening supplies founders at this date. The host generates the card and all choices.
const opening = publicFixture((LESSON_DAY-FIRST_DAY)*DAY);
opening.phase = 'summer';
const gameRun = new WatchRun(7, {state: opening, log: []});
assert.equal(WATCH_SCENARIO_VERSION, 32);
const [pupil, teacher] = ['meryem', 'tamar'];
const sling = (s, id) => requirePerson(s, id).skills.sling;
const tag = (s) => routineFor(s)(requirePerson(s, pupil), s.minute / DAY)
  .activities.find(a => a.skill?.id === 'sling');
const restore = text => WatchRun.resume(JSON.parse(text));

function observe(run) {
  const s = run.state;
  const at = s.minute, before = sling(s,pupil).practicedMs;
  const a = tag(s);
  run.step();
  assert.equal(s.minute-at, DAY);
  const rows = physicalLedger(s).actions.filter(r => r.stage === 'finish'
    && r.at >= at*60_000 && r.offer.actionId !== 'sleep');
  function result(id) {
    const settled = rows.filter(r => r.person === id);
    if (!requirePerson(s,id).body.alive) {
      assert.equal(settled.length, 0);
      return null;
    }
    assert.equal(settled.length,1);
    const [r] = settled;
    assert.equal(r.status,'completed');
    return {action:r.offer.actionId, duration:r.duration, with:r.offer.participants,
      practice:r.actual?.practice, end:r.at, sling:sling(s,id)};
  }
  return {day:dayOfYear(s)-1, proposed:a.action, minutes:a.minutes, quality:a.practice.quality,
    instruction:!!a.practice.instruction, delta:(sling(s,pupil).practicedMs-before)/60_000,
    pupil:result(pupil), teacher:result(teacher), hash:ruleHash(s)};
}

function check(label, row, who, other, minutes) {
  assert.equal(row.pupil.action, who);
  assert.equal(row.teacher?.action, other);
  assert.equal(row.delta, minutes);
  if (minutes) {
    assert.equal(row.minutes, 60);
    assert.equal(row.quality, who === 'a sling lesson' ? 0.9 : 0.8);
    assert.equal(row.instruction, who === 'a sling lesson');
    assert.equal(row.pupil.duration, 900);
    assert.deepEqual(row.pupil.with, [teacher]);
    assert.deepEqual(row.pupil.practice, {quality:0.7});
    assert.equal(row.pupil.end, row.teacher.end);
    assert.equal(row.teacher.duration, 900);
  }
  console.log([label,row.day,row.proposed,who,other ?? '—',row.delta,row.hash].join(' | '));
  return row;
}

console.log('Case | day | offered sling activity | pupil action | teacher action | pupil sling minutes | rule hash');
const ordinary = check('Before card',observe(gameRun),'sling practice','rest',900);
assert.deepEqual(ordinary.teacher.with,['kian']);
const {card} = buildFrame(gameRun.state,0,false);
assert.deepEqual([card.kind,card.who,card.other,card.options.map(x=>x.id)],
  ['practise',pupil,teacher,['bless','refuse']]);
assert.match(card.read,/an hour less in the fields/);
const page = gameRun.snapshotText();
function answer(run, choice) {
  const input = {k:'card',id:card.id,choice};
  const {state:s} = run;
  const before = sling(s,pupil).practicedMs;
  assert.equal(buildFrame(s,0,false).card.id,card.id);
  assert.equal(run.input(input), true);
  assert.equal(run.input(input), false);
  assert.equal(sling(s,pupil).practicedMs,before);
  assert.equal(s.pairings.length,Number(choice==='bless'));
  assert.match(s.chronicle.at(-1).text,choice==='bless' ? /took sling lessons/ : /no sling lessons/);
}
function branch(choice, status) {
  const run = restore(page);
  answer(run, choice);
  if (status==='left') gone(run.state,teacher,'left');
  if (status==='dead') starve(run.state,requirePerson(run.state,teacher));
  if (status) assert.equal(run.state.cast[teacher].status,status);
  return run;
}

const lesson = 'a sling lesson', practice = 'sling practice';
const approved = branch('bless');
const saved = approved.snapshotText();
const direct = check('Allow',observe(approved),lesson,practice,900);
assert.deepEqual(direct.teacher.with,[]);
assert.equal(direct.teacher.sling.practicedMs-ordinary.teacher.sling.practicedMs,900*60_000);
assert.ok(direct.pupil.sling.level-ordinary.pupil.sling.level > 0.06);
assert.deepEqual(observe(restore(saved)),direct);
console.log('Approval, next-day skill',ordinary.pupil.sling.level,direct.pupil.sling.level);
check('Refuse',observe(branch('refuse')),'craft',practice,0);
check('No answer yet',observe(gameRun),'craft',practice,0);
gameRun.step();
const contrast = restore(gameRun.snapshotText());
answer(contrast,'refuse');
const refused = check('Wait two days, refuse',observe(contrast),'the fields','the fields',0);
assert.deepEqual([refused.pupil.duration,refused.teacher.duration],[900,900]);
answer(gameRun,'bless');
const delayed = check('Wait two days, allow',observe(gameRun),lesson,'the fields',900);
assert.deepEqual(delayed.teacher.with,['kian']);
assert.deepEqual(delayed.teacher,refused.teacher);
// These last two cases exercise host status transitions outside their usual season.
check('Staged departure',observe(branch('bless','left')),lesson,'rest',900);
const loss = check('Staged death',observe(branch('bless','dead')),'craft',undefined,0);
assert.equal(loss.proposed,practice);
if (process.argv.includes('--require-instruction')) {
  assert.ok(delayed.pupil.practice?.instruction, 'A completed lesson must carry instruction');
}
