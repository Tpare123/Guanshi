const {contextBridge,ipcRenderer}=require('electron');
async function invoke(name,...args){const r=await ipcRenderer.invoke(name,...args);if(!r.ok)throw Error(r.error);return r.value;}
contextBridge.exposeInMainWorld('marketDesk',{
 storage:(action,key)=>invoke('storage:manage',action,key),
 checkUpdates:()=>invoke('app:updates'),
 sourceStatus:()=>invoke('sources:status'),testSources:()=>invoke('sources:test'),selectSource:p=>invoke('sources:select',p),
 onSources:fn=>{const listener=(_e,value)=>fn(value);ipcRenderer.on('sources:update',listener);return ()=>ipcRenderer.removeListener('sources:update',listener);},
 fxQuote:r=>invoke('fx:quote',r),fxHistory:r=>invoke('fx:history',r),
 funding:()=>invoke('contract:funding'),contractData:r=>invoke('contract:data',r),
 kolAuto:r=>invoke('kol:auto',r),
 kolSearch:r=>invoke('kol:search',r),kolPositions:r=>invoke('kol:positions',r),
 analysisHistory:r=>invoke('analysis:history',r),
 analysisActivity:r=>invoke('analysis:activity',r),
 getState:()=>invoke('state:get'),saveState:s=>invoke('state:save',s),search:(m,q,k)=>invoke('market:search',m,q,k),quotes:items=>invoke('market:quotes',items),candles:r=>invoke('market:candles',r),catalog:()=>invoke('market:catalog'),exportWatchlist:()=>invoke('watch:export'),importWatchlist:()=>invoke('watch:import'),openExternal:n=>invoke('app:external',n)
});
