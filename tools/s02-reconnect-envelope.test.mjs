// Actual S03 connectHost receiver with fake data/peer objects: no browser/RTC.
import test from 'node:test';import assert from 'node:assert/strict';import {EventEmitter} from 'node:events';import {resolve} from 'node:path';import {pathToFileURL} from 'node:url';import {setTimeout as pause} from 'node:timers/promises';
import {reconnectHost} from './s02-main-lifecycle.mjs';
const root=process.env.S02_NETWORK_ROOT||process.cwd(),{Net}=await import(pathToFileURL(resolve(root,'src/net.js'))),{NETWORK_VERSION}=await import(pathToFileURL(resolve(root,'src/web-demo/network/protocol.js')));
const start=reconnectHost.sent.find(s=>s.msg.t==='start').msg;
async function receive(payload){
 const conn=new EventEmitter(),peer=new EventEmitter(),sent=[],received=[];Object.assign(conn,{peer:'host',open:false,send:m=>sent.push(m),close(){this.open=false;this.emit('close');}});Object.assign(peer,{destroyed:false,connect:()=>conn,destroy(){this.destroyed=true;}});
 const n=new Net({gameplayVersion:start.gameplay,mapVersion:start.mapVersion});n.peer=peer;n.on('message',m=>received.push(m));
 try{const joined=n.connectHost(true);conn.open=true;conn.emit('open');conn.emit('data',{t:'_admit',network:NETWORK_VERSION,gameplay:start.gameplay,mapVersion:start.mapVersion});await joined;await pause(5);conn.emit('data',payload);return received.at(-1);}finally{n.close();}
}
test('recorded reconnect omission becomes a local version-mismatch reject in the actual receiver',async()=>{const missing={...start};delete missing.network;assert.deepEqual(await receive(missing),{t:'reject',reason:'version-mismatch'});});
test('actual main reconnect-start payload now passes the unchanged S03 version guard',async()=>{const result=await receive(start);assert.equal(result.t,'start');assert.equal(result.network,NETWORK_VERSION);assert.equal(result.roundId,start.roundId);});
