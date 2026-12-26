// Each leg expresses USD per unit. Never assume a stablecoin is worth one dollar.
export const FX_CURRENCIES=[
 ['USD','美元'],['CNY','人民币（在岸）','usdcny',true],['EUR','欧元','eurusd'],['JPY','日元','usdjpy',true],
 ['USDT','泰达币','USDTUSD'],['USDC','美元稳定币','USDCUSD'],['GBP','英镑','gbpusd'],['HKD','港元','usdhkd',true],
 ['CNH','人民币（离岸）','usdcnh',true],['AUD','澳元','audusd'],['CAD','加元','usdcad',true],['CHF','瑞士法郎','usdchf',true],
 ['SGD','新加坡元','usdsgd',true],['NZD','新西兰元','nzdusd'],['KRW','韩元','usdkrw',true],['THB','泰铢','usdthb',true],['RUB','俄罗斯卢布','usdrub',true]
].map(([code,name,pair,inverse=false])=>({code,name,pair,inverse,source:code==='USD'?'identity':code==='USDT'||code==='USDC'?'Kraken':'新浪财经'}));
export const FX_PERIODS={'1m':60,'3m':180,'5m':300,'15m':900,'30m':1800,'1H':3600,'2H':7200,'4H':14400,'6H':21600,'12H':43200,'1D':86400,'1W':604800,'1M':2592000};
export const FX_DEFAULTS={base:'USD',quote:'CNY',period:'5m',favorites:['USD','CNY','EUR','JPY','USDT','USDC']};
const codes=new Set(FX_CURRENCIES.map(c=>c.code));
export function validateFxRequest(r){if(!r||!codes.has(r.base)||!codes.has(r.quote)||!Object.hasOwn(FX_PERIODS,r.period))throw Error('不支持的币种或汇率周期');return {base:r.base,quote:r.quote,period:r.period};}
export function sanitizeFx(s={}){return {decimals:Number.isInteger(s?.decimals)&&s.decimals>=0&&s.decimals<=12?s.decimals:null,base:codes.has(s?.base)?s.base:'USD',quote:codes.has(s?.quote)?s.quote:'CNY',period:Object.hasOwn(FX_PERIODS,s?.period)?s.period:'5m',favorites:Array.isArray(s?.favorites)?[...new Set(s.favorites.filter(c=>codes.has(c)))]:[...FX_DEFAULTS.favorites]};}
export function composeRate(base,quote,input=[],fetchedAt=Date.now()){
 if(!codes.has(base)||!codes.has(quote))throw Error('不支持的币种');
 if(base===quote)return {base,quote,rate:1,legs:[],sourceTime:fetchedAt,fetchedAt,skewMs:0,synthetic:false,identity:true};
 const legs=[base,quote].filter(c=>c!=='USD').map(code=>{const l=input.find(x=>x.code===code);if(!l||!Number.isFinite(l.usd)||l.usd<=0||!Number.isFinite(l.sourceTime)||l.sourceTime<=0)throw Error(code+' 报价不可用');return l;});
 const value=code=>code==='USD'?1:legs.find(x=>x.code===code).usd,rate=value(base)/value(quote),times=legs.map(l=>l.sourceTime);
 if(!Number.isFinite(rate)||rate<=0)throw Error('无效的汇率');
 return {base,quote,rate,legs,sourceTime:Math.min(...times),fetchedAt,skewMs:Math.max(...times)-Math.min(...times),synthetic:legs.length>1};
}
export function quoteQuality(q,now=Date.now(),offline=false){
 if(!q)return {status:'waiting',label:'等待报价'};
 if(q.identity)return {status:'identity',label:'同币种 · 固定 1:1'};
 if(offline)return {status:'offline',label:'连接中断 · 最近参考价'};
 const ageMs=now-q.sourceTime;
 if(ageMs< -5000||q.legs.some(l=>l.sourceTime>now+5000))return {status:'clock',label:'源端时间异常'};
 if(ageMs>5000||q.skewMs>5000)return {status:'stale',label:'源端未更新 / 可能休市',ageMs};
 return {status:'live',label:'最新参考价',ageMs};
}
export function bucketTime(time,period){
 if(period==='1M'){const d=new Date(time*1000);return Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),1)/1000;}
 if(period==='1W'){const d=new Date(time*1000);return Math.floor(time/86400)*86400-((d.getUTCDay()+6)%7)*86400;}
 return Math.floor(time/FX_PERIODS[period])*FX_PERIODS[period];
}
export function aggregateSamples(samples,period){
 const valid=[...new Map(samples.filter(s=>Number.isFinite(s.time)&&s.time>=0&&Number.isFinite(s.value)&&s.value>0).map(s=>[s.time,s])).values()].sort((a,b)=>a.time-b.time),out=[];
 for(const s of valid){const time=bucketTime(s.time,period),b=out.at(-1);if(b?.time===time){b.high=Math.max(b.high,s.value);b.low=Math.min(b.low,s.value);b.close=s.value;b.samples++;}else out.push({time,open:s.value,high:s.value,low:s.value,close:s.value,samples:1});}return out;
}
export function crossSamples(base,quote){
 if(!base)return quote.map(s=>({time:s.time,value:1/s.value})).filter(s=>Number.isFinite(s.value)&&s.value>0);
 if(!quote)return base.map(s=>({time:s.time,value:s.value}));
 const other=new Map(quote.map(s=>[s.time,s.value]));return base.filter(s=>other.has(s.time)).map(s=>({time:s.time,value:s.value/other.get(s.time)})).filter(s=>Number.isFinite(s.value)&&s.value>0);
}
export function convertAmount(input,rate){if(typeof input!=='string'||!/^\d+(\.\d*)?$/.test(input.trim())||!Number.isFinite(rate)||rate<=0)return null;const n=Number(input)*rate;return Number.isFinite(n)&&n>=0?n:null;}
