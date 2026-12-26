import {useEffect,useRef,useState} from 'react';
import {analysisBars,sameBasis} from '../shared/trend-input.js';
import {normalizeBars} from '../shared/model.js';

export default function useTrendAnalysis({enabled,key,fees,instrument,period,adjustment,data,quoteTime,live}){
 const [snapshot,setSnapshot]=useState(null),task=useRef(0),worker=useRef(null),historyCache=useRef(new Map());
 const effectivePeriod=period==='time'?'1m':period,isCnTime=instrument?.market==='cn'&&period==='time';
 const context=`${key}|${JSON.stringify(fees)}|${data?.source}|${data?.actualAdjustment}`;
 const latest=useRef();latest.current={context,enabled};
 useEffect(()=>{
  setSnapshot(s=>s?.context!==context?null:!enabled&&s?.busy?{...s,busy:false,historyStatus:'idle',error:'分析已取消，点击“刷新分析”重新计算'}:s);
  return()=>{task.current++;worker.current?.terminate();worker.current=null;};
 },[context,enabled]);
 async function refresh(){
  if(!enabled)return;
  const id=++task.current;worker.current?.terminate();worker.current=null;
  const active=()=>task.current===id&&latest.current.context===context&&latest.current.enabled;
  const capturedAt=Date.now();
  const publish=patch=>{if(active())setSnapshot(s=>({...s,...patch,context,version:id}));};
  setSnapshot({context,version:id,busy:true,result:null,status:'正在读取本次分析快照',historyStatus:'loading',barCount:0,capturedAt});
  try{
   // Freeze the complete chart candle at the click, even while loading history.
   const current=isCnTime?await window.marketDesk.candles({instrument,period:'1m',adjustment:'none'}):structuredClone(data);
   if(!active())return;
   if(!current?.bars?.length)throw Error('行情尚未加载，请稍后点击“刷新分析”');
   const activityRequest=window.marketDesk.analysisActivity({instrument,period:effectivePeriod,asOf:capturedAt}).catch(error=>({feeds:[],notes:['外部统计不可用：'+error.message]}));
   const kolRequest=instrument.kind==='swap'&&window.marketDesk.kolAuto?window.marketDesk.kolAuto({instrument}).catch(error=>({traders:[],error:error.message})):Promise.resolve({traders:[]});
   const derivativePeriod=['5m','15m','1H','4H','1D'].includes(effectivePeriod)?effectivePeriod:effectivePeriod.endsWith('m')?'5m':effectivePeriod.endsWith('H')?'1H':'1D';
   const derivativeRequest=instrument.kind==='swap'&&window.marketDesk.contractData?window.marketDesk.contractData({instrument,period:derivativePeriod,asOf:capturedAt}).catch(error=>({error:error.message})):Promise.resolve(null);
   const tickRequest=instrument.market==='cn'?Promise.resolve(instrument.kind==='etf'?.001:.01):window.marketDesk.catalog().then(items=>items.find(i=>i.id===instrument.id&&i.market===instrument.market&&i.kind===instrument.kind)?.tickSize).catch(()=>null);
   const receiveTime=isCnTime?current.fetchedAt:Math.max(current.fetchedAt||0,live?.receivedAt||0);
   const stale=!navigator.onLine||current.stale||!receiveTime||capturedAt-receiveTime>15000;
   const basisKey=`${key}|${current.source}|${current.actualAdjustment}`;
   let bars=analysisBars(current,historyCache.current.get(basisKey)),hasMore=current.hasMore||period==='time'&&!isCnTime,note='';
   publish({source:current.source,actualAdjustment:current.actualAdjustment,receiveTime,stale,status:stale?'手动快照 · 缓存数据':'手动快照 · 不自动更新',barCount:bars.length});
   while(!stale&&hasMore&&bars.length<6000){
    const before=bars[0].time;
    try{
     const response=await window.marketDesk.analysisHistory({instrument,period:effectivePeriod,adjustment,source:current.source,before});
     if(!active())return;
     if(response.stale||!sameBasis(current,response))throw Error('历史来源或复权口径不一致');
     const older=response.bars.filter(b=>b.time<before);if(!older.length){note='已到数据源可用历史边界';break;}
     bars=normalizeBars([...older,...bars]).slice(-6000);hasMore=response.hasMore;
     historyCache.current.set(basisKey,{...current,bars});
     if(historyCache.current.size>4)historyCache.current.delete(historyCache.current.keys().next().value);
     publish({barCount:bars.length});
     if(hasMore&&bars.length<6000)await new Promise(resolve=>setTimeout(resolve,350));
     if(!active())return;
    }catch(error){note='历史补充未完成：'+error.message;break;}
   }
   if(!active())return;
   const activity=await activityRequest;if(!active())return;publish({activity});
   const tickSize=await tickRequest;if(!active())return;
   const kolSnapshot=await kolRequest;if(!active())return;publish({kolSnapshot});
   const derivatives=await derivativeRequest;if(!active())return;
   publish({historyStatus:'done',historyNote:note,barCount:bars.length});
   const instance=new Worker(new URL('./trend.worker.js',import.meta.url),{type:'module'});worker.current=instance;const start=performance.now();
   instance.onmessage=({data:answer})=>{
    if(active())publish({...answer,busy:false,updatedAt:Date.now(),latencyMs:performance.now()-start});
    instance.terminate();if(worker.current===instance)worker.current=null;
   };
   instance.onerror=event=>{publish({busy:false,error:event.message});instance.terminate();if(worker.current===instance)worker.current=null;};
   instance.postMessage({id,scope:context,version:id,input:{fees,bars,market:instrument.market,instrumentId:instrument.id,kind:instrument.kind,period:effectivePeriod,source:current.source,actualAdjustment:current.actualAdjustment,quoteTime,fetchedAt:current.fetchedAt,asOf:capturedAt,activity,tickSize,stale,kolSnapshot,derivatives}});
  }catch(error){publish({busy:false,historyStatus:'done',error:error.message});}
 }
 const saved=snapshot?.context===context?snapshot:null;
 return {status:'等待手动刷新',historyStatus:'idle',barCount:0,...saved,scope:context,period:effectivePeriod,isTimeline:period==='time',isCnTime,refresh};
}
