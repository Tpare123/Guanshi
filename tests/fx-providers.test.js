import test from 'node:test';import assert from 'node:assert/strict';
import {createFxProviders,parseSinaFx,parseSinaSamples} from '../electron/fx-providers.js';
import {FX_CURRENCIES,aggregateSamples,bucketTime} from '../shared/fx.js';
import {defaultState,sanitizeState} from '../shared/model.js';
const meta=c=>FX_CURRENCIES.find(x=>x.code===c);
const sina=(symbol,price=7)=>`var hq_str_fx_s${symbol}="12:00:01,7,7,7,0,7,7,7,${price},name,0,0,0,,,,,2026-12-01";`;
test('Sina price uses field8 and actual source date/time, including inverse USD leg',()=>{
 const q=parseSinaFx(sina('usdcny'),meta('CNY'));assert.equal(q.usd,1/7);assert.equal(q.sourceTime,Date.parse('2026-12-01T12:00:01+08:00'));
 assert.throws(()=>parseSinaFx('var hq_str_fx_susdcny="";',meta('CNY')));
});
test('Historical samples parse JSONP as data, exclude unclosed periods and malformed rows',()=>{
 const text='/* ignored */ var fx=('+JSON.stringify([{d:'2026-12-01 12:00:00',c:'7'},{d:'2026-12-01 13:00:00',c:'8'},{d:'oops',c:'9'}])+');';
 const rows=parseSinaSamples(text,meta('CNY'),Date.parse('2026-12-01T12:30:00+08:00'),60);assert.equal(rows.length,1);assert.equal(rows[0].value,1/7);
 assert.throws(()=>parseSinaSamples('var fx=(process.exit());',meta('CNY'),Date.now(),60));
});
test('FX provider composes stablecoin cross from real USD trades, has no invented parity',async()=>{
 let calls=0;const p=createFxProviders(async url=>{calls++;return JSON.stringify({error:[],result:{[url.includes('USDT')?'USDTZUSD':'USDCUSD']:[[url.includes('USDT')?'0.98':'1.01','1',Date.now()/1000,'b','l','']],last:'123'}});});
 const q=await p.quote({base:'USDT',quote:'USDC',period:'1m'});assert.ok(Math.abs(q.rate-.98/1.01)<1e-12);assert.equal(calls,2);assert.equal(q.synthetic,true);
 assert.equal((await p.quote({base:'USD',quote:'USD',period:'1m'})).rate,1);assert.equal(calls,2);
});
test('FX provider fails closed when one required leg is missing or endpoint rejects',async()=>{
 const p=createFxProviders(async()=>JSON.stringify({error:['invalid pair']}));await assert.rejects(p.quote({base:'USDT',quote:'USD',period:'1m'}));
});
test('FX history uses exact aligned samples and labels sampling, ignores incomplete Kraken bar',async()=>{
 const base=Math.floor(Date.now()/60000)*60-180;
 const p=createFxProviders(async url=>JSON.stringify({error:[],result:{PAIR:[[base,'1','9','.01',url.includes('USDT')?'.99':'1.01','1','1',1],[base+60,'1','9','.01','1','1','1',1],[base+120,'1','9','.01','100','1','1',1]],last:'1'}}));
 const h=await p.history({base:'USDT',quote:'USDC',period:'5m'});assert.equal(h.samples.length,2);assert.ok(h.samples[0].value<1);assert.match(h.note,/采样/);assert.ok(h.samples.every(x=>x.value<=1));
});
test('FX week and month buckets use UTC calendar, support all requested timeframes',()=>{
 const t=Date.parse('2026-12-01T12:00:00Z')/1000;assert.equal(bucketTime(t,'1W'),Date.parse('2026-11-30T00:00:00Z')/1000);assert.equal(bucketTime(t,'1M'),Date.parse('2026-12-01T00:00:00Z')/1000);
 for(const period of ['1m','3m','5m','15m','30m','1H','2H','4H','6H','12H','1D','1W','1M'])assert.equal(aggregateSamples([{time:t,value:2}],period).length,1);
});
test('FX settings survive save and old settings keep watchlists unchanged',()=>{
 const old=defaultState();delete old.fx;const clean=sanitizeState(old);assert.equal(clean.fx.base,'USD');assert.deepEqual(clean.watchlists,old.watchlists);
 clean.fx={decimals:null,base:'EUR',quote:'USDC',period:'1M',favorites:['GBP']};assert.deepEqual(sanitizeState(clean).fx,clean.fx);
});
test('Mixed-source long periods fall back to aligned hourly samples when 4-hour boundaries differ',async()=>{
 const p=createFxProviders(async url=>{if(url.includes('sina'))return 'var fx=('+JSON.stringify([{d:'2026-01-01 11:00:00',c:'7'}])+');';const interval=url.includes('interval=240')?240:60;const t=Date.parse('2026-01-01T03:00:00Z')/1000;return JSON.stringify({error:[],result:{PAIR:[[t-interval*60+(interval===240?3600:0),'1','1','1','1','1','1',1],[t,'1','1','1','1','1','1',1]],last:'1'}});});
 const h=await p.history({base:'USDC',quote:'CNY',period:'1M'});assert.ok(h.samples.length>0);assert.equal(h.sampleMinutes,60);
});
