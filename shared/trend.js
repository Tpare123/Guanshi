import {directionEvidence} from './evidence.js';
import {bucketEnd,snapshotBars,dataIssue,sessionIssue,screenTrend,withhold} from './reliability.js';
import {ema} from './indicators.js';
import {chinaDate,chinaTime} from './model.js';
import {analyzeVolume,aggregateFlow,combineTrend,periodSeconds} from './volume-analysis.js';
import {buildOrderPlan} from './order-plan.js';
import {summarizeKol,applyKolEvidence} from './kol.js';
import {applyDerivativeEvidence} from './derivatives.js';

export const TREND_PROFILES={short:{horizon:10,fast:10,slow:20,slope:3,minimum:60,lookback:120},long:{horizon:60,fast:20,slow:60,slope:5,minimum:180,lookback:360}};
/** @typedef {'up'|'down'|'range'|'unclear'|'insufficient'} Direction */
/** @typedef {{direction:Direction, time:number|null, votes:number[], reasons:string[]}} TrendConclusion */
/** @typedef {{low:number,high:number,hits:number}} PriceZone */

export function atr(bars,n=14){
 let value=0;
 return bars.map((b,i)=>{const previous=bars[i-1]?.close??b.close,tr=Math.max(b.high-b.low,Math.abs(b.high-previous),Math.abs(b.low-previous));
  if(i<n){value+=tr;if(i===n-1){value/=n;return value;}return null;}value=(value*(n-1)+tr)/n;return value;
 });
}

export function confirmedBars({bars,market,period,source,quoteTime=0,fetchedAt=0,asOf}){
 if(market!=='cn')return bars.filter(b=>b.confirmed===true&&(!asOf||bucketEnd(b.time,period)*1000<=asOf));
 if(asOf){quoteTime=Math.min(quoteTime,asOf/1000);fetchedAt=Math.min(fetchedAt,asOf);}
 return bars.filter((b,i)=>{
  if(i<bars.length-1)return true; // A later returned bar proves this bucket has ended.
  if(!Number.isFinite(quoteTime)||quoteTime<=b.time)return false;
  if(period==='1D'){const end=chinaTime(chinaDate(b.time)+' 15:00:00');return quoteTime>=end&&fetchedAt/1000>=end;}
  // Weekly/monthly final sessions depend on the exchange holiday calendar.
  // Without that evidence, only the arrival of the next bar confirms them.
  if(['1W','1M'].includes(period))return false;
  if(!/^\d+m$/.test(period))return false;
  const minutes=parseInt(period),d=new Date((b.time+28800)*1000),m=d.getUTCHours()*60+d.getUTCMinutes();
  if(!((m>=570&&m<=690)||(m>=780&&m<=900)))return false;
  // Sina and Eastmoney minute bars are stamped at the period end. Tencent
  // is treated conservatively because its label convention varies by feed.
  const end=['新浪财经','东方财富'].includes(source)?b.time+1:b.time+minutes*60;
  return quoteTime>=end&&fetchedAt/1000>=end;
 });
}

export function pivots(bars){
 const highs=[],lows=[];
 for(let i=2;i<bars.length-2;i++){
  const b=bars[i],neighbors=[bars[i-2],bars[i-1],bars[i+1],bars[i+2]];
  if(neighbors.every(x=>b.high>x.high))highs.push({index:i,time:b.time,price:b.high,confirmedAt:bars[i+2].time});
  if(neighbors.every(x=>b.low<x.low))lows.push({index:i,time:b.time,price:b.low,confirmedAt:bars[i+2].time});
 }return {highs,lows};
}

export function directionFromVotes(votes,spread,volatility){
 if(votes.filter(x=>x===1).length>=2)return 'up';
 if(votes.filter(x=>x===-1).length>=2)return 'down';
 if(votes.every(x=>x===0)&&spread<=.2*volatility)return 'range';
 return 'unclear';
}

export function conclusion(bars,closed,profile){
 const time=bars.at(-1)?.time??null;
 if(closed.length<profile.minimum)return {direction:'insufficient',time,votes:[],reasons:[`需要${profile.minimum}根已完成K线，当前${closed.length}根`]};
 const values=bars.map(b=>b.close),fast=ema(values,profile.fast),slow=ema(values,profile.slow),a=atr(bars).at(-1)||0;
 const spread=fast.at(-1)-slow.at(-1),delta=fast.at(-1)-fast.at(-1-profile.slope);
 const structure=pivots(closed.slice(-profile.lookback)),h=structure.highs.slice(-2),l=structure.lows.slice(-2);
 const structureVote=h.length===2&&l.length===2?(h[1].price>h[0].price&&l[1].price>l[0].price?1:h[1].price<h[0].price&&l[1].price<l[0].price?-1:0):0;
 const epsilon=Math.max(1,Math.abs(values.at(-1)))*1e-12;
 const votes=[Math.abs(spread)<Math.max(.2*a,epsilon)?0:Math.sign(spread),Math.abs(delta)<Math.max(.1*a,epsilon)?0:Math.sign(delta),structureVote];
 return {direction:directionFromVotes(votes,Math.abs(spread),a),time,votes,atr:a,fast:fast.at(-1),slow:slow.at(-1),reasons:[
  votes[0]===0?`EMA${profile.fast}/${profile.slow}间距不足0.2 ATR`:`EMA${profile.fast}${votes[0]>0?'高于':'低于'}EMA${profile.slow}`,
  `快均线${votes[1]>0?'向上':votes[1]<0?'向下':'变化不足0.1 ATR'}（比较${profile.slope}根）`,
  structureVote>0?'已确认高点、低点均抬高':structureVote<0?'已确认高点、低点均降低':h.length<2||l.length<2?'已确认转折点不足':'已确认高低点方向不一致'
 ]};
}

export function zones(closed,price,volatility,lookback){
 const window=closed.slice(-lookback),points=pivots(window),sorted=[...points.highs,...points.lows].map(x=>x.price).sort((a,b)=>a-b),groups=[];
 for(const p of sorted){const group=groups.at(-1);if(group&&p-group.high<=.25*volatility){group.high=p;group.hits++;}else groups.push({low:p,high:p,hits:1});}
 // Region padding is visual uncertainty, not a promise of a turning price.
 const regions=groups.map(g=>({...g,low:g.low-.125*volatility,high:g.high+.125*volatility}));
 return {overlap:regions.filter(g=>g.low<=price&&g.high>=price),support:regions.filter(g=>g.high<price).reverse().slice(0,2),resistance:regions.filter(g=>g.low>price).slice(0,2),used:window.length,requested:lookback};
}

function quantile(values,p){const sorted=[...values].sort((a,b)=>a-b),i=(sorted.length-1)*p,j=Math.floor(i);return sorted[j]+(sorted[Math.ceil(i)]-sorted[j])*(i-j);}

export function continuous(a,b,market,period){
 const unit=period.at(-1),step=parseInt(period)*({m:60,H:3600,D:86400,W:604800}[unit]||0);
 if(market!=='cn'){
  if(unit==='M'){const d=new Date((a.time+28800)*1000);d.setUTCMonth(d.getUTCMonth()+parseInt(period));return d.getTime()/1000-28800===b.time;}
  return step>0&&Math.abs(b.time-a.time-step)<1;
 }
 if(unit!=='m'||chinaDate(a.time)!==chinaDate(b.time))return true;
 const local=t=>{const d=new Date((t+28800)*1000);return d.getUTCHours()*60+d.getUTCMinutes();};
 const x=local(a.time),y=local(b.time);
 if(x<=690&&y>=780)return true; // lunch break is not a missing bar
 return b.time-a.time<=step;
}

export function buildStatistics(bars,horizon,market,period){
 const volatility=atr(bars),samples=[];
 for(let origin=13;origin+horizon<bars.length;origin+=horizon+1){
  const a=volatility[origin];if(!(a>0))continue;
  let low=bars[origin].close,high=low,valid=true;
  for(let i=origin+1;i<=origin+horizon;i++){if(!continuous(bars[i-1],bars[i],market,period)){valid=false;break;}low=Math.min(low,bars[i].low);high=Math.max(high,bars[i].high);}
  if(valid)samples.push({start:bars[origin].time,end:bars[origin+horizon].time,low:(low-bars[origin].close)/a,high:(high-bars[origin].close)/a});
 }
 const validation=[];
 for(let i=30;i<samples.length;i++){
  const past=samples.slice(0,i),lower=quantile(past.map(s=>s.low),.1),upper=quantile(past.map(s=>s.high),.9),sample=samples[i];
  validation.push({end:sample.end,lower,upper,covered:sample.low>=lower-1e-10&&sample.high<=upper+1e-10});
 }
 const enough=samples.length>=30;
 return {status:enough?'ready':'insufficient',samples,validation,count:samples.length,tested:validation.length,coverage:validation.length?validation.filter(x=>x.covered).length/validation.length:null,
  lowerMultiple:enough?quantile(samples.map(s=>s.low),.1):null,upperMultiple:enough?quantile(samples.map(s=>s.high),.9):null};
}

export function recentGap(bars,p,market,period){
 const tail=bars.slice(-p.slow-1);
 return tail.slice(1).some((b,i)=>!continuous(tail[i],b,market,period));
}
export function localSignal(bars,p,market,period){
 const price=conclusion(bars,bars,p),volume=analyzeVolume(bars,p.horizon===10?5:20,market,period);
 const original=combineTrend(price,volume,[]);
 const gap=recentGap(bars,p,market,period);
 const forecast=gap?withhold(original,'慢均线窗口存在 K 线缺口'):screenTrend(original,price,bars,p);
 return {price,volume,original,forecast,gap};
}
export function opposed(direction,other){
 return direction==='up'&&other==='down'||direction==='down'&&other==='up';
}
// Fixed rules evaluated at historical origins. This validates local price/volume
// only; today's external order flow must never be injected into past decisions.
export function evaluateDirections(bars,profile,market,period){
 const records=[];
 for(let origin=profile.minimum-1;origin+profile.horizon<bars.length;origin+=profile.horizon+1){
  const end=origin+profile.horizon;
  if(bars.slice(origin+1,end+1).some((b,j)=>!continuous(bars[origin+j],b,market,period)))continue;
  const prefix=bars.slice(0,origin+1),{price,original,forecast:combined,gap}=localSignal(prefix,profile,market,period);
  if(gap)continue;
  records.push({original:original.direction,origin:bars[origin].time,end:bars[end].time,price:price.direction,combined:combined.direction,actual:Math.sign(bars[end].close-bars[origin].close)});
 }
 const score=key=>{
  const scored=records.filter(r=>['up','down'].includes(r[key]));
  const summary=rows=>{
   const count=rows.length,hits=rows.filter(r=>(r[key]==='up'?1:-1)===r.actual).length;
   return {count,hits,accuracy:count?hits/count:null};
  };
  return {...summary(scored),coverage:records.length?scored.length/records.length:0,
   alwaysUp:scored.length?scored.filter(r=>r.actual>0).length/scored.length:null,
   recent:summary(scored.slice(-30)),byDirection:{up:summary(scored.filter(r=>r[key]==='up')),down:summary(scored.filter(r=>r[key]==='down'))}};
 };
 return {samples:records.length,price:score('price'),original:score('original'),combined:score('combined'),downFraction:records.length?records.filter(r=>r.actual<0).length/records.length:null,upFraction:records.length?records.filter(r=>r.actual>0).length/records.length:null,records};
}

export function createTrendEngine(){
 let fingerprint='',prepared;
 return {analyze(input){
  const bars=snapshotBars(input),closed=confirmedBars({...input,bars});
  // Only completed OHLC affects historical samples; forming ticks reuse them.
  const signature=JSON.stringify([input.market,input.period,input.source,input.actualAdjustment,closed.map(b=>[b.time,b.open,b.high,b.low,b.close,b.volume])]);
  if(signature!==fingerprint){fingerprint=signature;prepared=Object.fromEntries(Object.entries(TREND_PROFILES).map(([name,p])=>{const review=evaluateDirections(closed,p,input.market,input.period);return [name,{local:localSignal(closed,p,input.market,input.period),statistics:buildStatistics(closed,p.horizon,input.market,input.period),review:{...review,records:undefined}}];}));}
  const last=bars.at(-1),referencePrice=last?.close??null,a=atr(bars).at(-1)||0;
  const missingIntervals=bars.slice(1).filter((b,i)=>!continuous(bars[i],b,input.market,input.period)).length;
  const issue=dataIssue(input,bars,closed);
  const result={issue,source:input.source,actualAdjustment:input.actualAdjustment,referencePrice,barTime:last?.time??null,closedCount:closed.length,barCount:bars.length,missingIntervals,confirmedTime:closed.at(-1)?.time??null,forming:closed.at(-1)?.time!==last?.time};
  for(const [name,p] of Object.entries(TREND_PROFILES)){
   const stored=prepared[name],stats=stored.statistics;
   const preview=conclusion(bars,closed,p),{price:confirmed,volume,forecast:confirmedForecast}=stored.local;
   const shift=(t,n)=>{if(!input.period.endsWith('M'))return t+n*periodSeconds(input.period);const d=new Date((t+28800)*1000);d.setUTCMonth(d.getUTCMonth()+n*parseInt(input.period));return d.getTime()/1000-28800;};
   const end=Math.min(input.asOf?input.asOf/1000:Infinity,shift(closed.at(-1)?.time||0,1)),start=shift(end,-p.horizon);
   const flows=(input.activity?.feeds||[]).map(f=>aggregateFlow(f,{instrumentId:input.instrumentId,market:input.market,kind:input.kind,start,end}));
   result[name]={horizon:p.horizon,preview,confirmed,volume,flows,review:stored.review,forecast:screenTrend(combineTrend(preview,volume,flows),preview,bars,p),confirmedForecast,zones:zones(closed,referencePrice,a,p.lookback),statistics:{status:stats.status,count:stats.count,tested:stats.tested,coverage:stats.coverage,low:stats.status==='ready'?referencePrice+a*stats.lowerMultiple:null,high:stats.status==='ready'?referencePrice+a*stats.upperMultiple:null}};
   const value=result[name];value.kol=summarizeKol(input.kolSnapshot,{instrumentId:input.instrumentId,kind:input.kind,market:input.market,asOf:input.asOf,spanSeconds:p.horizon*periodSeconds(input.period)});
   value.forecast=applyKolEvidence(value.forecast,value.kol);
   if(input.kind==='swap'){const derivative=applyDerivativeEvidence(value.forecast,input.derivatives,{instrumentId:input.instrumentId,asOf:input.asOf});value.forecast=derivative.forecast;value.derivativeEvidence=derivative.evidence;
   }
   const problem=issue||(stored.local.gap||recentGap(bars,p,input.market,input.period)?'慢均线窗口存在 K 线缺口':'');
   if(problem)value.forecast=withhold(value.forecast,problem);
   value.evidence=directionEvidence(stored.review,value.forecast.direction);
   const orderIssue=problem||sessionIssue(input,last)||(volume.status!=='ready'?'已收盘成交量不足':'')||
    (name==='short'&&opposed(value.forecast.direction,prepared.long.local.forecast.direction)?'短期与长期收盘趋势相反，等待一致':'');
   value.orderPlan=buildOrderPlan({...input,issue:orderIssue,direction:value.forecast.direction,confirmedDirection:confirmedForecast.direction,referencePrice,atr:confirmed.atr,fast:confirmed.fast,zones:value.zones,horizon:p.horizon});
  }return result;
 }};
}
