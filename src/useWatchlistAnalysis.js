import {useEffect,useRef,useState} from 'react';import {buildWatchlistTasks,runWatchlistQueue} from '../shared/watchlist-analysis.js';import {normalizeBars} from '../shared/model.js';import {sameBasis} from '../shared/trend-input.js';
const aborted=signal=>{if(signal.aborted)throw Error('已取消');};
export default function useWatchlistAnalysis(bridge,fees){
 const [state,setState]=useState({rows:[],running:false,startedAt:0,total:0}),run=useRef(null),generation=useRef(0);
 const feeKey=JSON.stringify(fees);
 useEffect(()=>{
  setState({rows:[],running:false,startedAt:0,total:0});
  return ()=>{run.current?.abort();generation.current++;};
 },[feeKey]);
 function cancel(){run.current?.abort();generation.current++;setState(s=>({...s,running:false,cancelled:true,rows:s.rows.map(r=>['pending','running'].includes(r.status)?{...r,status:'cancelled'}:r)}));}
 async function start(settings){
  run.current?.abort();const controller=new AbortController(),signal=controller.signal,id=++generation.current;run.current=controller;const jobs=buildWatchlistTasks(settings),startedAt=Date.now();
  setState({rows:jobs.map(t=>({...t,status:'pending'})),running:true,startedAt,total:jobs.length,cancelled:false});
  const catalog=jobs.some(t=>t.instrument.market!=='cn')?bridge.catalog().catch(()=>[]):Promise.resolve([]);
  const analyze=async job=>{
   aborted(signal);const {instrument,period,adjustment}=job;
   const [current,quotes]=await Promise.all([bridge.candles({instrument,period,adjustment}),bridge.quotes([instrument]).catch(()=>({quotes:[]}))]);aborted(signal);const asOf=Date.now();if(!current?.bars?.length)throw Error('未取得K线');
   const stale=!!current.stale||!navigator.onLine||!current.fetchedAt||asOf-current.fetchedAt>15000,quoteTime=quotes.quotes?.find(q=>q.id===instrument.id)?.time;
   const activityRequest=bridge.analysisActivity({instrument,period,asOf}).catch(e=>({feeds:[],notes:['外部成交数据不可用：'+e.message]}));
   const kolRequest=instrument.kind==='swap'&&bridge.kolAuto?bridge.kolAuto({instrument}).catch(e=>({traders:[],error:e.message})):Promise.resolve(null);
   const dp=['5m','15m','1H','4H','1D'].includes(period)?period:period.endsWith('m')?'5m':period.endsWith('H')?'1H':'1D';
   const derivativesRequest=instrument.kind==='swap'&&bridge.contractData?bridge.contractData({instrument,period:dp,asOf}).catch(e=>({error:e.message})):Promise.resolve(null);
   let bars=normalizeBars(current.bars).slice(-6000),more=current.hasMore,historyNote='';
   while(!stale&&more&&bars.length<6000){aborted(signal);try{const before=bars[0].time,r=await bridge.analysisHistory({instrument,period,adjustment,source:current.source,before});aborted(signal);if(r.stale||!sameBasis(current,r))throw Error('历史来源或复权口径不一致');const older=r.bars.filter(b=>b.time<before);if(!older.length)break;bars=normalizeBars([...older,...bars]).slice(-6000);more=r.hasMore;if(more)await new Promise(resolve=>setTimeout(resolve,350));}catch(e){aborted(signal);historyNote='历史补充未完成：'+e.message;break;}}
   const [activity,kolSnapshot,derivatives,items]=await Promise.all([activityRequest,kolRequest,derivativesRequest,catalog]);aborted(signal);
   const tickSize=instrument.market==='cn'?(instrument.kind==='etf'?.001:.01):items.find(i=>i.id===instrument.id&&i.market===instrument.market&&i.kind===instrument.kind)?.tickSize;
   const input={fees:settings.fees,bars,market:instrument.market,instrumentId:instrument.id,kind:instrument.kind,period,source:current.source,actualAdjustment:current.actualAdjustment,asOf,quoteTime,fetchedAt:current.fetchedAt,stale,activity,kolSnapshot,derivatives,tickSize};
   const result=await new Promise((resolve,reject)=>{const worker=new Worker(new URL('./watchlist.worker.js',import.meta.url),{type:'module'});const stop=()=>{worker.terminate();signal.removeEventListener('abort',abort);},abort=()=>{stop();reject(Error('已取消'));};signal.addEventListener('abort',abort,{once:true});worker.onmessage=({data})=>{stop();data.error?reject(Error(data.error)):resolve(data.result);};worker.onerror=e=>{stop();reject(Error(e.message));};worker.postMessage(input);});
   return {result,asOf,completedAt:Date.now(),stale,source:current.source,actualAdjustment:current.actualAdjustment,barCount:bars.length,notes:[historyNote,...(activity.notes||[]),kolSnapshot?.error?'KOL不可用：'+kolSnapshot.error:'',derivatives?.error?'合约数据不可用：'+derivatives.error:''].filter(Boolean)};
  };
  await runWatchlistQueue(jobs,analyze,{signal,concurrency:2,onUpdate:row=>{if(generation.current===id)setState(s=>({...s,rows:s.rows.map(r=>r.key===row.key?row:r)}));}});
  if(generation.current===id)setState(s=>({...s,running:false,completedAt:Date.now()}));
 }
 return {...state,start,cancel,completed:state.rows.filter(r=>['done','failed'].includes(r.status)).length};
}
