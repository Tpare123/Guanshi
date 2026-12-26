import test from 'node:test';import assert from 'node:assert/strict';
import {analyzeVolume,aggregateFlow,combineTrend} from '../shared/volume-analysis.js';
import {createTrendEngine} from '../shared/trend.js';
const bars=(n=100)=>Array.from({length:n},(_,i)=>({time:1700000000+i*60,open:100+i,high:102+i,low:99+i,close:101+i,volume:i>=n-5?200:100,confirmed:true}));
test('Volume ratios exclude their comparison window and OBV uses signed volume, not net cash inflow',()=>{
 const r=analyzeVolume(bars(),5,'crypto','1m');assert.equal(r.ratio,2);assert.equal(r.pressure,1);assert.equal(r.vote,1);
 const flat=bars().map(b=>({...b,close:100}));assert.equal(analyzeVolume(flat,5,'crypto','1m').vote,0);
});
test('Missing volume and incomplete candles cannot fabricate volume confirmation',()=>{
 assert.equal(analyzeVolume(bars().map(b=>({...b,volume:0})),5,'crypto','1m').status,'insufficient');
 const b=bars(220),input={bars:b,market:'crypto',period:'1m',source:'OKX',actualAdjustment:'none'};
 const a=createTrendEngine().analyze(input);b.push({...b.at(-1),time:b.at(-1).time+60,volume:1e10,confirmed:false});
 assert.deepEqual(createTrendEngine().analyze({...input,bars:b}).short.volume,a.short.volume);
});
test('A-share minute volume requires same time-of-day baselines to call volume expansion',()=>{
 const result=analyzeVolume(bars(),5,'cn','1m');assert.equal(result.ratio,null);assert.match(result.note,/同时间/);
});
const flow=()=>({source:'OKX',instrumentId:'BTC-USDT-SWAP',market:'crypto',kind:'swap',step:300,status:'ready',rows:Array.from({length:12},(_,i)=>({start:i*300,end:(i+1)*300,buy:60,sell:40})),oi:[{time:0,quantity:100,value:1000},{time:3600,quantity:110,value:500}]});
test('Flow uses only fully completed matching intervals; OI changes use quantities, not dollar values',()=>{
 const r=aggregateFlow(flow(),{instrumentId:'BTC-USDT-SWAP',market:'crypto',kind:'swap',start:0,end:3600});assert.equal(r.vote,1);assert.equal(r.buyShare,.6);assert.ok(Math.abs(r.oiChangePct-10)<1e-8);assert.equal(r.coverage,1);
 const f=flow();f.rows.push({start:3600,end:3900,buy:999999,sell:0});assert.equal(aggregateFlow(f,{instrumentId:f.instrumentId,market:'crypto',kind:'swap',start:0,end:3600}).buyShare,.6);
});
test('Stale, gapped, wrong-market or wrong-symbol flow is not directional evidence',()=>{
 const request={instrumentId:'BTC-USDT-SWAP',market:'crypto',kind:'swap',start:0,end:3600};
 assert.equal(aggregateFlow({...flow(),rows:flow().rows.slice(0,4)},request).eligible,false);
 assert.equal(aggregateFlow({...flow(),instrumentId:'ETH-USDT-SWAP'},request).eligible,false);
 assert.equal(aggregateFlow({...flow(),kind:'spot'},request).eligible,false);
});
test('Price and volume conflict downgrades a trend; volume alone never creates or reverses it',()=>{
 const opposition={status:'ready',vote:-1,ratio:1.5,pressure:-.5};assert.equal(combineTrend({direction:'up'},opposition,[]).direction,'unclear');
 assert.equal(combineTrend({direction:'range'},{...opposition,vote:1},[]).direction,'range');
 assert.equal(combineTrend({direction:'up'},{...opposition,status:'insufficient'},[]).direction,'up');
});
test('Cross-venue flow is labelled separately, not summed or treated as the chart venue',()=>{
 const r=combineTrend({direction:'up'},{status:'ready',vote:1,ratio:1.2},[{source:'Binance',eligible:true,vote:-1,crossVenue:true}]);assert.equal(r.direction,'up');assert.ok(r.reasons.some(s=>s.includes('跨交易所')));
});
