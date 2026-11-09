import test from 'node:test';
import assert from 'node:assert/strict';
import {GameAuthority} from '../src/miquang/gameplay/authority.js';
const create=()=>new GameAuthority({seed:1,roundId:'round-life',playerIds:['host','guest','third'],anchors:{safeRespawns:[{x:3,z:4}]}});
const lose=(g,eventId,actorId='host',reason='ghost_capture')=>g.loseTeamLife({eventId,actorId,reason,at:g.now});
test('accepted ledger precedes recovery and final finish, retains exact causes and terminal zero',()=>{
 const g=create(),observed=[];
 g.recoverPlayer=actorId=>{observed.push({phase:g.run.phase,event:structuredClone(g.run.lifeEvents.at(-1)),actorId});};
 const finish=g.finish.bind(g);g.finish=phase=>{observed.push({phase,event:structuredClone(g.run.lifeEvents.at(-1))});return finish(phase);};
 assert.deepEqual(g.snapshot().lifeEvents,[]);
 for(const [i,actorId,reason] of [[0,'host','ghost_capture'],[1,'guest','convoy_hit'],[2,'third','tourist_overprice']]){
  g.tick(.1);assert.equal(lose(g,'event'+i,actorId,reason).accepted,true);
  assert.deepEqual(g.run.lifeEvents[i],{eventId:'event'+i,actorId,reason,remaining:2-i,at:(i+1)*100});
 }
 assert.equal(g.run.phase,'lost');assert.equal(g.endCount,1);assert.equal(observed.length,3);
 assert.equal(observed.at(-1).event.remaining,0);
 const snapshot=g.snapshot();assert.equal(snapshot.lifeEvents.length,3);snapshot.lifeEvents[0].actorId='tampered';
 assert.equal(g.snapshot().lifeEvents[0].actorId,'host');
 assert.equal(lose(g,'after','guest').accepted,false);assert.equal(g.run.lifeEvents.length,3);
});
test('replays, grace, malformed and unrostered penalties add no event',()=>{
 const g=create();assert.equal(lose(g,'one').accepted,true);
 assert.equal(lose(g,'one').reason,'event_replayed');assert.equal(lose(g,'blocked').reason,'damage_grace');
 assert.equal(lose(g,'unknown','absent').accepted,false);
 assert.equal(g.loseTeamLife({eventId:'future',actorId:'guest',reason:'ghost_capture',at:1}).accepted,false);
 for(let i=0;i<44;i++)g.tick(.25);
 assert.equal(lose(g,'blocked').reason,'event_replayed');assert.equal(g.run.lifeEvents.length,1);
 assert.equal(lose(g,'new').accepted,true);assert.deepEqual(g.run.lifeEvents.map(e=>e.remaining),[2,1]);
 assert.ok(g.run.lifeEvents.every(e=>e.at<=g.snapshot().elapsed*1000));
});
test('guest restore retains historical ledger without mutating host or generating penalties',()=>{
 const host=create();lose(host,'one');const guest=create();guest.isHost=false;
 assert.equal(guest.restore(host.snapshot()),true);assert.deepEqual(guest.snapshot().lifeEvents,host.snapshot().lifeEvents);
 assert.equal(guest.penalties.size,0);guest.run.lifeEvents[0].reason='convoy_hit';assert.equal(host.run.lifeEvents[0].reason,'ghost_capture');
});
