import React from 'react';
import {normalizeFees,FEE_GROUPS,FEE_FIELDS} from '../shared/fees.js';
import './fees.css';

export function parseFees(draft){
 const result={entryTaker:draft.entryTaker};
 for(const [key,,,min=0,max=5] of FEE_FIELDS){
  const value=Number(draft[key]);
  if(String(draft[key]).trim()===''||!Number.isFinite(value)||value<min||value>max)return null;
  result[key]=value;
 }
 return normalizeFees(result);
}
export function FeeSettings({draft,onChange}){
 return <details className="settings-section fee-settings">
  <summary>交易费用与滑点 <span>可编辑 · 仅用于挂单测算</span></summary>
  <p>涨跌和目标区间不受费率影响。费率按百分数输入，0.05 代表 0.05%。默认值参考交易所与券商公开资料，实际以交割单为准。</p>
  {FEE_GROUPS.map(([group,fields,hint],i)=><section key={group}>
   <h3>{group}</h3>
   <div className="fee-grid">{fields.map(([key,label,initial,min=0,max=5])=>{
    const x=draft[key],invalid=String(x).trim()===''||!Number.isFinite(+x)||+x<min||+x>max;
    return <label key={key}>{label}
     <input type="number" step="any" min={min} max={max} value={x} aria-label={label}
      data-testid={'fee-'+key} aria-invalid={invalid} onChange={e=>onChange({...draft,[key]:e.target.value})}/>
     <small>{invalid?'须在 '+min+' 至 '+max+' 之间':'默认 '+initial}</small>
    </label>;
   })}</div>
   {i===1&&<label className="fee-check"><input type="checkbox" checked={draft.entryTaker} onChange={e=>onChange({...draft,entryTaker:e.target.checked})}/>入场也按吃单收费</label>}
   <p>{hint}</p>
  </section>)}
  <button type="button" onClick={()=>onChange(normalizeFees())}>恢复默认费用</button>
  <p>点击下方“保存设置”生效。费用变化后请重新手动分析。</p>
 </details>;
}
export const fmtPct=n=>Number.isFinite(n)?n.toFixed(3)+'%':'—';
export function Costs({plan}){
 if(!plan?.costs)return null;
 const {fees:f,costs:{target,stop}}=plan;
 return <details className="cost-detail" data-testid="cost-detail">
  <summary>费用明细 · 止盈时 {fmtPct(target.total)} / 止损时 {fmtPct(stop.total)}</summary>
  <p>{f.name} · {f.amount?'试算本金 ¥'+f.amount+'，每笔最低 ¥'+f.minimum:(f.entryTaker?'吃单':'挂单')+'入场，吃单退出'}。按入场名义本金折算。</p>
  <table><thead><tr><th>项目</th><th>止盈时</th><th>止损时</th></tr></thead><tbody>
   {[['open','入场费用'],['close','退出费用'],['tax','印花税'],['transfer','过户费'],['slippage','滑点'],['funding','资金费预算'],['total','合计']].filter(([k])=>target[k]||stop[k]||k==='total').map(([k,label])=>
    <tr key={k}><td>{label}</td><td>{fmtPct(target[k])}</td><td>{fmtPct(stop[k])}</td></tr>)}
  </tbody></table>
  {f.fundingStatus&&<p>{f.fundingStatus}。{f.paymentPct!=null?'下一笔预计支出 '+fmtPct(f.paymentPct)+'。':''}按持有至窗口末估算，计入预计支出与预留金额的较高值。实际费率和成交时间会变动。</p>}
  <p>可在软件设置中修改。仅作试算，价格方向不受费用影响。</p>
 </details>;
}