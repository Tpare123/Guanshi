import {SOURCES,GROUPS,preferences,pick,ordered} from '../shared/source-policy.js';

export function diagnose(err){
 const s=String(err?.message||err);
 if(/NAME_NOT_RESOLVED|ENOTFOUND|EAI_AGAIN|DNS/i.test(s))return '域名解析失败';
 if(/TIMED?_?OUT|TIMEOUT|abort|超时/i.test(s))return '连接超时';
 if(/CERT|SSL|TLS/i.test(s))return '证书或 TLS 连接异常';
 if(/RESET/i.test(s))return '连接被重置';
 if(/PROXY|TUNNEL/i.test(s))return '代理连接失败';
 if(/INTERNET_DISCONNECTED/i.test(s))return '网络离线';
 return s.slice(0,75);
}
export function checkOkx(text,probe=false){
 let r;
 try{r=JSON.parse(text);}catch{throw Error('响应不是有效 JSON');}
 if(typeof r?.code!=='string')throw Error('响应格式异常');
 if(r.code!=='0'){
  const error=Error('欧易 '+r.code+' '+String(r.msg||'').slice(0,60));
  error.business=true;throw error;
 }
 if(!Array.isArray(r.data))throw Error('行情字段缺失');
 if(probe){
  const b=r.data[0];
  if(!Array.isArray(b)||b.length<9||!b.slice(1,5).every(x=>Number.isFinite(+x)&&+x>0)||+b[2]<+b[4]||+b[3]>+b[4])throw Error('K 线数据无效');
  const age=Date.now()-Number(b[0]);
  if(!Number.isFinite(age)||age>150000||age< -15000)throw Error('K 线过期或时钟异常');
 }
 return r;
}
export function createRoutes({read,initial,save,probeCn,onChange=()=>{}}){
 const pref=preferences(initial),manual={};
 let rows={},reasons={},checkedAt=0,active=null,revision=0,writes=Promise.resolve(),lastRetry=0;
 function status(){return structuredClone({...pref,rows,reasons,checkedAt,busy:!!active});}
 function persist(){
  const copy=structuredClone(pref);
  writes=writes.catch(()=>{}).then(()=>save(copy));
  return writes;
 }
 function publish(){onChange(status());}
 async function measure(g,route){
  const start=performance.now();
  try{
   let detail;
   if(g==='okx'){
    const responses=await Promise.all(['BTC-USDT-SWAP','AAPL-USDT-SWAP'].map(async id=>{
     const path='/api/v5/market/candles?instId='+id+'&bar=1m&limit=2';
     checkOkx(await read('https://'+route.host+path,route,6500),true);
     return Math.round(performance.now()-start);
    }));
    detail='BTC '+responses[0]+' / AAPL '+responses[1]+' ms';
   }else{
    const result=await probeCn(g,route.id);
    if(!(result?.bars?.at(-1)?.close>0))throw Error('未取得有效行情');
    detail='贵州茅台 · '+({daily:'日线',minute:'5 分钟',time:'分时'})[g];
   }
   return {id:route.id,ok:true,ms:Math.round(performance.now()-start),detail};
  }catch(err){return {id:route.id,ok:false,ms:Math.round(performance.now()-start),detail:diagnose(err)};}
 }
 function test(){
  if(active)return active;
  const token=revision;
  active=(async()=>{
   const results=await Promise.all(GROUPS.map(async g=>[g,await Promise.all(SOURCES[g].map(s=>measure(g,s)))]));
   rows=Object.fromEntries(results);checkedAt=Date.now();
   revision++;
   for(const g of GROUPS){
     if(manual[g]>token)continue;
     const {id,reason}=pick(rows[g],pref.choices[g],pref.limit);
     pref.choices[g]=id;reasons[g]=reason;
   }
   await persist();
  })().finally(()=>{active=null;publish();}).then(status);
  publish();return active;
 }
 async function select({group,id,limit}){
  if(!Number.isInteger(limit)||limit<300||limit>6000)throw Error('延迟阈值须为 300 至 6000 毫秒的整数');
  if(group&&(!GROUPS.includes(group)||!SOURCES[group].some(x=>x.id===id)))throw Error('无效数据源');
  revision++;pref.limit=limit;
  if(group){manual[group]=revision;pref.choices[group]=id;reasons[group]='手动选择';}
  await persist();publish();return status();
 }
 function order(g){return ordered(g,pref.choices[g],rows[g]);}
 function recover(){
  if(!active&&Date.now()-Math.max(lastRetry,checkedAt)>30000){
   lastRetry=Date.now();test().catch(()=>{});
  }
 }
 async function get(url){
  const u=new URL(url);
  if(u.origin!=='https://www.okx.com'||u.username||u.password||!/^\/api\/v5\/(market|public|rubik|copytrading)\//.test(u.pathname))throw Error('仅允许欧易公开行情请求');
  const token=revision,errors=[],list=order('okx');
  // Avoid a second long DNS timeout on another known-bad route.
  const healthy=rows.okx?.some(r=>r.ok);
  if(!checkedAt&&!pref.choices.okx){
   // On first launch the tests run concurrently. Give a working system path
   // priority over waiting twice for local DNS on both hosts.
   list.unshift(...list.splice(2,1));
  }
  for(const route of list){
   const start=performance.now();
   try{
    const data=await read('https://'+route.host+u.pathname+u.search,route,
     healthy&&rows.okx.some(x=>x.id===route.id&&x.ok)?6000:2200);
    if(!checkOkx(data).data.length&&['/api/v5/market/candles','/api/v5/market/tickers','/api/v5/public/instruments'].includes(u.pathname))throw Error('行情为空');
    if(errors.length&&!active&&revision===token&&u.pathname.startsWith('/api/v5/market/')){
     revision++;pref.choices.okx=route.id;reasons.okx='请求失败后已切换至可用线路';persist().catch(()=>{});publish();
    }
    if(performance.now()-start>pref.limit)recover();
    return data;
   }catch(e){
    if(e.business)throw e;
    errors.push(diagnose(e));
   }
  }
  recover();throw Error('欧易线路均不可用 · '+[...new Set(errors)].join(' / ')+'，请打开数据源测速');
 }
 return {status,test,select,order,get,recover};
}
