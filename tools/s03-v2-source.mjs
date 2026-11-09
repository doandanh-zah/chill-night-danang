import {execFileSync} from 'node:child_process';
import {mkdir,writeFile,symlink} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
export function sourcePlan(sourceRoot,expectedSha,netTraceSha){
 if(!sourceRoot||!expectedSha||!/^[0-9a-f]{40}$/.test(expectedSha))throw Error('source-pin-required');
 sourceRoot=resolve(sourceRoot);const git=args=>execFileSync('git',['-C',sourceRoot,...args],{encoding:'utf8',maxBuffer:16*1024*1024});
 const sha=git(['rev-parse',expectedSha+'^{commit}']).trim();if(sha!==expectedSha)throw Error('source-pin-mismatch');
 const file=p=>git(['show',sha+':'+p]);
 const config=file('src/config.js'),contract=file('src/miquang/contract.js'),geo=file('src/geography.js');
 const gameplay=contract.match(/MIQUANG_VERSION\s*=\s*'([^']+)'/)?.[1];
 if(gameplay!=='cnd-mi-quang-1'||!/GAMEPLAY_VERSION\s*=\s*MIQUANG_VERSION/.test(config))throw Error('not-v2-gameplay-source');
 const map=JSON.parse(file('public/assets/data/danang-map.json')),streets=JSON.parse(file('public/assets/data/danang-streets.json'));
 let mapVersion=geo.match(/MAP_VERSION\s*=\s*`([^`]+)`/)?.[1];
 mapVersion=mapVersion?.replace(/\$\{data\.sourceSha256\.slice\(0,\s*12\)\}/g,map.sourceSha256.slice(0,12)).replace(/\$\{data\.streets\.layoutSha256\.slice\(0,\s*12\)\}/g,streets.layoutSha256.slice(0,12));
 if(!mapVersion?.startsWith('danang-6-miquang-city-')||mapVersion.includes('${'))throw Error('not-v2-map-source');
 let netOverlay=null;
 if(netTraceSha){
  if(!/^[0-9a-f]{40}$/.test(netTraceSha))throw Error('invalid-net-trace-pin');
  const current=file('src/net.js'),prior=git(['show','c199b9502903bb9eb3a5a7035fedbafe31000008:src/net.js']);
  if(!current.includes('traceTransport(')&&current!==prior)throw Error('net-overlay-conflict');
  if(!current.includes('traceTransport(')){const replacement=git(['show',netTraceSha+':src/net.js']);netOverlay={commit:netTraceSha,sha256:createHash('sha256').update(replacement).digest('hex')};}
 }
 const files=['src/net.js','src/voice.js','src/config.js','src/geography.js','src/miquang/contract.js','src/miquang/gameplay/authority.js','src/miquang/gameplay/validation.js','src/miquang/network/index.js','src/miquang/network/validation.js','src/miquang/network/sections.js','src/miquang/economy/index.js','src/miquang/ritual/state.js','src/miquang/street/simulation.js','src/miquang/city/anchors.js'];
 return{sourceRoot,sourceSha:sha,netOverlay,gameplayVersion:gameplay,mapVersion,files:Object.fromEntries(files.map(p=>[p,createHash('sha256').update(file(p)).digest('hex')])),dependencyLockSha256:createHash('sha256').update(file('package-lock.json')).digest('hex')};
}
export async function freezeSource(plan,output,nodeModules){
 await mkdir(output,{recursive:true});
 const archive=join(output,'source.tar');
 const data=execFileSync('git',['-C',plan.sourceRoot,'archive','--format=tar',plan.sourceSha,'src','package.json','package-lock.json','public/assets/data/danang-map.json','public/assets/data/danang-streets.json'],{maxBuffer:32*1024*1024});
 await writeFile(archive,data);const root=join(output,'tree');await mkdir(root,{recursive:true});
 execFileSync('tar',['-xf',archive,'-C',root]);
 if(plan.netOverlay){const net=execFileSync('git',['-C',plan.sourceRoot,'show',plan.netOverlay.commit+':src/net.js']);await writeFile(join(root,'src/net.js'),net);}
 await symlink(nodeModules,join(root,'node_modules'),'dir');return root;
}
