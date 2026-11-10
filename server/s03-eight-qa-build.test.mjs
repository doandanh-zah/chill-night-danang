import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {get} from 'node:http';import {gunzipSync} from 'node:zlib';
import {QA_KIND,QA_ENV,qaDefines,sha,auditEnvSource,assetClass,safeTransferLabel,addTransfer,probeQaEnv,validateQaMeta,verifyQaFiles} from '../tools/s03-eight-qa-build.mjs';
test('actual Vite transform preserves direct/whole/optional DEV env and all NODE_ENV aliases',async()=>{
 const r=await probeQaEnv();assert.equal(r.direct,true);assert.deepEqual(r.all,QA_ENV);assert.equal(r.node,'development');assert.equal(r.globalThis,'development');
});
test('source audit allows reviewed debug/base/network reads and rejects new branch semantics',()=>{
 assert.deepEqual(auditEnvSource('src/main.js','if(import.meta.env.DEV) window.__cnd={}').fields,['DEV']);
 assert.deepEqual(auditEnvSource('src/net.js','const env = import.meta.env || {}; env.VITE_NETWORK_URL').fields,['object']);
 assert.deepEqual(auditEnvSource('src/miquang/claude/props/index.js','import.meta.env?.BASE_URL').fields,['BASE_URL']);
 for(const[file,code]of[['src/main.js','import.meta.env.PROD'],['src/new.js','import.meta.env.DEV'],['src/net.js','const env = import.meta.env || {}; env.API_KEY'],['src/main.js','process.env.NODE_ENV']])assert.throws(()=>auditEnvSource(file,code));
});
function meta(){const f={file:'assets/index-test.js',bytes:4,sha256:sha('test'),class:'js'};return{kind:QA_KIND,sourceRef:'a'.repeat(40),serviceUrl:QA_ENV.VITE_NETWORK_URL,envVerified:true,env:QA_ENV,defines:qaDefines(),sourceManifestSha256:'b'.repeat(64),builderSha256:'c'.repeat(64),entry:{path:'/assets/index-test.js',...f},files:{'/assets/index-test.js':f}};}
test('source/build/entry pin rejects prod bytes, other source, env drift and escaped assets',()=>{
 const good=meta(),expected={sourceRef:good.sourceRef,serviceUrl:good.serviceUrl};assert(validateQaMeta(good,expected));
 for(const mutate of[m=>{m.kind='public-production';},m=>{m.sourceRef='d'.repeat(40);},m=>{m.env={...QA_ENV,DEV:false};},m=>{m.entry.sha256='e'.repeat(64);},m=>{m.files['/assets/index-test.js'].file='../escape';}]){const m=structuredClone(good);mutate(m);assert.throws(()=>validateQaMeta(m,expected));}
});
test('built-file integrity rejects changed, missing and extra output files',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'s03-qa-unit-'));t.after(()=>rm(dir,{recursive:true,force:true}));await mkdir(join(dir,'dist/assets'),{recursive:true});
 const file=join(dir,'dist/assets/index-test.js');await writeFile(file,'test');await verifyQaFiles(meta(),dir);
 await writeFile(file,'evil');await assert.rejects(verifyQaFiles(meta(),dir));await writeFile(file,'test');await writeFile(join(dir,'dist/extra.txt'),'extra');await assert.rejects(verifyQaFiles(meta(),dir));
});
test('byte classes retain only public static paths, drop room/auth query/backend/signaling URLs',()=>{
 const front='http://127.0.0.1:60440',back=QA_ENV.VITE_NETWORK_URL,files=meta().files;
 const q=safeTransferLabel(front+'/assets/index-test.js?token=private#room=ABCDE',front,back,files);assert.deepEqual(q,{kind:'js',asset:'/assets/index-test.js'});
 assert.deepEqual(safeTransferLabel(front+'/assets/missing.glb?token=private',front,back,files),{kind:'glb',asset:'/assets/missing.glb'});
 for(const url of[back+'/peerjs/id?token=private',back+'/api/rooms/ABCDE','https://external.example/assets/key?credential=secret',front+'/api/session?token=private']){
  const r=safeTransferLabel(url,front,back,files);assert.equal(r.asset,undefined);for(const bad of['private','ABCDE','secret'])assert(!JSON.stringify(r).includes(bad));
 }
 const report={bytesByClass:{},bytesByAsset:{}};addTransfer(report,q,12);addTransfer(report,{kind:'network'},4);assert.equal(report.bytesByClass.js+report.bytesByClass.network,16);assert.equal(report.bytesByAsset[q.asset],12);assert.throws(()=>addTransfer(report,q,NaN));
 assert.equal(assetClass('a.glb'),'glb');assert.equal(assetClass('a.woff2'),'font');
});
test('real preview uses normal gzip/no-store and missing assets stay404; ephemeral port closes',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'s03-qa-http-'));t.after(()=>rm(dir,{recursive:true,force:true}));await mkdir(join(dir,'dist/assets'),{recursive:true});
 const body='const safePayload="same-source-data";\n'.repeat(100);await writeFile(join(dir,'dist/assets/index-test.js'),body);await writeFile(join(dir,'dist/index.html'),'<script type="module" src="/assets/index-test.js"></script>');
 const{preview}=await import('vite');const server=await preview({root:dir,configFile:false,envFile:false,base:'/',appType:'mpa',logLevel:'error',build:{outDir:join(dir,'dist')},preview:{host:'127.0.0.1',port:0,strictPort:true,headers:{'Cache-Control':'no-store'}}});t.after(()=>server.close());
 const port=server.httpServer.address().port;assert.notEqual(port,60440);
 const request=path=>new Promise((resolve,reject)=>get({host:'127.0.0.1',port,path,agent:false,headers:{'Accept-Encoding':'gzip'}},res=>{const chunks=[];res.on('data',c=>chunks.push(c));res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(chunks)}));}).on('error',reject));
 const actual=await request('/assets/index-test.js');assert.equal(actual.status,200);assert.equal(actual.headers['content-encoding'],'gzip');assert.equal(actual.headers['cache-control'],'no-store');assert.equal(gunzipSync(actual.body).toString(),body);assert(actual.body.length<Buffer.byteLength(body));
 assert.equal((await request('/assets/missing.glb')).status,404);await server.close();assert.equal(server.httpServer.listening,false);
});
