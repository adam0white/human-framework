// Read existing Watch exports only. Output one JSON report to stdout.
// Input arguments, if supplied, are the trace and continuation directories.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';

const [traces = resolve(import.meta.dirname,'../../thaw'), study = resolve(import.meta.dirname,'..')] = process.argv.slice(2);
const digest = {};
function source(file, base=traces) {
  const data = readFileSync(resolve(base,file));
  digest[file] = createHash('sha256').update(data).digest('hex');
  return data.toString();
}
const parse = (...args) => JSON.parse(source(...args));
const pinned = source('samira.sha256',study).trim().split('\n');
for (const line of pinned) {
  const [hash,file] = line.split(/\s+/);
  source(file);
  assert.equal(digest[file],hash,file);
}
assert.equal(pinned.length,7);
source('continuation-plan.md',study);
const opening = parse('opening.json',study), dusk = parse('dusk.json',study);
const winter = source('winter.ndjson').trim().split('\n').map(r=>JSON.parse(r)).find(r=>r.seed===3);
assert.equal(winter.sha256,digest['thaw-3.json']);
assert.equal(winter.scenario,31);
const arms = ['ordinary','trial','trial-samira'];
const runs = arms.map((arm,i)=>{
  const short = parse('3-101-'+arm+'.json'), run = parse('3-365-'+arm+'.json');
  assert.deepEqual([run.seed,run.policy,run.until,run.phase,run.minute,run.rows.length],
    [3,i?'trial':'ordinary',365,'dusk',440220,275]);
  assert.deepEqual([short.until,short.phase,short.minute,short.rows.length],[101,'spring',59040,11]);
  for (const key of ['seed','policy','baseEngine','thaw','revisions','target','changes','initial']) {
    assert.deepEqual(short[key],run[key],arm+' '+key);
  }
  assert.deepEqual(run.revisions,winter.revisions);
  assert.deepEqual(run.baseEngine,winter.engine);
  assert.equal(run.thaw,winter.sha256);
  assert.deepEqual(run.rows.slice(0,11),short.rows);
  for(const [x,report] of [[run,dusk],[short,opening]]) {
    const r = report.rows[i], p = x.final.samira, a = x.initial.samira;
    assert.deepEqual(x.rows.at(-1).after,x.final);
    assert.equal(report.source,x.thaw);
    assert.deepEqual([r.arm,r.sling,r.change,r.hours,r.outcomes,r.craftHours,r.craftOutcomes,r.alive,r.grain],
      [arm,p.sling,p.sling-a.sling,p.slingHours-a.slingHours,p.slingSamples-a.slingSamples,
        p.craftHours-a.craftHours,p.craftSamples-a.craftSamples,x.alive,x.grain]);
    const slingDays = x.rows.filter(d=>d.choices?.samira.action==='sling practice').map(d=>d.day);
    assert.deepEqual([r.calls,r.autumn,r.declared,r.refused],[slingDays.length,slingDays.filter(d=>d>=270),
      x.rows.filter(d=>d.declared).length,x.rows.filter(d=>d.refused).length]);
  }
  return run;
});
const [ordinary,trial,edited] = runs;
for (const x of [trial,edited]) {
  assert.deepEqual(x.initial,ordinary.initial);
  assert.deepEqual(x.rows.slice(0,3),ordinary.rows.slice(0,3));
}
assert.deepEqual([ordinary.changes,trial.changes],[[],[]]);
assert.deepEqual(edited.changes,[{offer:'quiet:35:2',at:3045600060,person:'samira',before:1,after:2,confidence:.25}]);
assert.deepEqual(edited.rows.slice(0,5),trial.rows.slice(0,5));
assert.deepEqual(edited.rows[5].before,trial.rows[5].before);
assert.deepEqual(edited.rows[5].choices.samira.otherTerms,trial.rows[5].choices.samira.otherTerms);
for (const [i,r] of trial.rows.entries()) {
  const s=edited.rows[i];
  assert.deepEqual(r.declared,s.declared);
  assert.deepEqual(r.choices?.idris,s.choices?.idris);
  assert.deepEqual(r.after.idris,s.after.idris);
  assert.equal(r.choices?.samira?.at,s.choices?.samira?.at);
}
const info = {revisions:winter.revisions,base:winter.engine,source:winter.sha256,
  changedRead:edited.changes[0],endMinute:ordinary.minute,first:ordinary.initial.samira,
  columns:['day','source','action','startMs','retainedSlingAfterDay','slingHours','slingSamples','lastSlingMs'],
  digest};
const data = Object.fromEntries(runs.map((x,i)=>{
  let state=x.initial;
  const rows = x.rows.map((r,j)=>{
    assert.equal(r.day,j+90);
    assert.deepEqual(r.before,state);
    assert.equal(Number(!!r.choices)+Number(!!r.declared),1);
    const choice = r.choices?.samira, action = choice?.action ?? r.declared.actions.samira;
    const start = choice?.at ?? r.declared.start;
    assert.equal(Math.floor(start/86400000)+60,r.day);
    if (choice) {
      assert.equal(choice.end-start,54000000);
      assert.equal(choice.scores.find(c=>c[0]===action)[1],Math.max(...choice.scores.map(c=>c[1])));
    }
    const p=r.after.samira;
    for (const [skill,name] of [['sling','sling practice'],['craft','craft']]) {
      assert.equal(p[skill+'Hours']-state.samira[skill+'Hours'],15*Number(action===name));
      assert.equal(p[skill+'Samples']-state.samira[skill+'Samples'],Number(!!choice && action===name));
    }
    state=r.after;
    return [r.day,choice?'chosen':'declared',action,start,p.sling,p.slingHours,p.slingSamples,p.lastSling];
  });
  const early=[95,100,105].map(day=>({day,choice:x.rows[day-90].choices.samira,before:x.rows[day-90].before.samira}));
  return [arms[i],{early,final:x.final.samira,refused:x.rows.filter(r=>r.refused).map(r=>r.day),
    alive:x.alive,grain:x.grain,rows}];
}));
for (const [index,report] of [[10,opening],[274,dusk]]) {
  const [a,b,c]=runs.map(r=>r.rows[index].after.samira.sling);
  assert.equal(c-b,report.editedMinusTrial);
  assert.equal(c-a,report.editedMinusOrdinary);
}
// Keep a day on one line so reviewers can compare the source records.
const lines=['{\n  "info": '+JSON.stringify(info,null,2).replaceAll('\n','\n  ')];
for(const [name,{rows,...header}] of Object.entries(data)) {
  const text=JSON.stringify(header,null,2).replaceAll('\n','\n  ').slice(0,-4);
  lines.push(',\n  '+JSON.stringify(name)+': '+text+',\n    "rows": [\n      '+
    rows.map(r=>JSON.stringify(r)).join(',\n      ')+'\n    ]\n  }');
}
const output=lines.join('')+'\n}';
assert.deepEqual(JSON.parse(output),{info,...data});
console.log(output);
