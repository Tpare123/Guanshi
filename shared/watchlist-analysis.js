import {MARKETS} from './model.js';
export function buildWatchlistTasks(state){const seen=new Set();return MARKETS.flatMap(m=>(state.watchlists[m]||[]).filter(i=>{const key=m+':'+i.id;if(seen.has(key))return false;seen.add(key);return true;}).map(instrument=>({key:m+':'+instrument.id,instrument:structuredClone(instrument),period:state.views[m].period==='time'?'1m':state.views[m].period,adjustment:state.views[m].adjustment})));}
export function rankScore(value){
 const plan=value?.orderPlan,h=value?.orderHistory;
 if(plan?.status!=='ready'||h?.status!=='ready'||!Number.isFinite(h.lower)||
    h.meanPct<=0||h.recentMeanPct<=0)return null;
 return Number.isFinite(plan.netRewardPct)&&Number.isFinite(plan.netRiskPct)?
  h.lower*plan.netRewardPct-(1-h.lower)*plan.netRiskPct:h.lower;
}
export function rankWatchlistResults(rows,horizon='short'){
 const value=r=>r.status==='done'?r.result?.[horizon]:null;
 const score=r=>rankScore(value(r)),ready=r=>value(r)?.orderPlan?.status==='ready';
 const reward=r=>value(r)?.orderPlan?.netRewardPct??value(r)?.orderPlan?.rewardPct??0;
 return [...rows].sort((a,b)=>Number(score(b)!=null)-Number(score(a)!=null)||
  Number(ready(b))-Number(ready(a))||(score(b)??0)-(score(a)??0)||
  (ready(a)&&ready(b)?reward(b)-reward(a):0)||a.key.localeCompare(b.key));
}
export async function runWatchlistQueue(tasks,analyze,{signal,onUpdate,concurrency=2}){
 let cursor=0;const consume=async()=>{while(!signal.aborted&&cursor<tasks.length){const job=tasks[cursor++];onUpdate({...job,status:'running'});try{const value=await analyze(job,signal);if(!signal.aborted)onUpdate({...job,...value,status:'done'});}catch(e){if(!signal.aborted)onUpdate({...job,status:'failed',error:e.message});}}};await Promise.all(Array.from({length:Math.min(concurrency,tasks.length)},consume));
}

export function groupWatchlistResults(rows,horizon='short'){return [{id:'global',title:'美股合约 ＋ 虚拟币',rows:rankWatchlistResults(rows.filter(r=>r.instrument.market!=='cn'),horizon)},{id:'cn',title:'A 股（含场内 ETF）',rows:rankWatchlistResults(rows.filter(r=>r.instrument.market==='cn'),horizon)}];}
