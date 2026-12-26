import React,{useState,useRef} from 'react';
import mark from '../assets/github.svg?raw';
import logo from '../assets/icon.ico';
import './about.css';

const messages={
 current:'已是最新正式版',new:'发现新版本',limited:'GitHub 限制了请求，请稍后再试。',
 missing:'尚未找到公开正式版。',invalid:'版本或 Windows 附件信息异常，请到发布页核对。',
 offline:'无法连接 GitHub，请检查网络后重试。',busy:'正在连接 GitHub…'
};
export default function About({bridge,version}){
 const dialog=useRef(null);
 const [result,set]=useState({}),[error,fail]=useState(false);
 const open=id=>{fail(false);bridge.openExternal(id).catch(()=>fail(true));};
 async function check(){
  fail(false);set({status:'busy'});
  try{set(await bridge.checkUpdates());}catch{set({status:'offline'});}
 }
 return <>
  <button className="gh-trigger" title="GitHub · 关于与检查更新" aria-label="GitHub · 关于与检查更新"
   onClick={()=>dialog.current.showModal()} dangerouslySetInnerHTML={{__html:mark}}/>
  <dialog className="gh-about" ref={dialog} aria-labelledby="about-title" onClick={e=>{if(e.target===dialog.current)dialog.current.close();}}>
   <section>
    <div className="gh-title"><img src={logo} width="48" height="48" alt=""/><div>
     <h2 id="about-title">观市 <small>v{version}</small></h2>Windows x64 · 制作人 Tpare123</div>
     <button aria-label="关闭关于窗口" onClick={()=>dialog.current.close()}>×</button></div>
    <div className="gh-update">
     <div><strong>正式版更新</strong><button disabled={result.status==='busy'} onClick={check}>检查更新</button></div>
     <p role="status">{messages[result.status]||'仅在点击时查询 GitHub，不上传自选与设置。'}{result.version&&' · v'+result.version}</p>
     {result.sha&&<details><summary>Windows ZIP · SHA-256</summary><code>{result.name}<br/>{result.sha}</code></details>}
     {result.status==='new'&&<button onClick={()=>open('releases')}>前往发布页下载新版本 ↗</button>}
    </div>
    <button className="gh-repo" onClick={()=>open('github')}>GitHub　Tpare123 / Guanshi　↗</button>
    <div className="gh-nav">{Object.entries({releases:'发布与日志',issues:'问题反馈',site:'软件目录',license:'MIT 许可'}).map(([k,t])=><button key={k} onClick={()=>open(k)}>{t} ↗</button>)}</div>
    {error&&<p role="alert">打开链接失败，请在浏览器访问 github.com/Tpare123/Guanshi</p>}
    <footer>投资有风险。趋势预测与挂单建议仅供参考，盈亏自负。</footer>
   </section>
  </dialog>
 </>;
}
