// Local CPU fixture launcher. Default/--prepare starts no service or browser.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readConfig} from '../server/network-config.mjs';
import {validateIssuedIce} from '../server/turn-provider.mjs';
import {MIQUANG_VERSION} from '../src/miquang/contract.js';
import {NETWORK_VERSION} from '../src/web-demo/network/protocol.js';

const sourceRoot=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const origin=process.env.S03_FIXTURE_FRONTEND_ORIGIN||'http://127.0.0.1:60440';
const rawPort=process.env.S03_FIXTURE_PORT||'60441',port=Number(rawPort);
if(!/^\d+$/.test(rawPort)||!Number.isSafeInteger(port)||port<1||port>65535)throw Error('invalid-fixture-port');
const frontend=new URL(origin);
if(frontend.origin!==origin||frontend.protocol!=='http:'||frontend.hostname!=='127.0.0.1'||!frontend.port)throw Error('loopback-frontend-origin-required');
if(process.argv.includes('--rotation')||process.argv.includes('--direct'))throw Error('baseline-broker-only');
const config=readConfig({TURN_PROVIDER:'broker',TURN_CREDENTIAL_ENDPOINT:'https://chillnight.thezah.space/api/ice',
 NETWORK_ORIGINS:origin,NETWORK_MAX_ROOMS:'1'});
const fixture={owner:'S03',serviceUrl:`http://127.0.0.1:${port}`,frontendOrigin:origin,
 requireRelayReady:true,rotationResume:null};
if(!process.argv.includes('--run')){console.log(JSON.stringify({prepared:true,gpuLaunched:false,serversStarted:false,httpSent:false,fixture,
 boundary:'Local managed signaling + existing real ICE broker; no DIRECT bypass. Rotation is not requested or verified.'},null,2));process.exit(0);}

const out=resolve(process.env.S03_FIXTURE_OUT||join(sourceRoot,'raw/verification/s03-capture-service-'+Date.now()));
await mkdir(out,{recursive:true});
const sourceHead=execFileSync('git',['rev-parse','HEAD'],{cwd:sourceRoot,encoding:'utf8'}).trim();
execFileSync('git',['diff','--exit-code','HEAD','--','server','src/web-demo/network','tools/s03-capture-service.mjs','tools/s03-local-rotation-fixture.mjs'],{cwd:sourceRoot,stdio:'pipe'});
const hashes={};for(const path of ['server/network.mjs','server/network-config.mjs','server/turn-provider.mjs','src/web-demo/network/protocol.js','tools/s03-capture-service.mjs','tools/s03-local-rotation-fixture.mjs'])hashes[path]=createHash('sha256').update(await readFile(join(sourceRoot,path))).digest('hex');
const bytes=JSON.stringify(fixture,null,2)+'\n',fixtureSha256=createHash('sha256').update(bytes).digest('hex');
const {createNetworkService}=await import('../server/network.mjs');const service=createNetworkService(config);let closing=false,phase='listen',probeToken=null;
const probeFailure=(status,code)=>Object.assign(Error(code),{status});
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
 phase='readiness';const health=await get('/healthz'),ready=await get('/readyz'),unauthIce=await get('/api/ice');
 if(health.status!==200||ready.status!==200||!ready.body.ready||ready.body.relayReady!==true||ready.body.mode!=='internet'||ready.allowOrigin!==origin||unauthIce.status!==401)throw Error('fixture-readiness-failed');
 const options=await fetch(fixture.serviceUrl+'/api/rooms',{method:'OPTIONS',headers:{Origin:origin,'Access-Control-Request-Method':'POST'},signal:AbortSignal.timeout(3000)});
 if(options.status!==204||options.headers.get('access-control-allow-origin')!==origin)throw Error('fixture-cors-failed');
 phase='one-room-probe';
 const admitted=await fetch(fixture.serviceUrl+'/api/rooms',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},
  body:JSON.stringify({network:NETWORK_VERSION,gameplay:MIQUANG_VERSION,mapVersion:'s03-readiness-probe'}),signal:AbortSignal.timeout(10000)});
 const member=await admitted.json();
 if(admitted.status!==201)throw probeFailure(admitted.status,/^[a-z][a-z0-9-]{0,63}$/.test(member.error||'')?member.error:'room-probe-failed');
 probeToken=member.token;
 const checked=validateIssuedIce(member.ice,Date.now(),{maxTtlMs:7205000});
 const issued={room201:true,issuedIceValidated:true,relayReady:checked.relayReady,expiresAt:checked.expiresAt,expiresInMs:checked.expiresAt-Date.now(),credentialValuesPersisted:false};
 phase='probe-revocation';
 const removed=await fetch(fixture.serviceUrl+'/api/session',{method:'DELETE',headers:{Origin:origin,Authorization:'Bearer '+probeToken},signal:AbortSignal.timeout(3000)});
 const expired=await fetch(fixture.serviceUrl+'/api/ice',{headers:{Origin:origin,Authorization:'Bearer '+probeToken},signal:AbortSignal.timeout(3000)});
 if(removed.status!==204||expired.status!==401)throw Error('probe-room-release-failed');
 probeToken=null;issued.probeRoomDeleted204=true;issued.oldLeaseIce401=true;
 if(service.counts().rooms!==0||service.counts().members!==0)throw Error('probe-room-not-empty');
 await writeFile(join(out,'fixture.json'),bytes);
 const metadata={pid:process.pid,sourceRoot,sourceHead,sourceHashes:hashes,fixturePath:join(out,'fixture.json'),fixtureSha256,fixture,
  observed:{health,ready,unauthIce,preflight:{status:options.status,exactOrigin:true},issued,counts:service.counts()},gpuLaunched:false,publicProviderChanged:false,
  boundary:'Actual broker-issued ICE validated, not proof of TURN allocation/selected transport. RotationResume:null; no browser, GPU, microphone or capture acceptance.'};
 await writeFile(join(out,'readiness.json'),JSON.stringify(metadata,null,2)+'\n');
 console.log(JSON.stringify(metadata,null,2));
}catch(error){
 console.error(JSON.stringify({failed:true,phase,status:error.status||null,code:['EADDRINUSE','EACCES'].includes(error.code)?error.code:/^[a-z][a-z0-9-]{0,63}$/.test(error.message||'')?error.message:'fixture-start-failed'}));
 service.server.closeAllConnections();await service.close().catch(()=>{});process.exit(1);
}
