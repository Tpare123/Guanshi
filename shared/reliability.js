import {chinaDate,normalizeBars} from './model.js';
import {periodSeconds} from './volume-analysis.js';

export function bucketEnd(time,period){
 if(!period.endsWith('M'))return time+periodSeconds(period);
 const d=new Date((time+28800)*1000);
 d.setUTCMonth(d.getUTCMonth()+parseInt(period));
 return d.getTime()/1000-28800;
}
export function snapshotBars(input){
 const {market,period,source,asOf}=input;
 const endStamped=market==='cn'&&period.endsWith('m')&&['新浪财经','东方财富'].includes(source);
 const cutoff=asOf?asOf/1000:Infinity;
 return normalizeBars(input.bars).filter(b=>b.low>0&&
  (endStamped?b.time-periodSeconds(period)<cutoff:b.time<=cutoff)).slice(-6000);
}
export function dataIssue(input,bars,closed){
 if(input.stale)return '行情为缓存或连接异常，请恢复后重新分析';
 const last=bars.at(-1);
 if(!last)return '没有有效的价格数据';
 if(!input.asOf)return '';
 const now=input.asOf/1000;
 if(input.market==='cn'){
  if(input.quoteTime>now+5)return '报价时间异常';
  if(!['1W','1M'].includes(input.period)&&input.quoteTime&&chinaDate(input.quoteTime)>chinaDate(last.time))return 'K 线落后于当日报价';
  return '';
 }
 if(bars.slice(-61,-1).some(b=>b.confirmed!==true))return '近期 K 线缺少收盘确认';
 const end=bucketEnd(last.time,input.period);
 if(closed.at(-1)?.time!==last.time&&now>end+5)return '末根 K 线已过期且未确认收盘';
 if(now>end+15)return '价格快照缺少当前周期，请重新获取行情';
 return '';
}
export function sessionIssue({market,asOf,quoteTime,period},last){
 if(market!=='cn'||!asOf)return '';
 const now=asOf/1000,d=new Date(asOf+28800000),m=d.getUTCHours()*60+d.getUTCMinutes();
 if([0,6].includes(d.getUTCDay())||!((m>=570&&m<690)||(m>=780&&m<900)))return '非 A 股连续交易时段，仅展示趋势';
 if(!quoteTime||Math.abs(now-quoteTime)>90||!last)return '缺少新鲜的交易时报价，请核对休市或停牌状态';
 if(period.endsWith('m')&&now-last.time>periodSeconds(period)+60)return '分时 K 线滞后';
 return '';
}
export function withhold(forecast,reason){
 if(forecast.direction==='insufficient')return forecast;
 return {...forecast,direction:'unclear',quality:'暂缓判断',summary:reason,reasons:[...forecast.reasons,reason]};
}
// A signed efficiency ratio separates sustained movement from a noisy round trip.
export function screenTrend(forecast,price,bars,p){
 const sign=forecast.direction==='up'?1:forecast.direction==='down'?-1:0;
 if(!sign)return forecast;
 if(price.votes[2]===-sign)return withhold(forecast,'已确认的高低点结构与均线方向相反');
 const path=bars.slice(-p.fast-1),last=path.at(-1).close;
 if(sign*(last-price.slow)<=0)return withhold(forecast,'价格未站在慢均线的趋势一侧');
 const length=path.slice(1).reduce((s,b,i)=>s+Math.abs(b.close-path[i].close),0);
 const efficiency=length?sign*(last-path[0].close)/length:0;
 const message='近 '+p.fast+' 根顺向净位移占总波动 '+(efficiency*100).toFixed(1)+'%';
 if(efficiency<.2)return withhold(forecast,message+'，低于 20%');
 return {...forecast,reasons:[...forecast.reasons,message]};
}
