import React,{useState,useEffect} from 'react';

export default function Storage({bridge}){
 const [data,setData]=useState(null),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 async function run(action,key){
  setBusy(true);setMessage('');
  try{
   const next=await bridge.storage(action,key);
   if(data&&next[key]!==data[key])setMessage('已切换，原文件保留在旧目录。');
   setData(next);
  }catch(e){setMessage('操作失败，请检查路径、权限和剩余空间。'+e.message);}
  finally{setBusy(false);}
 }
 useEffect(()=>{run('info');},[]);
 return <div className="settings-section disk-settings">
  <h3>存储位置</h3>
  <p>更改立即生效，仅影响后续读写。原文件不搬移。选择上级目录后自动创建观市专用子目录。</p>
  {data&&[['root','自选、设置与运行数据'],['cache','行情缓存'],['exports','自选导出默认目录']].map(([key,label])=>
   <div key={key} className="disk-path" data-testid={'disk-'+key}>
    <div><strong>{label}</strong>
     <button disabled={busy} onClick={()=>run('open',key)}>打开</button>
     {key!=='root'&&<>
      <button disabled={busy} onClick={()=>run('choose',key)}>更改</button>
      <button disabled={busy} onClick={()=>run('reset',key)}>恢复默认</button>
     </>}
    </div>
    <p>{data[key]}</p>
    {data.issues[key]&&<span role="alert">{data.issues[key]}</span>}
   </div>)}
  {message&&<p role="status">{message}</p>}
 </div>;
}
