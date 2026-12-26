import {analyzeWithReview,guardHistory,historicalPlan} from '../shared/order-history.js';
import {screenTrend,sessionIssue} from '../shared/reliability.js';
import {tradeCosts} from '../shared/fees.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {buildOrderPlan} from '../shared/order-plan.js';
import {simulateOrder} from '../shared/order-history.js';
import {createTrendEngine,confirmedBars,evaluateDirections,TREND_PROFILES} from '../shared/trend.js';
import {chinaTime,defaultState,sanitizeState} from '../shared/model.js';
import {rankWatchlistResults} from '../shared/watchlist-analysis.js';
const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,x+' != '+y);
const base={direction:'up',confirmedDirection:'up',referencePrice:102,atr:2,fast:100,market:'crypto',kind:'swap',actualAdjustment:'none',tickSize:.01,horizon:10,period:'1m',instrumentId:'BTC-USDT-SWAP',asOf:1700000000000};
const series=Array.from({length:600},(_,i)=>({time:1700000000+(i-600)*60,open:100+i-.1,high:104+i,low:90+i,close:100+i,volume:100,confirmed:true}));
const analyze=patch=>createTrendEngine().analyze({...base,bars:series,...patch}).short;
test('Fees set a net hurdle, grossly attractive high-cost trade has no price prompt',()=>{
 const p=buildOrderPlan({...base,atr:.25,referencePrice:100.25});
 assert.equal(p.status,'wait');assert.equal(p.entry,undefined);assert.match(p.reason,/费/);
});
test('A share commissions have separate minima, transfer on both legs and tax only on sale',()=>{
 const cn={...base,market:'cn',kind:'stock',instrumentId:'sh600000',fees:{slippage:0,amount:10000}};
 const p=buildOrderPlan(cn);
 close(p.costs.target.total,.1+.001*2.04+.05*1.04);
 close(p.costs.stop.total,.1+.001*1.98+.05*.98);
 close(p.netRewardPct,4-p.costs.target.total);close(p.netRiskPct,2+p.costs.stop.total);
 close(p.netRewardRisk,p.netRewardPct/p.netRiskPct);
 close(buildOrderPlan({...cn,kind:'etf'}).costs.target.total,.1);
 close(buildOrderPlan({...cn,fees:{...cn.fees,shTransfer:0}}).costs.target.transfer,0);
 assert.equal(buildOrderPlan({...cn,fees:{amount:500}}).status,'wait');
});
test('US stock swaps, crypto and spot use independent rates on actual exit notional',()=>{
 const fees={usMaker:.03,usTaker:.06,slippage:0,reserve:0};
 close(buildOrderPlan({...base,market:'us',fees}).costs.target.total,.03+.06*1.04);
 close(buildOrderPlan({...base,fees}).costs.target.total,.02+.05*1.04);
 close(buildOrderPlan({...base,kind:'spot',fees}).costs.target.total,100*1.04*(1-.9992*.999));
 close(buildOrderPlan({...base,fees:{...fees,entryTaker:true}}).costs.target.total,.05+.05*1.04);
});
test('Upcoming funding is side-aware, bounded by holding window, fresh and instrument specific',()=>{
 const funding={instId:base.instrumentId,rate:.0008,sourceTime:base.asOf-500,fundingTime:base.asOf+300000};
 const run=(patch={},extra={})=>buildOrderPlan({...base,fees:{reserve:0},derivatives:{instId:base.instrumentId,fetchedAt:base.asOf,funding:{...funding,...patch}},...extra}).costs.target.funding;
 close(run(),.08);close(run({rate:-.0008}),0);close(run({fundingTime:base.asOf+601000}),0);
 close(run({instId:'ETH-USDT-SWAP'}),0);close(run({sourceTime:base.asOf-90000}),0);
 close(run({rate:-.0008},{direction:'down',confirmedDirection:'down',referencePrice:98}),.08);
});
test('Legacy settings migrate, invalid inputs fall back, valid zero is retained',()=>{
 const state=defaultState();delete state.fees;assert.equal(sanitizeState(state).fees.spotTaker,.1);
 const fees=sanitizeState({...state,fees:{amount:-9,slippage:0,usTaker:Infinity}}).fees;
 assert.deepEqual([fees.amount,fees.slippage,fees.usTaker],[10000,0,.05]);
});
test('Closed signal ignores later live trader positions',()=>{
 const run=patch=>createTrendEngine().analyze({...base,bars:series,...patch}).long;
 const before=run({}),kolSnapshot={instId:base.instrumentId,traders:[1,2,3].map(i=>({source:'OKX',code:String(i),status:'ready',complete:true,fetchedAt:base.asOf,positions:[{instId:base.instrumentId,quantity:1,side:'short',openTime:base.asOf-100}]}))};
 const after=run({kolSnapshot});assert.deepEqual(before.confirmedForecast,after.confirmedForecast);assert.equal(after.forecast.direction,'unclear');
});
test('Future bars do not alter the snapshot and a flag cannot confirm an unfinished OKX candle',()=>{
 const future={...series.at(-1),time:1700000001,close:1,low:1};
 assert.equal(analyze({bars:series.concat(future)}).preview.direction,'up');
 assert.equal(confirmedBars({...base,bars:[{...future,time:1700000000}]}).length,0);
});
test('Stale snapshots, missing volume and gaps block new orders',()=>{
 for(const patch of [{asOf:base.asOf+120000},{bars:series.filter((_,i)=>i!==595)},{bars:series.map(b=>({...b,volume:0}))},{stale:true}]){
  const v=analyze(patch);assert.equal(v.orderPlan.status,'wait');assert.equal(v.orderPlan.entry,undefined);
 }
});
test('Replays compare same-window always-up baseline and separately report both sides',()=>{
 const r=evaluateDirections(series,TREND_PROFILES.short,'crypto','1m');assert.equal(r.combined.alwaysUp,1);assert.equal(r.combined.byDirection.up.count,r.combined.count);assert.equal(r.combined.byDirection.down.accuracy,null);
});
const plan={side:'long',entry:100,stopLoss:95,takeProfit:110},bar=(open,high,low,close)=>({open,high,low,close});
test('Gap through a resting limit is a conservative loss, expiry never reads an extra candle',()=>{
 const sim=bars=>simulateOrder(plan,bars,{wait:1,horizon:1});
 close(sim([bar(92,98,91,95)]).returnPct,-8);close(sim([bar(101,102,99,101),bar(101,111,101,110)]).returnPct,1);
});
test('Ambiguous target followed by stop carries both bounds and does not discard the loss',()=>{
 const outcome=simulateOrder(plan,[bar(102,112,99,101),bar(101,102,92,96)],{wait:1,horizon:2});
 assert.equal(outcome.status,'ambiguous');close(outcome.returnPct,-5);close(outcome.bestPct,10);
});
test('Exit costs can turn a positive close into a net loss',()=>{
 const p=buildOrderPlan(base),out=simulateOrder(p,[bar(101,102,99,100.01)],{wait:1,horizon:1});
 assert.ok(out.returnPct<0);
});
test('Ranking compares conservative reward and risk and demotes nonpositive historical mean',()=>{
 const row=(key,lower,meanPct,netRewardPct)=>({key,status:'done',result:{short:{orderPlan:{status:'ready',netRewardPct,netRiskPct:.5},orderHistory:{status:'ready',lower,meanPct,recentMeanPct:meanPct}}}});
 assert.deepEqual(rankWatchlistResults([row('poor',.89,-.01,3),row('thin',.66,.1,1),row('gain',.65,.6,2)]).map(x=>x.key),['gain','thin','poor']);
});
test('Costs cannot change short or long forecasts, volatility ranges, targets, or direction evidence',()=>{
 const run=fees=>analyzeWithReview({...base,bars:series,fees});
 const cheap=run({swapMaker:0,swapTaker:0,slippage:0,reserve:0});
 const costly=run({swapMaker:3,swapTaker:4,slippage:1,reserve:1});
 for(const name of ['short','long']){
  for(const key of ['forecast','confirmedForecast','statistics','zones','review','evidence']){
   assert.deepEqual(cheap[name][key],costly[name][key],name+' '+key);
  }
  assert.equal(cheap[name].orderPlan.status,'ready');
  assert.equal(costly[name].orderPlan.status,'wait');
 }
});
test('A past setup has no access to the live funding snapshot',()=>{
 const r={instId:base.instrumentId,rate:.5,sourceTime:base.asOf-1000,fundingTime:base.asOf+20000};
 const original=historicalPlan(series,base,'short');
 assert.equal(original.status,'ready');
 assert.deepEqual(historicalPlan(series,{...base,derivatives:{instId:r.instId,funding:r,fetchedAt:base.asOf}},'short'),original);
});
test('Last 30 net losses screen an otherwise eligible plan without publishing order prices',()=>{
 const p=guardHistory(buildOrderPlan(base),{status:'ready',meanPct:.8,recentMeanPct:-.1});
 assert.equal(p.status,'wait');assert.equal(p.entry,undefined);
});
test('Opposite pivots, noisy paths and slow EMA conflicts do not reverse the vote',()=>{
 const screen=(prices,vote=0,slow=95)=>screenTrend({direction:'up',reasons:[]},{votes:[1,1,vote],slow},prices.map(close=>({close})),{fast:3}).direction;
 assert.equal(screen([100,104,100,101]),'unclear');assert.equal(screen([100,102,104,106],-1),'unclear');assert.equal(screen([100,102,104,106],0,110),'unclear');assert.equal(screen([100,102,104,106]),'up');
});
test('No stale order at lunch, weekend or during a quote outage in China',()=>{
 const run=(t,age=0)=>{const now=chinaTime(t);return sessionIssue({asOf:now*1000,quoteTime:now-age,period:'1D',market:'cn'},{time:now});};
 assert.equal(run('20261217103500'),'');assert.ok(run('20261217120000'));assert.ok(run('20261219103500'));assert.ok(run('20261217103500',180));
});
test('Known next settlement outside holding horizon contributes zero, adverse required payment is a floor',()=>{
 const d={instId:base.instrumentId,fetchedAt:base.asOf,funding:{instId:base.instrumentId,sourceTime:base.asOf,fundingTime:base.asOf+800000,rate:.001}};
 close(buildOrderPlan({...base,derivatives:d}).costs.target.funding,0);
 d.funding.fundingTime=base.asOf+120000;
 close(buildOrderPlan({...base,derivatives:d}).costs.target.funding,.1);
});
test('Price-dependent fees and adverse slippage use opposite exit directions for shorts',()=>{
 const p=buildOrderPlan({...base,direction:'down',confirmedDirection:'down',referencePrice:98,fees:{slippage:.1,reserve:0}});
 close(tradeCosts(p.fees,100,96,-1).total,.02+.05*.96*1.001+.096);
});
