const repo='Tpare123/Guanshi';
const base='https://github.com/'+repo;
export const links=Object.freeze({
 github:base,releases:base+'/releases/latest',issues:base+'/issues',
 license:base+'/blob/main/LICENSE',site:'https://tpare123.github.io/#research'
});
function parts(v){
 if(!/^(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})$/.test(v))throw Error();
 return v.split('.').map(Number);
}
export function inspectRelease(data,current){
 if(data.draft!==false||data.prerelease!==false||!data.tag_name?.startsWith('v'))throw Error();
 const version=data.tag_name.slice(1),a=parts(version),b=parts(current);
 const delta=a.map((n,i)=>n-b[i]).find(Boolean)||0;
 const name='Guanshi-'+version+'-Windows-x64.zip';
 const asset=data.assets.find(x=>x.name===name);
 if(!asset||asset.state!=='uploaded'||!(asset.size>0)||
    asset.browser_download_url!==base+'/releases/download/v'+version+'/'+name||
    !/^sha256:[a-f0-9]{64}$/.test(asset.digest))throw Error();
 return {status:delta>0?'new':'current',version,name,sha:asset.digest.slice(7)};
}
export function makeChecker(request,current,now=Date.now){
 let pending,cache,until=0,etag,blocked=0;
 async function run(){
  const headers={Accept:'application/vnd.github+json'};
  if(etag)headers['If-None-Match']=etag;
  let r;
  try{
   r=await request('https://api.github.com/repos/'+repo+'/releases/latest',
    {headers,credentials:'omit',redirect:'error',signal:AbortSignal.timeout(10000)});
   if(r.status===304&&cache){until=now()+30000;return cache;}
   if(r.status===429||r.status===403){
    const delay=r.headers.get('retry-after');
    blocked=Math.max(now()+60000,Number(r.headers.get('x-ratelimit-reset'))*1000||0,
      (Number.isFinite(Number(delay))?now()+Number(delay)*1000:Date.parse(delay))||0);
    return {status:'limited'};
   }
   if(!r.ok)return {status:r.status===404?'missing':'offline'};
   const data=await r.json();
   cache=inspectRelease(data,current);
   etag=r.headers.get('etag');
   until=now()+30000;
   return cache;
  }catch(e){return {status:!r||e.name==='TimeoutError'?'offline':'invalid'};}
 }
 return ()=>{
  if(now()<blocked)return {status:'limited'};
  if(now()<until)return cache;
  return pending??=run().finally(()=>{pending=null;});
 };
}
