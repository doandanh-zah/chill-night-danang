import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {PLAN,MARKER,markerBits,decodeMarker,requireGrant,assessMapping,requestPolicy} from './policy.mjs';

export function markerRGB(id) {
  const rgb=Buffer.alloc(MARKER.width*MARKER.height*3);
  markerBits(id).forEach((b,i)=>{for(let y=2;y<14;y++)for(let x=2+i*4;x<6+i*4;x++){const at=(y*MARKER.width+x)*3;rgb[at]=rgb[at+1]=rgb[at+2]=b?245:9;}});
  return rgb;
}
test('source/scope/exclusive grant gates launch; prepare has no browser dependency',()=>{
  assert.throws(()=>requireGrant({}),/grant/);
  const env={S01_ROTATION_GPU_GRANT:PLAN.source,S01_ROTATION_GPU_SCOPE:PLAN.scope,S01_GPU_SLOT:'exclusive',S01_ROTATION_SOURCE_ROOT:'/frozen',S01_ROTATION_OUT:'/out'};
  requireGrant(env);assert.throws(()=>requireGrant({...env,S01_GPU_SLOT:'shared'}));
  const run=new URL('./run.mjs',import.meta.url).pathname;
  const prepared=spawnSync(process.execPath,[run],{encoding:'utf8'});assert.equal(prepared.status,0,prepared.stderr);assert.equal(JSON.parse(prepared.stdout).gpuLaunched,false);
  const refused=spawnSync(process.execPath,[run,'--run'],{encoding:'utf8',env:{PATH:process.env.PATH}});assert.notEqual(refused.status,0);assert.match(refused.stderr,/grant/);
});
test('exact VT323 GET receives expected local CSS fallback; other externals and all writes fail closed',()=>{
  const origin='http://127.0.0.1:54321',font='https://fonts.googleapis.com/css2?family=VT323&display=swap';
  assert.equal(requestPolicy(font,'GET',origin),'expected-font-fallback');
  assert.equal(requestPolicy(origin+'/src/main.js','GET',origin),'local-read');
  for(const [url,method]of [[font,'POST'],[origin+'/api/room','POST'],[origin+'/src/main.js','DELETE'],['https://fonts.gstatic.com/a.woff2','GET'],[font+'&extra=1','GET'],['https://evil.example/a','GET'],['http://127.0.0.1:54322/a','GET']])assert.equal(requestPolicy(url,method,origin),'block',`${method} ${url}`);
});
test('visible marker round-trips 24-bit IDs and refuses corruption/ambiguity',()=>{
  for(const id of [1,255,256,12345,0xffffff])assert.equal(decodeMarker(markerRGB(id)),id);
  const broken=markerRGB(12345);broken.fill(9,(8*164+4)*3,(8*164+4)*3+3);assert.equal(decodeMarker(broken),null);
  const ambiguous=markerRGB(12345);ambiguous.fill(128,(8*164+4)*3,(8*164+4)*3+3);assert.equal(decodeMarker(ambiguous),null);
});
function coherent() {
  const samples=[],frames=[];let id=0;
  for(const station of PLAN.stations)for(const torch of [true,false])for(let i=0;i<251;i++){
    samples.push({id:++id,segment:`${station.id}:${torch?'on-cw':'off-ccw'}`,yaw:(torch?1:-1)*2*Math.PI*i/250,cameraYaw:(torch?1:-1)*2*Math.PI*i/250,flash:torch,visible:true,started:true,recovering:false,localTorchOn:torch,activeTorches:torch?1:0});frames.push({id,pts:frames.length/25});
  }
  return {samples,frames};
}
test('mapping requires all six observed full turns; scalar logs cannot hide dropped/frozen video',()=>{
  const good=coherent();assert(assessMapping(good.samples,good.frames).mappingPassed);
  const absent=structuredClone(good);absent.frames=absent.frames.slice(251);assert(!assessMapping(absent.samples,absent.frames).mappingPassed);
  const frozen=structuredClone(good);for(let i=10;i<100;i++)frozen.frames[i].id=10;assert(!assessMapping(frozen.samples,frozen.frames).mappingPassed);
  const bad=structuredClone(good);bad.frames[40].id=null;assert(!assessMapping(bad.samples,bad.frames).mappingPassed);
  const inactive=structuredClone(good);inactive.samples[300].localTorchOn=true;assert(!assessMapping(inactive.samples,inactive.frames).mappingPassed);
  const noMotion=structuredClone(good);for(const s of noMotion.samples)s.cameraYaw=0;assert(!assessMapping(noMotion.samples,noMotion.frames).mappingPassed);
});
test('runner keeps native rAF and uses corrected recorder; future observer writes only Input',async()=>{
  const observer=await readFile(new URL('./observer.mjs',import.meta.url),'utf8'),runner=await readFile(new URL('./run.mjs',import.meta.url),'utf8');
  assert(!/setManualFrames|renderNow|\.update\(dt|Object\.assign\(g\.me|g\.me\.\w+\s*=(?!=)|g\.ai\.\w+\s*=|g\.elapsed\s*=/.test(observer));
  assert(!/video\.path\(|page\.reload\(/.test(runner));assert(runner.includes('persistPublicCameraVideo(video'));
  assert(runner.indexOf('context.close()')<runner.indexOf('persistPublicCameraVideo(video'));assert(runner.indexOf('persistPublicCameraVideo(video')<runner.indexOf('server.close()'));
  assert(runner.includes('PLAN.wallMs'));assert(runner.includes('owned.kill()'));assert(runner.includes('ownedSurvivors.length===0'));
});
