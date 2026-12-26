import React,{useEffect,useRef,useState} from 'react';
import {SOURCES,GROUPS} from '../shared/source-policy.js';
import './sources.css';

const labels={okx:'欧易 · 美股与虚拟币',daily:'A 股 · 日、周、月线',minute:'A 股 · 分钟线',time:'A 股 · 分时'};
function probeStream(done){
 const start=performance.now();
 const ws=new WebSocket('wss://ws.okx.com/ws/v5/business');
 let finished=false;
 function finish(result){
  if(finished)return;
  finished=true;clearTimeout(timer);ws.close();
  if(result)done(result);
 }
 const timer=setTimeout(()=>finish({detail:'等待推送超时'}),7000);
 ws.onopen=()=>ws.send(JSON.stringify({op:'subscribe',args:[{instId:'BTC-USDT-SWAP',channel:'candle1m'}]}));
 ws.onmessage=e=>{
  try{
   const r=JSON.parse(e.data);
   if(r.event==='error')finish({detail:'订阅失败'});
   if(r.arg?.instId==='BTC-USDT-SWAP'&&r.arg.channel==='candle1m'&&+r.data?.[0]?.[4]>0)
    finish({ok:true,ms:Math.round(performance.now()-start),detail:'BTC 首条 K 线'});
  }catch{}
 };
 ws.onerror=ws.onclose=()=>finish({detail:'推送连接失败'});
 return ()=>finish(null);
}

export function useSources(bridge){
 const [snapshot,set]=useState(null),[stream,setStream]=useState(null),[run,tick]=useState(0);
 useEffect(()=>{
  if(!bridge.sourceStatus)return;
  let listening=true,updated=false;
  const stop=bridge.onSources(value=>{updated=true;set(value);});
  bridge.sourceStatus().then(value=>{if(listening&&!updated)set(value);}).catch(()=>{});
  return ()=>{listening=false;stop();};
 },[bridge]);
 useEffect(()=>{
  if(!bridge.sourceStatus)return;
  setStream(null);
  return probeStream(setStream);
 },[bridge,run]);
 return {snapshot,stream,async test(){tick(n=>n+1);await bridge.testSources();}};
}
export function SourcePanel({bridge,info,onApplied,explicit}){
 const {snapshot:s,stream}=info;
 const [limit,setLimit]=useState(String(s?.limit||2000)),[pending,setPending]=useState(false),[message,setMessage]=useState('');
 const valid=Number.isInteger(+limit)&&+limit>=300&&+limit<=6000;
 const edited=+limit!==s?.limit;
 const input=useRef(null);
 if(!s)return <p>正在读取数据源状态…</p>;
 async function choose(group,id){
  if(!valid){input.current?.focus();return;}
  setPending(true);
  try{
   await bridge.selectSource({group,id,limit:+limit});
   if(group)onApplied(group);
   setMessage(group?'已切换并保存。若请求失败，将尝试同组其他线路。':'已保存阈值，下次测速生效。');
  }catch(e){setMessage(e.message);}finally{setPending(false);}
 }
 async function test(){
  setMessage('');setPending(true);
  try{if(edited)await bridge.selectSource({limit:+limit});await info.test();}
  catch(e){setMessage(e.message);}finally{setPending(false);}
 }
 const failed=s.rows.okx?.every(r=>!r.ok);
 return <div className="src-panel">
  <div className="src-actions">
   <button className="primary-button" data-testid="test-sources" disabled={s.busy||pending||!valid} onClick={test}>{s.busy?'正在测速…':'全部测速'}</button>
   <span>{s.checkedAt?'上次 '+new Date(s.checkedAt).toLocaleTimeString('zh-CN',{hour12:false}):'首次检测中'}</span>
   <label>高延迟阈值 <input ref={input} type="number" min="300" max="6000" aria-label="高延迟阈值" value={limit} onChange={e=>setLimit(e.target.value)}/> ms</label>
   <button className="src-save" disabled={!valid||!edited||pending} onClick={()=>choose()}>保存阈值</button>
  </div>
  <p>每次启动自动测速。保留上次正常的线路，超过阈值或不可用时改选同组最快的可用源。点击线路可手动切换并记忆。</p>
  {!valid?<p role="alert">请输入 300 至 6000 之间的整数。</p>:message&&<p role="status">{message}</p>}
  {failed&&<p role="alert">欧易当前没有通过测试的接口。请检查本机网络或在软件设置中核对代理。缓存无法提供实时行情。</p>}
  {GROUPS.map(g=><section key={g} data-testid={'sources-'+g}>
   <h3>{labels[g]}<small>{s.busy?'检测中…':s.reasons[g]}</small></h3>
   {SOURCES[g].map(route=>{
    const r=s.rows[g]?.find(x=>x.id===route.id),active=s.choices[g]===route.id;
    return <button key={route.id} className="src-row" aria-pressed={active} data-testid={'route-'+g+'-'+route.id} disabled={pending||!valid} onClick={()=>choose(g,route.id)}>
     <i/><span>{route.label}{route.host&&<small>{route.host}</small>}</span>
     <span className="src-detail">{r?.detail||'等待检测'}</span>
     <b className={!r?'':!r.ok?'bad':r.ms>s.limit?'slow':'good'}>{r?(r.ok?r.ms+' ms':'不可用'):'—'}</b>
    </button>;
   })}
   {g==='okx'&&<>
    <div className="src-ws"><span>实时推送 · WebSocket</span>
    <span>{stream?.detail||'等待首条推送'}</span>
    <b className={stream?.ok?'good':'slow'}>{stream?.ok?stream.ms+' ms':stream?'轮询备用':'—'}</b></div>
    <p>直连独立于代理。当前网络使用{explicit?'已配置的应用代理':'系统网络设置'}。测速显示两个合约取回有效 K 线的较慢耗时。推送使用欧易单独的官方通道，无法推送时按秒轮询。当前网络若已启用代理，测速通过仅说明该路径可用。</p>
   </>}
  </section>)}
  <p>A 股实时快照和分时采用腾讯财经。K 线按周期独立切换，个别标的或复权方式可能不受支持。测速是本次请求耗时，不代表交易所行情延时。</p>
 </div>;
}