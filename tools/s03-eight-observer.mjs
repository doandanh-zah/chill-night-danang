// Serialized browser functions. No Game/input/clock stepping or packet patches.
export function installEightTransport({forceRelay}){
 const Native=window.RTCPeerConnection,records=[];window.__s03EightTransport={records};
 window.RTCPeerConnection=class extends Native{constructor(config,...rest){super(forceRelay?{...config,iceTransportPolicy:'relay'}:config,...rest);records.push({pc:this,pairs:new Map()});}};
 const media=navigator.mediaDevices,get=media.getUserMedia.bind(media),tracks=[];
 media.getUserMedia=async args=>{const stream=await get(args);tracks.push(...stream.getTracks());return stream;};
 window.__s03EightTransport.tracks=tracks;
 localStorage.setItem('cnd.settings',JSON.stringify({quality:'low',fps:30,analog:'light',vol:.3,ambVol:.2}));
 window.__s03EightTransport.read=async()=>{
  let bytes=0;const pcs=await Promise.all(records.map(async record=>{
   const pc=record.pc;let sent=0,received=0,local=null,remote=null;
   try{const stats=await pc.getStats();let selected;for(const s of stats.values())if(s.type==='transport'&&s.selectedCandidatePairId)selected=s.selectedCandidatePairId;
    for(const s of stats.values()){
     if(s.type==='candidate-pair'){const old=record.pairs.get(s.id)||{sent:0,received:0};record.pairs.set(s.id,{sent:Math.max(old.sent,s.bytesSent||0),received:Math.max(old.received,s.bytesReceived||0)});
      if(s.id===selected||(!selected&&s.nominated&&s.state==='succeeded')){local=stats.get(s.localCandidateId)?.candidateType;remote=stats.get(s.remoteCandidateId)?.candidateType;}}
     if(s.type==='outbound-rtp'&&(s.kind||s.mediaType)==='audio')sent+=s.bytesSent||0;
     if(s.type==='inbound-rtp'&&(s.kind||s.mediaType)==='audio')received+=s.bytesReceived||0;
    }
   }catch{/* Preserve closed-pair maxima. */}
   for(const p of record.pairs.values())bytes+=p.sent+p.received;
   const kind=pc.getSenders().some(s=>s.track?.kind==='audio')||pc.getReceivers().some(s=>s.track?.kind==='audio')?'audio':'data';
   return{kind,state:pc.connectionState,policy:pc.getConfiguration().iceTransportPolicy,local,remote,sent,received};
  }));return{bytes,pcs,micLiveCount:tracks.filter(t=>t.kind==='audio'&&t.readyState==='live'&&t.enabled).length,allPcsClosed:records.every(r=>r.pc.connectionState==='closed'),allTracksEnded:tracks.every(t=>t.readyState==='ended')};
 };
}

// The served build is bundled, so a /src/ module path does not exist in the page.
export function installEightGameObserver({NETWORK_VERSION}){
 const g=window.__cnd?.game,n=g?.net,t=window.__s03EightTransport;
 if(!g?.started||g.roster.length!==8||n?.solo||!n?.session?.ice?.relayReady||!g.voice||!t)throw Error('Eight-player actual managed Game required');
 if(window.__s03EightGame)throw Error('Single observer installation');
 const peer=n.id,actor=g.myId,round=g.run.roundId,cache=new Map();
 const hash=async s=>{if(!cache.has(s))cache.set(s,crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)).then(b=>[...new Uint8Array(b)].map(v=>v.toString(16).padStart(2,'0')).join('')));return cache.get(s);};
 const d={faultCount:0,validStarts:0,rejects:0,hostLost:0,faceStarts:0},trace=[],ready=new Set(),resumed=new Set();
 const off=[n.on('transport',e=>{if(trace.length<100)trace.push(e);}),n.on('hostlost',()=>d.hostLost++),
  n.on('reconnected',id=>resumed.add(id)),n.on('message',(m,from)=>{
   if(m.t==='start'&&from===n.hostConn?.peer&&m.roundId===round&&m.seed===g.seed&&m.network===NETWORK_VERSION&&m.gameplay===n.gameplayVersion&&m.mapVersion===n.mapVersion)d.validStarts++;
   if(m.t==='ready'&&m.roundId===round&&m.seed===g.seed)ready.add(from);if(m.t==='reject')d.rejects++;
  })];
 let face=g.capture.active,reading;
 const timer=setInterval(()=>{const active=g.capture.active;if(active&&!face)d.faceStarts++;face=active;},50);
 const read=async()=>{
  const stats=await t.read(),lookup=pc=>stats.pcs[t.records.findIndex(r=>r.pc===pc)];
  const data=[];for(const[conn,link]of n.links)if(link.admitted&&conn.open)data.push({...lookup(conn.peerConnection),peer:await hash(conn.peer)});
  const audio=[];for(const[id,r]of g.voice.remotes)if(r.call.peerConnection)audio.push({...lookup(r.call.peerConnection),peer:await hash(id)});
  const a=g.audio.atmosphere?.diagnostics(),hostLink=n.links.get(n.hostConn);
  return{at:Date.now(),id:await hash(peer),round:await hash(round),roster:await Promise.all(g.roster.map(p=>hash(p.id))),
   sameGame:window.__cnd.game===g,sameIdentity:g.net===n&&n.id===peer&&g.myId===actor&&n.session?.member.peerId===peer,sameRound:g.run.roundId===round,
   destroyed:g.destroyed,closed:n.closed,finished:g.finished,visible:!document.hidden&&g.presentationInForeground!==false,
   revision:g.run.revision,seconds:g.elapsed,frames:window.__cnd.post.renderer.info.render.frame,data,audio,bytes:stats.bytes,
   ingame:document.body.classList.contains('ingame'),hudVisible:!document.getElementById('hud').classList.contains('hidden'),hudClock:document.getElementById('clock').textContent,
   renderSettings:{quality:window.__cnd.renderSettings.quality,fps:window.__cnd.renderSettings.fps,width:innerWidth,height:innerHeight},
   micLive:!g.voice.muted&&g.voice.stream?.getAudioTracks().some(s=>s.readyState==='live'&&s.enabled)===true,playbackBlocked:g.voice.status().playbackBlocked,
   ledger:await Promise.all(g.run.lifeEvents.map(async e=>({event:await hash(e.eventId),actor:await hash(e.actorId),reason:e.reason,remaining:e.remaining,at:e.at}))),
   faceActive:g.capture.active,captureCount:a?.captureCount,audioReady:a?.prepared&&a?.horrorReady&&g.audio.ctx.state==='running',
   link:hostLink?.serial??0,admitted:hostLink?.admitted===true,readyPeers:await Promise.all([...ready].map(hash)),resumedPeers:await Promise.all([...resumed].map(hash)),trace:trace.slice(),...d};
 };
 window.__s03EightGame={read:()=>reading??=(read().finally(()=>{reading=null;})),
  closeGuestLink(){const conn=n.hostConn;if(n.isHost||d.faultCount||!conn?.open||!n.links.get(conn)?.admitted)throw Error('Single admitted guest fault required');d.faultCount++;const at=Date.now();conn.close();return{count:d.faultCount,at};},
  stop(){clearInterval(timer);off.forEach(remove=>remove());}};
}
