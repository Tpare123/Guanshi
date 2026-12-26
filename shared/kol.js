export function validateKolSelection(items=[]){
 if(!Array.isArray(items)||items.length>5)throw Error('最多关注5位公开交易员');
 const seen=new Set();return items.map(x=>{if(x?.source!=='OKX'||!/^([A-Za-z0-9]{16}|[A-Za-z0-9]{18})$/.test(x.code)||typeof x.name!=='string'||x.name.length>100)throw Error('无效的公开交易员');return {source:'OKX',code:x.code,name:x.name};}).filter(x=>!seen.has(x.code)&&seen.add(x.code));
}
export function summarizeKol(snapshot,{instrumentId,kind,market,asOf,spanSeconds}){
 const result={long:0,short:0,hedged:0,unavailable:0,missing:0,vote:0,eligible:false,traders:[],note:''};
 if(market==='cn'||kind!=='swap')return {...result,note:'当前公开持仓源仅支持欧易永续合约，不用于A股或现货预测'};
 if(snapshot?.instId&&snapshot.instId!==instrumentId||!Array.isArray(snapshot?.traders)||!snapshot.traders.length)return {...result,note:'自动筛选暂未找到可用的同合约公开持仓，不改变判断'};
 const codes=new Set();
 for(const t of snapshot.traders){
  if(t.source!=='OKX'||codes.has(t.code))continue;codes.add(t.code);
  if(!Array.isArray(t.positions)||t.status!=='ready'||!t.complete||!Number.isFinite(t.fetchedAt)||t.fetchedAt<asOf-60000||t.fetchedAt>asOf+60000){result.unavailable++;continue;}
  const pos=t.positions.filter(p=>p.instId===instrumentId&&p.quantity>0&&['long','short'].includes(p.side)&&!(p.openTime>asOf));
  const sides=new Set(pos.map(p=>p.side));const side=sides.size===2?'hedged':sides.has('long')?'long':sides.has('short')?'short':'missing';result[side]++;
  result.traders.push({name:t.name,code:t.code,side,positions:pos});
 }
 const count=result.long+result.short;result.eligible=count>=3&&spanSeconds>=3600;
 result.vote=result.eligible?(result.long/count>=2/3?1:result.short/count>=2/3?-1:0):0;
 result.note=spanSeconds<3600?'分析跨度不足1小时，公开持仓可能延迟，仅作背景参考':count<3?'同品种单向可见持仓不足3位，不改变判断':'每位交易员一票；对冲账户不投方向票；公开快照可能延迟，不代表全部账户仓位';
 return result;
}
export function applyKolEvidence(forecast,kol){
 const sign=forecast.direction==='up'?1:forecast.direction==='down'?-1:0;
 if(!sign||!kol.eligible||!kol.vote)return forecast;
 if(sign===kol.vote)return {...forecast,reasons:[...forecast.reasons,'自动筛选的公开交易员持仓同向，仅作辅助参考']};
 return {...forecast,direction:'unclear',quality:'公开持仓与量价分歧',summary:'公开交易员持仓与量价方向相反，暂缓挂单，等待进一步确认',reasons:[...forecast.reasons,'至少3位同品种单向公开持仓中，至少三分之二与量价方向相反']};
}
