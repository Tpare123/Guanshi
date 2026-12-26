import {validateKolSelection} from '../shared/kol.js';
export function createKolProviders(readText){
 let queue=Promise.resolve(),last=0;
 const request=(route,params)=>{const task=queue.catch(()=>{}).then(async()=>{const delay=450-(Date.now()-last);if(delay>0)await new Promise(r=>setTimeout(r,delay));last=Date.now();const r=JSON.parse(await readText('https://www.okx.com/api/v5/copytrading/'+route+'?'+new URLSearchParams(params)));if(r.code!=='0')throw Error(String(r.msg||r.code).slice(0,160));return r.data;});queue=task;return task;};
 return {
  async search({page=1}={}){if(!Number.isInteger(page)||page<1||page>100)throw Error('无效页码');const data=await request('public-lead-traders',{instType:'SWAP',sortType:'pnl',page:String(page),limit:'20'}),r=data?.[0];if(!r||!Array.isArray(r.ranks))throw Error('交易员列表格式异常');return {source:'OKX',fetchedAt:Date.now(),page,totalPages:Math.min(100,Number(r.totalPage)||1),dataVersion:r.dataVer,traders:r.ranks.filter(t=>/^([A-Za-z0-9]{16}|[A-Za-z0-9]{18})$/.test(t.uniqueCode)).map(t=>({source:'OKX',code:t.uniqueCode,name:String(t.nickName||t.uniqueCode).slice(0,100),pnl:Number.isFinite(+t.pnl)?+t.pnl:null,pnlRatio:Number.isFinite(+t.pnlRatio)?+t.pnlRatio:null,leadDays:+t.leadDays||0}))};},
  async snapshot({traders=[]}={}){const items=validateKolSelection(traders),out=[];for(const t of items){const positions=[],ids=new Set();let complete=false,after='';try{
   for(let page=0;page<5;page++){
    const rows=await request('public-current-subpositions',{instType:'SWAP',uniqueCode:t.code,limit:'100',...(after?{after}:{})});if(!Array.isArray(rows))throw Error('公开持仓格式异常');
    for(const r of rows){if(r.uniqueCode&&r.uniqueCode!==t.code)throw Error('公开持仓账户不匹配');if(ids.has(r.subPosId))continue;ids.add(r.subPosId);if(!/^[A-Z0-9][A-Z0-9.-]*-[A-Z0-9]+-SWAP$/.test(r.instId)||!['long','short'].includes(r.posSide)||!(+r.subPos>0)||!Number.isFinite(+r.subPos))continue;positions.push({id:r.subPosId,instId:r.instId,side:r.posSide,quantity:+r.subPos,entryPrice:+r.openAvgPx||null,openTime:+r.openTime||null,unrealizedPnl:Number.isFinite(+r.upl)?+r.upl:null});}
    if(rows.length<100){complete=true;break;}const next=rows.at(-1)?.subPosId;if(!next||next===after)break;after=next;
   }
   out.push({...t,status:'ready',complete,positions,fetchedAt:Date.now(),note:!complete?'持仓分页未完成，不参与方向判断':positions.length?'公开带单持仓快照，可能延迟；开仓时间不是最近更新时间':'未返回可见持仓：可能为空仓或未公开，不能认定账户无仓位'});
  }catch(e){out.push({...t,status:'unavailable',complete:false,positions:[],fetchedAt:Date.now(),note:e.message});}}
  return {source:'OKX',fetchedAt:Date.now(),traders:out};}
 };
}
