// Optional independent CPU bridge against reviewed C4@ef350a1. Run with C4's
// register loader, S02_C4_QA_ROOT and C4_SOURCE_ROOT. No browser/WebRTC/GPU/audio.
import test from 'node:test';import assert from 'node:assert/strict';import {resolve} from 'node:path';import {pathToFileURL} from 'node:url';
const qa=process.env.S02_C4_QA_ROOT;
const api=qa?await import(pathToFileURL(resolve(qa,'tools/claude-v2-qa/lib/harness.mjs')).href):null;
const options={skip:!qa};
async function prep(t){const h=await api.createHarness();t.after(()=>h.close());const party=await h.party(['host','guest']);await api.warmup(party);return{...party,ids:{host:party.host.net.id,guest:party.guest.net.id}};}
const admissions=host=>host.net.transportTrace.filter(e=>e.reason==='data-admitted'&&e.resumed===true).length;
test('healthy pending rotation routes each accepted local face receipt and capture cue once',options,async t=>{
 const {host,guest,guests,ids}=await prep(t);api.fabric.connectFilter=(from,to,metadata)=>metadata?.resume?'drop':undefined;
 void guest.net.recoverHost();assert.equal(guest.net.hostConn.open,true);
 const event=await api.ghostCapture(host,ids.guest,{guests});assert.deepEqual(api.faces(guest),[event.eventId]);assert.equal(api.cues(guest,'capture').length,1);
 host.game.publish();await api.settle();assert.equal(api.faces(guest).length,1);assert.equal(guest.game.run.teamLives,2);
});
test('healthy admitted rotation preserves the active face and ledger across actual Main/Net/Game handlers',options,async t=>{
 const {host,guest,guests,ids}=await prep(t);const event=await api.ghostCapture(host,ids.guest,{guests});const original=guest.game,cancels=guest.captureView.cancels;
 api.expireIceSoon(guest.net);await guest.net.session.heartbeat();await api.until(()=>admissions(host)===1,2000,'healthy resume');await api.settle(60);
 assert.equal(guest.game,original);assert.equal(guest.captureView.cancels,cancels);assert.equal(guest.game.capture.active,true);assert.deepEqual(api.faces(guest),[event.eventId]);assert.equal(api.cues(guest,'capture').length,1);
 host.game.publish();await api.settle();assert.equal(api.faces(guest).length,1);
});
test('healthy final-life rotation retains bounded local reveal without delaying authority or duplicating end',options,async t=>{
 const {host,guest,guests,ids}=await prep(t);await api.ghostCapture(host,ids.host,{guests});await api.ghostCapture(host,ids.guest,{guests});
 let ends=0;const onEnd=guest.game.onEnd;guest.game.onEnd=e=>{ends++;onEnd(e);};
 await api.ghostCapture(host,ids.guest,{guests});const at=Date.now(),now=guest.game.now,cancels=guest.captureView.cancels;
 api.expireIceSoon(guest.net);await guest.net.session.heartbeat();await api.until(()=>admissions(host)===1,2000,'final resume');await api.settle(50);
 assert.equal(guest.game.run.phase,'lost');assert.equal(guest.game.finished,true);assert.equal(guest.game.capture.active,true);assert.equal(guest.captureView.cancels,cancels);assert.notEqual(guest.screen,'end');
 await api.until(()=>guest.screen==='end',1800,'existing1100ms watchdog');const duration=Date.now()-at;
 assert.ok(duration>=850&&duration<=1600,`bounded reveal ${duration}ms`);assert.equal(ends,1);assert.equal(guest.game.now,now);assert.equal(guest.game.run.teamLives,0);
});
test('a real closed-link gap still primes missed history silently and next active capture plays once',options,async t=>{
 const {host,guest,guests,ids}=await prep(t);api.fabric.connectFilter=(from,to,metadata)=>metadata?.resume?'drop':undefined;
 void guest.net.recoverHost();assert.equal(guest.net.hostConn.open,true);assert.equal(guest.game.lifePresentationNeedsPrime,false);
 guest.net.hostConn.close();assert.equal(guest.game.lifePresentationNeedsPrime,true);
 await api.ghostCapture(host,ids.guest,{guests:[]});assert.equal(api.faces(guest).length,0);
 api.fabric.connectFilter=null;await api.until(()=>admissions(host)===1,6500,'closed-link resume');await api.settle(80);assert.equal(api.faces(guest).length,0);assert.equal(api.cues(guest,'capture').length,0);assert.equal(guest.game.lifeEventReader.current().count,1);
 const next=await api.ghostCapture(host,ids.guest,{guests});assert.deepEqual(api.faces(guest),[next.eventId]);assert.equal(api.cues(guest,'capture').length,1);
});
