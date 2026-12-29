// Recalculate the case from the daily projections. Requires only Node.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = process.argv[2] ?? new URL('./samira.json',import.meta.url);
const {info,ordinary,trial,'trial-samira':edit} = JSON.parse(readFileSync(source,'utf8'));
const sling='sling practice';
assert.deepEqual(info.columns,['day','source','action','startMs','retainedSlingAfterDay','slingHours','slingSamples','lastSlingMs']);
assert.equal(info.endMinute,440220);

function summarize(arm) {
  let hours=info.first.slingHours, outcomes=info.first.slingSamples, last=info.first.lastSling;
  let craftHours=info.first.craftHours, craftSamples=info.first.craftSamples;
  const chosen=[],declared=[];
  assert.equal(arm.rows.length,275);
  for(const [i,r] of arm.rows.entries()) {
    const [day,mode,act,start,value,h,n,at]=r;
    assert.equal(day,90+i);
    assert.equal(Math.floor(start/86400000)+60,day);
    assert(Number.isFinite(value) && value>=0 && value<=1);
    const observed=mode==='chosen';
    assert(observed || mode==='declared' && day<270);
    if (act===sling) {
      (observed?chosen:declared).push(day);
      hours+=15;
      outcomes+=Number(observed);
      // Watch records a chosen daytime completion at 15h and a declaration at the day boundary.
      last=start+(observed?15:24)*3600000;
    }
    if (act==='craft') { craftHours+=15; craftSamples+=Number(observed); }
    assert.deepEqual([h,n,at],[hours,outcomes,last]);
  }
  assert.deepEqual(arm.final,{craftHours,craftSamples,slingHours:hours,slingSamples:outcomes,
    lastSling:last,sling:arm.rows.at(-1)[4]});
  const firstAutumn=arm.rows[270-90-1];
  return {chosen,declared,autumn:chosen.filter(d=>d>=270),hoursBeforeAutumn:firstAutumn[5]-info.first.slingHours,
    outcomesBeforeAutumn:firstAutumn[6]-info.first.slingSamples,hours:hours-info.first.slingHours,
    outcomes:outcomes-info.first.slingSamples,craftHours:craftHours-info.first.craftHours,
    craftOutcomes:craftSamples-info.first.craftSamples,daysDeclared:arm.rows.filter(r=>r[1]==='declared').length,
    refused:arm.refused.length,alive:arm.alive.length,grain:arm.grain,lastSlingMs:last,
    retained:arm.final.sling,differenceFromOrdinary:arm.final.sling-ordinary.final.sling};
}
const arms=[ordinary,trial,edit];
const results=arms.map(summarize);
for(const x of arms) {
  assert.deepEqual(x.alive,ordinary.alive);
  for(const {day,choice} of x.early) {
    const r=x.rows[day-90];
    assert.deepEqual([choice.action,choice.at,choice.end],[r[2],r[3],r[3]+54000000]);
    assert.equal(choice.scores.find(s=>s[0]===choice.action)[1],Math.max(...choice.scores.map(s=>s[1])));
  }
}
const [a,b]=[trial,edit].map(x=>x.early[0]);
assert.deepEqual(a.before,b.before);
assert.equal(a.choice.otherTerms,b.choice.otherTerms);
assert.equal(info.changedRead.at,a.choice.at);
assert.equal(info.changedRead.offer,a.choice.craftOffer);
assert.equal(info.changedRead.before,a.before.craftSamples);
assert.equal(info.changedRead.after,ordinary.early[0].before.craftSamples);
const others=c=>c.scores.filter(s=>s[0]!=='craft');
assert.deepEqual(others(a.choice),others(b.choice));
const different=[],signChanges=[],markers=[];
let previous=0,lastHoursMismatch,lastSampleMismatch,lastDateMismatch;
for(const [i,t] of trial.rows.entries()) {
  const e=edit.rows[i], day=t[0], delta=e[4]-t[4], direction=Math.sign(delta);
  assert.equal(t[1],e[1]); assert.equal(t[3],e[3]);
  if(t[1]==='declared') assert.equal(t[2],e[2]);
  if(t[2]!==e[2]) different.push([day,t[2],e[2]]);
  if(t[5]!==e[5]) lastHoursMismatch=day;
  if(t[6]!==e[6]) lastSampleMismatch=day;
  if(t[7]!==e[7]) lastDateMismatch=day;
  if(direction!==previous) signChanges.push([day,direction]);
  previous=direction;
  if([95,100,103,105,116,269,341,364].includes(day)) markers.push({day,after:delta});
}
assert.deepEqual(different,[[95,'craft',sling],[100,'rest','craft'],[105,sling,'rest']]);
assert.deepEqual(signChanges,[[95,1],[105,-1]]);
assert.deepEqual([lastHoursMismatch,lastSampleMismatch,lastDateMismatch],[104,104,115]);
assert.deepEqual(results[1].autumn,results[2].autumn);
const primary=edit.final.sling-trial.final.sling;
console.log(JSON.stringify({primary,different,signChanges,lastHoursMismatch,lastSampleMismatch,lastDateMismatch,
  markers,ordinary:results[0],trial:results[1],edited:results[2]},null,2));
