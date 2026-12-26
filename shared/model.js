import {normalizeFees} from './fees.js';
import {validateKolSelection} from './kol.js';
import {sanitizeFx} from './fx.js';
export const MARKETS = ['cn', 'us', 'crypto'];
export const CN_PERIODS = ['time', '1m', '5m', '15m', '30m', '60m', '1D', '1W', '1M'];
export const OKX_PERIODS = ['time', '1m', '3m', '5m', '15m', '30m', '1H', '2H', '4H', '6H', '12H', '1D', '1W', '1M'];
export const PERIOD_LABELS = {time:'分时', '1m':'1分','3m':'3分','5m':'5分','15m':'15分','30m':'30分','60m':'60分','1H':'1小时','2H':'2小时','4H':'4小时','6H':'6小时','12H':'12小时','1D':'日K','1W':'周K','1M':'月K'};
export const DEFAULT_INDICATORS = {
  MA:{enabled:true,params:[5,10,20,60]}, EMA:{enabled:false,params:[12,26]}, BOLL:{enabled:false,params:[20,2]},
  VOL:{enabled:true,params:[5,10]}, MACD:{enabled:true,params:[12,26,9]}, KDJ:{enabled:false,params:[9,3,3]}, RSI:{enabled:false,params:[6,12,24]}
};
export const DEFAULT_WATCHLISTS = {
 cn:[{id:'sh000001',name:'上证指数',kind:'index'},{id:'sz399001',name:'深证成指',kind:'index'},{id:'sh600519',name:'贵州茅台',kind:'stock'},{id:'sz000001',name:'平安银行',kind:'stock'},{id:'sh510300',name:'沪深300ETF',kind:'etf'},{id:'bj920002',name:'万达轴承',kind:'stock'}].map(x=>({...x,market:'cn',exchange:x.id.slice(0,2).toUpperCase()})),
 us:[{id:'AAPL-USDT-SWAP',name:'AAPL'},{id:'NVDA-USDT-SWAP',name:'NVDA'},{id:'TSLA-USDT-SWAP',name:'TSLA'}].map(x=>({...x,market:'us',kind:'swap',exchange:'OKX'})),
 crypto:[{id:'BTC-USDT',name:'BTC / USDT',kind:'spot'},{id:'ETH-USDT',name:'ETH / USDT',kind:'spot'},{id:'BTC-USDT-SWAP',name:'BTC 永续',kind:'swap'}].map(x=>({...x,market:'crypto',exchange:'OKX'}))
};
export function defaultState(){return {version:1,market:'cn',watchlists:structuredClone(DEFAULT_WATCHLISTS),views:Object.fromEntries(MARKETS.map(m=>[m,{selected:DEFAULT_WATCHLISTS[m][0],period:m==='cn'?'1D':'1H',adjustment:'qfq',indicators:structuredClone(DEFAULT_INDICATORS)}])),colors:{cn:'redUp',us:'greenUp',crypto:'greenUp'},fees:normalizeFees(),analysis:{visible:true,zones:false},proxy:''};}
export function validateInstrument(v, market){
 if(!v || !MARKETS.includes(v.market) || (market && v.market!==market) || typeof v.name!=='string' || v.name.length>100) throw Error('无效的自选标的');
 if(v.market==='cn' ? !/^(sh|sz|bj)\d{6}$/.test(v.id) : !/^[A-Z0-9][A-Z0-9.-]{0,35}-[A-Z0-9]{2,12}(-SWAP)?$/.test(v.id)) throw Error('无效的行情代码');
 if(!['stock','index','etf','spot','swap'].includes(v.kind)) throw Error('无效的品种类型');
 return {id:v.id,market:v.market,name:v.name,kind:v.kind,exchange:String(v.exchange||'').slice(0,10),...(Number(v.tickSize)>0?{tickSize:Number(v.tickSize)}:{})};
}
export function validateWatchlists(input){
 if(!input || typeof input!=='object') throw Error('备份中没有自选列表');
 const result={}; for(const m of MARKETS){ if(!Array.isArray(input[m])||input[m].length>500) throw Error('每个市场最多保存500个自选'); const seen=new Set(); result[m]=input[m].map(x=>validateInstrument(x,m)).filter(x=>!seen.has(x.id)&&seen.add(x.id)); } return result;
}
export function validateIndicators(input){
 const result=structuredClone(DEFAULT_INDICATORS);
 for(const [name,base] of Object.entries(result)){
  const v=input?.[name]; if(!v)continue;
  if(typeof v.enabled!=='boolean'||!Array.isArray(v.params)||v.params.length!==base.params.length||v.params.some((n,i)=>!Number.isFinite(n)||n<1||n>500||(name!=='BOLL'||i!==1)&&!Number.isInteger(n)))throw Error(`${name} 参数应为1—500的有效数值`);
  result[name]={enabled:v.enabled,params:[...v.params]};
 }
 if(result.MACD.params[0]>=result.MACD.params[1])throw Error('MACD短周期必须小于长周期');
 return result;
}
export function sanitizeState(s){
 const d=defaultState(); if(!s || s.version!==1)throw Error('不支持的设置版本');
 d.watchlists=validateWatchlists(s.watchlists); d.market=MARKETS.includes(s.market)?s.market:'cn';
 for(const m of MARKETS){const v=s.views?.[m];if(v){ d.views[m]={selected:v.selected?validateInstrument(v.selected,m):null,period:(m==='cn'?CN_PERIODS:OKX_PERIODS).includes(v.period)?v.period:d.views[m].period,adjustment:['none','qfq','hfq'].includes(v.adjustment)?v.adjustment:'qfq',indicators:validateIndicators(v.indicators)}; }d.colors[m]=s.colors?.[m]==='redUp'?'redUp':s.colors?.[m]==='greenUp'?'greenUp':d.colors[m];}
 if(s.proxy && !/^(https?|socks5):\/\/(localhost|127\.0\.0\.1|[a-zA-Z0-9.-]+):\d{2,5}$/.test(s.proxy))throw Error('代理格式应为 http://地址:端口 或 socks5://地址:端口');
 d.fees=normalizeFees(s.fees);
 d.analysis={visible:s.analysis?.visible!==false,zones:s.analysis?.zones===true};
 d.kol={traders:validateKolSelection(s.kol?.traders||[])};
 d.fx=sanitizeFx(s.fx);d.proxy=s.proxy||''; return d;
}
export function chinaTime(value){
 let s=String(value);if(/^\d{8,14}$/.test(s))s=`${s.slice(0,4)}-${s.slice(4,6)}-${s.slice(6,8)}${s.length>8?'T'+s.slice(8,10)+':'+s.slice(10,12)+':'+(s.slice(12,14)||'00'):'T00:00:00'}`;
 else s=s.replace(' ','T')+(s.length===10?'T00:00:00':'');
 return Date.parse(s+'+08:00')/1000;
}
export function chinaDate(time){return new Date(time*1000+8*3600000).toISOString().slice(0,10);}
export function normalizeBars(bars){
 const map=new Map();for(const b of bars){if([b.time,b.open,b.high,b.low,b.close,b.volume].every(Number.isFinite)&&b.time>0&&b.high>=Math.max(b.open,b.close,b.low)-1e-7&&b.low<=Math.min(b.open,b.close)+1e-7&&b.volume>=0)map.set(b.time,b);}return [...map.values()].sort((a,b)=>a.time-b.time);
}
export function mergeBars(oldBars,newBars){return normalizeBars([...oldBars,...newBars]);}
export function cacheKey(instrument,period,adjustment){
 // Windows filenames are case-insensitive: 1m (minute) and 1M (month) must never share a file.
 const unit={m:'minute',H:'hour',D:'day',W:'week',M:'month'}[period.at(-1)];const interval=period==='time'?'intraday':`${unit}-${parseInt(period)}`;
 return `${instrument.market}_${instrument.id}_${interval}_${adjustment}`;
}
export function validateCandleRequest(req){
 if(!req||typeof req!=='object')throw Error('无效的行情请求');const instrument=validateInstrument(req.instrument);
 if(!(instrument.market==='cn'?CN_PERIODS:OKX_PERIODS).includes(req.period))throw Error('不支持的周期');
 if(!['none','qfq','hfq'].includes(req.adjustment||'none'))throw Error('无效的复权方式');
 if(req.before!==undefined&&(!Number.isFinite(req.before)||req.before<=0))throw Error('无效的历史游标');
 return {instrument,period:req.period,adjustment:req.adjustment||'none',...(req.before!==undefined?{before:req.before}:{})};
}
