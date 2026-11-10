// Real loopback service/session/Net plus Main's exact hostlost callback; no RTC/DOM.
// Standalone: node --test --test-force-exit server/s03-session-restart.test.mjs
// peer@1.0.2 retains private 300ms/1000ms recursive timers per server after HTTP
// close (four across this restart); use verify:s03's existing forced-exit boundary.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Net} from '../src/net.js';
import {sanitizeFailureSummary} from '../src/miquang/gameplay/transport-diagnostics.js';
import {createNetworkService} from './network.mjs';
import {readConfig} from './network-config.mjs';

test('service restart loses authoritative sessions: 401 closes healthy links through Main without recreating admission',async()=>{
 const config=readConfig({NETWORK_ALLOW_DIRECT:'true'});
 let service=createNetworkService(config);
 await new Promise(r=>service.server.listen(0,'127.0.0.1',r));
 const port=service.server.address().port,base=`http://127.0.0.1:${port}`;
 const host=new Net({serviceUrl:base,requireRelay:false}),guest=new Net({serviceUrl:base,requireRelay:false});host.isHost=true;
 const main=await readFile(new URL('../src/main.js',import.meta.url),'utf8');
 const from=main.indexOf("  net.on('hostlost', summary => {"),to=main.indexOf('\n}\n\n// ---------- round ----------',from);
 assert(from>=0&&to>from);
 const observations=[];
 try{
  await host.setup();await guest.setup(host.code);
  for(const net of [host,guest]){
   const data={left:false};observations.push(data);
   // Healthy CPU link fixture; only the real expired-session path closes it.
   const link={open:true,send(){},close(){this.open=false;}};net.hostConn=link;data.link=link;
   data.failure=Function('net','session','sanitizeFailureSummary','leaveAll','t','getLang',
    'let lastTransportFailure=null;\n'+main.slice(from,to)+'\nreturn()=>lastTransportFailure;')
    (net,net,sanitizeFailureSummary,()=>{data.left=true;net.close();},key=>key,()=> 'vi');
  }
  assert.deepEqual(service.counts(),{rooms:1,members:2});
  await service.close();service=createNetworkService(config);
  await new Promise(r=>service.server.listen(port,'127.0.0.1',r));
  assert(observations.every(o=>o.link.open));
  // Undici can first hit a stale pooled socket after the process restart. That
  // network failure must keep healthy data links; the next real 401 expires them.
  for(let attempt=0;attempt<3&&(!host.closed||!guest.closed);attempt++){
   await Promise.all([host.session.heartbeat(),guest.session.heartbeat()]);
   for(const [i,net] of [host,guest].entries())if(!net.closed)assert(observations[i].link.open);
  }
  for(const [i,net] of [host,guest].entries()){
   assert(net.closed);assert(observations[i].left);assert(!observations[i].link.open);
   assert.equal(observations[i].failure().reason,'session-expired');
  }
  assert.deepEqual(service.counts(),{rooms:0,members:0},'old clients never silently allocate replacement rooms/tokens');
 }finally{host.close();guest.close();await service.close();}
});
