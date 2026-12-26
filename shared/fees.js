// All user-facing rates are in percent. OKX funding.rate alone is a decimal.
export const FEE_GROUPS=[
 ['A 股与场内 ETF',[
  ['amount','单笔试算金额（元）',10000,1,1e10],
  ['stockRate','A 股佣金 %',.025],['stockMin','A 股最低佣金（元）',5,0,1e5],
  ['etfRate','ETF 佣金 %',.025],['etfMin','ETF 最低佣金（元）',5,0,1e5],
  ['shTransfer','沪市股票过户费 %',.001],['szTransfer','深市股票过户费 %',.001],['bjTransfer','北交所股票过户费 %',.001],
  ['stamp','卖出股票印花税 %',.05]
 ],'佣金含经手费和证管费。若还含过户费，将对应市场的过户费填 0。ETF 二级市场交易只计佣金和滑点。金额只用于折算最低收费。'],
 ['欧易普通用户参考费率',[
  ['spotMaker','币现货挂单 %',.08],['spotTaker','币现货吃单 %',.1],
  ['swapMaker','币永续挂单 %',.02],['swapTaker','币永续吃单 %',.05],
  ['usMaker','美股永续挂单 %',.02],['usTaker','美股永续吃单 %',.05],
 ],'默认挂单入场、吃单退出。按实际账户和交易对调整，程序不读取账户。'],
 ['成交与持仓假设',[
  ['slippage','单次退出滑点 %',.02],['reserve','永续资金费预留 % / 8 小时',.01],
 ],'滑点和预留为试算假设。资金费按持有时长折算，若窗口内下一笔预计支付更高，至少计入该笔。不抵扣潜在收入。']
];
export const FEE_FIELDS=FEE_GROUPS.flatMap(g=>g[1]);
export function normalizeFees(raw){
 const fees={entryTaker:raw?.entryTaker===true};
 for(const [key,,fallback,min=0,max=5] of FEE_FIELDS){
  const v=raw?.[key];
  fees[key]=Number.isFinite(v)&&v>=min&&v<=max?v:fallback;
 }
 return fees;
}
export function feeProfile(input,sign,seconds){
 const f=normalizeFees(input.fees),slippage=f.slippage;
 if(input.market==='cn'){
  const stock=input.kind==='stock',exchange=input.instrumentId?.slice(0,2);
  const rate=stock?f.stockRate:f.etfRate;
  return {name:stock?'A 股':'场内 ETF',amount:f.amount,minimum:stock?f.stockMin:f.etfMin,
   transfer:stock?(f[exchange+'Transfer']??f.shTransfer):0,stamp:stock?f.stamp:0,
   open:rate,close:rate,slippage};
 }
 const spot=input.kind==='spot',key=spot?'spot':input.market==='us'?'us':'swap';
 const p={name:spot?'欧易现货':key==='us'?'美股永续':'币永续',spot,
  open:f[key+(f.entryTaker?'Taker':'Maker')],close:f[key+'Taker'],entryTaker:f.entryTaker,slippage};
 if(spot)return p;
 p.reserve=f.reserve;
 p.seconds=seconds;
 // Never use today's funding rate in a historical setup or reward a speculative credit.
 const data=input.derivatives,r=data?.funding,t=input.asOf;
 const fresh=r&&input.instrumentId&&data.instId===input.instrumentId&&r.instId===input.instrumentId&&
  Number.isFinite(r.rate)&&Math.abs(data.fetchedAt-t)<=60000&&r.sourceTime<=t&&r.sourceTime>=t-60000&&
  Number.isFinite(r.fundingTime)&&r.fundingTime>t;
 p.fundingStatus=!fresh?'未取得同合约有效费率，仅按预留试算':r.fundingTime>t+seconds*1000?'窗口内无下一次结算':'窗口覆盖下一次结算';
 if(fresh){
  p.fundingTime=r.fundingTime;
  if(r.fundingTime>t+seconds*1000)p.reserve=0;
  p.paymentPct=r.fundingTime<=t+seconds*1000?Math.max(0,sign*r.rate*100):0;
 }
 return p;
}
// Percent of entry notional. Market exit slippage is reflected in both turnover and P&L.
export function tradeCosts(p,entry,exit,sign,seconds=p?.seconds||0){
 if(!p)return {total:0};
 const ratio=exit/entry,actual=ratio*(1-sign*p.slippage/100);
 const minimum=p.amount?p.minimum*100/p.amount:0;
 const open=p.spot?actual*p.open:Math.max(minimum,p.open);
 const close=Math.max(minimum,p.close*actual*(p.spot?1-p.open/100:1));
 const transfer=(p.transfer||0)*(1+actual),tax=(p.stamp||0)*actual;
 const slippage=ratio*p.slippage;
 const reserve=(p.reserve||0)*seconds/28800;
 const funding=Math.max(reserve,p.paymentPct||0);
 return {open,close,transfer,tax,slippage,reserve,funding,total:open+close+transfer+tax+slippage+funding};
}
