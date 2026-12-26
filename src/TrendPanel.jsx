import {Costs,fmtPct} from './FeeSettings.jsx';
import React,{useState,useRef} from 'react';
import {price,timeLabel} from './Chart.jsx';
import {PERIOD_LABELS} from '../shared/model.js';
import {formatOrderPrice} from '../shared/order-plan.js';
const labels={up:'偏涨',down:'偏跌',range:'震荡',unclear:'方向不明',insufficient:'历史不足'};
const basis={none:'不复权',qfq:'前复权',hfq:'后复权'};
const clock=t=>t?new Date(t+28800000).toISOString().slice(0,19).replace('T',' '):'—';
export function horizonText(period,count,market){
 if(period==='1D')return `${count} ${market==='cn'?'个交易日':'天'}`;
 if(period==='1W')return `${count} 周`;
 if(period==='1M')return `${count} 个月`;
 const minutes=parseInt(period)*(period.endsWith('H')?60:1)*count;
 return `约 ${minutes>=60?`${+(minutes/60).toFixed(1)} 小时`:`${minutes} 分钟`}${market==='cn'?'（交易时段）':''}`;
}
function Range({value}){return <>{price(value.low)} — {price(value.high)}</>;}
const percent=n=>n==null?'—':`${(n*100).toFixed(1)}%`;
function VolumeEvidence({value}){
 const v=value.volume;
 return <div className="trend-section"><h4>成交量与主动成交</h4>
  <p className="trend-note">最近 {v.window} 根已完成 K 线：{v.status==='ready'?`相对量 ${v.ratio==null?'不可比较':v.ratio.toFixed(2)+' 倍'}；OBV 方向强度 ${percent(v.pressure)}`:'成交量样本不足'}。{v.note}</p>
  {value.flows.map((f,i)=><div className="trend-flow" key={i} data-testid={'flow-'+f.source}>
   <b>{f.source} · {f.nativeSymbol||'暂无匹配数据'}</b><small>{f.crossVenue?'跨交易所参考':'图表交易所'} · {f.step/60} 分钟统计粒度</small>
   {f.buyShare!=null&&<p>主动买入占比 {percent(f.buyShare)} · 时间覆盖 {percent(f.coverage)}</p>}
   {f.end&&<small>{clock(f.start*1000)} 至 {clock(f.end*1000)}（北京）</small>}
   <p>{f.oiChangePct==null?'持仓数量变化：无可比数据':`持仓数量变化 ${f.oiChangePct>=0?'+':''}${f.oiChangePct.toFixed(2)}%`}</p>
   <small>{f.eligible?'纳入量能佐证':'仅作背景 / 不参与判断'} · {f.note}</small>{f.sourceNote&&<small>{f.sourceNote}</small>}
  </div>)}
  <p className="trend-note">OBV 将整根成交量按收盘涨跌记正负，是量价指标，并非实际资金净流入。主动成交占比按成交量计算，不是账户多空比。</p>
 </div>;
}
function Review({value}){
 const r=value.review;
 return <div className="trend-section"><h4>历史方向检验 <small>仅价格与本地成交量</small></h4>
  <p className="trend-note">{r.samples} 个互不重叠的检验窗口。综合规则给出涨跌方向 {r.combined.count} 次，判断覆盖率 {percent(r.combined.coverage)}。</p>
  <p className="trend-note">{r.combined.count>=30?`方向命中率 ${percent(r.combined.accuracy)}`:'方向样本不足30次，暂不展示命中率'}；价格规则基线：{r.price.count>=30?`${percent(r.price.accuracy)}（${r.price.count}次）`:'样本不足'}。</p>
  <p className="trend-note">过滤前量价规则 {r.original.count} 次，命中率 {r.original.count>=30?percent(r.original.accuracy):'样本不足'}。过滤后在相同出方向窗口始终看涨的命中率 {r.combined.count>=30?percent(r.combined.alwaysUp):'样本不足'}。最近 30 次规则命中率 {r.combined.recent.count>=30?percent(r.combined.recent.accuracy):'样本不足'}。</p>
  <p className="trend-note">比较窗口末端收盘涨跌，不包含交易费用或收益。外部主动成交、合约数据与KOL公开持仓尚未纳入历史检验；这不是完整综合预测或挂单策略的胜率。</p>
 </div>;
}
function OrderPlan({plan,name,history}){
 if(!plan)return null;
 return <div className="order-plan" data-testid={'order-plan-'+name} data-status={plan.status}>
  <h4>挂单建议</h4>
  {plan.status!=='ready'?<p className="trend-note">暂不挂单 · {plan.reason}</p>:<>
   <div className="order-action"><strong className={plan.side==='long'?'up':'down'}>{plan.action}</strong><span>{plan.orderType}</span></div>
   <dl>{[['entry','挂单价格'],['takeProfit','止盈触发价'],['stopLoss','止损触发价']].map(([key,label])=><div key={key}><dt>{label}</dt><dd data-testid={'order-'+name+'-'+key}>{formatOrderPrice(plan[key],plan.tickSize)}</dd></div>)}</dl>
   <p className="net-line" data-testid={'net-'+name}>净盈亏比 {plan.netRewardRisk.toFixed(2)} : 1<br/>止盈净空间 {fmtPct(plan.netRewardPct)} · 止损净风险 {fmtPct(plan.netRiskPct)}</p>
   <p className="trend-note">扣费前止盈 {fmtPct(plan.rewardPct)} · 止损 {fmtPct(plan.riskPct)}</p>
   <details><summary>挂单依据与取消条件</summary><p>入场：{plan.entryBasis}。止损位于结构外侧，并至少留出1 ATR；止盈：{plan.targetBasis}。</p><p>{plan.conditions}</p><p>{plan.note}</p><p>若当前行情已越过入场价，先刷新分析再复核。短期与长期是独立方案，不代表同时开仓。</p></details>
  </>}
  <Costs plan={plan}/>
  {history?.status==='ready'?<div className="trend-section"><h4>同方向模拟 · {history.filled} 笔</h4>
   <p className="trend-note">每笔净收益均值 {fmtPct(history.meanPct)} · 近 30 笔 {fmtPct(history.recentMeanPct)}。顺序不明 {history.ambiguous} 笔，均值按不利路径计算。</p>
   <p className="trend-note">历史盈利频率区间 {percent(history.lower)} — {percent(history.upper)}（近似 95%）。{history.note}</p></div>:
   plan.status==='ready'&&<p className="trend-notice">{history?.status==='unsupported'?history.note:'仅供试算 · 同方向模拟成交 '+(history?.filled||0)+' 笔，不足 30 笔，历史证据不足'}</p>}
  <small>仅为快照条件方案，不会提交委托。模拟结果不代表未来盈利概率。</small>
 </div>;
}
function Card({name,value,analysis,market}){
 const title=name==='short'?'短期':'长期',horizon=name==='short'?10:60;
 return <section className="trend-card" data-testid={'trend-'+name}>
  <div className="trend-card-title"><h3>{title}</h3><span>未来 {horizon} 根 · {horizonText(analysis.period,horizon,market)}</span></div>
  {!value?<p className="trend-pending">{analysis.error||(analysis.busy?'正在计算本次分析…':'点击“刷新分析”开始')}</p>:<>
   <div className="trend-verdict"><span>综合趋势预测</span><strong className={value.forecast.direction} data-testid={'forecast-'+name}>{labels[value.forecast.direction]}</strong></div>
   {value.evidence&&<p className="trend-note">{value.evidence.summary}{value.evidence.accuracy!=null&&<><br/>本地量价命中 {percent(value.evidence.accuracy)} / 基线 {percent(value.evidence.baseline)} · {value.evidence.count} 次<br/>近似 95% 区间 {percent(value.evidence.lower)} — {percent(value.evidence.upper)}</>}。仅作历史对照。</p>}
   <p className="trend-reasons">{value.forecast.summary}。</p>
   <p className="trend-note">{value.forecast.quality} · {value.forecast.reasons.join('；')}。</p>
   {value.derivativeEvidence&&<div className="trend-section" data-testid={'derivative-evidence-'+name}><h4>欧易合约数据参考</h4>{value.derivativeEvidence.fetchedAt&&<p className="trend-note">{value.derivativeEvidence.period} 统计 · 获取 {clock(value.derivativeEvidence.fetchedAt)}；与价格快照分开记录时间。</p>}{value.derivativeEvidence.notes.map((note,i)=><p className="trend-note" key={i}>{note}</p>)}<small>资金费率≥0.05%、账户比≥2且基差≥0.2%时过滤拥挤多头；空头采用≤−0.05%、≤0.5、≤−0.2%。仅作保守过滤，未验证能提高预测准确率。</small></div>}
   {value.kol&&<div className="trend-section" data-testid={'kol-evidence-'+name}><h4>公开交易员持仓参考</h4><p className="trend-note">持多 {value.kol.long} 位 · 持空 {value.kol.short} 位 · 双向 {value.kol.hedged} 位 · 无同品种可见仓位 {value.kol.missing} 位 · 不可用 {value.kol.unavailable} 位</p><p className="trend-note">{value.kol.note}</p></div>}
   <div className="trend-confirmed"><span>价格本次预判</span><b className={value.preview.direction}>{labels[value.preview.direction]}</b></div>
   <p className="trend-reasons">{value.preview.reasons.join('；')}</p>
   <div className="trend-confirmed"><span>价格最近收盘确认</span><b className={value.confirmed.direction}>{labels[value.confirmed.direction]}</b><time>{timeLabel(value.confirmed.time)}</time></div>
   <div className="trend-confirmed"><span>收盘量价确认</span><b className={value.confirmedForecast.direction}>{labels[value.confirmedForecast.direction]}</b></div>
   <VolumeEvidence value={value}/>
   <div className="trend-section"><h4>技术目标区域 <small>{basis[analysis.actualAdjustment]}</small></h4>
    {['resistance','support'].map(kind=><div className={'trend-region '+kind} key={kind}><span>{kind==='support'?'下方支撑':'上方阻力'}</span><div>{value.zones[kind].length?value.zones[kind].map((z,i)=><div key={i}><small>{i?'下一层':'最近'}</small><b><Range value={z}/></b></div>):<em>未识别到历史{kind==='support'?'支撑':'阻力'}</em>}</div></div>)}
    <p className="trend-note">{value.zones.resistance[0]?`突破 ${price(value.zones.resistance[0].high)} 后重新评估上方区域。`:''}{value.zones.support[0]?`跌破 ${price(value.zones.support[0].low)} 后重新评估下方区域。`:''}</p>
   </div>
   <div className="trend-section"><h4>历史波动参考范围</h4>
    <p className="trend-range">{value.statistics.status==='ready'?<Range value={value.statistics}/>:<span>样本不足 <small>至少需要 30 个有效窗口</small></span>}</p>
    <p className="trend-note">{value.statistics.count} 个历史窗口 · {value.statistics.tested?`按时间顺序检验 ${value.statistics.tested} 次，路径覆盖率 ${(value.statistics.coverage*100).toFixed(1)}%`:'尚无样本外检验'}{value.statistics.tested>0&&value.statistics.tested<30?'（检验样本较少）':''}</p>
   </div>
   <details><summary>详细计算依据与历史检验</summary><p>短期 EMA10/20，长期 EMA20/60；排列需达到 0.2 ATR，斜率比较 3 / 5 根，以 0.1 ATR14 过滤。排列、斜率、已确认高低点至少两项同向。高低点反向、价格位于慢均线反侧或最近 10 / 20 根顺向净位移不足逐根绝对变化之和的 20% 时暂缓判断。基线为所有有效窗口中该方向的自然频率。区间仅描述历史，费用不参与方向计算。</p><p>短期 / 长期量价指标分别看最近 5 / 20 根收盘 K 线。主动成交查看最近 {horizon} 根对应的时间跨度，覆盖至少80%才参与佐证；买入占比≥55%或≤45%视为方向偏向。同交易所主动成交反向，或 OBV 反向且相对量≥1倍时，将明确价格趋势降为方向不明。跨交易所分歧只提示，不相加为全市场数量。持仓增加不等于看涨。</p><p>以上阈值是可解释的工程规则，并非已证实的最优预测参数。转折点需左右各 2 根已完成 K 线。本卡使用最近 {value.zones.used} / {value.zones.requested} 根历史寻找区域，邻近价位按 0.25 ATR 合并。</p><p>波动范围使用互不重叠的 {horizon} 根窗口，以起点 ATR 标准化最高 / 最低变化，取下行第 10 和上行第 90 百分位映射当前价格。覆盖率逐次只用更早窗口估计，不代表未来胜率或绝对涨跌极限。</p><p>收盘确认依据：{value.confirmed.reasons.join('；')}。{analysis.result?.forming?'末根 K 线尚未确认，只参与本次价格预判，成交量使用已收盘数据。':'末根 K 线已确认。'}</p><Review value={value}/></details>
  </>}
  <div className="trend-card-foot">{analysis.status} · 更新 {clock(analysis.updatedAt)}</div>
 </section>;
}
export default function TrendPanel({analysis,market,zones,onZones,onClose,view='trend',onView}){
 return <aside className="trend-panel" aria-label={view==='orders'?'挂单建议':'趋势分析'} data-testid="trend-panel" data-view={view} data-version={analysis.result?analysis.version:''} data-reference-price={analysis.result?.referencePrice??''} data-latency={analysis.result?analysis.latencyMs:''} data-bar-time={analysis.result?.barTime??''}>
  <div className="trend-heading"><div><h2>{view==='orders'?'挂单建议':'趋势分析'}</h2><p>{PERIOD_LABELS[analysis.period]} · 手动刷新</p></div><button aria-label={view==='orders'?'收起挂单建议':'收起趋势分析'} onClick={onClose}>收起 ›</button></div>
  <div className="analysis-panel-tabs" role="tablist" aria-label="分析视图">{[['trend','趋势分析'],['orders','挂单建议']].map(([id,label])=><button key={id} role="tab" aria-selected={view===id} className={view===id?'active':''} onClick={()=>onView?.(id)}>{label}</button>)}</div>
  <div className="trend-refresh-row"><button className="primary-button" aria-label="刷新分析" disabled={analysis.busy} onClick={analysis.refresh}>{analysis.busy?'分析中…':'刷新分析'}</button><span>结果保留至下次手动刷新</span></div>
  {view==='trend'&&<div className="trend-controls"><label><input type="checkbox" checked={zones} onChange={e=>onZones(e.target.checked)}/> 图上支撑 / 阻力区域</label></div>}
  {view==='orders'?<div className="trend-scroll order-suggestions" role="tabpanel" aria-label="挂单建议内容">
   <div className={'trend-data '+(analysis.stale?'is-stale':'')}><span>{analysis.status}</span><span>更新 {clock(analysis.updatedAt)}</span>{analysis.result&&<span>本次基准价 <b>{price(analysis.result.referencePrice)}</b> · {basis[analysis.actualAdjustment]}</span>}</div>
   <p className="trend-note">手动快照 · 行情变化后请刷新。费用仅影响条件方案与排序，软件设置中可调整。</p>
   {['short','long'].map(name=><section className="trend-card order-suggestion-card" key={name} data-testid={'order-card-'+name}><div className="trend-card-title"><h3>{name==='short'?'短期挂单':'长期挂单'}</h3><span>未来 {name==='short'?10:60} 根 · {horizonText(analysis.period,name==='short'?10:60,market)}</span></div>{analysis.result?.[name]?<><div className="trend-verdict"><span>综合趋势</span><strong className={analysis.result[name].forecast.direction}>{labels[analysis.result[name].forecast.direction]}</strong></div><OrderPlan plan={analysis.result[name].orderPlan} name={name} history={analysis.result[name].orderHistory}/></>:<p className="trend-pending">{analysis.error||(analysis.busy?'正在计算本次挂单建议…':'点击“刷新分析”生成挂单建议')}</p>}</section>)}
  </div>:<div className="trend-scroll" role="tabpanel" aria-label="趋势分析内容">
   {analysis.isTimeline&&<p className="trend-notice">分时图按真实 1 分钟 K 线分析{analysis.isCnTime?'，与分时价格快照可能存在更新时间差异':''}。</p>}
   <div className={'trend-data '+(analysis.stale?'is-stale':'')}><span>{analysis.status}</span><span>{analysis.source||'等待数据'} · {basis[analysis.actualAdjustment]||'—'}</span><span>快照接收 {clock(analysis.receiveTime)} · {analysis.barCount} 根</span>{analysis.result&&<span>本次基准价 <b>{price(analysis.result.referencePrice)}</b></span>}</div>
   {analysis.historyStatus==='loading'&&<p className="trend-note">正在后台补充历史，最多 6000 根…</p>}
   {analysis.historyNote&&<p className="trend-note">{analysis.historyNote}</p>}
   {analysis.kolSnapshot?.error&&<p className="trend-notice">公开持仓读取失败：{analysis.kolSnapshot.error}；本次未使用持仓参考。</p>}
   {analysis.kolSnapshot?.traders?.length>0&&<p className="trend-note">公开持仓获取时间 {clock(analysis.kolSnapshot.fetchedAt)}；源端可能延迟，不保证与K线为同一时刻。仅统计自动筛选的交易员，不代表全市场。</p>}
   {analysis.result?.missingIntervals>0&&<p className="trend-notice">历史存在 {analysis.result.missingIntervals} 处间隔异常；相关统计窗口已剔除。</p>}
   {analysis.result&&<p className="trend-note">行情和图表继续实时更新，本次分析保持不变。点击“刷新分析”获取新结果。</p>}
   {analysis.activity?.snapshot&&<div className="trend-data"><b>{analysis.activity.snapshot.source} · 当日成交统计</b><span>成交量 {price(analysis.activity.snapshot.volume)} {analysis.activity.snapshot.unit} · 成交额 {price(analysis.activity.snapshot.amount)} 元</span><span>源时间 {clock(analysis.activity.snapshot.time*1000)}</span><small>{analysis.activity.snapshot.note}</small></div>}
   {analysis.activity?.notes?.map((note,i)=><p className="trend-note" key={i}>{note}</p>)}
   {market==='us'&&<p className="trend-note">美股页面分析欧易股票永续合约，成交量和持仓量属于合约市场，不是美股现货交易所统计。</p>}
   <div aria-busy={Boolean(analysis.busy)}>{['short','long'].map(name=><Card key={name} name={name} value={analysis.result?.[name]} analysis={analysis} market={market}/>)}</div>
   <p className="trend-disclaimer">趋势判断是规则预判，支撑阻力可能失效，历史波动范围不是最高价或最低价。短期、长期均相对于当前周期。</p>
  </div>}
 </aside>;
}
