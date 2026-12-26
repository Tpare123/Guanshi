// Only interchangeable sources belong in a group. Never mix venues or adjustments.
export const SOURCES={
 okx:[
  {id:'api-direct',label:'欧易 OpenAPI · 直连',host:'openapi.okx.com',direct:true},
  {id:'www-direct',label:'欧易 WWW · 直连',host:'www.okx.com',direct:true},
  {id:'api-system',label:'欧易 OpenAPI · 当前网络',host:'openapi.okx.com'},
  {id:'www-system',label:'欧易 WWW · 当前网络',host:'www.okx.com'}
 ],
 daily:['东方财富','腾讯财经'].map(id=>({id,label:id})),
 minute:['新浪财经','东方财富','腾讯财经'].map(id=>({id,label:id})),
 time:[{id:'腾讯财经',label:'腾讯财经 · 分时'}]
};
export const GROUPS=Object.keys(SOURCES);
export const groupFor=period=>period==='time'?'time':period.endsWith('m')?'minute':'daily';
export function preferences(raw){
 const limit=raw?.limit;
 const choices={};
 for(const g of GROUPS)choices[g]=SOURCES[g].find(s=>s.id===raw?.choices?.[g])?.id||null;
 return {limit:Number.isInteger(limit)&&limit>=300&&limit<=6000?limit:2000,choices};
}
export function pick(rows,previous,limit){
 const valid=rows.filter(r=>r.ok&&Number.isFinite(r.ms)&&r.ms>=0);
 const last=valid.find(r=>r.id===previous);
 const fastest=valid.slice().sort((a,b)=>a.ms-b.ms)[0];
 if(!fastest)return {id:previous||null,reason:'全部测试失败，保留原选择并重试'};
 if(last&&last.ms<=limit)return {id:previous,reason:'上次所选线路正常，继续使用'};
 return {id:fastest.id,reason:!previous?'首次使用，选择最快可用源':!last?'原线路不可用，已选最快可用源':
  fastest.id===previous?'超过阈值，仍是最快可用源':'原线路超过阈值，已选最快可用源'};
}
export function ordered(group,current,results=[]){
 const score=s=>{const r=results.find(x=>x.id===s.id);return s.id===current?-1:!r?10000:r.ok?r.ms:20000;};
 return SOURCES[group].slice().sort((a,b)=>score(a)-score(b));
}
