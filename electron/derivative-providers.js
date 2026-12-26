import {validateInstrument} from '../shared/model.js';import {parseFunding,finite} from '../shared/derivatives.js';import {parseOKXFlow} from './flow-providers.js';import {periodSeconds} from '../shared/volume-analysis.js';
const sorted=rows=>[...new Map(rows.map(r=>[r.time,r])).values()].sort((a,b)=>a.time-b.time);
export function createDerivativeProviders(readText){
 const get=async(route,params={})=>{const r=JSON.parse(await readText('https://www.okx.com/api/v5/'+route+'?'+new URLSearchParams(params)));if(r.code!=='0')throw Error(String(r.msg||r.code).slice(0,160));if(!Array.isArray(r.data))throw Error('欧易数据格式异常');return r.data;};
 let cached,inflight;
 async function funding(){if(cached&&Date.now()-cached.fetchedAt<5000)return cached;if(inflight)return inflight;inflight=(async()=>{
  const time=(async()=>{const begin=Date.now(),r=await get('public/time'),ts=finite(r[0]?.ts);if(!(ts>0))throw Error('无效服务器时间');return {offset:ts-(begin+Date.now())/2};})().catch(()=>({offset:0,clockUnverified:true}));
  const [rows,clock]=await Promise.all([get('public/funding-rate',{instId:'ANY'}),time]);cached={rows:rows.map(parseFunding).filter(Boolean),...clock,fetchedAt:Date.now()};return cached;
 })().finally(()=>{inflight=null;});return inflight;}
 async function details({instrument,period='5m',asOf=Date.now()}){
  instrument=validateInstrument(instrument);if(instrument.kind!=='swap'||instrument.market==='cn')throw Error('合约数据仅适用于欧易永续合约');
  if(!['5m','15m','1H','4H','1D'].includes(period)||!Number.isFinite(asOf)||asOf>Date.now()+60000||asOf<=0)throw Error('无效的合约数据周期或时间');
  const instId=instrument.id,step=periodSeconds(period),params={instId,period,end:String(asOf),limit:'100'};
  const tasks={oi:()=>get('rubik/stat/contracts/open-interest-history',params),ratio:()=>get('rubik/stat/contracts/long-short-account-ratio-contract',params),taker:()=>get('rubik/stat/taker-volume-contract',{...params,unit:'0'}),candles:()=>get('market/candles',{instId,bar:period,limit:'100'}),index:()=>get('market/index-candles',{instId:instId.replace(/-SWAP$/,''),bar:period,limit:'100'}),history:()=>get('public/funding-rate-history',{instId,limit:'100'}),funding:()=>funding()};
  const raw=Object.fromEntries(await Promise.all(Object.entries(tasks).map(async([k,fn])=>{try{return [k,{value:await fn()}];}catch(e){return [k,{error:e.message}];}})));
  const series=(rows,error)=>({status:error?'unavailable':rows.length?'ready':'empty',rows:sorted(rows),error:error||''});
  const cutoff=r=>r.time*1000<=asOf;
  const oi=series((raw.oi.value||[]).map(a=>({time:+a[0]/1000,quantity:finite(a[2]),notional:finite(a[3])})).filter(r=>cutoff(r)&&r.quantity!=null&&r.notional!=null),raw.oi.error);
  const ratio=series((raw.ratio.value||[]).map(a=>({time:+a[0]/1000,ratio:finite(a[1])})).filter(r=>cutoff(r)&&r.ratio!=null&&r.ratio>=0),raw.ratio.error);
  const candles=(raw.candles.value||[]).filter(a=>a[8]==='1'&&+a[0]+step*1000<=asOf),byTime=new Map(candles.map(a=>[+a[0]/1000,a]));
  const taker=series(parseOKXFlow(raw.taker.value||[],step,asOf).filter(r=>byTime.has(r.start)&&Math.abs(r.buy+r.sell-Number(byTime.get(r.start)[6]))<=Math.max(1e-8,Number(byTime.get(r.start)[6])*1e-6)).map(r=>({...r,time:r.start})),raw.taker.error||raw.candles.error);
  const basis=series((raw.index.value||[]).filter(a=>a[5]==='1'&&+a[0]+step*1000<=asOf&&+a[4]>0&&byTime.has(+a[0]/1000)).map(a=>{const contract=+byTime.get(+a[0]/1000)[4],index=+a[4];return {time:+a[0]/1000,absolute:contract-index,percent:(contract/index-1)*100};}),raw.index.error||raw.candles.error);
  const history=series((raw.history.value||[]).filter(r=>r.instId===instId).map(r=>({time:+r.fundingTime/1000,rate:finite(r.realizedRate)})).filter(r=>cutoff(r)&&r.rate!=null),raw.history.error);
  return {instId,source:'OKX',period,step,asOf,fetchedAt:Date.now(),oi,ratio,taker,basis,history,funding:raw.funding.value?.rows.find(r=>r.instId===instId)||null,fundingError:raw.funding.error||'',clockOffset:raw.funding.value?.offset||0};
 }
 return {funding,details};
}
