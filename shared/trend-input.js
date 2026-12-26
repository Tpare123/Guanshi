import {normalizeBars} from './model.js';

export function sameBasis(a,b){return a?.source===b?.source&&a?.actualAdjustment===b?.actualAdjustment;}
export function historyCompatible(history,current){
 if(!sameBasis(history,current))return false;
 if(current.actualAdjustment==='none')return true;
 const fresh=new Map(current.bars.slice(0,-1).map(b=>[b.time,b]));
 return !history.bars.some(b=>fresh.has(b.time)&&Math.abs(fresh.get(b.time).close-b.close)>1e-5);
}
// Only older history is supplementary. Every overlapping chart candle wins.
export function analysisBars(current,history){
 if(!current)return [];
 const older=historyCompatible(history,current)?history.bars.filter(b=>b.time<current.bars[0]?.time):[];
 return normalizeBars([...older,...current.bars]).slice(-6000);
}
export function candleVersion(data){
 return JSON.stringify([data?.source,data?.actualAdjustment,data?.bars.map(b=>[b.time,b.open,b.high,b.low,b.close,b.volume,b.confirmed])]);
}
