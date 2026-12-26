import {useEffect,useState} from 'react';
import {fundingLabel} from '../shared/derivatives.js';
export default function useFunding(enabled){
 const [snapshot,setSnapshot]=useState(null),[failed,setFailed]=useState(false),[now,setNow]=useState(Date.now());
 useEffect(()=>{if(!enabled||!window.marketDesk.funding)return;let stopped=false,timer;const clock=setInterval(()=>setNow(Date.now()),1000);
  async function poll(){try{const r=await window.marketDesk.funding();if(!stopped){setSnapshot(r);setFailed(false);setNow(Date.now());}}catch{if(!stopped)setFailed(true);}finally{if(!stopped)timer=setTimeout(poll,10000);}}
  poll();return()=>{stopped=true;clearTimeout(timer);clearInterval(clock);};
 },[enabled]);
 const map=new Map((snapshot?.rows||[]).map(r=>[r.instId,r]));
 return {label:id=>fundingLabel(map.get(id),now+(snapshot?.offset||0),{failed:failed||!enabled}),clockUnverified:snapshot?.clockUnverified,fetchedAt:snapshot?.fetchedAt};
}
