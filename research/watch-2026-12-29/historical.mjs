// Arithmetic audit from the printed HF and Watch records alone. No game data.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const [hfFile,watchFile] = process.argv.slice(2);
assert(hfFile && watchFile,'node historical.mjs <HF time-passage.md> <Watch time-passage-2026-12-27.md>');
const hf = readFileSync(hfFile,'utf8'), watch = readFileSync(watchFile,'utf8');
function tableRow(text,head) {
  const match=text.split('\n').filter(x=>x.startsWith('|')).map(line=>line.split('|').slice(1,-1).map(s=>s.trim()))
    .filter(fields=>fields[0]===head);
  assert.equal(match.length,1,head);
  return match[0].slice(1);
}
// Use integer units of 0.00001 for the published five-place readings.
const units=s=>Math.round(100000*Number(s.replace('−','-')));
const fixed=n=>(n/100000).toFixed(5);
const record=hf.split('### Held-out seeds')[1].split('### Which autumn practices differed')[0];
const [limit,seed7Dusk,seed7Dawn,s3,s3Dawn,s11,s11Dawn]=tableRow(record,'Largest skill difference').map(units);
assert.equal(limit,5000);
const lines=watch.split('## What the residents chose')[1].split('The available actions')[0];
const cases=[];
for(const [label,person] of [['3, Idris','Idris'],['3, Samira','Samira'],['11, Idris','Idris']]) {
  let pair;
  if(label.startsWith('3')) pair=tableRow(record,person).slice(0,2);
  else {
    const match=record.match(/The control read (0\.\d{5})[\s\S]*?The trial read (0\.\d{5})/);
    pair=match.slice(1);
  }
  const [ordinary,trial]=pair.map(units), difference=trial-ordinary;
  const [level,hours,date,signed]=tableRow(record,label).map(units);
  const [watchDifference,counts]=tableRow(lines,label);
  const [different,paired]=counts.split(' of ').map(Number);
  assert.equal(difference,signed);
  assert.equal(difference,units(watchDifference));
  // Three rounded terms and one rounded sum can disagree by two final-place units.
  assert(Math.abs(level+hours+date-signed)<=2);
  assert(Math.abs(date)>Math.max(Math.abs(level),Math.abs(hours))+1);
  assert(Math.abs(difference)-1>limit,'fails even after allowing for independent rounding');
  cases.push({label,ordinary:pair[0],trial:pair[1],difference:fixed(difference),
    minimumAbsoluteError:fixed(Math.abs(difference)-1),largestReportedContribution:fixed(date),different,paired});
}
assert.equal(Math.max(...cases.slice(0,2).map(c=>units(c.difference))),s3);
assert.equal(units(cases[2].difference),s11);
assert([s3,s3Dawn,s11,s11Dawn].every(n=>n>limit));
assert([seed7Dusk,seed7Dawn].every(n=>n<=limit));
console.log(JSON.stringify({criterion:fixed(limit),cases,
  maxSkillDifference:{seed7:[seed7Dusk,seed7Dawn].map(fixed),seed3:[s3,s3Dawn].map(fixed),seed11:[s11,s11Dawn].map(fixed)},
  different:cases.reduce((sum,r)=>sum+r.different,0),paired:cases.reduce((sum,r)=>sum+r.paired,0),
  decision:'Retain ordinary time in Watch.'},null,2));
