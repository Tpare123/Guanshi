import test from 'node:test';import assert from 'node:assert/strict';
import {evaluateDirections,TREND_PROFILES} from '../shared/trend.js';
const bars=Array.from({length:700},(_,i)=>({time:1700000000+i*60,open:100+i*.3,close:100+i*.3,high:101+i*.3,low:99+i*.3,volume:100,confirmed:true}));
test('Direction review uses disjoint forward windows and reports forecast coverage',()=>{
 const result=evaluateDirections(bars,TREND_PROFILES.short,'crypto','1m');assert.ok(result.samples>=30);assert.equal(result.price.accuracy,1);assert.equal(result.combined.accuracy,1);assert.equal(result.combined.coverage,1);
 for(let i=1;i<result.records.length;i++)assert.ok(result.records[i].origin>result.records[i-1].end);
});
test('Later price and volume shocks cannot revise earlier out-of-sample decisions',()=>{
 const original=evaluateDirections(bars,TREND_PROFILES.short,'crypto','1m'),shocked=bars.map((b,i)=>i>=500?{...b,close:10,low:9,high:900,volume:1e9}:b);
 const after=evaluateDirections(shocked,TREND_PROFILES.short,'crypto','1m');assert.deepEqual(original.records.filter(r=>r.end<bars[500].time),after.records.filter(r=>r.end<bars[500].time));
});
