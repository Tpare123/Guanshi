import {execFile} from 'node:child_process';import {promisify} from 'node:util';
const exec=promisify(execFile);
export function parseWindowsProxy(enabled,server){const flag=enabled.match(/ProxyEnable\s+REG_DWORD\s+(0x[0-9a-f]+)/i);const value=server.match(/ProxyServer\s+REG_SZ\s+([^\r\n]+)/i)?.[1]?.trim();return flag&&parseInt(flag[1],16)===1&&value?value:null;}
export async function resolveProxyConfig(explicit){if(explicit)return {mode:'fixed_servers',proxyRules:explicit};
 if(process.platform==='win32'){try{const key='HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings';const [enabled,server]=await Promise.all(['ProxyEnable','ProxyServer'].map(value=>exec('reg.exe',['query',key,'/v',value],{windowsHide:true,timeout:2500})));const rules=parseWindowsProxy(enabled.stdout,server.stdout);if(rules)return {mode:'fixed_servers',proxyRules:rules};}catch{}}
 return {mode:'system'};
}
