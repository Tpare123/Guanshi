import {validateInstrument} from '../shared/model.js';
export function createAutoKol(provider,{now=Date.now}={}){
 let ranks=null,scan=null,inflight=null;
 async function collect(){
  if(scan&&now()-scan.fetchedAt<30000)return scan;if(inflight)return inflight;
  inflight=(async()=>{
   if(!ranks||now()-ranks.fetchedAt>=600000){const first=await provider.search({page:1}),second=first.totalPages>1?await provider.search({page:2}):{traders:[]};const all=[...new Map([...first.traders,...second.traders].map(t=>[t.code,t])).values()].slice(0,40);ranks={fetchedAt:now(),count:all.length,traders:all.filter(t=>Number.isFinite(t.pnl)&&t.pnl>0&&Number.isFinite(t.pnlRatio)&&t.pnlRatio>0&&t.leadDays>=30).slice(0,20)};}
   const traders=[],started=now();let inspected=0;
   for(const t of ranks.traders){if(now()-started>45000)break;const r=await provider.snapshot({traders:[t]});traders.push(...r.traders.map(x=>({...x,pnl:t.pnl,pnlRatio:t.pnlRatio,leadDays:t.leadDays})));inspected++;}
   scan={fetchedAt:now(),selectionAt:ranks.fetchedAt,scanned:ranks.count,qualified:ranks.traders.length,inspected,traders};return scan;
  })().finally(()=>{inflight=null;});return inflight;
 }
 return {async snapshot({instrument}){
  const i=validateInstrument(instrument);if(i.kind!=='swap'||i.market==='cn')return {mode:'auto',instId:i.id,status:'unsupported',traders:[],note:'当前自动持仓源仅支持欧易永续合约'};
  const result=await collect(),fresh=t=>t.status==='ready'&&t.complete&&Number.isFinite(t.fetchedAt)&&now()-t.fetchedAt<=60000&&t.fetchedAt<=now()+10000;
  const matched=result.traders.filter(t=>fresh(t)&&t.positions.some(p=>p.instId===i.id&&p.quantity>0&&['long','short'].includes(p.side)&&!(p.openTime>now())));
  return {...result,source:'OKX',mode:'auto',instId:i.id,status:result.traders.length&&result.traders.every(t=>!fresh(t))?'unavailable':'ready',matching:matched.length,unavailable:result.traders.filter(t=>!fresh(t)).length,traders:matched.slice(0,5).map(t=>({...t,positions:t.positions.filter(p=>p.instId===i.id),selectionReason:`带单 ${t.leadDays} 天；90日盈利与收益率均为正；当前合约有可见持仓`})),note:`盈利榜前 ${result.scanned} 位中，候选 ${result.qualified} 位，本轮检查 ${result.inspected} 位，同合约匹配 ${matched.length} 位；公开持仓可能延迟，轮询不等于逐笔实时。`};
 }};
}
