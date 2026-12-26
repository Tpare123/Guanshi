import {feeProfile,tradeCosts} from './fees.js';
import {periodSeconds} from './volume-analysis.js';
// Conditional price plans only. No order submission, sizing or leverage logic.
export function formatOrderPrice(value,tick){
 const s=String(tick).toLowerCase(),[mantissa,exponent='0']=s.split('e');
 const decimals=Math.min(14,Math.max(0,(mantissa.split('.')[1]?.length||0)-Number(exponent)));
 return Number.isFinite(value)?value.toFixed(decimals):'—';
}
export function buildOrderPlan(input){
 const {direction,confirmedDirection,referencePrice:price,atr,fast,market,kind,actualAdjustment,tickSize:tick,zones={},stale,horizon}=input;
 const wait=reason=>({status:'wait',reason});
 if(input.issue)return wait(input.issue);
 if(stale)return wait('当前为缓存或连接异常数据，请恢复行情后刷新分析');
 if(!['up','down'].includes(direction))return wait('综合方向尚未明确，暂不建议挂单');
 if(direction!==confirmedDirection)return wait('本次预判与收盘确认未同向，等待收盘后重新分析');
 if(kind==='index')return wait('指数本身不能直接挂单，请选择可交易的股票、ETF或合约');
 if(market==='cn'&&actualAdjustment!=='none')return wait('复权价格不能直接挂单，请切换“不复权”后刷新分析');
 if(direction==='down'&&kind!=='swap')return wait('当前品种未提供做空交易模式，偏跌时观望，不建议开空');
 if(!Number.isFinite(tick)||tick<=0)return wait('缺少有效的最小报价单位，请恢复产品目录后刷新分析');
 if(!Number.isFinite(price)||price<=0||!Number.isFinite(atr)||atr<=0)return wait('价格或波动数据不足，无法生成挂单价');
 const long=direction==='up',sign=long?1:-1;
 const round=(n,up)=>{const q=n/tick;if(!Number.isFinite(q)||Math.abs(q)>Number.MAX_SAFE_INTEGER)return NaN;return Number(((up?Math.ceil(q-1e-8):Math.floor(q+1e-8))*tick).toPrecision(15));};
 const good=z=>Number.isFinite(z.low)&&Number.isFinite(z.high)&&z.low>0&&z.high>=z.low;
 const entries=(zones[long?'support':'resistance']||[]).filter(good).filter(z=>long?z.high<price:z.low>price).sort((a,b)=>long?b.high-a.high:a.low-b.low);
 const zone=entries.find(z=>Math.abs(price-(long?z.high:z.low))<=3*atr);
 const rawEntry=zone?(long?zone.high:zone.low):fast;
 if(!Number.isFinite(rawEntry)||sign*(price-rawEntry)<.25*atr||Math.abs(price-rawEntry)>3*atr)return wait('暂无距离合适的顺势回调位置，等待价格结构更新');
 const entry=round(rawEntry,!long);
 if(Math.abs(price-entry)>3*atr+1e-10)return wait('按报价单位取整后入场已超出 3 ATR');
 const structure=zone?(long?zone.low-.25*atr:zone.high+.25*atr):entry-sign*atr;
 const stopLoss=round(long?Math.min(structure,entry-atr):Math.max(structure,entry+atr),!long);
 const risk=sign*(entry-stopLoss),target=entry+sign*2*risk;
 if(zones.overlap?.length)return wait('当前价格处于历史支撑或阻力内部，等待脱离该区域');
 const barriers=(zones[long?'resistance':'support']||[]).filter(good).filter(z=>long?z.low>entry:z.high<entry).sort((a,b)=>long?a.low-b.low:b.high-a.high);
 const barrier=barriers[0],cap=barrier?(long?barrier.low-.1*atr:barrier.high+.1*atr):target;
 const takeProfit=round(long?Math.min(target,cap):Math.max(target,cap),!long),reward=sign*(takeProfit-entry),rewardRisk=reward/risk;
 if(![entry,stopLoss,takeProfit].every(n=>Number.isFinite(n)&&n>0)||risk<=0||reward<=0||sign*(price-entry)<=0)return wait('报价精度或价格结构无法形成有效的止盈止损顺序');
 if(rewardRisk<1.5-1e-8)return wait('前方支撑或阻力限制盈利空间，预估盈亏比不足1.5，暂不建议挂单');
 const duration=horizon*periodSeconds(input.period||'1m');
 const fees=feeProfile(input,sign,duration);
 const costs={target:tradeCosts(fees,entry,takeProfit,sign),stop:tradeCosts(fees,entry,stopLoss,sign)};
 const netRewardPct=reward/entry*100-costs.target.total,netRiskPct=risk/entry*100+costs.stop.total;
 const netRewardRisk=netRewardPct/netRiskPct;
 if(!Number.isFinite(netRewardRisk)||netRewardRisk<1.5-1e-8)return {...wait('扣费后盈亏比 '+netRewardRisk.toFixed(2)+'，低于 1.5，暂不挂单'),fees,costs,netRewardPct,netRiskPct,netRewardRisk};
 return {status:'ready',fees,costs,netRewardPct,netRiskPct,netRewardRisk,side:long?'long':'short',action:kind==='swap'?(long?'开多':'开空'):'买入（现货）',orderType:long?'回调限价买入':'反弹限价卖出',entry,stopLoss,takeProfit,tickSize:tick,rewardRisk,riskPct:risk/entry*100,rewardPct:reward/entry*100,
  entryBasis:zone?'最近已确认支撑/阻力区域边缘':'EMA回调参考（没有合适的历史区域）',targetBasis:barrier&&sign*(target-cap)>0?'前方历史区域内侧，且不超过2R':'2R波动目标（按止损距离推算，非历史阻力/支撑）',
  conditions:`未成交最多等待${horizon===60?5:3}根当前周期K线；每根新K线后手动刷新复核。成交前趋势转向应撤销。跳空越过止损仍可能成交，实际损失可能超过估算。`,
  note:market==='cn'?'使用不复权价格；注意 T+1 限制，核对可卖数量、涨跌停及止损委托支持请在券商端核对。':'止盈/止损为最新成交价触发参考，触发后按市价退出；实际成交价可能滑移。'};
}
