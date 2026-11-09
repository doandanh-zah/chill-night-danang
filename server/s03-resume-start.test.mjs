import test from 'node:test';
import assert from 'node:assert/strict';
import {reproduceResumeStart} from '../tools/s03-resume-start-repro.mjs';
import {Net} from '../src/net.js';
import {MIQUANG_VERSION} from '../src/miquang/contract.js';
import {NETWORK_VERSION} from '../src/web-demo/network/protocol.js';

test('actual reconnect Main start crosses real Net validation and preserves admitted locked-round guest',async()=>{
 const r=await reproduceResumeStart();
 assert(r.hostResumeAdmitted);assert(r.reconnectProjectionRequested);
 assert(r.startedDelivered,'directed Main reconnect start must retain valid transport/gameplay/map stamps');
 assert(r.mainReadyReturned,'same-round Main handler must return ready without constructing a second round');
 assert(r.guestStayedOpen);assert(!r.leftUi);assert(!r.unexpectedNewRound);
 assert.equal(r.hostRejected,0);assert.equal(r.guestRejected,0);assert.equal(r.guestHostlostEvents,0);
 assert(!r.hostRemoteBye);assert(!r.guestDelivered.some(e=>e.type==='reject'));
});

test('targeted start/lobby canonicalize all three headers; normal packets and malformed data retain their behavior',()=>{
 const n=Net.solo({gameplayVersion:MIQUANG_VERSION,mapVersion:'fixture-map'}),sent=[];
 n.conns.set('fixture-peer',{open:true,send:msg=>sent.push(msg)});
 try{
  for(const t of ['start','lobby']){
   assert(n.sendTo('fixture-peer',{t,network:'old',gameplay:'old',mapVersion:'old'}));
   assert.deepEqual(sent.at(-1),{t,network:NETWORK_VERSION,gameplay:MIQUANG_VERSION,mapVersion:'fixture-map'});
  }
  const snapshot={t:'mq_snapshot',version:MIQUANG_VERSION,roundId:'fixture-round',phase:'explore'};
  assert(n.sendTo('fixture-peer',snapshot));assert.equal(sent.at(-1),snapshot);
  assert.equal(n.sendTo('fixture-peer',null),false);assert.equal(n.sendTo('fixture-peer',{t:'start',bad:NaN}),false);
  assert.equal(n.sendTo('missing',{t:'start'}),false);
 }finally{n.close();}
});

test('receiving a corrupted targeted start still rejects instead of weakening compatibility',async()=>{
 const r=await reproduceResumeStart({corruptNetwork:true});assert(r.hostResumeAdmitted);
 assert(r.guestDelivered.some(e=>e.type==='reject'&&e.reason==='version-mismatch'));
 assert(r.leftUi);assert(r.hostRemoteBye);assert(!r.mainReadyReturned);
});
