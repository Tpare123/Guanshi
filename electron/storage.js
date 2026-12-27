import path from 'node:path';
import fs from 'node:fs';
import {randomUUID,createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {atomicJSON} from './store.js';

const names={cache:'行情缓存',exports:'自选导出'};
const join=path.join;
function writable(dir,create=false){
 if(create)fs.mkdirSync(dir,{recursive:true});
 const file=join(dir,'.write-'+randomUUID());
 fs.writeFileSync(file,'',{flag:'wx'});
 fs.unlinkSync(file);
 const {bavail,bsize}=fs.statfsSync(dir);
 if(bavail*bsize<1048576)throw Error('可用空间不足');
 return dir;
}
function fixedDrives(){
 if(process.platform!=='win32')return [];
 try{
  const script='[IO.DriveInfo]::GetDrives() | Where-Object {$_.DriveType -eq "Fixed" -and $_.IsReady} | ForEach-Object {$_.Name}';
  return execFileSync(join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe'),
   ['-NoProfile','-NonInteractive','-Command',script],{encoding:'utf8',windowsHide:true,timeout:4000})
   .trim().split(/\s+/).filter(s=>/^[D-Z]:\\$/i.test(s));
 }catch{return [];}
}
export function dataRoot(local,userPath){
 if(process.env.MARKET_DESK_DATA)return writable(process.env.MARKET_DESK_DATA,true);
 // Never silently replace an existing profile with a blank one.
 if(fs.existsSync(local)){
  const redirect=join(local,'数据位置.json');
  if(fs.existsSync(redirect)){
   const saved=JSON.parse(fs.readFileSync(redirect,'utf8'));
   if(!path.isAbsolute(saved.directory))throw Error('数据位置无效');
   return writable(saved.directory);
  }
  return writable(local);
 }
 if(!/^c:/i.test(local))try{return writable(local,true);}catch{}
 const id=createHash('sha256').update(userPath+'|'+local).digest('hex').slice(0,12);
 const fallback=join(userPath,'Guanshi',id);
 const candidates=fixedDrives().map(d=>join(d,'观市数据',id));
 for(const dir of [...candidates,fallback])if(fs.existsSync(dir))return writable(dir);
 for(const dir of candidates){
  try{writable(dir,true);}catch{continue;}
  // Remember a non-system drive across restarts, even if it disconnects.
  try{
   fs.mkdirSync(local,{recursive:true});
   fs.writeFileSync(join(local,'数据位置.json'),JSON.stringify({directory:dir}),{flag:'wx'});
  }catch(e){if(fs.existsSync(local))throw e;}
  return dir;
 }
 try{return writable(local,true);}catch{return writable(fallback,true);}
}
export function runtimePaths(app,root){
 const chromium=join(root,'chromium');
 for(const [key,dir] of Object.entries({userData:chromium,sessionData:chromium,logs:join(root,'logs'),crashDumps:join(root,'crashes')})){
  fs.mkdirSync(dir,{recursive:true});app.setPath(key,dir);
 }
}
const guide=`观市 Windows 数据目录
设置入口：右上角齿轮 → 存储位置。实际位置以界面为准。
settings.json 自选、指标、费用和代理设置。请备份，勿公开。
sources.json 数据源偏好，建议备份。storage.json 自定义目录指向，建议备份。
cache 行情历史缓存。关闭软件后可清理，离线历史会丢失。
自选导出 手动导出的自选文件，请单独备份，切换路径不会搬走旧文件。
chromium 浏览器运行数据。退出后仅可清理 Cache、GPUCache，不建议删除整个目录。
logs / crashes 运行日志和崩溃文件，退出后可清理，可能包含敏感信息。
升级前请退出并备份整个数据目录和自定义导出目录。请勿将本目录上传。
`;
export function storage(root,store){
 const file=join(root,'storage.json');
 const defaults={cache:join(root,'cache'),exports:join(root,'自选导出')};
 let paths={};

 try{
  if(fs.existsSync(file)){
   const saved=JSON.parse(fs.readFileSync(file,'utf8'));
   for(const k of Object.keys(names))if(Object.hasOwn(saved,k)){
    if(typeof saved[k]!=='string'||!path.isAbsolute(saved[k]))throw Error();
    paths[k]=saved[k];
   }
  }
 }catch{
  fs.copyFileSync(file,join(root,'storage.recovery-'+Date.now()+'.json'));
  paths={};
  store.warning+=' 存储配置损坏，已保留副本并使用默认目录。';
 }
 const current=k=>paths[k]||defaults[k];
 const issues={};
 for(const k of Object.keys(names)){

  try{writable(current(k),!paths[k]);}catch{issues[k]='目录不可用，请重新选择或恢复默认';}
 }
 store.cacheDir=issues.cache?null:current('cache');
 const note=join(root,'目录说明.txt');if(!fs.existsSync(note))fs.writeFileSync(note,guide,{flag:'wx'});
 const info=()=>({root,cache:current('cache'),exports:current('exports'),issues:{...issues}});
 let busy=false;
 async function control(action,key,pick,open){
  if(action==='info')return info();
  if(action==='open'&&key==='root'){const error=await open(root);if(error)throw Error(error);return info();}
  if(!Object.hasOwn(names,key))throw Error('未知目录');
  if(busy)throw Error('正在设置目录');
  busy=true;
  try{
   if(action==='open'){
    if(!fs.statSync(current(key)).isDirectory())throw Error('目录不可用');
    const error=await open(current(key));if(error)throw Error('无法打开该目录');return info();
   }
   let dest=defaults[key];
   if(action==='choose'){
    const parent=await pick(names[key]);
    if(!parent)return info();
    const real=fs.realpathSync(parent);
    dest=join(real,'观市-'+names[key]);
    for(const folder of [join(root,'chromium'),join(root,'logs'),join(root,'crashes'),current('cache'),current('exports')]){
     const rel=path.relative(folder,real);
     if(!rel||(!rel.startsWith('..')&&!path.isAbsolute(rel)))throw Error('不能嵌套在现有数据目录中');
    }
    if(fs.existsSync(dest)&&fs.lstatSync(dest).isSymbolicLink())throw Error('请选择普通文件夹');
   }else if(action!=='reset')throw Error('未知操作');
   if(action==='choose'&&fs.existsSync(dest)&&fs.readdirSync(dest).length&&!fs.existsSync(join(dest,'.guanshi-folder'))){
    throw Error('专用目录已存在其他文件，请换一个位置');
   }
   writable(dest,true);
   if(action==='choose'&&!fs.existsSync(join(dest,'.guanshi-folder'))){
    fs.writeFileSync(join(dest,'.guanshi-folder'),names[key],{flag:'wx'});
   }
   const next={...paths};
   if(action==='reset')delete next[key];else next[key]=dest;
   await atomicJSON(file,next);
   if(key==='cache'){
    store.cacheDir=dest;
    store.cache.clear();
   }
   if(action==='reset')delete paths[key];else paths[key]=dest;
   delete issues[key];return info();
  }finally{busy=false;}
 }
 return {info,control,exportPath(){
  try{return join(writable(current('exports')),'观市自选.json');}
  catch{throw Error('自选导出目录不可用，请在软件设置中重新选择');}
 }};
}
