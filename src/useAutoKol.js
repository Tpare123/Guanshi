import {useEffect,useState} from 'react';
export default function useAutoKol(instrument,enabled){
 const [state,setState]=useState(null),[now,setNow]=useState(Date.now());const id=instrument?.id;
 useEffect(()=>{setState(null);if(!enabled||!id||!window.marketDesk.kolAuto)return;let stopped=false,timer;const clock=setInterval(()=>setNow(Date.now()),1000);
  async function poll(){setState(s=>({...s,id,busy:true}));try{const snapshot=await window.marketDesk.kolAuto({instrument});if(!stopped)setState({id,snapshot,busy:false,error:''});}catch(e){if(!stopped)setState(s=>({...s,id,busy:false,error:e.message}));}finally{if(!stopped)timer=setTimeout(poll,30000);}}
  poll();return()=>{stopped=true;clearTimeout(timer);clearInterval(clock);};
 },[id,enabled]);
 const s=state?.id===id?state:null;return {...s,stale:!enabled||!!s?.error||!s?.snapshot||now-s.snapshot.fetchedAt>60000};
}
