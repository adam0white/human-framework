// Check both blocks independently of the simulation. Node 26, built-ins only.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const here=import.meta.dirname;
const hash=b=>createHash('sha256').update(b).digest('hex');
const seeds=[87201,1,11], ticks=6000;
const blocks={first:{6:'ABBA',1:'BAAB'},reverse:{6:'BAAB',1:'ABBA'}};
const ranks={p95:5700,p99:5940,p999:5994,peak:ticks};
const fields=('arm seed mode n length warmN warmTicks openCPU tickCPU totalCPU '+
  'openWall tickWall totalWall peak over50 over20 over100 p95 p99 p999 private seats').split(' ');

function timing(r) {
  for(const clock of ['CPU','Wall']){
    const [open,day,total]=['open','tick','total'].map(k=>r[k+clock]);
    assert([open,day,total].every(x=>Number.isFinite(x)&&x>0),'invalid '+clock);
    assert(Math.abs(open+day-total)<1e-5,clock+' slices disagree');
  }
  // The harness reports nearest ranks and strict threshold exceedances.
  let prev=0;
  const bounds=[];
  for(const [q,k] of Object.entries(ranks)){
    assert(Number.isFinite(r[q])&&r[q]>0&&r[q]>=prev,'invalid '+q);
    prev=r[q];
    bounds.push([k,r[q]]);
  }
  prev=ticks;
  for(const t of [20,50,100]){
    const count=r['over'+t];
    assert(Number.isSafeInteger(count)&&count>=0&&count<=prev,'invalid over'+t);
    for(const [q,k] of Object.entries(ranks))
      assert.equal(r[q]>t,count>ticks-k,q+' inconsistent with over'+t);
    prev=count;
    bounds.push([ticks+1-count,t]);
  }
  // Even if every unreported tick takes its smallest possible value,
  // the measured loop must include the time of all reported ticks.
  let floor=0,sum=0,k=1;
  for(const [rank,value] of bounds.sort((a,b)=>a[0]-b[0])){
    sum+=(rank-k)*floor;
    floor=Math.max(floor,value);
    k=rank;
  }
  assert(sum+(ticks+1-k)*floor<=r.tickWall+1e-5,'tails exceed elapsed day');
}

export function inspect(dir,firstOnly=false) {
  const files={},scenarios={},rows=[];
  function lines(path,n){
    const bytes=readFileSync(join(dir,path));
    files[path]=hash(bytes);
    const a=bytes.toString().split('\n');
    assert.equal(a.pop(),'','incomplete file '+path);
    assert.equal(a.length,n,path);
    return a;
  }
  let last='2026-12-29T15:22:00Z'; // Counterbalance plan, UTC.
  for(const block of firstOnly?['first']:['first','reverse']){
    const dates=lines(block+'/utc.tsv',3);
    for(const [i,label] of ['6','1','end'].entries()){
      const [key,time,...extra]=dates[i].split('\t');
      assert(key===label&&!extra.length&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(time),'UTC fields');
      assert.equal(new Date(time).toISOString(),time.slice(0,-1)+'.000Z','UTC calendar');
      assert((i===0?time>=last:time>last)&&Date.parse(time)<=Date.now(),'batch order or date');
      last=time;
    }
    for(const n of [6,1]){
      const order=blocks[block][n],path=block+'/'+n+'.ndjson';
      for(const [i,line] of lines(path,12).entries()){
        const r=JSON.parse(line),slot=Math.floor(i/3),seed=seeds[i%3];
        assert.deepEqual(Object.keys(r),fields,path+' row fields');
        assert.equal(JSON.stringify(r),line,'expected original JSON serialization');
        assert.deepEqual([r.arm,r.n,r.seed,r.mode,r.length,r.warmN,r.warmTicks],
          [order[slot],n,seed,'road',ticks,3,155],path+' row '+(i+1));
        timing(r);
        const id=n+'/'+seed;
        for(const key of ['private','seats'])assert.match(r[key],/^[a-f0-9]{64}$/);
        const receipt={private:r.private,seats:r.seats};
        scenarios[id]??=receipt;
        assert.deepEqual(receipt,scenarios[id],'changed end state '+id);
        rows.push({...r,block,slot:slot+1,pair:slot<2?order.slice(0,2):order.slice(2)});
      }
    }
  }
  // Both the world and each projection contain the seed and party roster.
  for(const key of ['private','seats'])
    assert.equal(new Set(Object.values(scenarios).map(row=>row[key])).size,6,'duplicate scenario '+key);
  const harness=hash(readFileSync(join(here,'paired.mjs')));
  assert.equal(harness,'30af60afa1fb46f643f20d6f39013e72eeafad8db305ed76fcaef4cd84ff579e');
  return {rows,receipt:{harness,files,scenarios}};
}

const sum=(a,k)=>a.reduce((s,x)=>s+x[k],0);
const mean=(a,k)=>sum(a,k)/a.length;
const fmt=x=>x.toFixed(3);
const table=(header,body)=>console.log([header,header.map(()=>'---'),...body]
  .map(row=>'| '+row.join(' | ')+' |').join('\n')+'\n');

export function report(rows) {
  for(const n of [6,1]){
    const cases=rows.filter(r=>r.n===n);
    const main=[['First',cases.filter(r=>r.block==='first')]];
    const full=cases.some(r=>r.block==='reverse');
    if(full)main.push(['Reverse',cases.filter(r=>r.block==='reverse')],['Both',cases]);
    const groups=[...main];
    for(const seed of seeds)groups.push(['Seed '+seed,cases.filter(r=>r.seed===seed)],
      ['Omit '+seed,cases.filter(r=>r.seed!==seed)]);
    for(const pair of ['AB','BA'])groups.push(['Pair '+pair,cases.filter(r=>r.pair===pair)]);
    if(full)for(const i of [1,2,3,4])groups.push(['Slot '+i,cases.filter(r=>r.slot===i)]);
    console.log('## '+n+(n===1?' seat':' seats')+' · post-prime thread CPU\n');
    table(['Cases','Days/arm','A ms/day','B ms/day','Saved ms/day','Saved %'],groups.map(([label,a])=>{
      const A=a.filter(r=>r.arm==='A'),B=a.filter(r=>r.arm==='B');
      assert.equal(A.length,B.length);
      const x=mean(A,'tickCPU'),y=mean(B,'tickCPU');
      return [label,A.length,fmt(x),fmt(y),fmt(x-y),fmt(100*(1-sum(B,'tickCPU')/sum(A,'tickCPU')))];
    }));
    const arms=main.flatMap(([label,a])=>['A','B'].map(arm=>[label+' '+arm,a.filter(r=>r.arm===arm)]));
    table(['Cases','Prime CPU ms','Prime wall ms','Loop CPU ms/tick','Loop wall ms/day','Loop wall ms/tick',
      'Prime + loop CPU ms','Prime + loop wall ms'],
      arms.map(([k,a])=>[k,fmt(mean(a,'openCPU')),fmt(mean(a,'openWall')),fmt(mean(a,'tickCPU')/ticks),
        fmt(mean(a,'tickWall')),fmt(mean(a,'tickWall')/ticks),fmt(mean(a,'totalCPU')),fmt(mean(a,'totalWall'))]));
    table(['Cases','Ticks','p95 ms','p99 ms','p99.9 ms','Max ms','Block / slot / seed','>20 ms','>50 ms','>100 ms'],
      arms.map(([k,a])=>{
        const range=q=>{const v=a.map(r=>r[q]);return fmt(Math.min(...v))+'–'+fmt(Math.max(...v));};
        const p=a.reduce((x,y)=>x.peak>=y.peak?x:y);
        return [k,a.length*ticks,range('p95'),range('p99'),range('p999'),fmt(p.peak),
          [p.block,p.slot,p.seed].join(' / '),sum(a,'over20'),sum(a,'over50'),sum(a,'over100')];
      }));
  }
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const [dir,part,...extra]=process.argv.slice(2);
  assert(!extra.length&&(!part||part==='first'),'node results.mjs [RUN-DIR [first]]');
  const source=join(here,'data');
  const published=inspect(source);
  assert.deepEqual(published.receipt,JSON.parse(readFileSync(join(source,'digests.json'),'utf8')),'published study');
  const run=dir?inspect(dir,part==='first'):published;
  assert.deepEqual(run.receipt.scenarios,published.receipt.scenarios,'published scenario receipts');
  report(run.rows);
}
