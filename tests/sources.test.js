import test from 'node:test';
import assert from 'node:assert/strict';
import {preferences,pick,ordered,SOURCES,groupFor} from '../shared/source-policy.js';
import {createRoutes,diagnose,checkOkx} from '../electron/source-routes.js';
const rows=[{id:'api-direct',ok:true,ms:1000},{id:'www-direct',ok:true,ms:75},{id:'api-system',ok:false,ms:2}];
test('keep healthy selection even when another provider is faster',()=>{
 assert.equal(pick(rows,'api-direct',1000).id,'api-direct');
 assert.equal(pick(rows,'api-direct',999).id,'www-direct');
 assert.equal(pick(rows,'api-system',2000).id,'www-direct');
 assert.equal(pick(rows,null,2000).id,'www-direct');
 assert.equal(pick([], 'www-direct',2000).id,'www-direct');
 assert.equal(ordered('okx','api-direct',rows)[0].id,'api-direct');
});
test('source settings isolate intervals and reject untrusted targets',()=>{
 const p=preferences({limit:1,choices:{okx:'file:///etc',daily:'新浪财经',minute:'腾讯财经'}});
 assert.deepEqual(p,{limit:2000,choices:{okx:null,daily:null,minute:'腾讯财经',time:null}});
 assert.deepEqual(['time','1m','1D','1W','1M'].map(groupFor),['time','minute','daily','daily','daily']);
});
test('invalid or obsolete replies cannot win a latency test',()=>{
 for(const x of ['<html/>','{"code":"0","data":[]}','{"code":"0","data":[[1,2,3,4,5]]}'])assert.throws(()=>checkOkx(x,true));
 assert.match(diagnose(Error('net::ERR_NAME_NOT_RESOLVED')),/域名/);
 assert.match(diagnose(Error('net::ERR_CONNECTION_RESET')),/重置/);
});
const make=(read,initial={},save=async()=>{})=>createRoutes({read,initial,save,probeCn:async()=>({bars:[{close:10}]})});
const response=()=>JSON.stringify({code:'0',data:[[Date.now(),1,2,1,2,3,4,5,'0']]});
test('startup checks every route, retains a healthy preference and persists automatic fallback',async()=>{
 const calls=[],saved=[];
 const api=make(async(url,route)=>{calls.push(route.id);if(route.id==='api-direct')throw Error('timeout');return response();},{choices:{okx:'api-direct',daily:'腾讯财经'}},async x=>saved.push(structuredClone(x)));
 const r=await api.test();assert.equal(new Set(calls).size,4);assert.notEqual(r.choices.okx,'api-direct');
 assert.equal(r.choices.daily,'腾讯财经');assert.equal(saved.at(-1).choices.okx,r.choices.okx);
 const next=make(async()=>response(),saved.at(-1));assert.equal((await next.test()).choices.okx,r.choices.okx);
});
test('only listed OKX hosts may serve identical instrument and interval after a transport failure',async()=>{
 const paths=[];
 const api=make(async(url,route)=>{paths.push(url);if(paths.length===1)throw Error('reset');return response();},{choices:{okx:'api-direct'}});
 const suffix='/api/v5/market/candles?instId=BTC-USDT-SWAP&bar=1m';
 await api.get('https://www.okx.com'+suffix);
 assert.deepEqual(paths,['https://openapi.okx.com'+suffix,'https://www.okx.com'+suffix]);
 await assert.rejects(api.get('https://example.net'+suffix));
 await assert.rejects(api.get('https://www.okx.com/api/v5/trade/order'));
 assert.equal(paths.length,2);
});
test('manual choice wins over an in-flight speed test and rejects unknown ids',async()=>{
 let unblock;const gate=new Promise(r=>unblock=r);
 const api=make(async()=>{await gate;return response()});
 const pending=api.test();
 await api.select({group:'okx',id:'www-system',limit:900});unblock();await pending;
 assert.equal(api.status().choices.okx,'www-system');
 assert.ok(api.status().choices.daily);
 await assert.rejects(api.select({group:'daily',id:'新浪财经',limit:1000}));
});

test('HTTP success with a broken stock contract cannot pass on BTC alone',async()=>{
 const api=make(async(url,route)=>route.id==='api-direct'&&url.includes('AAPL')?'{"code":"0","data":[]}':response(),{choices:{okx:'api-direct'}});
 const checked=await api.test();
 assert.equal(checked.rows.okx.find(x=>x.id==='api-direct').ok,false);
 assert.notEqual(checked.choices.okx,'api-direct');
});
test('total outage retains last selections and allows recovery without a restart',async()=>{
 let offline=true;
 const api=make(async()=>{if(offline)throw Error('net::ERR_NAME_NOT_RESOLVED');return response();},{choices:{okx:'www-direct'}});
 const failed=await api.test();
 assert.ok(failed.rows.okx.every(r=>!r.ok));assert.equal(failed.choices.okx,'www-direct');
 offline=false;
 const healthy=await api.test();assert.equal(healthy.choices.okx,'www-direct');
 assert.ok(healthy.rows.okx.every(r=>r.ok));
});
test('concurrent speed requests coalesce, all probes use allowed fixed endpoints',async()=>{
 let calls=0;
 const api=make(async(url,s)=>{
  calls++;
  assert.ok(SOURCES.okx.some(x=>x.id===s.id));
  assert.equal(new URL(url).hostname,s.host);
  return response();
 });
 await Promise.all([api.test(),api.test(),api.test()]);
 assert.equal(calls,8);
 assert.ok(api.status().rows.okx.every(r=>r.ok));
});
test('an instrument error is surfaced rather than switching venue or repeatedly requesting it',async()=>{
 let count=0;
 const api=make(async()=>{count++;return '{"code":"51001","msg":"instrument not found"}'});
 await assert.rejects(api.get('https://www.okx.com/api/v5/market/candles?instId=X'),/51001/);
 assert.equal(count,1);
});
