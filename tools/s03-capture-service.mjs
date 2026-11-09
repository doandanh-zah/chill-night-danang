// Local CPU fixture launcher. Default/--prepare starts no service or browser.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readConfig} from '../server/network-config.mjs';
import {localRotationConfig} from './s03-local-rotation-fixture.mjs';

const sourceRoot=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const origin=process.env.S03_FIXTURE_FRONTEND_ORIGIN||'http://127.0.0.1:60440';
const rawPort=process.env.S03_FIXTURE_PORT||'60441',port=Number(rawPort);
if(!/^\d+$/.test(rawPort)||!Number.isSafeInteger(port)||port<1||port>65535)throw Error('invalid-fixture-port');
const config=localRotationConfig(readConfig,origin),rotation=process.argv.includes('--rotation');
// Baseline capture deliberately keeps S02's default600s TTL. Optional120s
// expiry must be requested separately; rotationResume remains null until observed.
if(!rotation)config.turnTtl=readConfig({NETWORK_ALLOW_DIRECT:'true'}).turnTtl;
config.maxRooms=1;
const fixture={owner:'S03',mode:'local-managed-direct',serviceUrl:`http://127.0.0.1:${port}`,frontendOrigin:origin,
 requireRelayReady:false,iceTtlSeconds:config.turnTtl,rotationResume:null};
if(!process.argv.includes('--run')){console.log(JSON.stringify({prepared:true,gpuLaunched:false,serversStarted:false,httpSent:false,fixture,
 policyBoundary:'Current S04 policy/client still require relay readiness; root/S04 must explicitly support local DIRECT with requireRelay:false before launch.'},null,2));process.exit(0);}

const out=resolve(process.env.S03_FIXTURE_OUT||join(sourceRoot,'raw/verification/s03-capture-service-'+Date.now()));
await mkdir(out,{recursive:true});
const sourceHead=execFileSync('git',['rev-parse','HEAD'],{cwd:sourceRoot,encoding:'utf8'}).trim();
execFileSync('git',['diff','--exit-code','HEAD','--','server','src/web-demo/network','tools/s03-capture-service.mjs','tools/s03-local-rotation-fixture.mjs'],{cwd:sourceRoot,stdio:'pipe'});
const hashes={};for(const path of ['server/network.mjs','server/network-config.mjs','server/turn-provider.mjs','src/web-demo/network/protocol.js','tools/s03-capture-service.mjs','tools/s03-local-rotation-fixture.mjs'])hashes[path]=createHash('sha256').update(await readFile(join(sourceRoot,path))).digest('hex');
const bytes=JSON.stringify(fixture,null,2)+'\n',fixtureSha256=createHash('sha256').update(bytes).digest('hex');
const {createNetworkService}=await import('../server/network.mjs');const service=createNetworkService(config);let closing=false;
async function close(signal){
 if(closing)return;closing=true;
 const countsBeforeClose=service.counts();service.server.closeAllConnections();await service.close();
 await writeFile(join(out,'CLOSED.json'),JSON.stringify({closed:true,signal,pid:process.pid,countsBeforeClose,localProcessOnly:true},null,2)+'\n');
 console.log(JSON.stringify({closed:true,signal,pid:process.pid,out}));process.exit(0);
}
process.once('SIGTERM',()=>close('SIGTERM').catch(()=>process.exit(1)));
process.once('SIGINT',()=>close('SIGINT').catch(()=>process.exit(1)));
try{
 await new Promise((resolve,reject)=>{service.server.once('error',reject);service.server.listen(port,'127.0.0.1',resolve);});
 const get=async path=>{const r=await fetch(fixture.serviceUrl+path,{headers:{Origin:origin},signal:AbortSignal.timeout(3000)});return{status:r.status,allowOrigin:r.headers.get('access-control-allow-origin'),body:await r.json()};};
 const health=await get('/healthz'),ready=await get('/readyz'),unauthIce=await get('/api/ice');
 if(health.status!==200||ready.status!==200||!ready.body.ready||ready.body.relayReady!==false||ready.body.mode!=='development-direct'||ready.allowOrigin!==origin||unauthIce.status!==401)throw Error('fixture-readiness-failed');
 const options=await fetch(fixture.serviceUrl+'/api/rooms',{method:'OPTIONS',headers:{Origin:origin,'Access-Control-Request-Method':'POST'},signal:AbortSignal.timeout(3000)});
 if(options.status!==204||options.headers.get('access-control-allow-origin')!==origin)throw Error('fixture-cors-failed');
 await writeFile(join(out,'fixture.json'),bytes);
 const metadata={pid:process.pid,sourceRoot,sourceHead,sourceHashes:hashes,fixturePath:join(out,'fixture.json'),fixtureSha256,fixture,
  observed:{health,ready,unauthIce,preflight:{status:options.status,exactOrigin:true},counts:service.counts()},gpuLaunched:false,publicProviderChanged:false,
  policyBoundary:'Backend ready in local DIRECT mode, not relay-ready. Current S04 policy/client must be adapted by root/S04; rotationResume:null is not rotation acceptance.'};
 await writeFile(join(out,'readiness.json'),JSON.stringify(metadata,null,2)+'\n');
 console.log(JSON.stringify(metadata,null,2));
}catch(error){
 console.error(JSON.stringify({failed:true,code:['EADDRINUSE','EACCES'].includes(error.code)?error.code:error.message==='fixture-readiness-failed'||error.message==='fixture-cors-failed'?error.message:'fixture-start-failed'}));
 service.server.closeAllConnections();await service.close().catch(()=>{});process.exit(1);
}
