import {interval} from './evidence.js';
import {TREND_PROFILES,localSignal,confirmedBars,zones,continuous,createTrendEngine,opposed} from './trend.js';
import {snapshotBars,bucketEnd} from './reliability.js';
import {tradeCosts} from './fees.js';
import {buildOrderPlan} from './order-plan.js';

// Horizon is measured from the decision, including time waiting for the fill.
export function simulateOrder(plan,bars,{wait,horizon,valid=()=>true,period}){
 const sign=plan.side==='long'?1:-1;
 let fill=-1,possibleTarget=null;
 const net=(price,i)=>{
  const duration=period?bucketEnd(bars[i].time,period)-bars[fill].time:undefined;
  return sign*(price-plan.entry)/plan.entry*100-tradeCosts(plan.fees,plan.entry,price,sign,duration).total;
 };
 function exit(status,price,end){
  const actual=net(price,end);
  const worst=possibleTarget==null?actual:Math.min(actual,possibleTarget);
  const best=possibleTarget==null?actual:Math.max(actual,possibleTarget);
  return {status:best>worst+1e-10?'ambiguous':status,fill,end,returnPct:worst,bestPct:best};
 }
 for(let i=0;i<Math.min(bars.length,horizon);i++){
  const b=bars[i];
  if(fill<0){
   if(i>=wait)return {status:'unfilled'};
   if(!valid(i))return {status:'cancelled'};
   if(sign===1?b.low>plan.entry:b.high<plan.entry)continue;
   fill=i;
  }
  // A resting limit can fill even when the opening print gaps beyond the stop.
  if(sign*(b.open-plan.stopLoss)<=0)return exit('sl',b.open,i);
  if(i>fill&&sign*(b.open-plan.takeProfit)>=0)return exit('tp',plan.takeProfit,i);
  const stop=sign===1?b.low<=plan.stopLoss:b.high>=plan.stopLoss;
  const target=sign===1?b.high>=plan.takeProfit:b.low<=plan.takeProfit;
  const filledAtOpen=i>fill||sign*(b.open-plan.entry)<=0;
  if(target){
   if(!stop&&(filledAtOpen||sign*(b.close-plan.takeProfit)>=0))return exit('tp',plan.takeProfit,i);
   possibleTarget??=net(plan.takeProfit,i);
  }
  if(stop)return exit('sl',plan.stopLoss,i);
  if(i===horizon-1)return exit('timeout',b.close,i);
 }
 return fill<0?{status:'unfilled'}:{status:'incomplete',fill};
}
function localSetup(prefix,input,name){
 const p=TREND_PROFILES[name],{price,volume,forecast}=localSignal(prefix,p,input.market,input.period);
 let direction=forecast.direction;
 if(volume.status!=='ready')direction='unclear';
 if(name==='short'&&prefix.length>=TREND_PROFILES.long.minimum&&['up','down'].includes(direction)){
  const other=localSignal(prefix,TREND_PROFILES.long,input.market,input.period).forecast.direction;
  if(opposed(direction,other))direction='unclear';
 }
 return {p,price,direction};
}
export function historicalPlan(prefix,input,name){
 const {p,price,direction}=localSetup(prefix,input,name),referencePrice=prefix.at(-1)?.close;
 // Only immutable market metadata and the user's fee scenario are shared with live analysis.
 const {market,period,kind,instrumentId,actualAdjustment,tickSize,fees}=input;
 return buildOrderPlan({market,period,kind,instrumentId,actualAdjustment,tickSize,fees,direction,confirmedDirection:direction,
  referencePrice,atr:price.atr,fast:price.fast,zones:zones(prefix,referencePrice,price.atr,p.lookback),horizon:p.horizon});
}
const mean=rows=>rows.length?rows.reduce((s,r)=>s+r.returnPct,0)/rows.length:null;
export function reviewOrderHistory(input,name,side){
 const empty={status:'insufficient',filled:0,wins:0,ambiguous:0,setups:0,lower:null,upper:null,records:[],meanPct:null,recentMeanPct:null};
 if(input.market==='cn')return {...empty,status:'unsupported',note:'A 股与 ETF 暂未模拟 T+1、涨跌停或实际可卖数量，不展示盈利频率'};
 if(!['long','short'].includes(side))return {...empty,note:'没有合格的挂单方向，暂不模拟'};
 const bars=confirmedBars({...input,bars:snapshotBars(input)}),p=TREND_PROFILES[name],wait=name==='short'?3:5,records=[];
 let setups=0,unfilled=0,gaps=0;
 for(let origin=p.minimum-1;origin+p.horizon<bars.length;origin+=p.horizon+1){
  const prefix=bars.slice(0,origin+1),plan=historicalPlan(prefix,input,name);
  if(plan.status!=='ready'||plan.side!==side)continue;
  setups++;
  const future=bars.slice(origin+1,origin+p.horizon+1);
  if(future.some((b,j)=>!continuous(bars[origin+j],b,input.market,input.period))){gaps++;continue;}
  const outcome=simulateOrder(plan,future,{wait,horizon:p.horizon,period:input.period,valid:i=>!i||
   localSetup(bars.slice(0,origin+i+1),input,name).direction===(side==='long'?'up':'down')});
  if(!Number.isFinite(outcome.returnPct)){unfilled++;continue;}
  records.push({origin:bars[origin].time,end:future[outcome.end].time,status:outcome.status,returnPct:outcome.returnPct,bestPct:outcome.bestPct});
 }
 const filled=records.length,wins=records.filter(r=>r.returnPct>0).length,possible=records.filter(r=>r.bestPct>0).length;
 const ambiguous=records.filter(r=>r.status==='ambiguous').length,ready=filled>=30;
 return {...empty,status:ready?'ready':'insufficient',setups,filled,wins,ambiguous,unfilled,gaps,
  lower:ready?interval(wins,filled)[0]:null,upper:ready?interval(possible,filled)[1]:null,records,
  meanPct:mean(records),recentMeanPct:ready?mean(records.slice(-30)):null,
  note:'同方向历史量价模拟，计入设置的手续费、滑点和永续资金费预留。未复现实际历次资金费、盘口或外部持仓。至少 30 笔才展示区间。'};
}
export function guardHistory(plan,review){
 if(plan.status==='ready'&&review.status==='ready'&&(review.meanPct<=0||review.recentMeanPct<=0)){
  const {fees,costs,netRewardPct,netRiskPct,netRewardRisk}=plan;
  return {status:'wait',fees,costs,netRewardPct,netRiskPct,netRewardRisk,reason:'同向历史模拟'+(review.meanPct<=0?'全期':'最近 30 笔')+'扣费后平均收益不为正'};
 }
 return plan;
}
export function analyzeWithReview(input){
 const result=createTrendEngine().analyze(input);
 for(const name of ['short','long']){
  const value=result[name],review=reviewOrderHistory(input,name,value.orderPlan.side);
  value.orderHistory={...review,records:undefined};
  value.orderPlan=guardHistory(value.orderPlan,review);
 }
 return result;
}
