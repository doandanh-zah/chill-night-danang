import test from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { createNetworkService } from './network.mjs';
import { readConfig } from './network-config.mjs';
import { MIQUANG_VERSION, ACTION_KINDS } from '../src/miquang/contract.js';
import { NETWORK_VERSION } from '../src/web-demo/network/protocol.js';
import { createHostActionGate, createRoundEventGate, createSnapshotReceiver, createPayloadValidators,
  makeActionEnvelope, makeSnapshotEnvelope, validateActionEnvelope, validateSnapshotEnvelope, validateResultEnvelope,
  attachMiquangNetwork, nonnegativeInt, positiveInt, isItemId, cloneWire } from '../src/miquang/network/index.js';

const roundId = 'round-opaque-uuid-a', payloadValidators = createPayloadValidators();
const ids = Array.from({ length: 8 }, (_, i) => 'p' + i);
const action = (kind, actionId, fields = {}) => makeActionEnvelope({ roundId, actionId, kind, ...fields });
const buy = (id) => action('shop_buy', id, { expectedRevision: 0, shopId: 'drinks-1', itemId: 'bottled_water', qty: 2 });

// LABELLED FAKE DOMAIN: tests transport authority without copying S07/S08/S05 rules.
// These validators/reducers are fixtures, never exported production bindings.
function fixture() {
  const run = { version: MIQUANG_VERSION, roundId, revision: 0, phase: 'explore', teamLives: 3, elapsed: 0, lifeEvents: [],
    players: Object.fromEntries(ids.map((id, i) => [id, { id, x: i, z: 0, alive: true, connected: true }])),
    economy: { wallets: Object.fromEntries(ids.map((id) => [id, 100])), inventories: Object.fromEntries(ids.map((id) => [id, {}])), drops: [] },
    ritual: { kitchen: 'setup', altar: 'empty', meal: false }, street: { vendor: 'stopped' } };
  let applied = 0, concurrent = 0, maxConcurrent = 0;
  const peers = new Map(ids.map((id) => ['peer-' + id, id]));
  const gate = createHostActionGate({ roundId, payloadValidators, getRun: () => run,
    actorForPeer: (peer) => peers.get(peer),
    buildContext: (actorId) => ({ now: run.revision * 1000, roundId, playerPos: { x: run.players[actorId].x, z: 0 }, alivePlayers: ids,
      nearShopIds: ['drinks-1'], nearTouristIds: [], nearDropIds: [] }),
    applyAction: async (actorId, a) => {
      concurrent++; maxConcurrent = Math.max(maxConcurrent, concurrent);
      await new Promise((resolve) => setImmediate(resolve));
      try {
        if (a.kind !== 'shop_buy' || run.economy.wallets[actorId] < a.qty * 10) return { accepted: false, reason: 'fixture_refused' };
        run.economy.wallets[actorId] -= a.qty * 10;
        run.economy.inventories[actorId][a.itemId] = (run.economy.inventories[actorId][a.itemId] || 0) + a.qty;
        applied++; run.revision++; return { accepted: true };
      } finally { concurrent--; }
    } });
  return { run, peers, gate, applied: () => applied, maxConcurrent: () => maxConcurrent };
}
const values = (v) => Array.isArray(v) ? v : Object.values(v);
const sectionValidators = {
  players: (s) => values(s).every((p) => Number.isFinite(p.x) && Number.isFinite(p.z) && typeof p.alive === 'boolean' && typeof p.connected === 'boolean'),
  economy: (s, run) => s && Object.keys(s.wallets).length === values(run.players).length && values(run.players).every((p) =>
    Object.hasOwn(s.wallets, p.id) && nonnegativeInt(s.wallets[p.id]) && s.wallets[p.id] <= 10_000_000 && s.inventories[p.id] &&
    Object.keys(s.inventories[p.id]).length <= 6 && Object.entries(s.inventories[p.id]).every(([id, n]) => isItemId(id) && positiveInt(n, 20))),
  ritual: (s) => s && ['setup', 'cooking', 'served'].includes(s.kitchen) && ['empty', 'built'].includes(s.altar) && typeof s.meal === 'boolean',
  street: (s) => s && ['driving', 'stopped', 'departing'].includes(s.vendor),
};

test('V2 action schemas cover all frozen kinds and reject malformed/priced/forged payloads', () => {
  assert.deepEqual(Object.keys(payloadValidators).sort(), [...ACTION_KINDS].sort());
  assert(validateActionEnvelope(buy('good'), { roundId, payloadValidators }).accepted);
  const mutations = [
    { version: 'cnd-night1-old' }, { roundId: 'round-previous-uuid' }, { actionId: '' }, { kind: 'lose_life' },
    { actorId: 'p7' }, { playerId: 'p7' }, { wallet: 999 }, { now: 0 }, { playerPos: { x: 0, z: 0 } }, { qty: 0 }, { qty: -1 },
    { qty: 1.5 }, { qty: 21 }, { qty: Number.MAX_SAFE_INTEGER }, { itemId: 'name_book' }, { expectedRevision: -1 },
    { expectedRevision: 0.5 }, { shopId: '' }, { shopId: null }, { shopId: {} }, { surprise: 1 },
  ];
  for (const patch of mutations) assert.equal(validateActionEnvelope({ ...buy('bad'), ...patch }, { roundId, payloadValidators }).accepted, false, JSON.stringify(patch));
  for (const price of [0,-1,NaN,Infinity,1.5,1_000_001,Number.MAX_SAFE_INTEGER + 1,'1000']) {
    assert.equal(validateActionEnvelope({...action('offer_water','price',{ expectedRevision:0,touristId:'tourist-1',price:1000 }),price}, { roundId,payloadValidators }).accepted,false);
  }
  assert.equal(validateActionEnvelope(buy('missing-binding'), { roundId }).reason, 'payload-validator-missing');
  assert.equal(validateActionEnvelope(action('trade_reply','reply',{expectedRevision:0,touristId:'tourist',offerId:'offer',reply:'accept'}), {roundId,payloadValidators}).accepted,true);
  assert.equal(validateActionEnvelope(action('cash_pickup','cash',{expectedRevision:0,cashSiteId:'a',dropId:'b'}), {roundId,payloadValidators}).accepted,false);
});

test('V2 wire clone rejects accessors, prototypes, cycles, secrets and oversized data', () => {
  let read = false; const accessor = {}; Object.defineProperty(accessor, 'x', { enumerable: true, get() { read = true; return 1; } });
  assert.throws(() => cloneWire(accessor)); assert.equal(read, false);
  const cycle = {}; cycle.cycle = cycle;
  for (const bad of [cycle,new Date(),{ a:undefined },{ a:()=>{} },{ sdp:'private' },{ token:'private' },JSON.parse('{"__proto__":{}}'),{ a:'x'.repeat(4097) },Array(2)]) assert.throws(() => cloneWire(bad));
});

test('eight simulated actors commit serially; same pending/reconnected ID cannot double-spend', async () => {
  const f = fixture();
  const first = f.gate.dispatch('peer-p0', buy('purchase-p0'));
  const duplicate = f.gate.dispatch('peer-p0', buy('purchase-p0'));
  const other = ids.slice(1).map((id) => f.gate.dispatch('peer-' + id, buy('purchase-' + id)));
  const results = await Promise.all([first, duplicate, ...other]);
  assert.equal(results.filter((r) => r.accepted).length, 8); assert.equal(results[1].reason, 'action-replayed');
  assert.equal(f.applied(), 8); assert.equal(f.maxConcurrent(), 1); assert.equal(f.run.revision, 8);
  for (const id of ids) { assert.equal(f.run.economy.wallets[id], 80); assert.equal(f.run.economy.inventories[id].bottled_water, 2); }
  const replay = await f.gate.dispatch('peer-p0', { ...buy('purchase-p0'), qty: 3 });
  assert.equal(replay.reason, 'action-replayed'); assert.equal(f.applied(), 8);
  assert.equal((await f.gate.dispatch('outsider', buy('outside'))).reason, 'unauthorized-peer');
  assert.equal(validateResultEnvelope(results[0], {roundId}).accepted,true);
  f.gate.close();
});

test('host gate refuses stale/ended rounds, missing authority, disconnect and queue-after-close', async () => {
  const f = fixture();
  assert.equal((await f.gate.dispatch('peer-p0',{...buy('stale'),roundId:'round-previous-uuid'})).reason,'round-mismatch');
  const first = f.gate.dispatch('peer-p0',buy('disconnect'));
  f.peers.delete('peer-p0'); assert.equal((await first).reason,'unauthorized-peer'); assert.equal(f.applied(),0);
  f.run.phase='won'; assert.equal((await f.gate.dispatch('peer-p1',buy('ended'))).reason,'round-ended');
  f.gate.close(); assert.equal((await f.gate.dispatch('peer-p1',buy('closed'))).reason,'closed');
  const missing = createHostActionGate({roundId,payloadValidators,getRun:()=>fixture().run,actorForPeer:()=> 'p0',buildContext:()=>({}),applyAction:()=>assert.fail('No context must not commit')});
  assert.equal((await missing.dispatch('peer',buy('missing'))).reason,'host-context-missing');missing.close();
});

test('bounded action ledger never evicts spent IDs; one actor saturation leaves another available', async () => {
  const run=fixture().run;let applied=0;
  const gate=createHostActionGate({roundId,payloadValidators,maxActionsPerActor:2,getRun:()=>run,actorForPeer:(peer)=>peer,
    buildContext:()=>({roundId,now:0,playerPos:{x:0,z:0},alivePlayers:ids}),applyAction:()=>{applied++;run.revision++;return{accepted:true};}});
  for(const id of ['a','b'])assert((await gate.dispatch('p0',buy(id))).accepted);
  assert.equal((await gate.dispatch('p0',buy('c'))).reason,'action-ledger-full');
  assert.equal((await gate.dispatch('p0',buy('a'))).reason,'action-replayed');
  assert((await gate.dispatch('p1',buy('c'))).accepted);assert.equal(applied,3);gate.close();
});

test('host-only event IDs dedupe shared three-life penalties and final loss', () => {
  const events=createRoundEventGate({roundId,maxEvents:3});let lives=3,ends=0;
  const lose=()=>{lives--;if(lives===0)ends++;};
  for(let i=0;i<3;i++){
    assert(events.once({roundId,eventId:'host-contact-'+i},lose).accepted);
    assert.equal(events.once({roundId,eventId:'host-contact-'+i},lose).reason,'event-replayed');
  }
  assert.equal(lives,0);assert.equal(ends,1);
  assert.equal(events.once({roundId,eventId:'extra'},lose).reason,'event-ledger-full');
  assert.equal(events.once({roundId:'round-old-uuid',eventId:'old'},lose).accepted,false);events.close();
  assert.equal(validateActionEnvelope(action('ghost_capture','capture'),{roundId,payloadValidators}).accepted,false);
});

test('eight snapshot projections and late/reconnected projection replace complete state once', async () => {
  const f=fixture();await Promise.all(ids.map(id=>f.gate.dispatch('peer-'+id,buy('buy-'+id))));
  f.run.ritual={kitchen:'served',altar:'built',meal:true};f.run.street.vendor='departing';f.run.teamLives=2;
  f.run.lifeEvents=[{eventId:'fixture-loss',actorId:'p0',reason:'convoy_hit',remaining:2,at:0}];f.run.revision++;
  const receivers=ids.map(()=>createSnapshotReceiver({hostPeerId:'peer-p0',roundId,sectionValidators}));
  const msg=makeSnapshotEnvelope(f.run), projections=[];
  for(const r of receivers){const result=r.receive('peer-p0',msg);assert(result.accepted);projections.push(result.snapshot);assert.equal(r.receive('peer-p0',msg).reason,'snapshot-replayed');}
  assert(projections.every(p=>p.teamLives===2&&p.economy.wallets.p0===80&&p.economy.inventories.p0.bottled_water===2&&p.ritual.meal&&p.ritual.altar==='built'&&p.street.vendor==='departing'));
  assert(Object.isFrozen(projections[0].economy.wallets));assert.equal(f.run.economy.wallets.p0,80);
  f.run.players.p7.connected=false;f.run.economy.inventories.p7={};f.run.economy.drops=[{itemId:'bottled_water',qty:2,siteId:'reachable'}];f.run.revision++;
  const late=createSnapshotReceiver({hostPeerId:'peer-p0',sectionValidators});const accepted=late.receive('peer-p0',makeSnapshotEnvelope(f.run));
  assert(accepted.accepted);assert.equal(accepted.snapshot.economy.wallets.p7,80);assert.deepEqual(accepted.snapshot.economy.inventories.p7,{});assert.equal(accepted.snapshot.economy.drops[0].qty,2);
  assert.equal(late.receive('peer-forged',makeSnapshotEnvelope({...f.run,revision:999})).reason,'unauthorized-host');
  assert.equal(late.receive('peer-p0',msg).reason,'snapshot-replayed');
  assert.equal(late.receive('peer-p0',{...msg,roundId:'round-future-uuid',revision:100}).reason,'round-mismatch');
  assert(late.beginRound('round-future-uuid'));assert.equal(late.receive('peer-p0',msg).reason,'round-mismatch');
  f.gate.close();receivers.forEach(r=>r.close());late.close();
});

test('snapshot headers and required domain validators reject ghost money, slots, lives and malformed sections', () => {
  const msg=makeSnapshotEnvelope(fixture().run);
  assert(validateSnapshotEnvelope(msg,{roundId,sectionValidators}).accepted);
  assert.equal(validateSnapshotEnvelope(msg,{roundId}).reason,'snapshot-validator-missing');
  const patches=[m=>{m.version='cnd-night1-old';},m=>{m.teamLives=4;},m=>{m.teamLives=0;},m=>{m.revision=0.5;},m=>{m.economy.wallets.p0=0.5;},
    m=>{m.economy.wallets.fake=100;},m=>{m.economy.inventories.p0.bottled_water=21;},m=>{m.economy.inventories.p0.name_book=1;},
    m=>{m.players.p0.lives=3;},m=>{m.players.p1.id='p0';},m=>{m.street.vendor='teleported';},m=>{m.ritual.kitchen='instant-win';},m=>{m.unapprovedSection={};}];
  for(const patch of patches){const m=structuredClone(msg);patch(m);assert.equal(validateSnapshotEnvelope(m,{roundId,sectionValidators}).accepted,false);}
  assert.equal(validateSnapshotEnvelope(msg,{roundId,sectionValidators:{...sectionValidators,economy:async()=>true}}).accepted,false);
  const lost=structuredClone(msg);lost.teamLives=0;lost.phase='lost';
  lost.lifeEvents=Array.from({length:3},(_,i)=>({eventId:'fixture-loss-'+i,actorId:'p0',reason:'convoy_hit',remaining:2-i,at:0}));
  assert(validateSnapshotEnvelope(lost,{roundId,sectionValidators}).accepted);
});

function fakeNet({host=true}={}){
  const handlers=new Set(), sent=[];return{isHost:host,id:'peer-p0',admissions:new Set(['peer-p1']),hostConn:{peer:'peer-p0'},sent,
    on(t,fn){handlers.add(fn);return()=>handlers.delete(fn);},emit(msg,peer){for(const fn of handlers)fn(msg,peer);},
    send(msg){sent.push(msg);return true;},sendTo(id,msg){sent.push({id,msg});return true;},broadcast(msg){sent.push(msg);}};
}
test('Net adapter enforces host/guest direction, solo host dispatch and teardown', async () => {
  const f=fixture(),host=fakeNet(),denied=[];
  const bridge=attachMiquangNetwork(host,{hostGate:f.gate,payloadValidators,sectionValidators,onRejected:x=>denied.push(x.reason)});
  host.emit(makeSnapshotEnvelope(f.run),'peer-p1');await new Promise(r=>setImmediate(r));assert(denied.includes('wrong-message-direction'));
  assert((await bridge.sendAction({roundId,actionId:'local',kind:'shop_buy',expectedRevision:0,shopId:'drinks-1',itemId:'bottled_water',qty:1})).accepted);
  assert.equal(bridge.publishSnapshot(f.run,'outsider').accepted,false);assert(bridge.publishSnapshot(f.run,'peer-p1').accepted);
  const guest=fakeNet({host:false}), snapshots=[],results=[];
  const receiver=createSnapshotReceiver({hostPeerId:'peer-p0',roundId,sectionValidators});
  const client=attachMiquangNetwork(guest,{snapshotReceiver:receiver,payloadValidators,onSnapshot:s=>snapshots.push(s),onResult:r=>results.push(r)});
  guest.emit(makeSnapshotEnvelope(f.run),'peer-bad');guest.emit(makeSnapshotEnvelope(f.run),'peer-p0');guest.emit(makeSnapshotEnvelope(f.run),'peer-p0');
  await new Promise(r=>setImmediate(r));assert.equal(snapshots.length,1);
  client.close();guest.emit(makeSnapshotEnvelope({...f.run,revision:100}),'peer-p0');assert.equal(snapshots.length,1);
  bridge.close();assert.equal((await bridge.sendAction({})).reason,'closed');
});

test('actual local HTTP/WS eight-seat V2 admission preserves map/version/auth/reconnect boundaries', {timeout:10000}, async () => {
  const service=createNetworkService(readConfig({NETWORK_ALLOW_DIRECT:'true'}));const sockets=[];
  await new Promise(r=>service.server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+service.server.address().port;
  const versions={network:NETWORK_VERSION,gameplay:MIQUANG_VERSION,mapVersion:'map-v2-fixture'};
  const request=async(path,body,token,method=body?'POST':'GET')=>{const r=await fetch(base+path,{method,headers:{...(body&&{'Content-Type':'application/json'}),...(token&&{Authorization:'Bearer '+token})},body:body&&JSON.stringify(body)});return{status:r.status,body:r.status===204?null:await r.json()};};
  const open=async(member)=>{const ws=new WebSocket(base.replace('http:','ws:')+`/peerjs/peerjs?key=cnd&id=${member.peerId}&token=${member.signalToken}`);sockets.push(ws);await new Promise((resolve,reject)=>{ws.once('message',d=>JSON.parse(d).type==='OPEN'?resolve():reject(Error('expected OPEN')));ws.once('error',()=>reject(Error('fixture socket error')));});return ws;};
  try{
    const host=(await request('/api/rooms',versions)).body;
    for(const mismatch of [{gameplay:'cnd-night1-old'},{mapVersion:'map-old'},{network:'old'}]){
      const r=await request(`/api/rooms/${host.code}/join`,{...versions,...mismatch});assert.equal(r.status,409);assert.equal(r.body.error,'version-mismatch');
    }
    const joined=await Promise.all(Array.from({length:7},()=>request(`/api/rooms/${host.code}/join`,versions)));
    assert(joined.every(x=>x.status===201));assert.equal((await request(`/api/rooms/${host.code}/join`,versions)).body.error,'room-full');
    const members=[host,...joined.map(x=>x.body)];await Promise.all(members.map(open));assert.deepEqual(service.counts(),{rooms:1,members:8});
    const old=sockets[1],closed=new Promise(r=>old.once('close',r));await open(members[1]);await closed;assert.equal(old.readyState,WebSocket.CLOSED);
    assert.equal((await request('/api/ice')).status,401);
    assert.equal((await request('/api/session/room',{locked:true},host.token,'PATCH')).status,200);
    assert.equal((await request(`/api/rooms/${host.code}/join`,versions)).body.error,'room-started');
    await request('/api/session',null,host.token,'DELETE');assert.deepEqual(service.counts(),{rooms:0,members:0});
  }finally{for(const ws of sockets)ws.terminate();await service.close();}
});

test('optional one-shot cue gate trusts host, dedupes retransmits and throttles without RTC packets', async () => {
  const {createOneShotGate}=await import('../src/miquang/network/index.js');let now=0;
  const gate=createOneShotGate({roundId,hostPeerId:'host',cueIds:['vendor_call','convoy_approach'],now:()=>now,burst:2,perSecond:2});
  const cue=(id,cueId='vendor_call')=>({roundId,eventId:id,cueId});
  assert.equal(gate.accept('guest',cue('x')).accepted,false);
  assert(gate.prime('host',[cue('bootstrap')]).accepted);assert.equal(gate.accept('host',cue('bootstrap')).reason,'cue-replayed');
  assert(gate.accept('host',cue('one')).accepted);
  assert.equal(gate.accept('host',cue('one')).reason,'cue-replayed');
  assert.equal(gate.accept('host',cue('two')).reason,'cue-throttled');
  assert(gate.accept('host',cue('three','convoy_approach')).accepted);
  assert.equal(gate.accept('host',cue('four','convoy_approach')).reason,'cue-throttled');
  now=1000;assert.equal(gate.accept('host',cue('two')).reason,'cue-replayed');
  assert(gate.accept('host',cue('five')).accepted);
  assert.equal(gate.accept('host',{...cue('old'),roundId:'round-previous-uuid'}).accepted,false);
  gate.close();assert.equal(gate.accept('host',cue('closed')).reason,'closed');
});

test('real Net version override stamps host lobby and preserves solo/default compatibility', async () => {
  const {Net}=await import('../src/net.js');
  const net=Net.solo({gameplayVersion:MIQUANG_VERSION,mapVersion:'v2-map'}),sent=[];
  assert.equal(net.gameplayVersion,MIQUANG_VERSION);assert.equal(net.solo,true);assert.equal(net.isHost,true);
  const conn={open:true,send:m=>sent.push(m)};net.conns.set('peer',conn);net.links.set(conn,{admitted:true});
  net.broadcast({t:'lobby'});assert.equal(sent[0].gameplay,MIQUANG_VERSION);assert.equal(sent[0].mapVersion,'v2-map');assert.equal(sent[0].network,NETWORK_VERSION);
  net.close();
});

test('async host work can observe close/generation before committing an old round', async () => {
  const run=fixture().run;let release,applied=0;
  const wait=new Promise(r=>{release=r;});let entered;
  const ready=new Promise(r=>{entered=r;});
  const gate=createHostActionGate({roundId,payloadValidators,getRun:()=>run,actorForPeer:()=> 'p0',
    buildContext:()=>({roundId,now:0,playerPos:{x:0,z:0},alivePlayers:ids}),applyAction:async(actor,a,ctx)=>{
      entered();await wait;if(ctx.signal.aborted||!ctx.isCurrentRound())return{accepted:false,reason:'cancelled_commit'};
      applied++;run.revision++;return{accepted:true};
    }});
  const pending=gate.dispatch('peer',buy('close-pending'));await ready;gate.close();release();
  assert.equal((await pending).accepted,false);assert.equal(applied,0);
});

test('owner-shape public section validators enforce money/items/cooking/vendor ranges independently', async () => {
  const {createSectionValidators}=await import('../src/miquang/network/index.js');
  const {ITEM_IDS}=await import('../src/miquang/contract.js');
  const run=fixture().run;
  // Artificial public projection, not a second economy/catalog/ritual engine.
  run.economy={version:MIQUANG_VERSION,roundId,revision:0,now:0,fixtureAnchors:true,wallets:run.economy.wallets,inventories:run.economy.inventories,
    shops:{drinks:{id:'drinks',kind:'drinks',nextRestockAt:0,stock:{bottled_water:20}}},cashSites:{cash:{id:'cash',available:true,nextSpawnAt:0}},drops:{},
    tourists:{tourist:{id:'tourist',window:0,availableAt:0,offer:null}},receipts:[],
    items:Object.fromEntries(ITEM_IDS.map(id=>[id,{label:'Fixture '+id,price:id==='mi_quang'?null:1,shopKind:id==='mi_quang'?null:'drinks',stock:id==='mi_quang'?0:20}])),limits:{stack:20,price:1_000_000,riskyAbove:60_000}};
  run.ritual={version:MIQUANG_VERSION,roundId:null,revision:0,lastNow:null,anchors:{kitchenSites:[{id:'site',x:0,z:0}],altar:{x:0,z:0}},
    recipe:{stockMs:45000,assemblyMs:8000,ritualMs:6000,stock:['bottled_water'],garnish:['rice_noodles']},
    kitchen:{siteId:null,stove:false,pot:false,fuel:null,lit:false,ingredients:[],stage:'setup',readyAt:null,served:false},altar:{items:[],offerings:[]},final:{actorId:null,elapsed:0,lastPulse:null,requested:false}};
  run.street={version:MIQUANG_VERSION+'/street1',roundId:null,revision:0,now:0,active:false,phase:'explore',
    vendor:{id:'vendor',x:0,z:0,yaw:0,speed:0,state:'driving',crossing:false,stoppedUntil:0},tourists:[],convoy:{serial:0,state:'idle',riders:[]},cues:[]};
  const validators=createSectionValidators();
  assert(validateSnapshotEnvelope(makeSnapshotEnvelope(run),{roundId,sectionValidators:validators}).accepted);
  const mutate=[r=>r.economy.wallets.p0=-1,r=>r.economy.wallets.p0=1.5,r=>r.economy.wallets.p0=10_000_001,
    r=>r.economy.inventories.p0=Object.fromEntries(ITEM_IDS.slice(0,7).map(id=>[id,1])),r=>r.economy.inventories.p0.pork=21,
    r=>r.economy.shops.drinks.stock.bottled_water=-1,r=>r.economy.tourists.tourist.offer={id:'offer',actorId:'p0',price:2.5,counterPrice:1,expiresAt:1000},
    r=>r.ritual.kitchen.stage='instant-win',r=>r.ritual.kitchen.pot=true,r=>r.ritual.kitchen.served=true,r=>r.ritual.kitchen.readyAt=1,
    r=>r.street.vendor.state='teleported',r=>r.street.vendor.speed=1001,r=>r.street.convoy.riders=[{id:'rider',active:true,x:NaN,z:0,yaw:0,speed:10}]];
  for(const change of mutate){const r=structuredClone(run);change(r);const msg={t:'mq_snapshot',...r};assert.equal(validateSnapshotEnvelope(msg,{roundId,sectionValidators:validators}).accepted,false);}
});
