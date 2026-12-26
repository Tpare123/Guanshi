import {validateCandleRequest} from '../shared/model.js';
import {periodSeconds} from '../shared/volume-analysis.js';
const validRow=r=>Number.isFinite(r.start+r.end+r.buy+r.sell)&&r.start>=0&&r.end>r.start&&r.buy>=0&&r.sell>=0;
export function parseOKXFlow(rows,step,asOf){return rows.map(a=>({start:+a[0]/1000,end:+a[0]/1000+step,sell:+a[1],buy:+a[2]})).filter(r=>validRow(r)&&r.end*1000<=asOf);}
export function parseBinanceSpotFlow(rows,asOf){return rows.map(a=>({start:+a[0]/1000,end:(+a[6]+1)/1000,buy:+a[9],sell:+a[5]-a[9]})).filter(r=>validRow(r)&&r.end*1000<=asOf);}

export function createFlowProviders(readText,quotes){
 const catalogs=new Map();
 const json=async(url,params)=>{const r=JSON.parse(await readText(url+'?'+new URLSearchParams(params)));if(r.code!=null&&String(r.code)!=='0')throw Error(String(r.msg||r.code).slice(0,160));return r;};
 async function catalog(kind){
  const prior=catalogs.get(kind);if(prior&&Date.now()-prior.at<3600000)return prior.data;
  const data=await json(kind==='spot'?'https://api.binance.com/api/v3/exchangeInfo':'https://fapi.binance.com/fapi/v1/exchangeInfo',{});catalogs.set(kind,{data,at:Date.now()});return data;
 }
 async function activity(raw){
  const {instrument,period}=validateCandleRequest(raw),asOf=Number(raw.asOf);
  if(!Number.isFinite(asOf)||asOf<=0||asOf>Date.now()+60000)throw Error('无效的统计截止时间');
  const common={instrumentId:instrument.id,market:instrument.market,kind:instrument.kind};
  const result={...common,asOf,feeds:[],notes:[],snapshot:null};
  if(instrument.market==='cn'){
   try{const r=await quotes([instrument]);const q=r.quotes[0];if(!q)throw Error('暂无当日报价');result.snapshot={source:q.source,time:q.time,volume:q.volume,amount:q.amount,unit:'股/份',note:'当日累计快照，仅作背景；方向分析使用逐根已完成K线成交量'};}
   catch(e){result.notes.push('当日成交统计读取失败：'+e.message);}return result;
  }
  const seconds=Math.min(86400,Math.max(300,periodSeconds(period==='time'?'1m':period)));
  const step=[300,900,1800,3600,7200,14400,21600,43200,86400].find(n=>n>=seconds)||86400;
  const okxPeriod=step<3600?step/60+'m':step<86400?step/3600+'H':'1D',binancePeriod=okxPeriod.toLowerCase();
  async function safe(source,crossVenue,fn){try{return {...common,source,crossVenue,step,...await fn()};}catch(e){return {...common,source,crossVenue,step,status:'unavailable',rows:[],oi:[],note:e.message};}}
  const requests=[];
  if(instrument.kind==='swap')requests.push(safe('OKX',false,async()=>{
   const params={instId:instrument.id,period:okxPeriod,end:String(asOf),limit:'100'};
   const [flow,interest,candles]=await Promise.allSettled([
    json('https://www.okx.com/api/v5/rubik/stat/taker-volume-contract',{...params,unit:'0'}),
    json('https://www.okx.com/api/v5/rubik/stat/contracts/open-interest-history',params),
    json('https://www.okx.com/api/v5/market/candles',{instId:instrument.id,bar:okxPeriod,limit:'100'})]);
   if(flow.status==='rejected')throw flow.reason;
   if(candles.status==='rejected')throw Error('主动成交完整性校验不可用：'+candles.reason.message);
   const candidates=parseOKXFlow(flow.value.data||[],step,asOf),complete=new Map((candles.value.data||[]).filter(a=>a[8]==='1').map(a=>[+a[0]/1000,+a[6]]));
   // Rubik can return a closed timestamp before the final trades have arrived.
   // Require the buy+sell total to agree with that exact confirmed OHLCV bar.
   const rows=candidates.filter(r=>complete.has(r.start)&&Math.abs(r.buy+r.sell-complete.get(r.start))<=Math.max(1e-8,complete.get(r.start)*1e-6));
   const oi=interest.status==='fulfilled'?(interest.value.data||[]).map(a=>({time:+a[0]/1000,quantity:+a[2],value:+a[3]})).filter(r=>r.time*1000<=asOf&&r.quantity>0):[];
   return {status:rows.length?'ready':'unavailable',nativeSymbol:instrument.id,unit:instrument.id.split('-')[0],rows,oi,note:`成交总量已与同周期收盘K线校验，排除${candidates.length-rows.length}段未匹配或未完整数据；单一交易所统计，非全市场。${interest.status==='rejected'?'持仓量不可用：'+interest.reason.message:''}`};
  }));
  if(instrument.market==='crypto')requests.push(safe('Binance',true,async()=>{
   const [base,quote]=instrument.id.split('-'),symbol=base+quote;
   const metadata=(await catalog(instrument.kind)).symbols?.find(s=>s.symbol===symbol&&s.baseAsset===base&&s.quoteAsset===quote&&s.status==='TRADING'&&(instrument.kind==='spot'||s.contractType==='PERPETUAL'));
   if(!metadata)throw Error('未找到完全匹配的现货或永续交易对，不使用近似代码替代');
   let rows,oi=[];
   if(instrument.kind==='spot')rows=parseBinanceSpotFlow(await json('https://api.binance.com/api/v3/klines',{symbol,interval:binancePeriod,endTime:String(asOf),limit:'100'}),asOf);
   else {
    const params={symbol,period:binancePeriod,endTime:String(asOf),limit:'100'};
    const [flow,interest,candles]=await Promise.allSettled([json('https://fapi.binance.com/futures/data/takerlongshortRatio',params),json('https://fapi.binance.com/futures/data/openInterestHist',params),json('https://fapi.binance.com/fapi/v1/klines',{symbol,interval:binancePeriod,endTime:String(asOf),limit:'100'})]);
    if(flow.status==='rejected')throw flow.reason;
    if(candles.status==='rejected')throw Error('主动成交完整性校验不可用：'+candles.reason.message);
    const complete=new Map(candles.value.filter(a=>+a[6]<asOf).map(a=>[+a[0]/1000,+a[5]]));
    rows=flow.value.map(a=>({start:+a.timestamp/1000,end:+a.timestamp/1000+step,buy:+a.buyVol,sell:+a.sellVol})).filter(r=>validRow(r)&&r.end*1000<=asOf);
    rows=rows.filter(r=>complete.has(r.start)&&Math.abs(r.buy+r.sell-complete.get(r.start))<=Math.max(1e-8,complete.get(r.start)*1e-6));
    if(interest.status==='fulfilled')oi=interest.value.map(a=>({time:+a.timestamp/1000,quantity:+a.sumOpenInterest,value:+a.sumOpenInterestValue})).filter(r=>r.time*1000<=asOf&&r.quantity>0);
   }
   return {status:rows.length?'ready':'unavailable',nativeSymbol:symbol,unit:base,rows,oi,note:'同类市场的跨交易所参考；不与OKX数量相加，不代表全市场'};
  }));
  result.feeds=await Promise.all(requests);return result;
 }
 return {activity};
}
