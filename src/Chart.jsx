import React,{useEffect,useLayoutEffect,useRef,useState,useMemo} from 'react';
import {createChart,CandlestickSeries,LineSeries,HistogramSeries,ColorType,LineStyle} from 'lightweight-charts';
import {calculateIndicators} from '../shared/indicators.js';
import {TrendZones} from './trend-zones.js';
const palette=['#e7c866','#a9b7ca','#b78bdf','#62b5e5'];
export function number(v,d=2){if(!Number.isFinite(v))return '—';if(Math.abs(v)>=1e8)return (v/1e8).toFixed(2)+'亿';if(Math.abs(v)>=1e4)return (v/1e4).toFixed(2)+'万';return v.toLocaleString('zh-CN',{minimumFractionDigits:d,maximumFractionDigits:d});}
export function price(v){if(!Number.isFinite(v))return '—';return v.toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:Math.abs(v)<0.01?8:Math.abs(v)<1?6:Math.abs(v)<10?4:2});}
export function timeLabel(t,full=true){if(!t)return '—';const d=new Date(t*1000+28800000).toISOString();return full?d.slice(0,10)+' '+d.slice(11,16):d.slice(11,16);}
export default function Chart({data,period,market,config,colorMode,chartKey,onOlder,onHover,action,instrument,trendZones=[]}){
 const host=useRef(),api=useRef(),latest=useRef({}),[paneLabels,setPaneLabels]=useState([]),[hover,setHover]=useState(null);
 const bars=data?.bars||[],calc=useMemo(()=>calculateIndicators(bars,config,market==='cn'?'cn':'okx'),[bars,config,market]);
 latest.current={bars,calc,onOlder,onHover,data};
 const configKey=JSON.stringify(config);const up=colorMode==='redUp'?'#ef5350':'#26a69a',down=colorMode==='redUp'?'#26a69a':'#ef5350';
 useLayoutEffect(()=>{
  if(!host.current)return;
  const chart=createChart(host.current,{autoSize:true,layout:{background:{type:ColorType.Solid,color:'#101217'},textColor:'#8995a8',fontFamily:'Cascadia Mono, Consolas, Microsoft YaHei UI, sans-serif',fontSize:11,attributionLogo:true,panes:{separatorColor:'#2a303b',separatorHoverColor:'#48536a',enableResize:true}},grid:{vertLines:{color:'#1c222c'},horzLines:{color:'#1c222c'}},crosshair:{mode:0,vertLine:{color:'#68758b',labelBackgroundColor:'#384458'},horzLine:{color:'#68758b',labelBackgroundColor:'#384458'}},rightPriceScale:{borderColor:'#2a303b',scaleMargins:{top:0.12,bottom:0.08}},timeScale:{borderColor:'#2a303b',timeVisible:!['1D','1W','1M'].includes(period),secondsVisible:false,rightOffset:6,barSpacing:7,minBarSpacing:1,shiftVisibleRangeOnNewBar:true,tickMarkFormatter:(t,type)=>{const d=timeLabel(t);return ['1D','1W','1M'].includes(period)?d.slice(2,10):type<=2?d.slice(5,10):d.slice(11);}},localization:{locale:'zh-CN',timeFormatter:t=>timeLabel(t)},handleScroll:{mouseWheel:true,pressedMouseMove:true,horzTouchDrag:true,vertTouchDrag:false},handleScale:{mouseWheel:true,pinch:true,axisPressedMouseMove:true}});
  const isTime=period==='time';
  const main=chart.addSeries(isTime?LineSeries:CandlestickSeries,isTime?{color:'#d6dee9',lineWidth:2,priceLineVisible:true}:{upColor:market==='cn'?'#101217':up,downColor:down,borderUpColor:up,borderDownColor:down,wickUpColor:up,wickDownColor:down});
  const series=[];const labels=[];let pane=0;
  const addLine=(name,index,selector,label,color,paneIndex=0)=>{
   const s=chart.addSeries(LineSeries,{color,lineWidth:1,lastValueVisible:false,priceLineVisible:false,crosshairMarkerVisible:false,priceFormat:{type:'price',precision:2,minMove:0.01}},paneIndex);series.push({s,name,index,selector});return {text:label,color,name,index,selector};
  };
  let head=[];
  if(isTime){head.push(addLine('average',0,null,'成交均价','#e7c866'));}
  else {
   for(const name of ['MA','EMA'])if(config[name].enabled)config[name].params.forEach((n,i)=>head.push(addLine(name,i,null,name+n,palette[i%4])));
   if(config.BOLL.enabled)['mid','upper','lower'].forEach((k,i)=>head.push(addLine('BOLL',0,k,['BOLL中轨','上轨','下轨'][i],palette[i])));
  }labels.push({pane:0,items:head});
  for(const name of ['VOL','MACD','KDJ','RSI']){if(!config[name].enabled)continue;pane++;const items=[];
   if(name==='VOL'){const s=chart.addSeries(HistogramSeries,{priceFormat:{type:'volume'},priceLineVisible:false,lastValueVisible:false},pane);series.push({s,name:'volume'});items.push({text:'成交量',color:'#8995a8',name:'volume'});config.VOL.params.forEach((n,i)=>items.push(addLine('VOL',i,null,'MA'+n,palette[i],pane)));}
   if(name==='MACD'){const s=chart.addSeries(HistogramSeries,{priceLineVisible:false,lastValueVisible:false},pane);series.push({s,name:'MACD',selector:'hist',hist:true});items.push({text:'MACD',color:'#8995a8',name:'MACD',selector:'hist'});items.push(addLine('MACD',0,'dif','DIF',palette[0],pane),addLine('MACD',0,'dea','DEA',palette[2],pane));}
   if(name==='KDJ')['k','d','j'].forEach((k,i)=>items.push(addLine('KDJ',0,k,k.toUpperCase(),palette[i],pane)));
   if(name==='RSI')config.RSI.params.forEach((n,i)=>items.push(addLine('RSI',i,null,'RSI'+n,palette[i],pane)));
   labels.push({pane,items});
   chart.panes()[pane].setStretchFactor(1);
  }
  chart.panes()[0].setStretchFactor(pane>2?3:4);
  let disposed=false,frame;
  function updateLabels(){if(disposed)return;const panes=chart.panes();let y=0;setPaneLabels(labels.map(l=>{const v={...l,top:y+5};y+=panes[l.pane].getHeight()+1;return v;}));}
  function scheduleLabels(){cancelAnimationFrame(frame);frame=requestAnimationFrame(updateLabels);}
  const zones=new TrendZones();main.attachPrimitive(zones);
  api.current={chart,main,series,zones,first:true,count:0};
  setHover(null);latest.current.onHover?.(null);
  chart.subscribeCrosshairMove(p=>{setHover(p.time??null);latest.current.onHover?.(p.time??null);});
  let timer;chart.timeScale().subscribeVisibleLogicalRangeChange(range=>{clearTimeout(timer);if(range&&range.from<25&&latest.current.data?.hasMore)timer=setTimeout(()=>latest.current.onOlder?.(),200);});
  const resize=new ResizeObserver(scheduleLabels);resize.observe(host.current);host.current.addEventListener('mouseup',updateLabels);scheduleLabels();
  const el=host.current;return()=>{disposed=true;cancelAnimationFrame(frame);clearTimeout(timer);resize.disconnect();el.removeEventListener('mouseup',updateLabels);chart.remove();api.current=null;};
 },[chartKey,configKey,colorMode]);
 useLayoutEffect(()=>{
  const a=api.current;if(!a||!bars.length)return;
  const {chart,main,series}=a;const visible=chart.timeScale().getVisibleRange(),logical=chart.timeScale().getVisibleLogicalRange();const following=!logical||logical.to>=a.count-2;
  const min=bars.reduce((n,b)=>Math.min(n,Math.abs(b.close)||n),Infinity),digits=market==='cn'?(instrument?.kind==='etf'?3:2):instrument?.tickSize?Math.max(0,Math.ceil(-Math.log10(instrument.tickSize))):min<0.01?8:min<1?6:min<10?4:2;
  main.applyOptions({priceFormat:{type:'price',precision:digits,minMove:10**-digits}});
  main.setData(bars.map(b=>period==='time'?{time:b.time,value:b.close}:{time:b.time,open:b.open,high:b.high,low:b.low,close:b.close}));
  for(const def of series){const points=bars.flatMap((b,i)=>{
   let value;if(def.name==='volume')value=b.volume;else if(def.name==='average')value=b.average;else if(def.selector)value=calc[def.name]?.[i]?.[def.selector];else value=calc[def.name]?.[def.index]?.[i];
   if(value==null||!Number.isFinite(value))return [{time:b.time}];
   return [{time:b.time,value,...(def.name==='volume'?{color:b.close>=b.open?up+'99':down+'99'}:def.hist?{color:value>=0?up:down}:{})}];
  });def.s.setData(points);}
  if(a.first){if(period==='time')chart.timeScale().fitContent();else chart.timeScale().setVisibleLogicalRange({from:Math.max(-1,bars.length-140),to:bars.length+5});a.first=false;}
  else if(!following&&visible)chart.timeScale().setVisibleRange(visible);
  else if(bars.length>a.count&&a.count)chart.timeScale().scrollToRealTime();
  a.count=bars.length;
 },[bars,calc,chartKey,configKey,colorMode]);
 useLayoutEffect(()=>{api.current?.zones.setZones(trendZones);},[trendZones,chartKey,configKey,colorMode]);
 useEffect(()=>{if(!api.current||!action)return;if(action.type==='fit')api.current.chart.timeScale().fitContent();else api.current.chart.timeScale().scrollToRealTime();},[action]);
 let at=bars.findIndex(b=>b.time===hover);if(at<0)at=bars.length-1;
 function legendValue(item){if(at<0)return '';const b=bars[at];const v=item.name==='volume'?b.volume:item.name==='average'?b.average:item.selector?calc[item.name]?.[at]?.[item.selector]:calc[item.name]?.[item.index]?.[at];return Number.isFinite(v)?(['volume','VOL'].includes(item.name)?number(v):price(v)):'—';}
 return <div className="chart-wrap"><div className="chart-canvas" ref={host} data-testid="chart-canvas"/>{paneLabels.map(l=><div key={l.pane} className="pane-legend" style={{top:l.top}}>{l.items.map((it,i)=><span key={i} style={{color:it.color}}>{it.text} <b>{legendValue(it)}</b></span>)}</div>)}</div>;
}
