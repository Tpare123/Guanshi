import React,{useEffect} from 'react';import {price,timeLabel} from './Chart.jsx';
export default function KolDialog({instrument,auto,onClose}){
 useEffect(()=>{const escape=e=>{if(e.key==='Escape')onClose();};window.addEventListener('keydown',escape);return()=>window.removeEventListener('keydown',escape);},[onClose]);
 const r=auto.snapshot,supported=instrument?.kind==='swap';
 return <div className="modal-backdrop"><div className="dialog kol-dialog" role="dialog" aria-label="KOL公开持仓"><div className="dialog-heading"><h2>KOL 自动持仓 · {instrument?.name}</h2><button onClick={onClose} aria-label="关闭KOL持仓">关闭 ×</button></div>
  <p className="dialog-intro">自动筛选 · 自动读取 · 无需选择或关注。欧易盈利榜前40位中，检查最多20位带单≥30天、90日盈利额与收益率均为正的交易员，按当前合约匹配，按榜单顺序最多取5位。仅作为持仓参考，不保证未来表现。</p>
  <p className="trend-note">当前合约页面持续读取，关闭本窗口也继续；一轮完成后约30秒读取下一轮，榜单每10分钟重新筛选。公开数据可能延迟，无法保证逐笔实时；预测和挂单建议仍需点击“刷新分析”。币安KOL接口尚未接入。</p>
  {!supported?<p>当前免费来源仅覆盖欧易永续合约，A股和现货暂无可用的实时公开个人持仓。</p>:<>
   <p data-testid="kol-auto-status">{auto.busy?'自动筛选 / 读取中…':auto.stale||r?.status==='unavailable'?'数据滞后 / 不可用':'自动读取已开启'} · 获取时间 {timeLabel(r?.fetchedAt/1000)}</p>
   {auto.error&&<p role="alert" className="error-text">{auto.error}；旧数据仅作缓存参考。</p>}
   {r&&<><p className="trend-note">{r.note} 不可用或滞后 {r.unavailable} 位。</p><p className="trend-note">榜单筛选时间 {timeLabel(r.selectionAt/1000)}。至少3位同合约单向持仓、预测跨度≥1小时才参与辅助过滤；双向对冲不投方向票，交易员可能相关。</p></>}
   <div className="kol-snapshot" data-testid="kol-snapshot">{r?.traders?.map(t=><section key={t.code} className="kol-auto-person"><h4>{t.name} · 自动入选</h4><p className="trend-note">{t.selectionReason} · 90日盈利 {price(t.pnl)} USDT · 收益率 {(t.pnlRatio*100).toFixed(2)}%</p><p className="trend-note">OKX · {t.code} · 持仓获取 {timeLabel(t.fetchedAt/1000)}{Date.now()-t.fetchedAt>60000?' · 已滞后':''}</p>{t.positions.map((p,i)=><div className="kol-position" key={p.id||i}><b>{p.instId} · {p.side==='long'?'持多':'持空'}</b><span>开仓均价 {price(p.entryPrice)} · 数量 {p.quantity} 张</span><small>开仓时间 {timeLabel(p.openTime/1000)} · 浮动盈亏 {price(p.unrealizedPnl)} USDT</small></div>)}</section>)}</div>
   {r&&!r.traders.length&&<p>本轮候选中没有可用的同合约公开持仓，不据此判断涨跌。未公开或未匹配不代表没有持仓。</p>}
  </>}
 </div></div>;
}
