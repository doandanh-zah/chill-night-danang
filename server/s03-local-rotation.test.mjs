import test from 'node:test';
import assert from 'node:assert/strict';
import {readConfig} from './network-config.mjs';
import {createNetworkService} from './network.mjs';
import {MIQUANG_VERSION} from '../src/miquang/contract.js';
import {NETWORK_VERSION} from '../src/web-demo/network/protocol.js';
import {localRotationConfig,LOCAL_ROTATION_PLAN} from '../tools/s03-local-rotation-fixture.mjs';

test('short rotation uses the supported120s ICE lifetime, not the90s member lease',()=>{
 assert.throws(()=>readConfig({NETWORK_ALLOW_DIRECT:'true',TURN_TTL_SECONDS:'90'}),/invalid-turn-ttl-seconds/);
 const c=localRotationConfig(readConfig,'http://127.0.0.1:5202');
 assert.equal(c.turnTtl,120);assert.equal(c.leaseMs,90000);assert(c.direct&&!c.production&&!c.turnReady);
 assert.equal(LOCAL_ROTATION_PLAN.refreshLeadMs,60000);assert.equal(LOCAL_ROTATION_PLAN.wallCapMs,180000);
});
test('rotation adapter fails closed on public origins and production/provider configuration',()=>{
 let calls=0;const reader=env=>{calls++;return readConfig(env);};
 for(const origin of ['https://preview.onrender.com','https://127.0.0.1:5202','http://evil.example','http://localhost:5202/','http://user:secret@localhost:5202','http://localhost:5202/path'])assert.throws(()=>localRotationConfig(reader,origin));
 assert.equal(calls,0);
 for(const patch of [{production:true},{turnReady:true},{turnProvider:'broker'},{turnCredentialEndpoint:'https://provider.example/ice'},{turnSecret:'sensitive'}]){
  assert.throws(()=>localRotationConfig(env=>({...readConfig(env),...patch}),'http://localhost:5202'),/local-direct-config-required/);
 }
});
test('actual local managed HTTP issuance carries short expiry without relay credentials and cleans up its own room',async()=>{
 const origin='http://127.0.0.1:5202',service=createNetworkService(localRotationConfig(readConfig,origin));
 await new Promise(resolve=>service.server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+service.server.address().port;
 let member;
 try{
  const response=await fetch(base+'/api/rooms',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({network:NETWORK_VERSION,gameplay:MIQUANG_VERSION,mapVersion:'rotation-fixture'})});
  assert.equal(response.status,201);member=await response.json();const ttl=member.ice.expiresAt-Date.now();
  assert(ttl>=118000&&ttl<=120000);assert.equal(member.ice.relayReady,false);assert.equal(member.leaseMs,90000);
  assert(member.ice.iceServers.every(s=>(Array.isArray(s.urls)?s.urls:[s.urls]).every(u=>!/^turns?:/.test(u))));
  const r=await fetch(base+'/api/session',{method:'DELETE',headers:{Origin:origin,Authorization:'Bearer '+member.token}});assert.equal(r.status,204);
  const old=await fetch(base+'/api/ice',{headers:{Origin:origin,Authorization:'Bearer '+member.token}});assert.equal(old.status,401);
  assert.deepEqual(service.counts(),{rooms:0,members:0});
 }finally{service.server.closeAllConnections();await service.close();}
});
