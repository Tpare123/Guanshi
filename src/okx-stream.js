import { normalizeBars, OKX_PERIODS } from '../shared/model.js';

// Chromium WebSocket uses the same Electron session/system proxy as REST.
// Only a fixed public market-data endpoint is reachable; no credentials.
export function subscribeCandles(instrument, period, onBars, onStatus) {
 if(instrument.market==='cn'||!OKX_PERIODS.includes(period))return ()=>{};
 const channel='candle'+(period==='time'?'1m':period);
 let stopped=false,socket,retry,heartbeat,attempt=0,lastMessage=0;
 function connect(){
  if(stopped)return;
  onStatus('connecting');
  lastMessage=Date.now();const ws=globalThis.window?.marketDesk?.createWebSocket?.()??new WebSocket('wss://ws.okx.com/ws/v5/business');socket=ws;
  ws.onopen=()=>{lastMessage=Date.now();ws.send(JSON.stringify({op:'subscribe',args:[{channel,instId:instrument.id}]}));};
  ws.onmessage=event=>{
   if(stopped||ws!==socket)return;lastMessage=Date.now();
   if(event.data==='pong')return;
   try{
    const message=JSON.parse(event.data);
    if(message.event==='error'){ws.close();return;}
    if(message.arg?.channel!==channel||message.arg?.instId!==instrument.id||!Array.isArray(message.data))return;
    const bars=normalizeBars(message.data.filter(Array.isArray).map(a=>({time:+a[0]/1000,open:+a[1],high:+a[2],low:+a[3],close:+a[4],volume:+(instrument.kind==='swap'?a[6]:a[5]),amount:+a[7],confirmed:a[8]==='1'})));
    if(!bars.length)return;attempt=0;onBars(bars,Date.now());onStatus('live');
   }catch{/* A malformed frame must not replace a valid candle. */}
  };
  ws.onerror=()=>ws.close();
  ws.onclose=()=>{clearInterval(heartbeat);if(stopped||ws!==socket)return;onStatus('retrying');retry=setTimeout(connect,Math.min(1000*2**attempt++,15000));};
  heartbeat=setInterval(()=>{
   if(Date.now()-lastMessage>30000){ws.close();return;}
   if(ws.readyState===WebSocket.OPEN&&Date.now()-lastMessage>15000)ws.send('ping');
  },5000);
 }
 connect();
 return()=>{stopped=true;clearTimeout(retry);clearInterval(heartbeat);socket?.close();};
}
