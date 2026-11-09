import test from 'node:test';
import assert from 'node:assert/strict';
import {requireRunConfig,readBrokerPlan,frontendOptions} from './runner-config.mjs';
import {sha256} from '../s04-render/capture-game-policy.mjs';
import {Net} from '../../src/net.js';
import {NETWORK_VERSION} from '../../src/web-demo/network/protocol.js';
const fixture={owner:'S03',requireRelayReady:true,serviceUrl:'http://127.0.0.1:60441',frontendOrigin:'http://127.0.0.1:60440',rotationResume:null};
const bytes=JSON.stringify(fixture),hash=sha256(bytes),source='a'.repeat(40);
const env={S02_COOP_SOURCE_REF:source,S02_COOP_GPU_GRANT:source,S02_COOP_SOURCE_ROOT:'/Volumes/SSD/frozen',S02_COOP_OUT:'/Volumes/SSD/evidence/one-attempt',S02_COOP_FIXTURE_PLAN:'/Volumes/SSD/s03/fixture.json',S02_COOP_FIXTURE_SHA256:hash};
test('launch needs fresh exact grant, reviewed fixture hash, absolute external evidence paths',()=>{
 assert.equal(requireRunConfig(env).sourceRef,source);
 for(const mutation of [{S02_COOP_GPU_GRANT:''},{S02_COOP_SOURCE_ROOT:''},{S02_COOP_OUT:'relative'},{S02_COOP_OUT:env.S02_COOP_SOURCE_ROOT+'/src/evidence'},{S02_COOP_FIXTURE_PLAN:'relative'},{S02_COOP_FIXTURE_SHA256:'no-hash'}])assert.throws(()=>requireRunConfig({...env,...mutation}));
});
test('broker plan bytes are pinned and use the same S03 relay-ready fixture contract as S04',()=>{
 const network=readBrokerPlan(bytes,hash);assert.equal(network.port,60440);assert.equal(network.serviceUrl,fixture.serviceUrl);
 assert.throws(()=>readBrokerPlan(bytes+' ',hash),/hash mismatch/);
 for(const mutation of [{owner:'S02'},{requireRelayReady:false},{serviceUrl:'http://remote.test'},{serviceUrl:'https://user:secret@remote.test'},{frontendOrigin:'https://public.test'}]){const altered=JSON.stringify({...fixture,...mutation});assert.throws(()=>readBrokerPlan(altered,sha256(altered)));}
 const options=frontendOptions({root:env.S02_COOP_SOURCE_ROOT,out:env.S02_COOP_OUT,network});
 assert.equal(options.envFile,false);assert.equal(options.server.port,60440);assert.equal(options.server.strictPort,true);assert.equal(options.server.hmr,false);
 assert.equal(JSON.parse(options.define['import.meta.env.VITE_NETWORK_URL']),fixture.serviceUrl);assert.equal(JSON.parse(options.define['import.meta.env.VITE_NETWORK_MODE']),'managed');
});
test('actual Net.setup with ordinary service config rejects missing relay readiness before room allocation',async()=>{
 const previous=globalThis.fetch,requests=[],n=new Net({serviceUrl:fixture.serviceUrl});
 globalThis.fetch=async(url,options)=>{requests.push({url,method:options.method});return Response.json({ready:true,relayReady:false});};
 try{await assert.rejects(()=>n.setup(),/relay-not-configured/);assert.equal(n.session.requireRelay,true);assert.equal(n.options.requireRelay,undefined);assert.deepEqual(requests,[{url:fixture.serviceUrl+'/readyz',method:'GET'}]);}
 finally{n.close();globalThis.fetch=previous;}
});
test('actual Net.setup accepts relay-ready membership with default requireRelay, no prototype override',async()=>{
 const previous=globalThis.fetch,requests=[],original=Net.prototype.setup,n=new Net({serviceUrl:fixture.serviceUrl});
 globalThis.fetch=async(url,options)=>{requests.push({url,method:options.method});if(url.endsWith('/readyz'))return Response.json({ready:true,relayReady:true});if(options.method==='DELETE')return new Response(null,{status:204});return Response.json({network:NETWORK_VERSION,peerId:'fixture-host',token:'synthetic-test-only',code:'ABCDE',leaseMs:90000,signal:{path:'/peerjs',key:'peerjs'},signalToken:'synthetic-test-only',ice:{relayReady:true,iceServers:[],expiresAt:Date.now()+600000}});};
 try{const setup=await n.setup();assert.equal(n.session.requireRelay,true);assert.equal(n.session.base,fixture.serviceUrl);assert.equal(setup.peerId,'fixture-host');assert.equal(Net.prototype.setup,original);assert.deepEqual(requests.map(r=>r.method),['GET','POST']);}
 finally{n.close();globalThis.fetch=previous;}
});

test('real Vite env configuration reaches actual Net.setup without prototype or options overrides',async()=>{
 const {createServer}=await import('vite'),{fileURLToPath}=await import('node:url'),{resolve}=await import('node:path');
 const root=fileURLToPath(new URL('../../',import.meta.url)),out=resolve(root,'raw/verification/s02-coop-config-'+process.pid);
 const network=readBrokerPlan(bytes,hash),options=frontendOptions({root,out,network}),vite=await createServer({...options,server:{...options.server,middlewareMode:true},optimizeDeps:{noDiscovery:true,include:[]}});
 const previous=globalThis.fetch,requests=[];let n;
 try{
  const module=await vite.ssrLoadModule('/src/net.js');n=new module.Net();
  globalThis.fetch=async(url,request)=>{requests.push({url,method:request.method});return Response.json({ready:true,relayReady:false});};
  await assert.rejects(()=>n.setup(),/relay-not-configured/);assert.equal(n.session.base,fixture.serviceUrl);assert.equal(n.session.requireRelay,true);assert.equal(n.options.serviceUrl,undefined);assert.equal(n.options.requireRelay,undefined);
  assert.deepEqual(requests,[{url:fixture.serviceUrl+'/readyz',method:'GET'}]);
 }finally{n?.close();globalThis.fetch=previous;await vite.close();}
});
