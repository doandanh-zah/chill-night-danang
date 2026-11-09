// Actual authority/Game handlers and S03 full receiver/reader; renderer, DOM and
// audio delivery spies only. No browser, WebGL, room, microphone or manual play.
import test from 'node:test';
import assert from 'node:assert/strict';
import {GameAuthority} from '../src/miquang/gameplay/authority.js';
import {economyAnchors} from '../src/miquang/gameplay/adapters.js';
import {createSectionValidators} from '../src/miquang/gameplay/validation.js';
import * as economy from '../src/miquang/economy/index.js';
import * as ritual from '../src/miquang/ritual/index.js';
import * as street from '../src/miquang/street/index.js';
import * as network from '../src/miquang/network/index.js';
import {createCaptureSignal} from '../src/miquang/render/capture-signal.js';
globalThis.matchMedia=()=>({matches:false});globalThis.window={};
const {Game}=await import('../src/game.js');
const nodes=new Map(),classes={add(){},remove(){},toggle(){}};
globalThis.document={hidden:false,body:{classList:classes},getElementById(id){if(!nodes.has(id))nodes.set(id,{textContent:'',classList:classes});return nodes.get(id);}};
const raw={shops:['water','ingredients','cookware','fuel','altar'].map((kind,i)=>({id:'s'+i,kind,x:0,z:0,approach:{x:0,z:0}})),cashSites:[{id:'cash0',x:0,z:0}],tourists:[{id:'tourist0',x:0,z:0}],kitchenSites:[{id:'kitchen0',x:0,z:0}],altar:{x:0,z:0,approach:{x:0,z:0}},safeRespawns:[{id:'safe0',x:0,z:0}],vendorRoute:[{x:20,z:0},{x:40,z:0}],convoyRoutes:[[{x:0,z:15},{x:20,z:15}]]};
const anchors=economyAnchors(raw,street),ids=['host','guest','third'];
const validators=createSectionValidators({anchors,playerIds:ids,streetVersion:street.STREET_VERSION,networkValidators:network});
let serial=0;
function fixture({isHost=true,localActorId=isHost?'host':'guest',roundId='capture-game-'+ ++serial}={}){
 const g=new GameAuthority({seed:3,roundId,playerIds:ids,anchors,world:{canMove:()=>true,lineOfSight:()=>true},modules:{economy,ritual,street,network}});
 for(const p of Object.values(g.run.players))Object.assign(p,{yaw:0,pitch:0,flash:true,speed:0,poseSeq:0});
 g.tick(0);Object.setPrototypeOf(g,Game.prototype);
 const calls=[],ends=[],publications=[],signal=createCaptureSignal({roundId,localActorId});
 Object.assign(g,{isHost,myId:localActorId,net:{id:isHost?'host':localActorId,hostConn:{peer:'host'}},roster:ids.map(id=>({id})),started:true,finished:false,destroyed:false,time:0,displayLives:3,lastRecovery:0,renderProjection:null,hit:0,
 me:{x:0,z:0,settle(){},applyCamera(){}},players:new Map(ids.map(id=>[id,{...g.run.players[id],track:{push(){}}}])),
 ui:{close(){calls.push('ui-close');},dispose(){}},post:{triggerAnalog(kind){calls.push('analog:'+kind);}},
 capture:{get active(){return signal.active;},trigger(event){signal.sample(g.now/1000);const accepted=signal.trigger(event);if(accepted)calls.push('face:'+event.eventId);return accepted;},cancel(){signal.cancel();calls.push('face-cancel');},dispose(){signal.dispose();calls.push('face-dispose');}},
 audio:{event(kind,options){calls.push({kind,id:options.id});},stopAmbience(){},setTension(){}},
 onEnd(event){calls.push('end');ends.push(event);},network:{close(){},publishSnapshot(snapshot){const checked=network.validateSnapshotEnvelope(network.makeSnapshotEnvelope(snapshot),{sectionValidators:validators});if(checked.accepted){calls.push('publish');publications.push(snapshot);}return checked;}}});
 g.initializeLifePresentation();
 const receiver=network.createSnapshotReceiver({hostPeerId:'host',roundId,sectionValidators:validators});
 return{g,calls,ends,publications,deliver(snapshot,peer='host'){const result=receiver.receive(peer,network.makeSnapshotEnvelope(snapshot));if(result.accepted)g.receiveSnapshot(result.snapshot);return result;}};
}
const hit=(g,eventId,actorId,reason='ghost_capture')=>{const result=g.loseTeamLife({eventId,actorId,reason,at:g.now});assert.equal(result.accepted,true,result.reason);return result;};
const advance=g=>{for(let i=0;i<44;i++)g.tick(.25);};
const audio=calls=>calls.filter(call=>typeof call==='object');
test('host primes empty ledger; guest first authenticated historical snapshot is silent',()=>{
 const host=fixture();assert.equal(host.g.lifeEventReader.current().initialized,true);
 hit(host.g,'initial-hit','guest');host.g.consumeLifePresentation(host.g.snapshot());
 assert.deepEqual(audio(host.calls),[{kind:'failure',id:`${host.g.run.roundId}:life:2`}]);assert.equal(host.calls.some(call=>typeof call==='string'&&call.startsWith('face:')),false);
 const guest=fixture({isHost:false,roundId:host.g.run.roundId});assert.equal(guest.deliver(host.g.snapshot()).accepted,true);
 assert.equal(guest.g.lifeEventReader.current().count,1);assert.deepEqual(audio(guest.calls),[]);assert.equal(guest.g.capture.active,false);
});
test('authenticated active guest capture is local-only, once; repeated/newer same ledger and forged history are silent',()=>{
 const host=fixture(),guest=fixture({isHost:false,roundId:host.g.run.roundId});host.g.publish();assert.equal(guest.deliver(host.publications.at(-1)).accepted,true);
 hit(host.g,'guest-hit','guest');host.g.publish();const snapshot=host.publications.at(-1);assert.equal(guest.deliver(snapshot).accepted,true);host.g.consumeLifePresentation(snapshot);
 assert.deepEqual(audio(guest.calls),[{kind:'capture',id:`${host.g.run.roundId}:life:2`}]);assert.equal(guest.calls.filter(call=>call==='face:guest-hit').length,1);assert.equal(guest.g.hit,1);
 assert.equal(audio(host.calls).at(-1).kind,'failure');assert.equal(host.g.capture.active,false);assert.equal(host.g.hit,0);
 assert.equal(guest.deliver(snapshot).reason,'snapshot-replayed');host.g.publish();assert.equal(guest.deliver(host.publications.at(-1)).accepted,true);assert.equal(audio(guest.calls).length,1);
 const forged=structuredClone(host.publications.at(-1));forged.revision++;forged.lifeEvents[0].reason='convoy_hit';assert.equal(guest.deliver(forged).reason,'life-event-history-rewritten');
 assert.equal(guest.deliver(forged,'attacker').reason,'unauthorized-host');assert.equal(audio(guest.calls).length,1);
});
test('terminal local capture publishes final zero once before end and latches only local final reveal',()=>{
 const host=fixture(),guest=fixture({isHost:false,roundId:host.g.run.roundId});host.g.publish();guest.deliver(host.publications.at(-1));
 hit(host.g,'first','guest','convoy_hit');host.g.consumeLifePresentation(host.g.snapshot());hit(host.g,'second','third','tourist_overprice');host.g.consumeLifePresentation(host.g.snapshot());
 hit(host.g,'last','host');const before=host.publications.length;host.g.checkEnd();host.g.checkEnd();
 assert.equal(host.publications.length,before+1);const final=host.publications.at(-1);assert.equal(final.lifeEvents.at(-1).remaining,0);assert.equal(final.phase,'lost');assert.equal(guest.deliver(final).accepted,true);
 assert.equal(host.ends.length,1);assert.equal(host.ends[0].localFinalCapture,true);assert.equal(guest.ends[0].localFinalCapture,false);
 assert.ok(host.calls.indexOf('face:last')<host.calls.indexOf('end'));assert.ok(host.calls.lastIndexOf('publish')<host.calls.indexOf('end'));
 assert.equal(audio(host.calls).at(-1).kind,'capture');assert.equal(audio(guest.calls).some(call=>call.kind==='capture'),false);
 const now=host.g.now;host.g.update(.1);assert.equal(host.g.now,now,'Finished authority never advances for presentation');assert.equal(host.g.endCount,1);
});
test('a preceding local face cannot delay teammate final loss; tourist and convoy never fabricate a face',()=>{
 const host=fixture();hit(host.g,'local-before','host');host.g.consumeLifePresentation(host.g.snapshot());assert.equal(host.g.capture.active,true);
 hit(host.g,'convoy','guest','convoy_hit');hit(host.g,'teammate-final','third');host.g.checkEnd();assert.equal(host.ends[0].localFinalCapture,false);
 const guest=fixture({localActorId:'guest'});hit(guest.g,'price','guest','tourist_overprice');guest.g.consumeLifePresentation(guest.g.snapshot());advance(guest.g);hit(guest.g,'car','guest','convoy_hit');guest.g.consumeLifePresentation(guest.g.snapshot());
 assert.equal(guest.g.capture.active,false);assert.ok(audio(guest.calls).every(call=>call.kind==='failure'));assert.equal(guest.calls.some(call=>String(call).startsWith('analog:')),false);
});
test('same Game reconnect primes missed authenticated ledger silently, then accepts the next active capture',()=>{
 const host=fixture(),guest=fixture({isHost:false,roundId:host.g.run.roundId});host.g.publish();guest.deliver(host.publications.at(-1));
 guest.g.resetLifePresentationBaseline();hit(host.g,'during-reconnect','guest');host.g.publish();guest.deliver(host.publications.at(-1));
 assert.equal(guest.g.lifeEventReader.current().count,1);assert.deepEqual(audio(guest.calls),[]);
 advance(host.g);hit(host.g,'after-reconnect','guest');host.g.publish();assert.equal(guest.deliver(host.publications.at(-1)).accepted,true);
 assert.deepEqual(audio(guest.calls),[{kind:'capture',id:`${host.g.run.roundId}:life:1`}]);
});
test('background/foreground baselines and first terminal snapshot stay silent; teardown closes reader/view',()=>{
 const host=fixture(),guest=fixture({isHost:false,roundId:host.g.run.roundId});host.g.publish();guest.deliver(host.publications.at(-1));
 document.hidden=true;guest.g.resetLifePresentationBaseline();hit(host.g,'hidden','guest');host.g.publish();guest.deliver(host.publications.at(-1));assert.deepEqual(audio(guest.calls),[]);
 document.hidden=false;guest.g.resetLifePresentationBaseline();host.g.publish();guest.deliver(host.publications.at(-1));assert.deepEqual(audio(guest.calls),[]);
 hit(host.g,'hidden2','host');hit(host.g,'hidden3','third');host.g.publish();const fresh=fixture({isHost:false,roundId:host.g.run.roundId});fresh.deliver(host.publications.at(-1));assert.equal(fresh.g.finished,true);assert.deepEqual(audio(fresh.calls),[]);assert.equal(fresh.ends[0].localFinalCapture,false);
 const reader=guest.g.lifeEventReader;guest.g.destroy();assert.equal(reader.current().closed,true);assert.ok(guest.calls.includes('face-dispose'));
});

test('native background without document.hidden cannot start capture and foreground primes history',()=>{
 const host=fixture(),guest=fixture({isHost:false,roundId:host.g.run.roundId});host.g.publish();guest.deliver(host.publications.at(-1));
 assert.equal(document.hidden,false);guest.g.setPresentationForeground(false);hit(host.g,'native-hidden','guest');host.g.publish();guest.deliver(host.publications.at(-1));
 assert.deepEqual(audio(guest.calls),[]);assert.equal(guest.g.capture.active,false);
 guest.g.setPresentationForeground(true);host.g.publish();guest.deliver(host.publications.at(-1));assert.deepEqual(audio(guest.calls),[]);
});

test('accepted reader ghost loss animates the world actor for one second without moving its root or changing motion wire',()=>{
 const host=fixture(),guest=fixture({isHost:false,roundId:host.g.run.roundId}),poses=[];
 const motion={x:37,z:42,yaw:.75,v:1.2,s:'wander',a:'walk',t:null},unchanged=structuredClone(motion);
 guest.g.mon=motion;guest.g.level={visualHeightAt:()=>.14};guest.g.mview={update:pose=>poses.push(pose)};
 const draw=time=>{guest.g.time=time;guest.g.updateWorldGhostView({...guest.g.mon},40,.1);return poses.at(-1);};
 host.g.publish();guest.deliver(host.publications.at(-1));assert.equal(draw(0).animation,'walk');
 hit(host.g,'world-guest-capture','guest');host.g.publish();const captureSnapshot=host.publications.at(-1);assert.equal(guest.deliver(captureSnapshot).accepted,true);
 const shown=draw(.1);assert.equal(shown.animation,'capture');assert.equal(shown.x,motion.x);assert.equal(shown.z,motion.z);assert.equal(shown.yaw,motion.yaw+Math.PI);assert.equal(shown.speed,motion.v);assert.equal(shown.state,motion.s);assert.deepEqual(guest.g.mon,unchanged);
 assert.equal(guest.deliver(captureSnapshot).reason,'snapshot-replayed');host.g.publish();guest.deliver(host.publications.at(-1));assert.equal(guest.g.worldCaptureUntil,1);
 assert.equal(draw(.999).animation,'capture');assert.equal(draw(1).animation,'walk');
 hit(host.g,'world-price','host','tourist_overprice');host.g.publish();guest.deliver(host.publications.at(-1));assert.equal(draw(1.1).animation,'walk');
 const fresh=fixture({isHost:false,roundId:host.g.run.roundId});fresh.deliver(host.publications.at(-1));assert.equal(fresh.g.worldCaptureUntil,0,'First authenticated history is primed without world animation');
 guest.g.resetLifePresentationBaseline();assert.equal(guest.g.worldCaptureUntil,0);
});
