import {packager} from '@electron/packager';
import fs from 'node:fs/promises';import path from 'node:path';import crypto from 'node:crypto';
const root=process.cwd(),stage=path.join(root,'.package-stage'),version=JSON.parse(await fs.readFile('node_modules/electron/package.json','utf8')).version;
const appVersion=JSON.parse(await fs.readFile('package.json','utf8')).version;
const releaseRoot=path.resolve(root,'release',process.env.MARKET_DESK_BUILD_DIR||'');
if(!releaseRoot.startsWith(path.join(root,'release')))throw Error('Release outside workspace');
const releaseTarget=path.resolve(releaseRoot,'观市-win32-x64');
for(const target of [stage,releaseTarget]){const rel=path.relative(root,target);if(!rel||rel.startsWith('..')||path.isAbsolute(rel))throw Error('Build target outside workspace');}
if(await fs.stat(path.join(releaseTarget,'data')).catch(()=>null))throw Error('发行目录已有用户数据，请先将现有发行版移到其他目录，再重新打包。');
const zipName=`electron-v${version}-win32-x64.zip`,zipPath=path.join(root,'.downloads',zipName);
const expected=JSON.parse(await fs.readFile('node_modules/electron/checksums.json','utf8'))[zipName];
const actual=crypto.createHash('sha256').update(await fs.readFile(zipPath)).digest('hex');if(actual!==expected)throw Error('Electron runtime checksum mismatch');
await fs.rm(stage,{recursive:true,force:true});await fs.mkdir(stage,{recursive:true});for(const dir of ['dist','electron','shared','assets'])await fs.cp(path.join(root,dir),path.join(stage,dir),{recursive:true});
await fs.writeFile(path.join(stage,'package.json'),JSON.stringify({name:'market-desk',productName:'观市',version:appVersion,type:'module',main:'electron/main.js',author:'Market Desk',description:'三市场行情终端'},null,2));
const outputs=await packager({dir:stage,out:releaseRoot,name:'观市',executableName:'MarketDesk',platform:'win32',arch:'x64',electronVersion:version,electronZipDir:path.join(root,'.downloads'),icon:path.join(root,'assets','icon.ico'),overwrite:true,prune:false,asar:true,win32metadata:{CompanyName:'Market Desk',FileDescription:'观市 · 三市场行情',ProductName:'观市',InternalName:'MarketDesk'},appVersion});
for(const dest of outputs){await fs.copyFile('README.md',path.join(dest,'README.md'));await fs.copyFile('THIRD_PARTY_NOTICES.md',path.join(dest,'THIRD_PARTY_NOTICES.md'));await fs.mkdir(path.join(dest,'licenses'),{recursive:true});for(const lib of ['react','react-dom','lightweight-charts']){await fs.copyFile(path.join('node_modules',lib,'LICENSE'),path.join(dest,'licenses',lib+'-LICENSE.txt'));}}
for(const dest of outputs)for(const f of ['README.en.md','CHANGELOG.md','LICENSE','assets/octicons-license.txt'])await fs.copyFile(f,path.join(dest,f==='LICENSE'?'licenses/Guanshi-LICENSE.txt':path.basename(f)));
console.log(JSON.stringify({outputs,sha256:actual,electronVersion:version}));
