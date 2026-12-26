import test from 'node:test';
import assert from 'node:assert/strict';
import {atr,confirmedBars,pivots,directionFromVotes,buildStatistics,createTrendEngine} from '../shared/trend.js';
import {chinaTime,defaultState,sanitizeState} from '../shared/model.js';

const start=chinaTime('2026-01-01');
const series=(n,step=0)=>Array.from({length:n},(_,i)=>({time:start+i*60,open:100+i*step,close:100+i*step,high:101+i*step,low:99+i*step,volume:10,confirmed:true}));
const input=bars=>({bars,market:'crypto',period:'1m',source:'OKX',actualAdjustment:'none',quoteTime:0});

test('ATR uses gaps as true range and Wilder smoothing',()=>{
 const bars=series(16);bars[14]={...bars[14],open:110,close:110,high:111,low:109};
 assert.equal(atr(bars)[13],2);assert.equal(atr(bars)[14],(26+11)/14);
});
test('Direction requires two votes; flat and conflicting signals are distinguished',()=>{
 assert.equal(directionFromVotes([1,1,-1],1,2),'up');assert.equal(directionFromVotes([-1,0,-1],1,2),'down');
 assert.equal(directionFromVotes([0,0,0],.1,2),'range');assert.equal(directionFromVotes([1,-1,0],.1,2),'unclear');
});
test('Small EMA spacing and slope are neutral within the ATR noise bands',()=>{
 const result=createTrendEngine().analyze(input(series(220,.001)));assert.equal(result.short.preview.direction,'range');
});
test('Rising, falling, flat and insufficient histories produce independent 10/60 results',()=>{
 const engine=createTrendEngine();
 assert.equal(engine.analyze(input(series(220,.5))).short.preview.direction,'up');
 assert.equal(engine.analyze(input(series(220,-.2))).long.preview.direction,'down');
 assert.equal(engine.analyze(input(series(220))).long.preview.direction,'range');
 const few=engine.analyze(input(series(90,.5)));assert.equal(few.short.preview.direction,'up');assert.equal(few.long.preview.direction,'insufficient');
});
test('A changing unfinished candle never rewrites the last closed conclusion',()=>{
 const bars=series(220,.2);bars.push({...bars.at(-1),time:bars.at(-1).time+60,confirmed:false});
 const engine=createTrendEngine(),before=engine.analyze(input(bars));
 const changed=[...bars.slice(0,-1),{...bars.at(-1),close:20,low:20,volume:300}];
 const after=engine.analyze(input(changed));
 assert.deepEqual(before.long.confirmed,after.long.confirmed);assert.notEqual(before.referencePrice,after.referencePrice);
});
test('Pivots require two closed right-hand bars and do not repaint a historical prefix',()=>{
 const b=series(7);b[2].high=105;
 assert.equal(pivots(b.slice(0,4)).highs.length,0);
 assert.equal(pivots(b.slice(0,5)).highs[0].index,2);
 const prefix=pivots(b.slice(0,5));b[6].high=500;assert.deepEqual(pivots(b.slice(0,5)),prefix);
});
test('A-share confirmation uses source timestamps and quote evidence, never local time',()=>{
 const daily={...series(1)[0],time:chinaTime('2026-10-30'),confirmed:undefined};
 const request={market:'cn',period:'1D',source:'腾讯财经',bars:[daily],fetchedAt:chinaTime('20261030150100')*1000};
 assert.equal(confirmedBars({...request,quoteTime:chinaTime('20261030145959')}).length,0);
 assert.equal(confirmedBars({...request,quoteTime:chinaTime('20261030150000')}).length,1);
 assert.equal(confirmedBars({...request,period:'1W',quoteTime:chinaTime('20261030150000')}).length,0);
 const minute={...daily,time:chinaTime('20261030103500')};
 assert.equal(confirmedBars({...request,bars:[minute],source:'新浪财经',period:'5m',quoteTime:chinaTime('20261030103459')}).length,0);
 assert.equal(confirmedBars({...request,bars:[minute],source:'新浪财经',period:'5m',quoteTime:chinaTime('20261030103501')}).length,1);
});
test('OKX uses explicit confirmation and does not guess on stale cache without flags',()=>{
 const bars=series(3);bars[1].confirmed=false;delete bars[2].confirmed;
 assert.deepEqual(confirmedBars(input(bars)).map(b=>b.time),[bars[0].time]);
});
test('Statistical excursions are hand-checkable, disjoint and never reported below 30 samples',()=>{
 const enough=buildStatistics(series(400),10,'crypto','1m');
 assert.ok(enough.samples.length>=30);assert.equal(enough.lowerMultiple,-.5);assert.equal(enough.upperMultiple,.5);
 for(let i=1;i<enough.samples.length;i++)assert.ok(enough.samples[i].start>enough.samples[i-1].end);
 assert.equal(enough.coverage,1);assert.ok(enough.tested>0);
 assert.equal(buildStatistics(series(200),10,'crypto','1m').status,'insufficient');
});
test('Walk-forward thresholds use only earlier windows; later shocks cannot change earlier tests',()=>{
 const base=series(600),a=buildStatistics(base,10,'crypto','1m');
 assert.ok(a.validation.length>5);
 const shock=base.map((b,i)=>i>=500?{...b,high:200,low:20}:b),b=buildStatistics(shock,10,'crypto','1m');
 assert.deepEqual(a.validation.filter(v=>v.end<base[500].time),b.validation.filter(v=>v.end<base[500].time));
});
test('A flat fractional price is neutral despite floating point EMA residue',()=>{
 const bars=series(220).map(b=>({...b,open:.12345,close:.12345,high:.1235,low:.1234}));
 const result=createTrendEngine().analyze(input(bars));assert.equal(result.short.preview.direction,'range');assert.equal(result.long.preview.direction,'range');
});
test('A later quote cannot confirm an A-share candle fetched before the session ended',()=>{
 const b={...series(1)[0],time:chinaTime('2026-10-30')};
 const request={market:'cn',period:'1D',source:'腾讯财经',bars:[b],quoteTime:chinaTime('20261030150000')};
 assert.equal(confirmedBars({...request,fetchedAt:chinaTime('20261030145959')*1000}).length,0);
 assert.equal(confirmedBars({...request,fetchedAt:chinaTime('20261030150010')*1000}).length,1);
});
test('Missing OKX intervals invalidate statistical windows instead of inventing continuity',()=>{
 const b=series(400).filter((_,i)=>i%10!==0);
 assert.equal(buildStatistics(b,10,'crypto','1m').status,'insufficient');
});
test('A monotonic breakout has no fictional historical resistance; price basis stays explicit',()=>{
 const result=createTrendEngine().analyze({...input(series(220,.3)),actualAdjustment:'hfq'});
 assert.deepEqual(result.short.zones.resistance,[]);assert.equal(result.actualAdjustment,'hfq');
 assert.equal(result.short.statistics.low,null);
});
test('Old settings migrate without changing watchlists; panel and zone switches persist',()=>{
 const old=defaultState();delete old.analysis;const restored=sanitizeState(old);
 assert.deepEqual(restored.watchlists,old.watchlists);assert.deepEqual(restored.analysis,{visible:true,zones:false});
 assert.deepEqual(sanitizeState({...old,analysis:{visible:false,zones:true}}).analysis,{visible:false,zones:true});
});
