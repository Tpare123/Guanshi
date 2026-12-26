import { chinaTime, chinaDate, normalizeBars, validateInstrument, CN_PERIODS, OKX_PERIODS } from '../shared/model.js';

const equityNames={AAPL:'苹果',MSFT:'微软',NVDA:'英伟达',TSLA:'特斯拉',AMZN:'亚马逊',GOOGL:'谷歌',META:'Meta',AMD:'AMD',COIN:'Coinbase',INTC:'英特尔',NFLX:'奈飞'};
const cnKind=(id,name='')=>/ETF/i.test(name)||/^(sh5|sz15|sz16)/.test(id)?'etf':/^(sh000|sz399|bj899)/.test(id)?'index':'stock';
export function anchorPeriod(bars,period){if(!['1W','1M'].includes(period))return bars;return normalizeBars(bars.map(b=>{const d=new Date(chinaDate(b.time)+'T00:00:00Z');if(period==='1M')d.setUTCDate(1);else d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return {...b,time:chinaTime(d.toISOString().slice(0,10))};}));}
export function parseTencentQuotes(text){
 const result=[];for(const match of text.matchAll(/v_((?:sh|sz|bj)\d{6})="([^"]*)"/g)){
  const a=match[2].split('~');if(a.length<35||!a[1]||!Number.isFinite(+a[3]))continue;
  const id=match[1];result.push({id,name:a[1],market:'cn',kind:cnKind(id,a[1]),exchange:id.slice(0,2).toUpperCase(),last:+a[3],previous:+a[4],open:+a[5],high:+a[33],low:+a[34],volume:+a[6]*100,amount:+a[37]*10000,change:+a[31],changePct:+a[32],time:chinaTime(a[30]),source:'腾讯财经',volumeUnit:'股/份'});
 }return result;
}
export function parseEastmoney(data){return normalizeBars((data?.klines||[]).map(row=>{const a=row.split(',');return {time:chinaTime(a[0]),open:+a[1],close:+a[2],high:+a[3],low:+a[4],volume:+a[5]*100,amount:+a[6]};}));}
export function parseOKX(rows,kind){return normalizeBars(rows.map(a=>({time:+a[0]/1000,open:+a[1],high:+a[2],low:+a[3],close:+a[4],volume:+(kind==='swap'?a[6]:a[5]),amount:+a[7],confirmed:a[8]==='1'})));}
export function parseSina(text){const start=text.indexOf('(['),end=text.lastIndexOf('])');if(start<0||end<0)throw Error('新浪未返回该品种的分钟K线');const rows=JSON.parse(text.slice(start+1,end+1));return normalizeBars(rows.map(a=>({time:chinaTime(a.day),open:+a.open,high:+a.high,low:+a.low,close:+a.close,volume:+a.volume,amount:+a.amount||0})));}
function result(bars,source,adjustment,hasMore,note='',extra={}){return {bars,source,actualAdjustment:adjustment,hasMore,note,fetchedAt:Date.now(),stale:false,...extra};}
function nonempty(bars){if(!bars.length)throw Error('数据源未返回该品种/周期的K线');return bars;}
export function createProviders(readText){
 const json=async url=>JSON.parse(await readText(url));
 let catalog=[],catalogAt=0;
 async function okx(path,params){const data=await json('https://www.okx.com/api/v5/'+path+'?'+new URLSearchParams(params));if(data.code!=='0')throw Error('欧易：'+(data.msg||data.code));return data.data;}
 async function instruments(force=false){
  if(!force&&catalog.length&&Date.now()-catalogAt<3600000)return catalog;
  const all=await Promise.all(['SPOT','SWAP'].map(instType=>okx('public/instruments',{instType})));
  catalog=all.flat().filter(x=>x.state==='live'&&(x.instType==='SPOT'||x.settleCcy==='USDT')).map(x=>{
   const base=x.instId.split('-')[0],market=x.instCategory==='3'?'us':'crypto',kind=x.instType==='SPOT'?'spot':'swap';
   return {id:x.instId,name:market==='us'?`${base}${equityNames[base]?' · '+equityNames[base]:''}`:kind==='spot'?`${x.baseCcy} / ${x.quoteCcy}`:`${base} 永续`,market,kind,exchange:'OKX',tickSize:+x.tickSz,instCategory:x.instCategory};
  }).filter(x=>x.market==='us'?x.kind==='swap':!x.instCategory||x.instCategory==='1');catalog.sort((a,b)=>{const score=x=>(x.id.endsWith('-USDT')?3:x.id.endsWith('-USDT-SWAP')?2:0)+(/^(BTC|ETH|SOL|AAPL|NVDA|TSLA)-/.test(x.id)?5:0);return score(b)-score(a)||a.id.localeCompare(b.id);});catalogAt=Date.now();return catalog;
 }
 async function cnQuotes(ids){const lists=[];for(let i=0;i<ids.length;i+=80)lists.push(ids.slice(i,i+80));return (await Promise.all(lists.map(a=>readText('https://qt.gtimg.cn/q='+a.join(','),'gbk').then(parseTencentQuotes)))).flat();}
 async function search(market,query,kind='all'){
  query=String(query||'').trim().slice(0,60);if(!['cn','us','crypto'].includes(market))throw Error('未知市场');
  if(market!=='cn'){const list=await instruments();const q=query.toUpperCase();return list.filter(x=>x.market===market&&(kind==='all'||x.kind===kind)&&(!q||x.id.includes(q)||x.name.toUpperCase().includes(q))).slice(0,80);}
  if(!query)return [];
  const found=[];
  if(/^(?:(?:sh|sz|bj))?\d{6}$/i.test(query)){
   const id=query.toLowerCase(),ids=id.length===8?[id]:['sh','sz','bj'].map(p=>p+id);
   const quotes=await cnQuotes(ids);found.push(...quotes.map(q=>validateInstrument(q)));
  }
  try{const text=await readText('https://smartbox.gtimg.cn/s3/?q='+encodeURIComponent(query)+'&t=all','gbk');const m=text.match(/v_hint=(".*")/s);const hint=m?JSON.parse(m[1]):'';
   for(const row of hint.split('^')){const a=row.split('~');if(!['sh','sz','bj'].includes(a[0])||!/^\d{6}$/.test(a[1]))continue;const id=a[0]+a[1],k=cnKind(id,a[2]);if(k==='stock'&&!/^(sh6|sz0|sz3|bj[489])/.test(id))continue;found.push({id,name:a[2],market:'cn',kind:k,exchange:a[0].toUpperCase()});}
  }catch(e){if(!found.length)throw e;}
  return [...new Map(found.map(x=>[x.id,x])).values()].slice(0,50);
 }
 async function quotes(items){
  items=items.map(x=>validateInstrument(x));const out=[],cn=items.filter(x=>x.market==='cn');if(cn.length)out.push(...await cnQuotes(cn.map(x=>x.id)));
  const other=items.filter(x=>x.market!=='cn');
  if(other.length){const types=[...new Set(other.map(x=>x.kind==='spot'?'SPOT':'SWAP'))];const rows=(await Promise.all(types.map(instType=>okx('market/tickers',{instType})))).flat(),map=new Map(rows.map(x=>[x.instId,x]));
   for(const item of other){const r=map.get(item.id);if(!r)continue;out.push({...item,last:+r.last,previous:+r.open24h,change:+r.last-r.open24h,changePct:+r.open24h?(+r.last/r.open24h-1)*100:0,open:+r.open24h,high:+r.high24h,low:+r.low24h,volume:+(item.kind==='swap'?r.volCcy24h:r.vol24h),amount:item.kind==='spot'?+r.volCcy24h:null,time:+r.ts/1000,source:'OKX',volumeUnit:item.id.split('-')[0]});}
  }return {quotes:out,fetchedAt:Date.now()};
 }
 async function cnEastmoney(item,period,adjustment,before){
  const klt={'1m':1,'5m':5,'15m':15,'30m':30,'60m':60,'1D':101,'1W':102,'1M':103}[period];
  const secid=(item.id.startsWith('sh')?'1.':'0.')+item.id.slice(2),end=before?chinaDate(before).replaceAll('-',''):'20500101';
  // Date-bounded requests keep long daily histories paginatable; intraday endpoints have their own retention windows.
  const params={secid,klt,fqt:{none:0,qfq:1,hfq:2}[adjustment],beg:0,end,lmt:100000,fields1:'f1,f2,f3,f4,f5,f6',fields2:'f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61'};
  const data=await json('https://push2his.eastmoney.com/api/qt/stock/kline/get?'+new URLSearchParams(params));
  const full=nonempty(anchorPeriod(parseEastmoney(data.data),period));const filtered=before?full.filter(b=>b.time<before):full;
  const bars=filtered.slice(-600);return result(bars,'东方财富',adjustment,filtered.length>600,period.endsWith('m')?'分钟历史受免费源保留范围限制；分钟线不复权':'', {totalAvailable:data.data?.dktotal});
 }
 async function cnTencent(item,period,adjustment,before){
  const daily=['1D','1W','1M'].includes(period),p={'1D':'day','1W':'week','1M':'month'}[period]||'m'+parseInt(period),adj=adjustment==='none'?'':adjustment;
  const url=daily?'https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param='+[item.id,p,'',before?chinaDate(before-1):'',640,adj].join(','):'https://ifzq.gtimg.cn/appstock/app/kline/mkline?param='+[item.id,p,'',1023].join(',');
  const data=(await json(url)).data?.[item.id];let rows=data?.[adj+p];let actual=adjustment;
  if(!rows?.length){rows=data?.[p];actual='none';}
  const full=nonempty(anchorPeriod(normalizeBars((rows||[]).map(a=>({time:chinaTime(a[0]),open:+a[1],close:+a[2],high:+a[3],low:+a[4],volume:+a[5]*100}))),period));
  if(item.id.startsWith('bj')&&full.length<2)throw Error('腾讯该北交所品种历史不足');
  const bars=before?full.filter(b=>b.time<before):full;
  return result(bars,'腾讯财经',actual,daily&&bars.length>=600,actual!==adjustment?'该源未提供所选复权，当前显示不复权':daily?'':'分钟历史受数据源范围限制；分钟线不复权');
 }
 async function cnSina(item,period,before){
  const full=nonempty(parseSina(await readText('https://quotes.sina.cn/cn/api/jsonp_v2.php/var%20_data=/CN_MarketDataService.getKLineData?'+new URLSearchParams({symbol:item.id,scale:parseInt(period),ma:'no',datalen:1970}))));
  const filtered=before?full.filter(b=>b.time<before):full;
  return result(filtered.slice(-600),'新浪财经','none',filtered.length>600,'分钟历史受免费源保留范围限制；分钟线不复权');
 }
 async function cnTimeline(item){
  const data=(await json('https://web.ifzq.gtimg.cn/appstock/app/minute/query?code='+item.id)).data?.[item.id];const day=data?.data?.date;
  let prevVol=0;const bars=(data?.data?.data||[]).map(row=>{const a=row.split(' '),cum=+a[2]*100,volume=Math.max(0,cum-prevVol);prevVol=cum;const amount=Number(a[3]);return {time:chinaTime(day+a[0]),open:+a[1],close:+a[1],high:+a[1],low:+a[1],volume,...(Number.isFinite(amount)?{amount}:{}),...(item.kind!=='index'&&Number.isFinite(amount)&&cum>0?{average:amount/cum}:{})};});
  return result(nonempty(normalizeBars(bars)),'腾讯财经','none',false,bars.some(b=>b.average!==undefined)?'当日分时；白线为成交价，黄线为成交均价':'当日分时；该源未提供可比成交均价，仅显示价格线', {previous:+data?.qt?.[item.id]?.[4]});
 }
 async function candles(req){
  const item=validateInstrument(req.instrument);const {period,before}=req;const adjustment=item.market==='cn'&&item.kind!=='index'&&['1D','1W','1M'].includes(period)?req.adjustment||'qfq':'none';
  if(!(item.market==='cn'?CN_PERIODS:OKX_PERIODS).includes(period))throw Error('不支持的周期');if(before!==undefined&&(!Number.isFinite(before)||before<0))throw Error('无效的历史游标');
  if(item.market!=='cn'){
   const bar=period==='time'?'1m':period==='1D'?'1D':period==='1W'?'1W':period==='1M'?'1M':period;
   const params={instId:item.id,bar,limit:'300',...(before?{after:String(Math.floor(before*1000))}:{})};
   let bars=parseOKX(await okx(before?'market/history-candles':'market/candles',params),item.kind);
   if(before)bars=bars.filter(b=>b.time<before);else nonempty(bars);
   if(period==='time'){const today=chinaDate(Date.now()/1000);let attempts=0;while(bars.length&&chinaDate(bars[0].time)===today&&attempts++<5){const older=parseOKX(await okx('market/history-candles',{instId:item.id,bar:'1m',limit:'300',after:String(bars[0].time*1000)}),item.kind).filter(b=>b.time<bars[0].time);if(!older.length)break;bars=[...older,...bars];}bars=bars.filter(b=>chinaDate(b.time)===today);let v=0,a=0;bars=bars.map(b=>{v+=b.volume;a+=b.amount;return {...b,average:v?a/v:b.close};});}
   return result(bars,'OKX','none',period!=='time'&&bars.length>=299,period==='time'?'北京时间当日分时，使用1分钟成交收盘价':'成交价K线；日/周/月按欧易 UTC+8 周期划分');
  }
  if(period==='time')return cnTimeline(item);
  const errors=[];const sources=req.source?[req.source]:['1D','1W','1M'].includes(period)?['东方财富','腾讯财经']:['新浪财经','东方财富','腾讯财经'];
  for(const source of sources){try{return await (source==='东方财富'?cnEastmoney(item,period,adjustment,before):source==='新浪财经'?cnSina(item,period,before):cnTencent(item,period,adjustment,before));}catch(e){errors.push(source+'：'+e.message);}}
  throw Error(errors.join('；'));
 }
 return {search,quotes,candles,instruments};
}
