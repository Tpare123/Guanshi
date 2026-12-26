import test from 'node:test';import assert from 'node:assert/strict';
import {createFlowProviders,parseOKXFlow,parseBinanceSpotFlow} from '../electron/flow-providers.js';
const item={id:'BTC-USDT-SWAP',name:'BTC',market:'crypto',kind:'swap',exchange:'OKX'};
test('Official taker tuple order is sell then buy and forming intervals are discarded',()=>{
 assert.deepEqual(parseOKXFlow([['0','20','80'],['300000','10','90']],300,300000),[{start:0,end:300,sell:20,buy:80}]);
 assert.deepEqual(parseBinanceSpotFlow([[0,0,0,0,0,'100',299999,0,0,'60']],300000),[{start:0,end:300,buy:60,sell:40}]);
});
test('A shares use equity volume and never request crypto statistics',async()=>{
 let calls=0;const p=createFlowProviders(async()=>{calls++;throw Error('unexpected');},async()=>({quotes:[{volume:123,amount:456,time:100,source:'腾讯财经'}]}));
 const r=await p.activity({instrument:{id:'sh600519',name:'茅台',market:'cn',kind:'stock'},period:'1D',asOf:100000});assert.equal(calls,0);assert.equal(r.snapshot.volume,123);assert.equal(r.feeds.length,0);
});
test('Stock perpetuals never map stock tickers into crypto exchange products',async()=>{
 const calls=[];const p=createFlowProviders(async url=>{calls.push(url);return JSON.stringify({code:'0',data:[]});},()=>{});
 await p.activity({instrument:{id:'AAPL-USDT-SWAP',name:'AAPL',market:'us',kind:'swap'},period:'3m',asOf:Date.now()});assert.equal(calls.length,3);assert.ok(calls.every(u=>u.includes('okx.com')));
});
test('A completed time bucket with delayed partial taker totals is excluded until reconciled',async()=>{
 const p=createFlowProviders(async url=>JSON.stringify({code:'0',data:url.includes('market/candles')?[[300000,1,1,1,1,100,100,100,'1'],[0,1,1,1,1,100,100,100,'1']]:url.includes('taker-volume-contract')?[[300000,10,60],[0,20,80]]:[]}),()=>{});
 const r=await p.activity({instrument:{...item,market:'us',id:'AAPL-USDT-SWAP'},period:'5m',asOf:900000});
 assert.equal(r.feeds[0].rows.length,1);assert.equal(r.feeds[0].rows[0].start,0);assert.match(r.feeds[0].note,/校验/);
});
test('Binance aliases or multiplier contracts are rejected without exact metadata matching',async()=>{
 const p=createFlowProviders(async url=>url.includes('exchangeInfo')?JSON.stringify({symbols:[{symbol:'BTCUSDT',baseAsset:'1000BTC',quoteAsset:'USDT',status:'TRADING',contractType:'PERPETUAL'}]}):JSON.stringify({code:'0',data:[]}),()=>{});
 const r=await p.activity({instrument:item,period:'3m',asOf:Date.now()});assert.equal(r.feeds.find(f=>f.source==='Binance').status,'unavailable');
});
test('Binance futures require matching completed volume and use base-quantity OI',async()=>{
 const p=createFlowProviders(async url=>{
  if(url.includes('okx.com'))return JSON.stringify({code:'0',data:[]});
  if(url.includes('exchangeInfo'))return JSON.stringify({symbols:[{symbol:'BTCUSDT',baseAsset:'BTC',quoteAsset:'USDT',status:'TRADING',contractType:'PERPETUAL'}]});
  if(url.includes('takerlongshortRatio'))return JSON.stringify([{timestamp:0,buyVol:'80',sellVol:'20'},{timestamp:300000,buyVol:'60',sellVol:'10'}]);
  if(url.includes('openInterestHist'))return JSON.stringify([{timestamp:0,sumOpenInterest:'10',sumOpenInterestValue:'1000'},{timestamp:300000,sumOpenInterest:'11',sumOpenInterestValue:'500'}]);
  if(url.includes('/klines'))return JSON.stringify([[0,1,1,1,1,100,299999],[300000,1,1,1,1,100,599999]]);
  throw Error(url);
 },()=>{});
 const r=await p.activity({instrument:item,period:'5m',asOf:900000}),f=r.feeds.find(f=>f.source==='Binance');assert.equal(f.status,'ready');assert.equal(f.rows.length,1);assert.equal(f.rows[0].buy,80);assert.equal(f.oi[1].quantity,11);
});
