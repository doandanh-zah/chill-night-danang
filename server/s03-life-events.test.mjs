import test from 'node:test';
import assert from 'node:assert/strict';
import {MIQUANG_VERSION,LIFE_EVENT_LIMIT,LIFE_EVENT_REASONS} from '../src/miquang/contract.js';
import {GameAuthority} from '../src/miquang/gameplay/authority.js';
import {createLifeEventReader,validateLifeEventLedger,createSnapshotReceiver,validateSnapshotEnvelope,
 makeSnapshotEnvelope,validateActionEnvelope,createPayloadValidators,attachMiquangNetwork} from '../src/miquang/network/index.js';

const roundId='opaque-life-round',host='host-peer',local='guest-peer',playerIds=[host,local,'other-peer'];
// Explicit domain placeholders: these tests verify the envelope/life ledger and
// authenticated reader, not another owner's economy/ritual/street rules.
const validators=Object.fromEntries(['players','economy','ritual','street'].map(key=>[key,()=>true]));
const event=(i,patch={})=>({eventId:'accepted-host-loss-'+i,actorId:local,reason:'ghost_capture',remaining:2-i,at:i*100,...patch});
function snapshot(events=[],revision=0,patch={}){
 return {version:MIQUANG_VERSION,roundId,revision,phase:events.length===3?'lost':'explore',teamLives:3-events.length,elapsed:1,
  players:Object.fromEntries(playerIds.map(id=>[id,{id,connected:true}])),economy:{},ritual:{},street:{},lifeEvents:events,...patch};
}
const reader=()=>createLifeEventReader({hostPeerId:host,roundId,localActorId:local,playerIds});
const envelope=s=>makeSnapshotEnvelope(s);
// Raw inbound envelope: malformed JSON-like values must reach the receiver's
// clone guard rather than throwing early in the host's envelope builder.
const validate=s=>validateSnapshotEnvelope({t:'mq_snapshot',...s},{roundId,sectionValidators:validators});

test('revision2 ledger validates exact fields, member identities, ordered losses/times and final zero life',()=>{
 assert.equal(LIFE_EVENT_LIMIT,3);assert.equal(MIQUANG_VERSION,'cnd-mi-quang-2');
 for(let n=0;n<=3;n++){
  const s=snapshot(Array.from({length:n},(_,i)=>event(i)));
  assert(validate(s).accepted);const checked=validateLifeEventLedger(s,{roundId});assert(checked.accepted);assert(Object.isFrozen(checked.lifeEvents));
 }
 for(const reason of LIFE_EVENT_REASONS)assert(validate(snapshot([event(0,{reason})])).accepted);
 const disconnected=snapshot([event(0)]);disconnected.players[local].connected=false;assert(validate(disconnected).accepted);
 assert(validate(snapshot([event(0,{eventId:'e'.repeat(128),at:1000})])).accepted);
 assert(validate(snapshot([event(0,{at:.25}),event(1,{at:.25})])).accepted);
 const listPlayers=snapshot([event(0)]);listPlayers.players=Object.values(listPlayers.players);assert(validate(listPlayers).accepted);
});

test('malformed ledger cannot hide behind newer revision or permissive domain callbacks',()=>{
 const mutations=[
  s=>delete s.lifeEvents,s=>delete s.elapsed,s=>s.lifeEvents=null,s=>s.lifeEvents={},s=>s.lifeEvents=[],s=>s.teamLives=3,
  s=>s.lifeEvents.push(event(1)),s=>s.lifeEvents[0].remaining=1,s=>s.lifeEvents[0].remaining='2',s=>s.lifeEvents[0].remaining=2.5,
  s=>s.lifeEvents[0].reason='capture',s=>s.lifeEvents[0].reason='ghost-capture',s=>s.lifeEvents[0].actorId='forged-player',
  s=>s.lifeEvents[0].eventId='',s=>s.lifeEvents[0].eventId='x'.repeat(129),s=>s.lifeEvents[0].eventId='__proto__',
  s=>s.lifeEvents[0].at=-1,s=>s.lifeEvents[0].at=1000.01,s=>s.lifeEvents[0].at=NaN,s=>s.lifeEvents[0].at=Infinity,s=>s.lifeEvents[0].at='0',
  s=>s.lifeEvents[0].position={x:0,z:0},s=>s.lifeEvents[0].roundId=roundId,s=>s.lifeEvents[0].cueId='capture',s=>delete s.lifeEvents[0].actorId,
  s=>s.version='cnd-mi-quang-1',s=>s.players[local].id='other-peer',s=>s.elapsed=-1,s=>s.elapsed='1',s=>s.elapsed=604801,
 ];
 for(const change of mutations){const s=snapshot([event(0)],10000);change(s);assert.equal(validate(s).accepted,false,change.toString());}
 const duplicate=snapshot([event(0),event(1,{eventId:event(0).eventId})]);assert(!validate(duplicate).accepted);
 const backwards=snapshot([event(0,{at:100}),event(1,{at:99})]);assert(!validate(backwards).accepted);
 const four=snapshot(Array.from({length:4},(_,i)=>event(i)));assert(!validate(four).accepted);
 const noClock=snapshot();delete noClock.elapsed;assert.equal(validateLifeEventLedger(noClock).accepted,false);
});

test('actual authority capture clock after30s survives millisecond/second roundoff but not genuine future events',()=>{
 const authority=new GameAuthority({seed:1,roundId,playerIds,anchors:{},modules:{}});
 let found=false;
 for(let frame=0;frame<10000;frame++){
  authority.tick(1/60);
  if(authority.now>30000&&authority.now>authority.snapshot().elapsed*1000){found=true;break;}
 }
 assert(found,'clock must reach a real divide/multiply rounding boundary after capture grace');
 const capture={eventId:'authority-capture-clock',actorId:local,reason:'ghost_capture',at:authority.now};
 assert(authority.loseTeamLife(capture).accepted);
 const notice=authority.notifications.find(e=>e.kind==='team_life_lost');
 // This checkpoint intentionally has no S02 persistence binding yet. Adapt only
 // its actual accepted notification into the new public field for this clock
 // regression; the separate owner-suite boundary must still expose missing persistence.
 const s={...authority.snapshot(),lifeEvents:[{eventId:notice.eventId,actorId:notice.actorId,reason:notice.reason,remaining:notice.remaining,at:capture.at}]};
 assert(s.lifeEvents[0].at>s.elapsed*1000,'must exercise the formerly rejected real boundary');
 assert(validateLifeEventLedger(s,{roundId}).accepted);assert(validate(s).accepted);
 const readerInstance=reader();readerInstance.prime(host,snapshot([],0,{elapsed:s.elapsed}));
 assert.equal(readerInstance.receive(host,s).captureEvents.length,1);
 for(const futureMs of [.01,1]){
  const bad=structuredClone(s);bad.lifeEvents[0].at+=futureMs;
  assert.equal(validateLifeEventLedger(bad,{roundId}).accepted,false);
  assert.equal(validate(bad).accepted,false);
 }
 for(const elapsed of [0,604800]){
  const future=snapshot([event(0,{at:elapsed*1000+.01})],1,{elapsed});assert(!validate(future).accepted);
 }
 const tinyFuture=snapshot([event(0,{at:1e-7})],1,{elapsed:0});assert(!validate(tinyFuture).accepted);
});

test('life event wire rejects descriptors/prototypes/cycles/secrets without running getters',()=>{
 let invoked=0;const s=snapshot([event(0)]);Object.defineProperty(s.lifeEvents[0],'at',{enumerable:true,get(){invoked++;return 0;}});
 assert.equal(validateLifeEventLedger(s).accepted,false);assert.equal(invoked,0);
 const cycle=snapshot([event(0)]);cycle.lifeEvents[0].self=cycle;assert(!validateLifeEventLedger(cycle).accepted);
 const inherited=snapshot([Object.assign(Object.create({extra:1}),event(0))]);assert(!validateLifeEventLedger(inherited).accepted);
 const secret=snapshot([event(0,{credential:'never-cross-wire'})]);assert(!validateLifeEventLedger(secret).accepted);
});

test('only bound host snapshots prime history, then fresh losses emit once in order with exact local capture routing',()=>{
 const r=reader();const initial=snapshot([],1);
 assert.equal(r.receive('forged-peer',initial).reason,'unauthorized-host');assert.equal(r.current().revision,-1);
 const first=r.receive(host,initial);assert(first.accepted&&first.primed);assert.deepEqual(first.events,[]);
 const a=event(0,{actorId:'other-peer'}),b=event(1,{reason:'tourist_overprice'}),c=event(2);
 const batch=r.receive(host,snapshot([a,b,c],3));assert(batch.accepted&&!batch.primed);assert.deepEqual(batch.events,[a,b,c]);assert.deepEqual(batch.captureEvents,[c]);
 assert(Object.isFrozen(batch.events)&&Object.isFrozen(batch.events[0]));assert.equal(r.current().count,3);
 assert.equal(r.receive(host,snapshot([a,b,c],3)).reason,'snapshot-replayed');
 assert.deepEqual(r.receive(host,snapshot([a,b,c],4)).events,[]);
});

test('late first projection and explicit reconnect/background prime consume histories silently',()=>{
 const r=reader(),a=event(0),b=event(1),c=event(2);
 assert.deepEqual(r.receive(host,snapshot([a],1)).captureEvents,[]);
 assert.equal(r.prime('guest-forged',snapshot([a,b],2)).reason,'unauthorized-host');
 const resumed=r.prime(host,snapshot([a,b],2));assert(resumed.accepted&&resumed.primed);assert.deepEqual(resumed.events,[]);
 const final=r.receive(host,snapshot([a,b,c],3));assert.deepEqual(final.captureEvents,[c]);
 const late=reader();const baseline=late.prime(host,snapshot([a,b,c],9));assert(baseline.accepted);assert.deepEqual(baseline.events,[]);
 assert.deepEqual(late.receive(host,snapshot([a,b,c],10)).events,[]);
});

test('higher revisions cannot erase/rewrite history, regress time or change the bound round/roster',()=>{
 const r=reader(),a=event(0);r.receive(host,snapshot([],1));assert(r.receive(host,snapshot([a],2)).accepted);
 for(const s of [snapshot([],30),snapshot([event(0,{reason:'convoy_hit'})],30),snapshot([event(0,{eventId:'different'})],30),
  snapshot([event(0,{actorId:host})],30),snapshot([event(0,{at:1})],30)])assert.equal(r.receive(host,s).reason,'life-event-history-rewritten');
 assert.equal(r.receive(host,snapshot([a],30,{elapsed:.5})).reason,'snapshot-time-regressed');
 assert.equal(r.receive(host,snapshot([a],30,{roundId:'wrong-life-round'})).reason,'round-mismatch');
 const roster=snapshot([a],30);roster.players['extra-peer']={id:'extra-peer'};assert.equal(r.receive(host,roster).reason,'life-event-roster-mismatch');
 assert.equal(r.current().revision,2);assert.deepEqual(r.receive(host,snapshot([a],3)).events,[]);
 assert(!r.beginRound(roundId));assert(r.beginRound('next-life-round'));assert.equal(r.current().count,0);
 assert.equal(r.receive(host,snapshot([a],100)).reason,'round-mismatch');
 assert(r.receive(host,snapshot([],0,{roundId:'next-life-round'})).primed);
 r.close();assert.equal(r.receive(host,snapshot([],1)).reason,'closed');assert(!r.beginRound('another-round'));
});

test('snapshot receiver rejects host/round/replay/history regressions without poisoning the next valid revision',()=>{
 const rx=createSnapshotReceiver({hostPeerId:host,roundId,sectionValidators:validators}),a=event(0),b=event(1),c=event(2);
 assert.equal(rx.receive('forged',envelope(snapshot([],999))).reason,'unauthorized-host');
 assert(rx.receive(host,envelope(snapshot([],1))).accepted);assert(rx.receive(host,envelope(snapshot([a],2))).accepted);
 assert.equal(rx.receive(host,envelope(snapshot([event(0,{reason:'convoy_hit'})],999))).reason,'life-event-history-rewritten');
 assert.equal(rx.receive(host,envelope(snapshot([a],999,{elapsed:.5}))).reason,'snapshot-time-regressed');
 assert.equal(rx.current().revision,2);assert(rx.receive(host,envelope(snapshot([a,b,c],3))).accepted);
 assert.equal(rx.receive(host,envelope(snapshot([a],2))).reason,'snapshot-replayed');
 assert(rx.beginRound('next-life-round'));assert(rx.receive(host,envelope(snapshot([],0,{roundId:'next-life-round'}))).accepted);
});

test('eight authenticated receivers preserve a coalesced final loss; local victim identity alone selects the face cue',()=>{
 const party=Array.from({length:8},(_,i)=>'actor-'+i),h=party[0];
 const make=(events,revision)=>snapshot(events,revision,{players:Object.fromEntries(party.map(id=>[id,{id}]))});
 const events=[event(0,{actorId:party[1],reason:'ghost_capture'}),event(1,{actorId:party[2],reason:'convoy_hit'}),event(2,{actorId:party[3],reason:'ghost_capture'})];
 const outputs=party.map(id=>{
  const rx=createSnapshotReceiver({hostPeerId:h,roundId,sectionValidators:validators}),r=createLifeEventReader({hostPeerId:h,roundId,localActorId:id,playerIds:party});
  const initial=rx.receive(h,envelope(make([],1)));assert(initial.accepted);r.prime(h,initial.snapshot);
  const terminal=rx.receive(h,envelope(make(events,4)));assert(terminal.accepted);assert.equal(terminal.snapshot.phase,'lost');assert.equal(terminal.snapshot.teamLives,0);
  const result=r.receive(h,terminal.snapshot);assert.equal(result.events.length,3);return result.captureEvents.length;
 });
 assert.deepEqual(outputs,[0,1,0,1,0,0,0,0]);
});

test('guest cannot submit capture/life events; host adapter validates ledger before publishing',async()=>{
 const payloadValidators=createPayloadValidators();
 const base={t:'mq_action',version:MIQUANG_VERSION,roundId,actionId:'forged'};
 assert(!validateActionEnvelope({...base,kind:'ghost_capture'},{payloadValidators}).accepted);
 assert.equal(validateActionEnvelope({...base,kind:'cash_pickup',cashSiteId:'cash',expectedRevision:0,lifeEvents:[event(0)]},{payloadValidators}).reason,'client-authority-field');
 const sent=[],handlers=[];const net={isHost:true,id:host,admissions:new Set([local]),on(_type,fn){handlers.push(fn);return()=>{};},sendTo(_id,msg){sent.push(msg);},broadcast(msg){sent.push(msg);}};
 const rejected=[];const adapter=attachMiquangNetwork(net,{hostGate:{dispatch:async()=>({accepted:false}),close(){}},payloadValidators,sectionValidators:validators,onRejected:r=>rejected.push(r.reason)});
 const invalid=snapshot([event(0)]);delete invalid.lifeEvents;
 assert(!adapter.publishSnapshot(invalid).accepted);assert.equal(sent.length,0);
 assert(adapter.publishSnapshot(snapshot([event(0)],2),local).accepted);assert.equal(sent.length,1);
 assert(!adapter.publishSnapshot(snapshot([],3),'outsider').accepted);
 handlers[0](envelope(snapshot([event(0)],3)),local);await new Promise(resolve=>setImmediate(resolve));assert(rejected.includes('wrong-message-direction'));adapter.close();
});
