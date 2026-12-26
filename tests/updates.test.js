import {test} from 'node:test';
import assert from 'node:assert/strict';
import {links,makeChecker,inspectRelease} from '../electron/updates.js';
const name='Guanshi-1.10.0-Windows-x64.zip';
const asset={name,state:'uploaded',size:50,digest:'sha256:'+'a'.repeat(64),browser_download_url:links.github+'/releases/download/v1.10.0/'+name};
const data={draft:false,prerelease:false,tag_name:'v1.10.0',assets:[asset]};
test('stable numeric versions and trusted asset',()=>{
 assert.equal(inspectRelease(data,'1.9.0').status,'new');
 assert.equal(inspectRelease(data,'1.10.0').status,'current');
 for(const override of [{prerelease:true},{draft:true},{tag_name:'v1.11.0-alpha'},{assets:[]},
 {assets:[{...asset,digest:''}]},{assets:[{...asset,browser_download_url:'https://example.org'}]}])
 assert.throws(()=>inspectRelease({...data,...override},'1.0.0'));
});
test('manual checks coalesce, revalidate and back off',async()=>{
 let n=0,t=0;
 const check=makeChecker(async(url,opts)=>{
  n++;
  if(n===1)return Response.json(data,{headers:{etag:'abc'}});
  if(n===2){assert.equal(opts.headers['If-None-Match'],'abc');return new Response(null,{status:304});}
  return new Response(null,{status:429,headers:{'Retry-After':'120'}});
 },'1.7.0',()=>t);
 await Promise.all([check(),check()]);assert.equal(n,1);
 t=35000;assert.equal((await check()).status,'new');
 t=70000;assert.equal((await check()).status,'limited');
 t+=90000;await check();assert.equal(n,3);
});
test('network and malformed responses are distinct',async()=>{
 assert.equal((await makeChecker(()=>Promise.reject(Error()),'1.7.0')()).status,'offline');
 assert.equal((await makeChecker(()=>Response.json({}),'1.7.0')()).status,'invalid');
});
