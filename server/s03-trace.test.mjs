import test from 'node:test';import assert from 'node:assert/strict';import {EventEmitter} from 'node:events';
import {Net} from '../src/net.js';import {messageBudget} from '../src/web-demo/network/protocol.js';
function connection(){const c=new EventEmitter();Object.assign(c,{peer:'private-fixture-peer',open:true,close(){this.open=false;this.emit('close');},send(){},peerConnection:{connectionState:'connected',iceConnectionState:'connected'}});return c;}
test('local transport trace differentiates schema/rate rejection without packet contents',()=>{
 for(const [message,rate,expected]of [[{t:'mq_snapshot',secret:'sensitive-marker',bad:NaN},true,'structural-packet-rejected'],[{t:'mq_pose'},false,'packet-rate-limit']]){
  const n=new Net(),c=connection(),link=n.link(c,true);link.budget=()=>rate;
  assert.equal(n.incoming(link,message),false);assert(n.transportTrace.some(e=>e.reason===expected));
  const json=JSON.stringify(n.failureSummary('fallback'));assert(!json.includes('sensitive-marker'));assert(!json.includes('private-fixture-peer'));
  assert.equal(n.counters.rejected,1);n.close();assert(n.transportTrace.length>0);
 }
});
test('trace retains channel error/backpressure and is bounded independently of link churn',()=>{
 const n=new Net(),c=connection(),link=n.link(c,true);n.conns.set(c.peer,c);
 c.dataChannel={bufferedAmount:300000};assert.equal(n.rawSend(c,{t:'fixture'}),false);
 assert.equal(n.lastTransportFailure.reason,'data-backpressure');
 c.emit('error',{type:'webrtc',message:'private-sdp-credential'});assert(n.transportTrace.some(e=>e.reason==='data-channel-error'&&e.code==='webrtc'));
 assert(!JSON.stringify(n.transportTrace).includes('private-sdp-credential'));
 for(let i=0;i<200;i++)n.traceTransport('data-channel-closed',{serial:100+i,admitted:false});
 assert.equal(n.transportTrace.length,64);assert(n.traceAt.size<=128);n.close();
});
test('failed resume exposes sanitized hostlost summary before Net closes',async()=>{
 const n=new Net();n.isHost=false;n.peer={destroy(){},off(){}};n.refreshIce=async()=>{};n.connectHost=async()=>{throw Error('admission-timeout');};
 let detail;n.on('hostlost',d=>detail=d);await n.recoverHost();
 assert(n.closed);assert.equal(detail.reason,'host-recovery-exhausted');assert(detail.trace.some(e=>e.reason==='resume-attempt-failed'&&e.code==='admission-timeout'));assert(!JSON.stringify(detail).includes('token'));
});
test('reliable host backlog over the burst allowance has an observable rate-limit cause (candidate only)',()=>{
 // Models delivery of queued valid packets at one clock instant. It is not
 // proof of the cause of the S02 browser incident, whose guest trace is absent.
 const n=new Net(),c=connection(),link=n.link(c,false);link.budget=messageBudget(()=>0);
 let accepted=0;for(let i=0;i<241;i++)if(n.incoming(link,{t:'mq_motion',seq:i}))accepted++;
 assert.equal(accepted,240);assert.equal(n.lastTransportFailure.reason,'packet-rate-limit');n.close();
});
