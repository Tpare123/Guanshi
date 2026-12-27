import fs from 'node:fs/promises';
import path from 'node:path';
import {defaultState,sanitizeState,normalizeBars,mergeBars} from '../shared/model.js';
export async function atomicJSON(file,value){await fs.mkdir(path.dirname(file),{recursive:true});const temp=file+'.tmp';await fs.writeFile(temp,JSON.stringify(value));await fs.rename(temp,file);}
export class Store{
 constructor(root){this.root=root;this.cacheDir=path.join(root,'cache');this.state=defaultState();this.cache=new Map();this.queue=Promise.resolve();this.warning='';}
 async init(){try{this.state=sanitizeState(JSON.parse(await fs.readFile(path.join(this.root,'settings.json'),'utf8')));}catch(e){if(e.code!=='ENOENT')this.warning='设置文件损坏，已使用默认设置；原文件保留为 settings.recovery.json';if(e.code!=='ENOENT')await fs.copyFile(path.join(this.root,'settings.json'),path.join(this.root,'settings.recovery.json')).catch(()=>{});}return this.state;}
 async saveState(input){const state=sanitizeState(input);this.queue=this.queue.catch(()=>{}).then(()=>atomicJSON(path.join(this.root,'settings.json'),state));await this.queue;this.state=state;return state;}
 async getCache(key){if(this.cache.has(key))return this.cache.get(key);const dir=this.cacheDir;if(!dir)return null;try{const data=JSON.parse(await fs.readFile(path.join(dir,key+'.json'),'utf8'));if(dir!==this.cacheDir)return null;data.bars=normalizeBars(data.bars);this.cache.set(key,data);return data;}catch{return null;}}
 async putCache(key,data,older=false){const dir=this.cacheDir;const previous=await this.getCache(key);if(dir!==this.cacheDir)return data;let same=previous?.source===data.source&&previous?.actualAdjustment===data.actualAdjustment;
  // A corporate action can rebase every adjusted historical bar. Never splice stale adjusted history onto a new basis.
  if(same&&data.actualAdjustment!=='none'&&!older){const newer=new Map(data.bars.map(b=>[b.time,b]));same=!previous.bars.some(b=>{const n=newer.get(b.time);return n&&b.time!==previous.bars.at(-1)?.time&&Math.abs(n.close-b.close)>0.00001;});}
  const merged={...data,bars:same?mergeBars(previous.bars,data.bars):data.bars};if(!older&&same&&previous.bars[0]?.time<data.bars[0]?.time)merged.hasMore=previous.hasMore;
  // Keep complete daily history; cache only valid returned bars, never interpolate missing market sessions.
  this.cache.set(key,merged);
  if(dir){
   this.queue=this.queue.catch(()=>{}).then(async()=>{
    if(dir!==this.cacheDir)return;
    if(dir===path.join(this.root,'cache'))await fs.mkdir(dir,{recursive:true});else await fs.access(dir);
    await atomicJSON(path.join(dir,key+'.json'),merged);
   });
   try{await this.queue;}catch{merged.note='行情缓存写入失败，请检查存储位置。'+(merged.note||'');}
  }
  return merged;
 }
}
