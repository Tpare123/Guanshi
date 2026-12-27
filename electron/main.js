import {app,BrowserWindow,ipcMain,net,session,dialog,shell} from 'electron';
import path from 'node:path';
import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {createProviders} from './providers.js';
import {createFlowProviders} from './flow-providers.js';
import {createAutoKol} from './auto-kol.js';
import {createKolProviders} from './kol-providers.js';
import {createDerivativeProviders} from './derivative-providers.js';
import {createFxProviders} from './fx-providers.js';
import {dataRoot,runtimePaths,storage} from './storage.js';
import {Store,atomicJSON} from './store.js';
import {createRoutes} from './source-routes.js';
import {makeChecker,links} from './updates.js';
import {groupFor} from '../shared/source-policy.js';
import {cacheKey,validateWatchlists,validateCandleRequest,MARKETS} from '../shared/model.js';

const here=path.dirname(fileURLToPath(import.meta.url));
const local=app.isPackaged?path.join(path.dirname(app.getPath('exe')),'data'):path.join(here,'..','data');
let root;
try{
 root=dataRoot(local,app.getPath('appData'));
 runtimePaths(app,root);
}catch(e){
 dialog.showErrorBox('观市 · 数据目录不可用','无法使用数据目录，请检查磁盘与写入权限。\n'+e.message);
 app.exit(1);
 throw e;
}
app.setAppUserModelId('local.marketdesk.app');
let win,store,providers,routes,direct,sourceVersion=0;
const sourceFile=path.join(root,'sources.json');
async function download(url,transport,timeout,encoding='utf-8'){
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),timeout);
 try{
  const r=await transport.fetch(url,{cache:'no-store',signal:ctrl.signal,credentials:'omit',redirect:'error',
   headers:{'User-Agent':'MarketDesk/1.6.1','Referer':url.includes('okx.com/')?'https://www.okx.com/':url.includes('sina')?'https://finance.sina.com.cn/':'https://gu.qq.com/'}});
  if(!r.ok)throw Error('HTTP '+r.status);
  return new TextDecoder(encoding).decode(await r.arrayBuffer());
 }finally{clearTimeout(timer);}
}
// Use the same two transports for both A-share probes and chart requests.
// Preserve the native TLS path on networks where Chromium's route fails.
async function cnDownload(url,encoding){
 const native={fetch},system=session.defaultSession;
 const firstNative=new URL(url).hostname==='push2his.eastmoney.com';
 try{return await download(url,firstNative?native:system,2500,encoding);}
 catch{return download(url,firstNative?system:native,4000,encoding);}
}
async function initSources(){
 direct=session.fromPartition('market-direct',{cache:false});
 await direct.setProxy({mode:'direct'});
 const initial=await fs.readFile(sourceFile,'utf8').then(JSON.parse).catch(()=>null);
 const probe=createProviders(cnDownload);
 let previous='';
 routes=createRoutes({initial,save:value=>atomicJSON(sourceFile,value),
  read:(url,route,timeout)=>download(url,route.direct?direct:session.defaultSession,timeout),
  probeCn:(g,source)=>probe.candles({instrument:{id:'sh600519',market:'cn',name:'贵州茅台',kind:'stock'},period:{daily:'1D',minute:'5m',time:'time'}[g],adjustment:'none',source}),
  onChange:status=>{
   const key=JSON.stringify(status.choices);
   if(key!==previous){previous=key;sourceVersion++;recent.clear();}
   if(win&&!win.isDestroyed())win.webContents.send('sources:update',status);
  }
 });
 register('sources:status',()=>routes.status());
 register('sources:select',p=>routes.select(p));
 register('sources:test',()=>routes.test());
 routes.test().catch(e=>console.warn('数据源测速',e.message));
}

const requests=new Map(),recent=new Map();
async function readText(url,encoding='utf-8'){
 const key=sourceVersion+'|'+url+'|'+encoding;if(requests.has(key))return requests.get(key);
 const cached=recent.get(key);if(cached&&Date.now()-cached.time<(url.includes('okx.com/api/v5/market/candles')?0:1200))return cached.text;
 const task=(async()=>{
  if(url.startsWith('https://www.okx.com/api/v5/')){
   const text=await routes.get(url);
   recent.set(key,{time:Date.now(),text});if(recent.size>150)recent.delete(recent.keys().next().value);
   return text;
  }
  if(['push2his.eastmoney.com','web.ifzq.gtimg.cn','ifzq.gtimg.cn','quotes.sina.cn'].includes(new URL(url).hostname)){
   return cnDownload(url,encoding);
  }
  const isOKX=['www.okx.com','api.binance.com','fapi.binance.com','api.kraken.com'].includes(new URL(url).hostname);
  const methods=isOKX?[u=>net.fetch(u),u=>fetch(u)]:[u=>fetch(u),u=>net.fetch(u)];
  let last;for(const [index,method]of methods.entries()){
   const ctrl=new AbortController();const timeout=setTimeout(()=>ctrl.abort(),index===0?9000:7000);
   try{const fn=(isOKX?index===0:index===1)?net.fetch.bind(net):fetch;const r=await fn(url,{signal:ctrl.signal,cache:'no-store',headers:{'User-Agent':'MarketDesk/1.0','Referer':url.includes('sina')?'https://finance.sina.com.cn/':isOKX?'https://www.okx.com/':'https://gu.qq.com/'}});if(!r.ok)throw Error('HTTP '+r.status);const text=new TextDecoder(encoding).decode(await r.arrayBuffer());recent.set(key,{time:Date.now(),text});if(recent.size>150)recent.delete(recent.keys().next().value);return text;}catch(e){last=e;}finally{clearTimeout(timeout);}
  }throw Error(last?.name==='AbortError'?'连接超时，请检查网络或代理':last?.message||'网络连接失败');
 })();requests.set(key,task);try{return await task;}finally{requests.delete(key);}
}
function register(name,fn){ipcMain.handle(name,async(event,...args)=>{try{if(event.sender!==win?.webContents)throw Error('无效的窗口请求');return {ok:true,value:await fn(...args)};}catch(e){return {ok:false,error:e.message};}});}
async function applyProxy(proxy){await session.defaultSession.setProxy(proxy?{mode:'fixed_servers',proxyRules:proxy}:{mode:'system'});await session.defaultSession.closeAllConnections();}
async function setup(){
 store=new Store(root);await store.init();
 const disk=storage(root,store);
 if(Object.keys(disk.info().issues).length)store.warning+=' 存储目录不可用，请检查软件设置。';
 register('storage:manage',(action,key)=>disk.control(action,key,async label=>{
  const result=await dialog.showOpenDialog(win,{title:'选择'+label+'的上级文件夹',properties:['openDirectory','createDirectory']});
  return result.canceled?null:result.filePaths[0];
 },dir=>shell.openPath(dir)));
 await applyProxy(store.state.proxy);await initSources();providers=createProviders(readText);
 register('state:get',()=>({state:store.state,warning:store.warning,dataPath:root,version:app.getVersion()}));
 register('state:save',async value=>{const old=store.state.proxy;const state=await store.saveState(value);if(state.proxy!==old){await applyProxy(state.proxy);recent.clear();sourceVersion++;routes.test().catch(()=>{});}return state;});
 register('market:search',(market,query,kind)=>providers.search(market,query,kind));
 register('market:quotes',items=>{if(!Array.isArray(items)||items.length>501)throw Error('自选数量超过限制');return providers.quotes(items);});
 register('market:catalog',()=>providers.instruments());
 const flowProviders=createFlowProviders(readText,providers.quotes);
 const kolProviders=createKolProviders(readText);const autoKol=createAutoKol(kolProviders);register('kol:auto',r=>autoKol.snapshot(r));
 const derivatives=createDerivativeProviders(readText);register('contract:funding',()=>derivatives.funding());register('contract:data',r=>derivatives.details(r));
 const fx=createFxProviders(readText);register('fx:quote',r=>fx.quote(r));register('fx:history',r=>fx.history(r));
 register('kol:search',r=>kolProviders.search(r));register('kol:positions',r=>kolProviders.snapshot(r));
 register('analysis:activity',request=>flowProviders.activity(request));
 // Extra analysis history does not mutate the chart cache or its pagination.
 register('analysis:history',request=>{
  const clean=validateCandleRequest(request),source=request.source;
  if(!['OKX','腾讯财经','新浪财经','东方财富'].includes(source))throw Error('无效的分析数据源');
  if((clean.instrument.market==='cn')===(source==='OKX'))throw Error('分析数据源与市场不符');
  return providers.candles({...clean,source});
 });
 register('market:candles',async request=>{
  request=validateCandleRequest(request);const key=cacheKey(request.instrument,request.period,request.adjustment);const cached=await store.getCache(key);
  const g=request.instrument.market==='cn'?groupFor(request.period):'okx',selected=routes.status().choices[g];
  try{
   let response;
   if(g==='okx'||request.before){
    response=await providers.candles({...request,source:cached?.source});
   }else{
    const errors=[];
    for(const route of routes.order(g)){
     try{response=await providers.candles({...request,source:route.id});break;}
     catch(e){errors.push(e.message);}
    }
    if(errors.length)routes.recover();
    if(!response)throw Error(errors.join(' / '));
   }
   if(g!=='okx'&&routes.status().choices[g]!==selected)throw Error('已切换数据源，请等待刷新');
   // A new intraday session replaces yesterday's timeline rather than joining the two days.
   if(request.period==='time') {store.cache.delete(key);if(store.cacheDir)await fs.unlink(path.join(store.cacheDir,key+'.json')).catch(()=>{});}
   return await store.putCache(key,response,Boolean(request.before));
  }catch(e){if(cached?.bars.length&&(g==='okx'||!selected||cached.source===selected))return {...cached,stale:true,error:e.message,note:'网络读取失败，显示上次缓存。'+(cached.note||'')};throw e;}
 });
 register('watch:export',async()=>{const result=await dialog.showSaveDialog(win,{title:'导出三个市场的自选',defaultPath:disk.exportPath(),filters:[{name:'自选备份',extensions:['json']}]});if(result.canceled)return null;await atomicJSON(result.filePath,{app:'market-desk',version:1,exportedAt:new Date().toISOString(),watchlists:store.state.watchlists});return result.filePath;});
 register('watch:import',async()=>{const result=await dialog.showOpenDialog(win,{title:'导入自选备份',properties:['openFile'],filters:[{name:'自选备份',extensions:['json']}]});if(result.canceled)return null;const file=result.filePaths[0];if((await fs.stat(file)).size>2*1024*1024)throw Error('备份文件超过2MB');const data=JSON.parse(await fs.readFile(file,'utf8'));if(data.app!=='market-desk'||data.version!==1)throw Error('请选择观市导出的自选备份');const incoming=validateWatchlists(data.watchlists),watchlists={};for(const m of MARKETS)watchlists[m]=[...new Map([...store.state.watchlists[m],...incoming[m]].map(x=>[x.id,x])).values()];await store.saveState({...store.state,watchlists});return store.state;});
 register('app:updates',makeChecker((url,opts)=>net.fetch(url,opts),app.getVersion()));
 register('app:external',name=>{const urls={...links,tradingview:'https://www.tradingview.com/',okx:'https://www.okx.com/trade-spot/btc-usdt',tencent:'https://gu.qq.com/'};if(!Object.hasOwn(urls,name))throw Error('未知链接');return shell.openExternal(urls[name]);});
 win=new BrowserWindow({width:1500,height:950,minWidth:1080,minHeight:720,backgroundColor:'#101217',icon:path.join(here,'..','assets','icon.ico'),title:'观市 · 三市场行情',autoHideMenuBar:true,show:false,webPreferences:{preload:path.join(here,'preload.cjs'),nodeIntegration:false,contextIsolation:true,sandbox:true}});
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}));win.webContents.on('will-navigate',event=>event.preventDefault());
 win.once('ready-to-show',()=>win.show());await win.loadFile(path.join(here,'..','dist','index.html'));
}
if(!app.requestSingleInstanceLock()&&!process.env.MARKET_DESK_TEST)app.quit();
else {app.on('second-instance',()=>{if(win){if(win.isMinimized())win.restore();win.focus();}});app.whenReady().then(setup).catch(e=>{dialog.showErrorBox('观市无法启动',e.message+'\n请把软件解压到可写入的目录后重试。');app.quit();});}
app.on('window-all-closed',()=>app.quit());
let quitFlushed=false;app.on('before-quit',event=>{if(!quitFlushed&&store){event.preventDefault();quitFlushed=true;store.queue.catch(()=>{}).finally(()=>app.quit());}});
