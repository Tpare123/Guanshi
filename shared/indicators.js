// Calculation seed and MACD histogram conventions follow the selected market profile.
export function sma(values, n){let sum=0;return values.map((v,i)=>{sum+=v;if(i>=n)sum-=values[i-n];return i>=n-1?sum/n:null;});}
export function ema(values,n){let prev;const a=2/(n+1);return values.map(v=>{if(v==null)return null;prev=prev===undefined?v:a*v+(1-a)*prev;return prev;});}
export function boll(values,n,k){const mid=sma(values,n);return mid.map((v,i)=>{if(v==null)return null;let sq=0;for(let j=i-n+1;j<=i;j++)sq+=(values[j]-v)**2;const sd=Math.sqrt(sq/n);return {mid:v,upper:v+k*sd,lower:v-k*sd};});}
export function macd(values,fast,slow,signal,multiplier=2){const f=ema(values,fast),s=ema(values,slow),dif=f.map((x,i)=>x-s[i]),dea=ema(dif,signal);return dif.map((x,i)=>({dif:x,dea:dea[i],hist:(x-dea[i])*multiplier}));}
export function kdj(bars,n,ks,ds){let k=50,d=50;return bars.map((b,i)=>{const start=Math.max(0,i-n+1);let high=-Infinity,low=Infinity;for(let j=start;j<=i;j++){high=Math.max(high,bars[j].high);low=Math.min(low,bars[j].low);}const rsv=high===low?50:100*(b.close-low)/(high-low);k=((ks-1)*k+rsv)/ks;d=((ds-1)*d+k)/ds;return {k,d,j:3*k-2*d};});}
export function rsi(values,n,profile='cn'){
 let gain=0,loss=0;return values.map((v,i)=>{if(i===0)return null;const delta=v-values[i-1],g=Math.max(0,delta),l=Math.max(0,-delta);
 if(profile==='cn'){gain=(gain*(n-1)+g)/n;loss=(loss*(n-1)+l)/n;}
 else if(i<=n){gain+=g/n;loss+=l/n;if(i<n)return null;}else {gain=(gain*(n-1)+g)/n;loss=(loss*(n-1)+l)/n;}
 return gain+loss===0?50:loss===0?100:gain===0?0:100*gain/(gain+loss);});
}
export function calculateIndicators(bars,config,profile){
 const c=bars.map(b=>b.close),v=bars.map(b=>b.volume),out={};
 for(const [name,{enabled,params:p}]of Object.entries(config)){if(!enabled)continue;
 if(name==='MA')out.MA=p.map(n=>sma(c,n));if(name==='EMA')out.EMA=p.map(n=>ema(c,n));if(name==='BOLL')out.BOLL=boll(c,...p);
 if(name==='VOL')out.VOL=p.map(n=>sma(v,n));if(name==='MACD')out.MACD=macd(c,...p,profile==='cn'?2:1);if(name==='KDJ')out.KDJ=kdj(bars,...p);if(name==='RSI')out.RSI=p.map(n=>rsi(c,n,profile));
 }return out;
}
