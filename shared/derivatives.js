export const finite=value=>value!==''&&value!=null&&Number.isFinite(Number(value))?Number(value):null;
export function parseFunding(r){const rate=finite(r.fundingRate),time=finite(r.fundingTime),ts=finite(r.ts);return rate!=null&&time>0&&ts>0?{instId:r.instId,rate,fundingTime:time,nextFundingTime:finite(r.nextFundingTime),sourceTime:ts}:null;}
export function fundingLabel(row,now,{failed=false}={}){
 if(!row)return {rate:'—',countdown:'费率暂无数据',stale:true};
 const stale=failed||!Number.isFinite(now)||now-row.sourceTime>60000||row.sourceTime>now+30000;
 const seconds=Math.max(0,Math.floor((row.fundingTime-now)/1000)),h=String(Math.floor(seconds/3600)).padStart(2,'0'),m=String(Math.floor(seconds%3600/60)).padStart(2,'0'),s=String(seconds%60).padStart(2,'0');
 return {rate:(row.rate*100).toFixed(4)+'%',countdown:stale?'数据滞后':seconds>0?`${h}:${m}:${s}`:'结算中 / 待更新',stale};
}
export function applyDerivativeEvidence(forecast,data,{instrumentId,asOf}){
 const evidence={used:false,notes:[]};
 if(!data||data.instId!==instrumentId||!Number.isFinite(data.fetchedAt)||Math.abs(data.fetchedAt-asOf)>60000)return {forecast,evidence:{...evidence,notes:['暂无同品种的新鲜合约数据快照']}};
 const last=key=>{const r=data[key]?.rows?.at(-1);return r&&r.time*1000<=asOf&&asOf-r.time*1000<=data.step*2000?r:null;};
 const ratio=last('ratio')?.ratio,basis=last('basis')?.percent,f=data.funding;
 const rate=f&&(!f.instId||f.instId===instrumentId)&&Number.isFinite(f.rate)&&f.sourceTime<=asOf&&asOf-f.sourceTime<=60000&&f.fundingTime>asOf?f.rate:null;
 const oi=data.oi?.rows||[],latest=last('oi'),previous=oi.filter(r=>r.time<latest?.time).at(-1),oiChange=latest&&previous?.quantity>0?(latest.quantity/previous.quantity-1)*100:null;
 if(ratio!=null)evidence.notes.push(`多空账户比 ${ratio.toFixed(2)}，反映账户分布，不代表资金量`);
 if(rate!=null)evidence.notes.push(`待结算资金费率 ${(rate*100).toFixed(4)}%，${rate>0?'多头支付空头':rate<0?'空头支付多头':'当前零费率'}（最终费率可能变化）`);
 if(basis!=null)evidence.notes.push(`合约对指数基差 ${basis.toFixed(3)}%`);
 if(oiChange!=null)evidence.notes.push(`最近两期持仓数量变化 ${oiChange.toFixed(2)}%，仅作参与度参考`);
 evidence.used=evidence.notes.length>0;
 if(rate==null)evidence.notes.push('资金费率缺失、过期或待结算更新，本次不参与判断');
 if(ratio==null)evidence.notes.push('账户比例缺失或滞后，本次不参与判断');
 if(basis==null)evidence.notes.push('同时间合约与指数基差缺失或滞后，本次不参与判断');
 evidence.fetchedAt=data.fetchedAt;evidence.period=data.period;
 const sign=forecast.direction==='up'?1:forecast.direction==='down'?-1:0;
 // Fixed conservative crowding filter; no signal can create an opposite trade.
 const crowded=rate!=null&&ratio!=null&&basis!=null&&(sign===1&&rate>=.0005&&ratio>=2&&basis>=.2||sign===-1&&rate<=-.0005&&ratio<=.5&&basis<=-.2);
 if(crowded){evidence.notes.push('资金费率、账户分布和基差同时显示顺向拥挤，暂缓追随');return {forecast:{...forecast,direction:'unclear',quality:'合约拥挤风险',summary:'合约数据提示同向持仓拥挤，暂缓挂单并等待重新确认',reasons:[...forecast.reasons,'资金费率、账户比和基差同时触及拥挤过滤阈值']},evidence};}
 return {forecast,evidence};
}
