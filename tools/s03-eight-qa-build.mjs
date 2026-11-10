// CPU-only build/verification. No browser, fixture/provider call or listener.
import {execFileSync} from 'node:child_process';
import {readFile,writeFile,mkdir,readdir,lstat,chmod} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';import {gzipSync} from 'node:zlib';import assert from 'node:assert/strict';
export const QA_KIND='s03-bundled-minified-dev-instrumented';
export const sha=b=>createHash('sha256').update(b).digest('hex');
export const QA_ENV=Object.freeze({BASE_URL:'/',DEV:true,PROD:false,MODE:'development',SSR:false,VITE_NETWORK_URL:'http://127.0.0.1:60441',VITE_NETWORK_MODE:'managed',VITE_FORCE_RELAY:'false'});
export function qaDefines(){const d=Object.fromEntries(Object.entries(QA_ENV).map(([k,v])=>['import.meta.env.'+k,JSON.stringify(v)]));
 for(const k of['process.env.NODE_ENV','global.process.env.NODE_ENV','globalThis.process.env.NODE_ENV'])d[k]=JSON.stringify('development');return d;}
const allowed=new Map([['src/main.js',new Set(['DEV'])],['src/game.js',new Set(['DEV'])],['src/map-data.js',new Set(['BASE_URL'])],['src/miquang/claude/props/index.js',new Set(['BASE_URL'])],['src/net.js',new Set(['object'])]]);
const nodeOnly=new Set(['src/web-demo/vietnam/S05-browser.mjs','src/web-demo/vietnam/S05-runtime.mjs']);
export function auditEnvSource(file,text){
 const fields=[...text.matchAll(/import\.meta\.env(?:(?:\?\.|\.)([A-Z_][A-Z0-9_]*))?/g)].map(m=>m[1]??'object');
 for(const key of fields)if(!allowed.get(file)?.has(key))throw Error('Unreviewed env branch: '+file+':'+key);
 if(fields.includes('object')){
  if(!/const env\s*=\s*import\.meta\.env\s*\|\|\s*\{\}/.test(text))throw Error('Unreviewed env alias');
  for(const m of text.matchAll(/\benv\.([A-Z_][A-Z0-9_]*)/g))if(!['VITE_NETWORK_URL','VITE_NETWORK_MODE','VITE_FORCE_RELAY'].includes(m[1]))throw Error('Unreviewed network env key');
 }
 const processEnv=/process\.env|NODE_ENV/.test(text);if(processEnv&&!nodeOnly.has(file))throw Error('Unreviewed app process env: '+file);
 return{file,sha256:sha(text),fields,nodeOnly:processEnv&&nodeOnly.has(file)};
}
export function assetClass(path){const ext=path.split('.').at(-1).toLowerCase();
 if(['js','mjs'].includes(ext))return'js';if(ext==='css')return'css';if(ext==='json')return'json';if(ext==='glb')return'glb';
 if(['jpg','jpeg','png','webp','svg','ktx2','gif'].includes(ext))return'texture';if(['mp3','wav','ogg','m4a'].includes(ext))return'audio';
 if(['woff','woff2','ttf','otf'].includes(ext))return'font';return ext==='html'?'html':'other';
}
export function safeTransferLabel(url,frontend,backend,files){try{const u=new URL(url);
 if(u.username||u.password)return{kind:'unknown'};
 if(u.origin===frontend){const path=u.pathname==='/'?'/index.html':u.pathname;const f=files[path];return f?{kind:f.class,asset:path}:path.startsWith('/assets/')?{kind:assetClass(path),asset:path}:{kind:'frontend-other'};}
 return{kind:u.origin===backend?'network':'external'};
 }catch{return{kind:'unknown'};}}
export function addTransfer(report,key,n){if(!Number.isFinite(n)||n<0)throw Error('Invalid HTTP counter');report.bytesByClass[key.kind]=(report.bytesByClass[key.kind]||0)+n;if(key.asset)report.bytesByAsset[key.asset]=(report.bytesByAsset[key.asset]||0)+n;}
const sourceGit=(root,...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8',timeout:2000});
export function assertQaSource(root,ref){
 if(!/^[a-f0-9]{40}$/.test(ref??'')||sourceGit(root,'rev-parse','HEAD').trim()!==ref)throw Error('QA source SHA mismatch');
 sourceGit(root,'diff','--exit-code','HEAD','--');
 if(sourceGit(root,'ls-files','--others','--exclude-standard','--','src','public','tools','index.html').trim())throw Error('Untracked QA served source');
}
export async function probeQaEnv(){
 const{build}=await import('vite');const id='s03-qa-env-probe';
 const result=await build({root:process.cwd(),configFile:false,envFile:false,publicDir:false,base:'/',mode:'development',define:qaDefines(),logLevel:'error',
  plugins:[{name:id,resolveId:s=>s===id?'\0'+id:null,load:s=>s==='\0'+id?'export default {direct:import.meta.env.DEV,all:import.meta.env,optional:import.meta.env?.BASE_URL,node:process.env.NODE_ENV,global:global.process.env.NODE_ENV,globalThis:globalThis.process.env.NODE_ENV}':null}],
  build:{write:false,minify:true,sourcemap:false,rollupOptions:{input:id,preserveEntrySignatures:'strict'}}});
 const chunks=result.output.filter(o=>o.type==='chunk');assert.equal(chunks.length,1);
 const actual=(await import('data:text/javascript;base64,'+Buffer.from(chunks[0].code).toString('base64'))).default;
 assert.deepEqual(actual,{direct:true,all:QA_ENV,optional:'/',node:'development',global:'development',globalThis:'development'});return actual;
}
async function walk(root,at=''){const files=[];for(const e of await readdir(resolve(root,at),{withFileTypes:true})){
 const file=at?at+'/'+e.name:e.name;if(e.isSymbolicLink())throw Error('QA output symlink forbidden');
 if(e.isDirectory())files.push(...await walk(root,file));else if(e.isFile())files.push(file);
 }return files.sort();}
export function validateQaMeta(meta,{sourceRef,serviceUrl}){
 if(!/^[a-f0-9]{40}$/.test(sourceRef??'')||meta.kind!==QA_KIND||meta.sourceRef!==sourceRef||meta.serviceUrl!==serviceUrl||meta.envVerified!==true)throw Error('QA source/build identity mismatch');
 if(!/^[a-f0-9]{64}$/.test(meta.sourceManifestSha256??'')||!/^[a-f0-9]{64}$/.test(meta.builderSha256??''))throw Error('QA provenance digest missing');
 assert.deepEqual(meta.env,QA_ENV);assert.deepEqual(meta.defines,qaDefines());
 if(!/^\/assets\/[A-Za-z0-9_-]+\.js$/.test(meta.entry?.path??'')||!meta.files?.[meta.entry.path]||meta.entry.sha256!==meta.files[meta.entry.path].sha256)throw Error('QA entry pin invalid');
 for(const[path,f]of Object.entries(meta.files)){
  if(!path.startsWith('/')||path.includes('..')||path.includes('\\')||!f.file||f.file.startsWith('/')||f.file.split('/').includes('..')||!Number.isSafeInteger(f.bytes)||f.bytes<0||!/^[a-f0-9]{64}$/.test(f.sha256))throw Error('QA manifest asset invalid');
  if(path!=='/'+f.file.split('/').map(encodeURIComponent).join('/'))throw Error('QA manifest URL mismatch');
 }return meta;
}
export async function verifyQaFiles(meta,buildRoot){
 const dist=resolve(buildRoot,'dist');
 const expected=Object.values(meta.files).map(f=>f.file).sort(),actual=await walk(dist);assert.deepEqual(actual,expected,'QA output file set changed');
 for(const f of Object.values(meta.files)){const path=resolve(dist,f.file),st=await lstat(path);if(!st.isFile()||st.isSymbolicLink()||st.size!==f.bytes||sha(await readFile(path))!==f.sha256)throw Error('QA asset bytes changed: '+f.file);}
 return dist;
}
export async function loadQaBuild({metadataPath,metadataSha256,sourceRef,serviceUrl}){
 if(!/^[a-f0-9]{64}$/.test(metadataSha256??''))throw Error('Reviewed QA metadata SHA256 required');
 const path=resolve(metadataPath);if(!path.startsWith('/Volumes/ChillNightDev/'))throw Error('QA metadata on SSD required');
 const bytes=await readFile(path);if(sha(bytes)!==metadataSha256)throw Error('QA metadata hash mismatch');
 const meta=validateQaMeta(JSON.parse(bytes),{sourceRef,serviceUrl}),dist=await verifyQaFiles(meta,dirname(path));
 const{version}=await import('vite');if(meta.viteVersion!==version)throw Error('QA compiler/preview version changed');return{meta,dist,path,metadataSha256};
}
export async function verifyQaPin(qa){if(sha(await readFile(qa.path))!==qa.metadataSha256||sha(await readFile(resolve(qa.dist,qa.meta.files[qa.meta.entry.path].file)))!==qa.meta.entry.sha256)throw Error('QA serving pin changed');}
export async function buildQa({root,sourceRef,out}){
 if(typeof root!=='string'||typeof out!=='string')throw Error('S03_QA_SOURCE_ROOT/REF/OUT required');
 root=resolve(root);out=resolve(out);assertQaSource(root,sourceRef);
 if(!root.startsWith('/Volumes/ChillNightDev/'))throw Error('QA source on SSD required');
 if(!out.startsWith('/Volumes/ChillNightDev/')||out===root||out.startsWith(root+'/'))throw Error('New QA output outside source on SSD required');
 if(fileURLToPath(import.meta.url)!==resolve(root,'tools/s03-eight-qa-build.mjs'))throw Error('Build helper must execute from frozen source');
 const audits=[],sourceHashes={};
 for(const file of sourceGit(root,'ls-files','-z','src','public','index.html','package.json','package-lock.json').split('\0').filter(Boolean)){
  const bytes=await readFile(resolve(root,file));sourceHashes[file]=sha(bytes);
  if(file.startsWith('src/')&&/\.[cm]?js$/.test(file))audits.push(auditEnvSource(file,bytes.toString()));
 }
 const probe=await probeQaEnv();await mkdir(out,{recursive:false});
 const{build,version}=await import('vite'),modules=new Set();
 await build({root,configFile:false,envFile:false,base:'/',mode:'development',define:qaDefines(),logLevel:'error',
  plugins:[{name:'s03-qa-module-audit',generateBundle(_options,bundle){for(const o of Object.values(bundle))if(o.type==='chunk')for(const id of Object.keys(o.modules??{}))modules.add(id);}}],
  build:{outDir:resolve(out,'dist'),emptyOutDir:true,manifest:true,sourcemap:false,minify:true,cssMinify:true,assetsInlineLimit:0,reportCompressedSize:false}});
 if(modules.size===0)throw Error('QA browser module audit unavailable');
 for(const a of audits)if(a.nodeOnly&&[...modules].some(id=>id===resolve(root,a.file)))throw Error('Node-only tool entered QA browser graph');
 const dist=resolve(out,'dist'),manifest=JSON.parse(await readFile(resolve(dist,'.vite/manifest.json')));
 const entry=manifest['index.html'];if(!entry?.isEntry)throw Error('QA main entry missing');
 const files={},totals={identityBytes:0,estimatedGzipTextBytes:0,classes:{}};
 for(const file of await walk(dist)){
  const bytes=await readFile(resolve(dist,file)),kind=assetClass(file),eligible=['js','css','json','html'].includes(kind)&&bytes.length>1024;
  const f={file,bytes:bytes.length,sha256:sha(bytes),class:kind,estimatedPreviewBytes:eligible?gzipSync(bytes).length:bytes.length};
  files['/'+file.split('/').map(encodeURIComponent).join('/')]=f;totals.identityBytes+=f.bytes;totals.estimatedGzipTextBytes+=f.estimatedPreviewBytes;
  const c=totals.classes[kind]??={files:0,bytes:0,estimatedPreviewBytes:0};c.files++;c.bytes+=f.bytes;c.estimatedPreviewBytes+=f.estimatedPreviewBytes;
 }
 const js=Object.values(manifest).filter(f=>f.file.endsWith('.js')).map(f=>files['/'+f.file]);
 const compiled=(await Promise.all(js.map(f=>readFile(resolve(dist,f.file),'utf8')))).join('\n');
 if(!compiled.includes('__cnd')||!compiled.includes('benchmarkV1')||compiled.includes('import.meta.env'))throw Error('QA instrumentation/env compilation invalid');
 const metadata={kind:QA_KIND,sourceRef,sourceRoot:root,sourceHashes,sourceManifestSha256:sha(JSON.stringify(sourceHashes)),builderSha256:sha(await readFile(fileURLToPath(import.meta.url))),serviceUrl:QA_ENV.VITE_NETWORK_URL,viteVersion:version,env:QA_ENV,defines:qaDefines(),envVerified:true,envProbe:probe,
  envAudit:audits.filter(a=>a.fields.length||a.nodeOnly),browserModuleCount:modules.size,entry:{path:'/'+entry.file,...files['/'+entry.file]},files,totals,
  transferEstimateBoundary:'All build files, including unused public assets. gzip estimate only for preview-compressible text. Actual requested subset/CDP encoded wire bytes and per-asset encodings are measured in native run; no fit guarantee.',
  label:'QA instrumented bundled/minified bytes; not public production build bytes',noBrowser:true,noFixtureOrProviderCalls:true};
 assertQaSource(root,sourceRef);for(const[file,expected]of Object.entries(sourceHashes))if(sha(await readFile(resolve(root,file)))!==expected)throw Error('Source changed during QA build');
 const path=resolve(out,'qa-build.json');await writeFile(path,JSON.stringify(metadata,null,2)+'\n');
 // Immutable artifact: preview reads these files and never writes compilation/cache.
 for(const file of await walk(dist))await chmod(resolve(dist,file),0o444);
 const lockDirs=async p=>{for(const e of await readdir(p,{withFileTypes:true}))if(e.isDirectory())await lockDirs(resolve(p,e.name));await chmod(p,0o555);};await lockDirs(dist);await chmod(path,0o444);
 return{path,sha256:sha(await readFile(path)),entry:metadata.entry,totals,sourceRef,kind:QA_KIND};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(!process.argv.includes('--build'))console.log(JSON.stringify({prepared:true,browserLaunched:false,serversStarted:false,httpSent:false,kind:QA_KIND,env:QA_ENV,buildCommand:'--build with S03_QA_SOURCE_ROOT/REF/OUT; CPU only',nativeGrantRequired:true},null,2));
 else buildQa({root:process.env.S03_QA_SOURCE_ROOT,sourceRef:process.env.S03_QA_SOURCE_REF,out:process.env.S03_QA_OUT}).then(r=>console.log(JSON.stringify(r,null,2))).catch(e=>{console.error(e.message);process.exitCode=1;});
}
