import {FX_CURRENCIES,validateFxRequest,composeRate,crossSamples,FX_PERIODS} from '../shared/fx.js';
const catalog=new Map(FX_CURRENCIES.map(c=>[c.code,c]));
const positive=n=>Number.isFinite(n)&&n>0;
export function parseSinaFx(text,c){
 const match=text.match(new RegExp('var\\s+hq_str_fx_s'+c.pair+'="([^"]*)"')),v=match?.[1]?.split(',');
 const price=Number(v?.[8]),sourceTime=Date.parse(`${v?.[17]}T${v?.[0]}+08:00`);
 if(!positive(price)||!positive(sourceTime))throw Error(c.code+' 外汇报价不可用');
 return {code:c.code,usd:c.inverse?1/price:price,price,sourceTime,source:c.source,pair:c.pair.toUpperCase().replace(/(.{3})(.{3})/,'$1/$2')};
}
export function parseSinaSamples(text,c,now,step){
 const payload=text.match(/\bvar\s+fx\s*=\s*\(([\s\S]*)\)\s*;?\s*$/)?.[1];
 if(!payload)throw Error('无法识别外汇历史数据');const rows=JSON.parse(payload);if(!Array.isArray(rows))throw Error('该币种暂无此周期的历史数据');
 return rows.map(r=>({time:Date.parse(String(r.d).replace(' ','T')+'+08:00')/1000,value:c.inverse?1/Number(r.c):Number(r.c)})).filter(s=>positive(s.time)&&positive(s.value)&&(s.time+step)*1000<=now);
}
function krakenRows(text){const j=JSON.parse(text);if(j.error?.length)throw Error('Kraken: '+j.error.join(', '));const rows=Object.entries(j.result||{}).find(([k,v])=>k!=='last'&&Array.isArray(v))?.[1];if(!rows?.length)throw Error('稳定币行情为空');return rows;}
export function createFxProviders(readText){
 const historyCache=new Map(),pending=new Map();
 async function legQuote(c){
  if(c.source==='新浪财经')return parseSinaFx(await readText('https://hq.sinajs.cn/list=fx_s'+c.pair,'gb18030'),c);
  const rows=krakenRows(await readText('https://api.kraken.com/0/public/Trades?pair='+c.pair+'&count=1')),r=rows.at(-1),price=Number(r[0]),sourceTime=Number(r[2])*1000;
  if(!positive(price)||!positive(sourceTime))throw Error(c.code+' 成交价不可用');
  return {code:c.code,usd:price,price,sourceTime,source:c.source,pair:c.code+'/USD'};
 }
 async function historyLeg(c,minutes){
  const key=c.code+':'+minutes,cached=historyCache.get(key);if(cached&&Date.now()-cached.at<60000)return cached.samples;if(pending.has(key))return pending.get(key);
  const task=(async()=>{let samples;const now=Date.now(),step=minutes*60;
   if(c.source==='新浪财经')samples=parseSinaSamples(await readText('https://vip.stock.finance.sina.com.cn/forex/api/jsonp.php/var%20fx=/NewForexService.getMinKline?symbol=fx_s'+c.pair+'&scale='+minutes+'&datalen=3000'),c,now,step);
   else {const rows=krakenRows(await readText('https://api.kraken.com/0/public/OHLC?pair='+c.pair+'&interval='+minutes));samples=rows.slice(0,-1).map(r=>({time:Number(r[0])+step,value:Number(r[4])})).filter(s=>positive(s.time)&&positive(s.value)&&s.time*1000<=now);}
   historyCache.set(key,{at:Date.now(),samples});if(historyCache.size>50)historyCache.delete(historyCache.keys().next().value);return samples;
  })();pending.set(key,task);try{return await task;}finally{pending.delete(key);}
 }
 return {
  async quote(request){const {base,quote}=validateFxRequest(request);if(base===quote)return composeRate(base,quote);const legs=await Promise.all([base,quote].filter(c=>c!=='USD').map(c=>legQuote(catalog.get(c))));return composeRate(base,quote,legs);},
  async history(request){const {base,quote,period}=validateFxRequest(request);let minutes=['1W','1M'].includes(period)?240:period==='1D'?60:FX_PERIODS[period]>=3600?5:1;
   if(base===quote)return {base,quote,period,samples:[],sampleMinutes:minutes,note:'同币种固定 1:1，无市场波动。',fetchedAt:Date.now()};
   let [a,b]=await Promise.all([base,quote].map(c=>c==='USD'?null:historyLeg(catalog.get(c),minutes))),samples=crossSamples(a,b);
   if(!samples.length&&minutes===240){minutes=60;[a,b]=await Promise.all([base,quote].map(c=>c==='USD'?null:historyLeg(catalog.get(c),minutes)));samples=crossSamples(a,b);}
   return {base,quote,period,samples,sampleMinutes:minutes,fetchedAt:Date.now(),source:[...new Set([base,quote].filter(c=>c!=='USD').map(c=>catalog.get(c).source))].join(' + '),note:`采样合成 K 线 · 历史按 ${minutes} 分钟收盘参考值对齐采样，缺口不补值；并非交易所完整 OHLC。日/周/月边界使用 UTC，周一起算。`};
  }
 };
}
