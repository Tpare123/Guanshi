import test from 'node:test';import assert from 'node:assert/strict';
import {FX_CURRENCIES,validateFxRequest,sanitizeFx,composeRate,quoteQuality,aggregateSamples,crossSamples,convertAmount} from '../shared/fx.js';
const leg=(code,usd,time=100000)=>({code,usd,sourceTime:time,source:'test',pair:code+'/USD'});
test('FX catalog includes defaults and additional searchable currencies; IPC rejects arbitrary codes',()=>{
 for(const code of ['USD','CNY','EUR','JPY','USDT','USDC','GBP','HKD','CNH'])assert.ok(FX_CURRENCIES.some(c=>c.code===code),code);
 assert.deepEqual(validateFxRequest({base:'EUR',quote:'JPY',period:'5m'}),{base:'EUR',quote:'JPY',period:'5m'});
 assert.throws(()=>validateFxRequest({base:'https://evil',quote:'USD',period:'5m'}));assert.throws(()=>validateFxRequest({base:'USD',quote:'CNY',period:'1s'}));
});
test('FX preferences migrate old state and retain independently selected currencies and favorites',()=>{
 assert.equal(sanitizeFx().base,'USD');assert.equal(sanitizeFx().quote,'CNY');
 const p=sanitizeFx({base:'USDC',quote:'EUR',period:'15m',favorites:['USDC','GBP','GBP','BAD']});assert.equal(p.base,'USDC');assert.deepEqual(p.favorites,['USDC','GBP']);
});
test('FX cross, inverse and depegged stablecoins use actual two-leg prices',()=>{
 const a=leg('USDT',.97),b=leg('CNY',1/7);const q=composeRate('USDT','CNY',[a,b],100001);assert.ok(Math.abs(q.rate-6.79)<1e-12);assert.equal(q.sourceTime,100000);assert.equal(q.legs.length,2);
 assert.ok(Math.abs(composeRate('CNY','USDT',[a,b],100001).rate*q.rate-1)<1e-12);
 assert.equal(composeRate('USD','CNY',[b],100001).rate,7);assert.equal(composeRate('EUR','EUR',[],100001).rate,1);
 assert.throws(()=>composeRate('EUR','JPY',[leg('EUR',0),leg('JPY',.01)]));assert.throws(()=>composeRate('EUR','JPY',[leg('EUR',1.1)]));
});
test('FX freshness uses oldest source timestamp and detects skew, offline and clock errors',()=>{
 const q=composeRate('EUR','JPY',[leg('EUR',1.1,98000),leg('JPY',.01,99000)],100000);
 assert.equal(quoteQuality(q,100000).status,'live');assert.notEqual(quoteQuality(q,107000).status,'live');assert.equal(quoteQuality(q,100000,true).status,'offline');
 const skew=composeRate('EUR','JPY',[leg('EUR',1.1,80000),leg('JPY',.01,99000)],100000);assert.notEqual(quoteQuality(skew,100000).status,'live');
 assert.notEqual(quoteQuality({...q,sourceTime:120000},100000).status,'live');
});
test('FX sampled cross candles align timestamps exactly and never multiply independent highs/lows',()=>{
 const a=[{time:60,value:2,high:99},{time:120,value:3,high:99},{time:240,value:4}];const b=[{time:60,value:4,low:.001},{time:180,value:3},{time:240,value:2}];
 const s=crossSamples(a,b);assert.deepEqual(s,[{time:60,value:.5},{time:240,value:2}]);
 const bars=aggregateSamples(s,'5m');assert.deepEqual(bars,[{time:0,open:.5,high:2,low:.5,close:2,samples:2}]);
 assert.equal(aggregateSamples([{time:60,value:-1},{time:120,value:NaN}],'1m').length,0);
});
test('FX sample aggregation sorts, deduplicates and skips gaps instead of inventing candles',()=>{
 const bars=aggregateSamples([{time:180,value:3},{time:60,value:1},{time:60,value:2}],'1m');assert.equal(bars.length,2);assert.equal(bars[0].close,2);assert.equal(bars[1].time,180);
});
test('FX calculator handles zero and decimals; empty/negative/invalid amounts are not quotes',()=>{
 assert.equal(convertAmount('100',7.2),720);assert.equal(convertAmount('0',7.2),0);assert.equal(convertAmount('1.25',.8),1);
 for(const x of ['', '-1','no','Infinity','1e999'])assert.equal(convertAmount(x,7),null);assert.equal(convertAmount('1',null),null);
});
