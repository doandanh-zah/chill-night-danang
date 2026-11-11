import test from 'node:test';
import assert from 'node:assert/strict';
import {createProbeSupervisor,redactDiagnostic,publicStaticAssetPath} from '../tools/s03-production-recorder.mjs';

test('public asset failure keeps only the same-origin asset pathname, dropping query and hash',()=>{
 const site='https://preview.example',path='/assets/miquang/actors/pursuer-high.glb';
 assert.equal(publicStaticAssetPath(site+path+'?token=private&room=ABCDE#credential=secret',site),path);
 assert.equal(publicStaticAssetPath(site+'/assets/index-DzknV6DQ.js',site),'/assets/index-DzknV6DQ.js');
});
test('failure paths omit backend/session/signaling/third-party URLs and malformed input',()=>{
 const site='https://preview.example';
 for(const url of ['https://backend.example/assets/secret.glb?token=private',site+'/api/rooms/ABCDE/join?token=private',
  site+'/peerjs/cnd-abcdef?token=private','https://preview.example.evil/assets/actor.glb',
  'https://private:secret@preview.example/assets/actor.glb',site+'/assets/../api/session?token=private',
  'https://cdn.example/assets/actor.glb','/assets/relative.glb','not a URL'])assert.equal(publicStaticAssetPath(url,site),undefined);
});

test('slow scene-start observation survives old1800ms threshold without duplicate probes',async()=>{
 let clock=0,calls=0,resolve;
 const supervisor=createProbeSupervisor({now:()=>clock,run:()=>{calls++;return new Promise(r=>{resolve=r;});}});
 assert.equal((await supervisor.take(0)).status,'pending');await Promise.resolve();
 clock=2400;
 assert.equal((await supervisor.take(0)).status,'pending');
 assert.equal((await supervisor.take(0)).status,'pending');assert.equal(calls,1);
 resolve({hud:true});const result=await supervisor.take(20);
 assert.equal(result.status,'ready');assert.deepEqual(result.last.value,{hud:true});assert.equal(result.last.serial,1);assert.equal(result.last.durationMs,2400);
});
test('a permanently pending recorder hits its own gap boundary without inventing a game error',async()=>{
 let clock=0,calls=0;const supervisor=createProbeSupervisor({now:()=>clock,run:()=>{calls++;return new Promise(()=>{});}});
 await supervisor.take(0);clock=15000;const result=await supervisor.take(0);
 assert.equal(result.status,'gap');assert.equal(result.error,null);assert.equal(calls,1);
 supervisor.stop();assert.equal((await supervisor.take(0)).status,'stopped');
});
test('native getStats rejection is recorded as an observation error separately from a pending probe',async()=>{
 const error=Error('observer target closed'),supervisor=createProbeSupervisor({run:async()=>{throw error;}});
 const result=await supervisor.take(20);assert.equal(result.status,'error');assert.equal(result.error,error);
 assert.equal(result.last,null);
});
test('stopping the recorder ignores late completion after cleanup',async()=>{
 let finish;const supervisor=createProbeSupervisor({run:()=>new Promise(resolve=>{finish=resolve;})});
 await supervisor.take(0);await Promise.resolve();supervisor.stop();finish({stale:true});await Promise.resolve();await Promise.resolve();
 assert.equal(supervisor.inspect().status,'stopped');assert.equal(supervisor.inspect().last,null);
});
test('diagnostics retain actionable public errors while removing room/peer/auth/ICE identifiers',()=>{
 const token='x'.repeat(43),room='ABCDE',peer='cnd-'+ 'a'.repeat(24);
 const value=`TypeError: controller.update is not a function at https://preview.onrender.com/assets/index.js?token=${token} Bearer ${token} room=${room} peer=${peer} address 203.0.113.99`;
 const result=redactDiagnostic(value,[token,room]);
 assert.match(result,/TypeError: controller.update is not a function/);
 assert.match(result,/https:\/\/preview.onrender.com\/assets\/index.js/);
 for(const unsafe of [token,room,peer,'203.0.113.99','?token='])assert.ok(!result.includes(unsafe));
 assert.equal(redactDiagnostic('v=0\no=- 123 2 IN IP4 203.0.113.99\na=ice-pwd:secret'),'[SDP/ICE omitted]');
 assert.equal(redactDiagnostic('Failed to load resource: the server responded with a status of 401 ()'),'Failed to load resource: the server responded with a status of 401 ()');
});
