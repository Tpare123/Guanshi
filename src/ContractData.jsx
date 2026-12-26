import React,{useEffect,useState} from 'react';import {number,timeLabel} from './Chart.jsx';
function Metric({title,data,fields,mode='line',note,sharedScale=false}){
 const [hover,setHover]=useState(null),rows=data?.rows||[],idx=hover==null?rows.length-1:Math.min(hover,rows.length-1),point=rows[idx];
 const scales=fields.map(f=>{const v=sharedScale?rows.flatMap(r=>fields.map(k=>r[k.key]*(k.factor||1))):rows.map(r=>r[f.key]*(f.factor||1));const zero=mode==='bar'||f.bars||sharedScale,min=zero?Math.min(0,...v):Math.min(...v),max=zero?Math.max(0,...v):Math.max(...v);return {min,max:Math.max(max,min+Math.max(1e-8,Math.abs(min)*.01))};});
 const x=i=>60+(rows.length>1?i/(rows.length-1):.5)*470,y=(v,j)=>175-(v*(fields[j].factor||1)-scales[j].min)/(scales[j].max-scales[j].min)*145;
 return <section className="contract-card"><h3>{title}</h3><p className="trend-note">{note}</p>{!rows.length?<p className="trend-note">{data?.error||'暂无可用历史数据'}</p>:<>
  <div className="metric-readout"><time>{timeLabel(point.time)}</time>{fields.map(f=><span key={f.key} style={{color:f.color}}>{f.label} {number(point[f.key]*(f.factor||1),f.digits??2)} {f.unit}</span>)}</div>
  <svg viewBox="0 0 600 215" role="img" aria-label={title+'历史图'} onMouseLeave={()=>setHover(null)} onMouseMove={e=>{const r=e.currentTarget.getBoundingClientRect();setHover(Math.max(0,Math.min(rows.length-1,Math.round(((e.clientX-r.left)/r.width*600-60)/470*(rows.length-1)))));}}>
   {[0,.5,1].map(n=><g key={n}><line x1="60" x2="530" y1={30+n*145} y2={30+n*145} stroke="#27303a"/>{fields.map((f,j)=><text key={f.key} x={j?535:55} y={34+n*145} textAnchor={j?'start':'end'} fill={f.color} fontSize="10">{number(scales[j].max-n*(scales[j].max-scales[j].min),f.digits??2)}</text>)}</g>)}
   {fields.map((f,j)=>mode==='bar'||f.bars?<g key={f.key}>{rows.map((r,i)=>{const zero=y(0,j),py=y(r[f.key],j);return <rect key={i} x={x(i)-Math.max(1,200/rows.length)} y={Math.min(zero,py)} width={Math.max(1,400/rows.length)} height={Math.max(1,Math.abs(zero-py))} fill={f.signed?(r[f.key]>=0?'#48b69d':'#ce6680'):f.color}/>;})}</g>:<polyline key={f.key} points={rows.map((r,i)=>`${x(i)},${y(r[f.key],j)}`).join(' ')} stroke={f.color} fill="none" strokeWidth="2"/>)}
   <line x1={x(idx)} x2={x(idx)} y1="28" y2="178" stroke="#a5aab5" strokeDasharray="3 3"/><text x="60" y="205" fill="#8695a8" fontSize="10">{timeLabel(rows[0].time)}</text><text x="530" y="205" fill="#8695a8" textAnchor="end" fontSize="10">{timeLabel(rows.at(-1).time)}</text>
  </svg><input className="metric-slider" aria-label={'查看'+title+'历史点'} type="range" min="0" max={rows.length-1} value={idx} onChange={e=>setHover(+e.target.value)}/><div className="metric-legend">{fields.map(f=><span key={f.key} style={{color:f.color}}>● {f.label}（{f.unit}）</span>)}</div>
 </>}</section>;
}
export default function ContractData({instrument,bridge,onClose,active=true}){
 useEffect(()=>{const escape=e=>{if(e.key==='Escape')onClose();};window.addEventListener('keydown',escape);return()=>window.removeEventListener('keydown',escape);},[onClose]);
 const [period,setPeriod]=useState('5m'),[data,setData]=useState(null),[error,setError]=useState(''),[reload,setReload]=useState(0),[busy,setBusy]=useState(false);
 useEffect(()=>{setData(null);setError('');if(!active)return;let stopped=false,timer;async function poll(){setBusy(true);try{const r=await bridge.contractData({instrument,period,asOf:Date.now()});if(!stopped){setData(r);setError('');}}catch(e){if(!stopped)setError(e.message);}finally{if(!stopped){setBusy(false);timer=setTimeout(poll,30000);}}}poll();return()=>{stopped=true;clearTimeout(timer);};},[instrument.id,period,reload,active]);
 const unit=instrument.id.split('-')[0];
 return <div className="modal-backdrop"><div className="dialog contract-dialog" role="dialog" aria-label="欧易合约数据"><div className="dialog-heading"><h2>{instrument.name} · 合约数据</h2><button onClick={onClose} aria-label="关闭合约数据">关闭 ×</button></div>
  <div className="contract-periods">{['5m','15m','1H','4H','1D'].map(p=><button className={p===period?'active':''} key={p} onClick={()=>setPeriod(p)}>{p}</button>)}<button disabled={busy} onClick={()=>setReload(n=>n+1)}>{busy?'读取中…':'刷新数据'}</button></div>
  <p className="trend-note">OKX 官方数据 · 每30秒更新 · 获取时间 {timeLabel(data?.fetchedAt/1000)}。资金费率历史按实际结算时间，其他图按所选周期；悬停或拖动下方滑块查看数值。预测与挂单建议仍需手动刷新。</p>{error&&<p role="alert" className="error-text">读取失败，旧图仅作缓存参考：{error}</p>}
  <div className="contract-grid" data-period={data?.period||''}>
   <Metric title="持仓量" data={data?.oi} fields={[{key:'quantity',label:'持仓量',unit,color:'#dfb45b',bars:true},{key:'notional',label:'名义价值',unit:'USD',color:'#e7e9ed'}]} note="基础数量与美元名义价值分开显示；数量增长本身不代表看涨。"/>
   <Metric title="资金费率" data={data?.history} mode="bar" fields={[{key:'rate',label:'实际结算费率',unit:'%',factor:100,digits:4,color:'#4bb396',signed:true}]} note="历史实际结算值；最新待结算费率与倒计时显示在合约报价旁。"/>
   <Metric title="合约多空仓账户比例" data={data?.ratio} fields={[{key:'ratio',label:'多头账户 / 空头账户',unit:'倍',color:'#dfb45b'}]} note="账户数量比，不是持仓量比，也不是上涨概率。"/>
   <Metric title="主动买卖量" data={data?.taker} sharedScale fields={[{key:'buy',label:'主动买入',unit,color:'#4bb396'},{key:'sell',label:'主动卖出',unit,color:'#ce6680'}]} note="买卖量共用刻度；已与同周期已收盘总成交量核对，未完整统计的区间不展示。"/>
   <Metric title="合约基差" data={data?.basis} fields={[{key:'percent',label:'基差率',unit:'%',digits:3,color:'#dfb45b'}]} note="由欧易同时间已收盘合约价与指数价计算：(合约价−指数价)/指数价；不是资金费率或溢价指数。"/>
  </div></div></div>;
}
