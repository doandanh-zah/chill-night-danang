// CPU only: actual Net and exact recorded Main callback bodies, paired data links.
import {EventEmitter} from 'node:events';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {Net} from '../src/net.js';
import {MIQUANG_VERSION} from '../src/miquang/contract.js';
import {NETWORK_VERSION} from '../src/web-demo/network/protocol.js';
import {validRoundId} from '../src/miquang/network/validation.js';
import {sanitizeFailureSummary} from '../src/miquang/gameplay/transport-diagnostics.js';

export async function reproduceResumeStart({corruptNetwork=false,hostInLobby=false,deadLink=false,
 memberCheckFailures=0,memberCheckStatus,memberAllowed=true}={}){
 const main=await readFile(new URL('../src/main.js',import.meta.url),'utf8');
 const from=main.indexOf("  net.on('reconnected',id=>{"),to=main.indexOf("  net.on('hostlost',",from);
 const rejectFrom=main.indexOf("      if (msg.t === 'reject') {"),rejectTo=main.indexOf("      if (msg.t === 'go') {",rejectFrom);
 if(from<0||to<0||rejectFrom<0||rejectTo<0)throw Error('source-handler-not-found');
 const report={boundary:'CPU paired data links, actual Net/recorded Main reconnect and reject/start callbacks; no Game/renderer/provider or real full-round claim',
  mainSha256:createHash('sha256').update(main).digest('hex'),netSha256:createHash('sha256').update(await readFile(new URL('../src/net.js',import.meta.url))).digest('hex'),
  corruptNetwork,hostInLobby,memberCheckCalls:0,frames:[],guestDelivered:[],hostReceived:[]};
 const host=new Net({gameplayVersion:MIQUANG_VERSION,mapVersion:'fixture-map'}),guest=new Net({gameplayVersion:MIQUANG_VERSION,mapVersion:'fixture-map'});
 host.isHost=true;host.id='fixture-host';host.locked=true;guest.id='fixture-guest';
 const peers=[];
 function pair(metadata){
  const a=new EventEmitter(),b=new EventEmitter();
  for(const [self,other,peer,role]of [[a,b,host.id,'guest-to-host'],[b,a,guest.id,'host-to-guest']]){
   Object.assign(self,{peer,metadata,open:false,peerConnection:{connectionState:'connected',iceConnectionState:'connected'},
    send(msg){const wire=structuredClone(msg);if(corruptNetwork&&role==='host-to-guest'&&wire.t==='start')wire.network='wrong-network';
     report.frames.push({direction:role,type:wire.t,networkPresent:Object.hasOwn(wire,'network'),networkMatches:wire.network===NETWORK_VERSION,gameplayMatches:wire.gameplay===MIQUANG_VERSION,reason:wire.reason||null});other.emit('data',wire);},
    close(){if(!self.open)return;self.open=false;self.emit('close');if(other.open){other.open=false;other.emit('close');}}});
  }
  peers.push(a,b);return[a,b];
 }
 const [oldGuest,oldHost]=pair({resume:false});oldGuest.open=oldHost.open=true;
 guest.hostConn=oldGuest;guest.link(oldGuest,false).admitted=true;
 host.conns.set(guest.id,oldHost);host.admissions.set(guest.id,true);host.link(oldHost,true).admitted=true;
 host.session={checkMember:async()=>{
  if(++report.memberCheckCalls<=memberCheckFailures)throw Object.assign(Error('fixture-member-check-failure'),{status:memberCheckStatus});
  return{allowed:memberAllowed};
 },removeMember:async()=>{},close(){}};
 guest.session={member:{hostId:host.id},close(){}};
 guest.peer=new EventEmitter();Object.assign(guest.peer,{options:{},destroy(){},connect(_id,options){
  const [local,remote]=pair(options.metadata);
  setTimeout(()=>{host.accept(remote);remote.open=local.open=true;remote.emit('open');local.emit('open');},0);return local;
 }});
 const roundId='opaque-recorded-round',seed=42,roster=[{id:host.id},{id:guest.id}];
 const game=hostInLobby?null:{roster,started:true,reconnect(){report.reconnectProjectionRequested=true;}};
 if(hostInLobby){host.locked=false;host.code='ABCDE';}
 Function('net','session','activeRoundId','activeRoundSeed','game','roster','MIQUANG_VERSION','MAP_VERSION','NETWORK_VERSION',main.slice(from,to))
  (host,host,hostInLobby?null:roundId,seed,game,roster,MIQUANG_VERSION,'fixture-map',NETWORK_VERSION);
 const lobbyBackFrom=main.indexOf("      if (msg.t === 'lobbyback') {"),lobbyBackTo=main.indexOf('\n    }\n    // Only loading readiness',lobbyBackFrom);
 const backFrom=main.indexOf('function backToLobby() {'),backTo=main.indexOf('\nfunction leaveAll(',backFrom);
 if(lobbyBackFrom<0||lobbyBackTo<0||backFrom<0||backTo<0)throw Error('source-lobby-handler-not-found');
 const backToLobby=Function('disposeRound','input','net','broadcastLobby','startAttract','enterLobby',main.slice(backFrom,backTo)+'\nreturn backToLobby;')
  (()=>{report.oldRoundDisposed=true;},{enabled:true,releaseLock(){}},guest,()=>{},()=>{},()=>{report.returnedToLobby=true;});
 const guestLobbyBack=Function('msg','backToLobby',main.slice(lobbyBackFrom,lobbyBackTo));
 const guestHandler=Function('msg','net','leaveAll','t','MAP_VERSION','MIQUANG_VERSION','validRoundId','activeRoundId','activeRoundSeed','localReady','startRound','getLang','sanitizeFailureSummary','let roster=[],lastTransportFailure=null;const session=net;\n'+main.slice(rejectFrom,rejectTo));
 let hostlost=0;guest.on('hostlost',()=>hostlost++);
 guest.on('message',msg=>{
  report.guestDelivered.push({type:msg.t,reason:msg.reason||null,networkPresent:Object.hasOwn(msg,'network')});
  if(msg.t==='lobbyback')guestLobbyBack(msg,backToLobby);
  if(msg.t==='lobby')report.lobbyRoster=msg.roster?.map(p=>p.id);
  guestHandler(msg,guest,message=>{report.leftUi=true;report.uiMessage=message;guest.close();},key=>key==='errStarted'?'Ván đã bắt đầu.':key,
   'fixture-map',MIQUANG_VERSION,validRoundId,roundId,seed,true,()=>{report.unexpectedNewRound=true;},()=> 'vi',sanitizeFailureSummary);
 });
 host.on('message',msg=>report.hostReceived.push(msg.t));
 try{
  if(deadLink){
   // Paired links stand in for PeerJS; actual close/recover/admit and exact Main
   // callbacks execute. This fixture stubs ICE retrieval at the method boundary.
   guest.refreshIce=async()=>({});oldGuest.close();
   const until=Date.now()+12000;
   while(guest.recovering&&Date.now()<until)await new Promise(resolve=>setTimeout(resolve,10));
   if(guest.recovering)throw Error('fixture-recovery-timeout');
  }else await guest.connectHost(true,1000).catch(error=>{report.connectError=error.message;});
  await new Promise(resolve=>setTimeout(resolve,30));
  report.hostResumeAdmitted=host.transportTrace.some(e=>e.reason==='data-admitted'&&e.resumed===true);
  report.hostRemoteBye=host.transportTrace.some(e=>e.reason==='remote-bye');
  report.hostRejected=host.counters.rejected;report.guestRejected=guest.counters.rejected;
  report.guestHostlostEvents=hostlost;report.startedDelivered=report.guestDelivered.some(e=>e.type==='start');
  report.mainReadyReturned=report.hostReceived.includes('ready');report.guestStayedOpen=!guest.closed;
  return report;
 }finally{host.close();guest.close();for(const peer of peers)peer.close();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)console.log(JSON.stringify(await reproduceResumeStart(),null,2));
