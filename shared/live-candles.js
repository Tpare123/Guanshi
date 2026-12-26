import { normalizeBars, chinaDate } from './model.js';

// Keep complete exchange OHLCV snapshots. Never manufacture a candle from a
// 24h ticker, whose timestamp, high/low and volume belong to a different window.
export function mergeLiveCandles(snapshot, live, period) {
 if(!snapshot?.bars?.length||snapshot.source!=='OKX'||!live?.bars?.length)return snapshot;
 const map=new Map(snapshot.bars.map(b=>[b.time,b]));
 for(const bar of live.bars){
  const old=map.get(bar.time);
  // A slow REST response cannot rewind a newer streamed candle, and a newer
  // REST response (more accumulated volume / final confirmation) wins too.
  if(old&&(old.volume>bar.volume||(old.confirmed&&!bar.confirmed)))continue;
  map.set(bar.time,bar);
 }
 let bars=normalizeBars([...map.values()]);
 if(period==='time'){
  const today=chinaDate(bars.at(-1).time);bars=bars.filter(b=>chinaDate(b.time)===today);
  let volume=0,amount=0;bars=bars.map(b=>{volume+=b.volume;amount+=b.amount||0;return {...b,average:volume?amount/volume:b.close};});
 }
 const fresh=live.status==='live'&&Date.now()-live.receivedAt<15000;
 return {...snapshot,bars,stale:snapshot.stale&&!fresh,...(snapshot.stale&&fresh?{note:'历史使用本地缓存；当前K线实时推送'}:{})};
}

export function candleQuote(quote, data) {
 const bar=data?.source==='OKX'?data.bars?.at(-1):null;
 if(!bar)return quote;
 const previous=quote?.previous;
 return {...quote,last:bar.close,change:Number.isFinite(previous)?bar.close-previous:0,changePct:previous?(bar.close/previous-1)*100:0};
}
