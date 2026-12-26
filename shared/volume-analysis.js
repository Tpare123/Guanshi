import {chinaDate} from './model.js';
export function periodSeconds(period){return parseInt(period)*({m:60,H:3600,D:86400,W:604800,M:2592000}[period.at(-1)]||60);}
export function analyzeVolume(closed,window,market,period){
 const empty={status:'insufficient',ratio:null,pressure:null,vote:0,window,note:'已完成K线的成交量样本不足'};
 if(closed.length<window+20)return empty;
 const recent=closed.slice(-window),past=closed.slice(0,-window),total=recent.reduce((s,b)=>s+b.volume,0);
 if(!(total>0))return empty;
 const signed=recent.reduce((s,b,i)=>s+Math.sign(b.close-(i?recent[i-1]:past.at(-1)).close)*b.volume,0),pressure=signed/total;
 let baseline=past.slice(-20).reduce((s,b)=>s+b.volume,0)/20,ratio=baseline>0?total/window/baseline:null,note='最近窗口平均量 / 此前20根平均量';
 if(market==='cn'&&period.endsWith('m')){
  let expected=0,matched=true;
  for(const b of recent){const peers=past.filter(x=>(x.time+28800)%86400===(b.time+28800)%86400&&chinaDate(x.time)!==chinaDate(b.time)).slice(-5);if(peers.length<3){matched=false;break;}expected+=peers.reduce((s,x)=>s+x.volume,0)/peers.length;}
  ratio=matched&&expected>0?total/expected:null;note=ratio==null?'同时间历史不足，未判定放量或缩量':'按过去3—5个交易日同时间段校正';
 }
 return {status:'ready',ratio,pressure,vote:Math.abs(pressure)>=.2?Math.sign(pressure):0,window,total,signed,note,time:recent.at(-1).time};
}

export function aggregateFlow(feed,{instrumentId,market,kind,start,end}){
 const base={source:feed.source,nativeSymbol:feed.nativeSymbol,crossVenue:feed.crossVenue===true,status:feed.status,eligible:false,vote:0,buyShare:null,oiChangePct:null,coverage:0,start:null,end:null,step:feed.step,note:feed.note||'',sourceNote:feed.note||''};
 if(!Number.isFinite(feed.step)||feed.step<=0||feed.status!=='ready'||feed.instrumentId!==instrumentId||feed.market!==market||feed.kind!==kind)return {...base,note:feed.note||'来源品种或市场口径不一致'};
 const valid=(feed.rows||[]).filter(r=>r.start>=start&&r.end<=end&&r.end>r.start&&Math.abs(r.end-r.start-feed.step)<1&&r.buy>=0&&r.sell>=0&&Number.isFinite(r.buy+r.sell)).sort((a,b)=>a.start-b.start);
 // Never count overlapping/duplicate periods twice.
 const rows=[];for(const r of valid)if(!rows.length||r.start>=rows.at(-1).end)rows.push(r);
 const total=rows.reduce((s,r)=>s+r.buy+r.sell,0),buy=rows.reduce((s,r)=>s+r.buy,0),coverage=rows.reduce((s,r)=>s+r.end-r.start,0)/(end-start);
 const eligible=total>0&&coverage>=.8&&end-(rows.at(-1)?.end||0)<=feed.step*2;
 const oi=(feed.oi||[]).filter(r=>r.time>=start&&r.time<=end&&r.quantity>0).sort((a,b)=>a.time-b.time);
 const oiCovered=oi.length>=2&&oi[0].time-start<=feed.step&&end-oi.at(-1).time<=feed.step;
 const share=total>0?buy/total:null;
 return {...base,eligible,buyShare:share,buy,sell:total-buy,coverage,start:rows[0]?.start??null,end:rows.at(-1)?.end??null,oiChangePct:oiCovered?(oi.at(-1).quantity/oi[0].quantity-1)*100:null,vote:eligible?(share>=.55?1:share<=.45?-1:0):0,note:eligible?'已完成统计窗口':total?'覆盖不足80%或统计滞后，仅供背景参考':'没有同时间范围内的完整统计窗口'};
}

export function combineTrend(price,volume,flows){
 const direction=price.direction,reasons=[],sign=direction==='up'?1:direction==='down'?-1:0;
 let conflict=false,supported=false;
 if(volume.status!=='ready')reasons.push('成交量证据不足，暂按价格趋势');
 else if(sign){
  if(volume.vote===sign){supported=true;reasons.push('OBV变化与价格趋势同向');}
  if(volume.vote===-sign){reasons.push('OBV变化与价格趋势相反');if(volume.ratio>=1)conflict=true;}
  if(volume.ratio!=null&&volume.ratio>=1.2)reasons.push('已完成K线放量');
  else if(volume.ratio!=null&&volume.ratio<.8)reasons.push('量能收缩，趋势缺少成交活跃度支持');
 }
 for(const f of flows){if(!f.eligible)continue;
  if(sign&&f.vote===-sign){reasons.push(f.crossVenue?`${f.source}跨交易所主动成交存在分歧`:`${f.source}主动成交方向与价格趋势相反`);if(!f.crossVenue)conflict=true;}
  else if(sign&&f.vote===sign){reasons.push(`${f.source}主动成交与价格方向同向`);supported=true;}
  if(f.oiChangePct>=1)reasons.push(`${f.source}持仓数量增加，仅表示参与度上升`);
  else if(f.oiChangePct<=-1)reasons.push(`${f.source}持仓数量下降，延续性需谨慎评估`);
 }
 const final=sign&&conflict?'unclear':direction;
 const summary=final==='up'?'未来窗口偏涨，关注阻力附近能否继续获得量能支持':final==='down'?'未来窗口偏跌，关注支撑附近是否出现承接':final==='range'?'未来窗口倾向震荡，等待价格与量能共同突破':final==='insufficient'?'历史不足，暂不能形成综合预测':'价格或量能存在分歧，暂不确认未来方向';
 return {direction:final,priceDirection:direction,quality:conflict?'量价分歧':supported?'有量能佐证':'量能证据有限',summary,reasons:reasons.length?reasons:['未形成明确的量价共同方向']};
}
