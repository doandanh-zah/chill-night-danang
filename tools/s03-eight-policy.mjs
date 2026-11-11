import {resolve} from 'node:path';
export const PLAN=Object.freeze({base:'99ddc814c1c8f6ba24c37202d93d9eb38ddd180f',contexts:8,actualGames:8,protocolOnlyParticipants:0,fakeMics:8,
 viewport:{width:480,height:300},quality:'low',fps:30,scenarioMs:240000,cleanupMs:30000,
 httpBytes:256*1024**2,httpStop:224*1024**2,rtcBytes:64*1024**2,rtcStop:48*1024**2,
 rssBytes:6*1024**3,rssStop:5.5*1024**3,minMemoryFreePercent:20,minHostBytes:16*1024**3,
 settleMs:5000,probeGapMs:15000,ownershipHelper:'tools/s01-rotation/owned-processes.mjs',
 dataEndpoints:14,audioEndpoints:56,audioPairs:28,attempts:1,
 serving:'QA-instrumented bundled/minified, not public production bytes',scopes:['resume'],relayModes:['observe','required-relay'],recommendedRelayMode:'observe',historyRunner:'tools/s03-induced-resume.mjs with S03_RESUME_SCOPE=resume-history, separate two-context grant',boundary:'Eight local QA rendered Games and fake mics on one machine through reviewed managed fixture. Selected native ICE paths are reported; only required-relay scope requires all TURN paths. Not eight physical users/Wi-Fi networks, human audio or natural ICE expiry.'});
export function requireEightGrant(env){
 const ref=env.S03_EIGHT_SOURCE_REF;
 if(!/^[a-f0-9]{40}$/.test(ref??'')||env.S03_EIGHT_GPU_GRANT!==ref)throw Error('Fresh exact-source S03_EIGHT_GPU_GRANT required');
 if(!PLAN.scopes.includes(env.S03_EIGHT_SCOPE))throw Error('Explicit resume scope required; history uses separate two-context runner');
 if(!PLAN.relayModes.includes(env.S03_EIGHT_RELAY_MODE))throw Error('Explicit observe or required-relay mode required');
 if(!env.S03_EIGHT_SOURCE_ROOT||!env.S03_EIGHT_FIXTURE_PLAN||!env.S03_EIGHT_OUT||!/^[a-f0-9]{64}$/.test(env.S03_EIGHT_FIXTURE_SHA256??''))throw Error('Source root, fixture/hash and new output path required');
 if(!env.S03_EIGHT_QA_BUILD||!/^[a-f0-9]{64}$/.test(env.S03_EIGHT_QA_SHA256??''))throw Error('Reviewed QA build metadata path/hash required');
 for(const key of['S03_EIGHT_SOURCE_ROOT','S03_EIGHT_FIXTURE_PLAN','S03_EIGHT_OUT','S03_EIGHT_QA_BUILD','TMPDIR'])if(!env[key]||!resolve(env[key]).startsWith('/Volumes/ChillNightDev/'))throw Error('Source, fixture, build, output and TMPDIR must be on SSD');
 return ref;
}
export function parseProcessTree(text,pid,extraOwned=[]){
 const rows=text.trim().split('\n').filter(Boolean).map(l=>{const[p,pp,rss]=l.trim().split(/\s+/).map(Number);return{pid:p,parent:pp,bytes:rss*1024};});
 if(!rows.some(r=>r.pid===pid))throw Error('Browser process missing');
 const ids=new Set([pid,...extraOwned]);let changed=true;while(changed){changed=false;for(const r of rows)if(ids.has(r.parent)&&!ids.has(r.pid)){ids.add(r.pid);changed=true;}}
 return rows.filter(r=>ids.has(r.pid)).reduce((n,r)=>n+r.bytes,0);
}
export function resourceStop({httpBytes,rtcBytes,rssBytes,memoryFreePercent}){
 for(const n of[httpBytes,rtcBytes,rssBytes,memoryFreePercent])if(!Number.isFinite(n)||n<0)throw Error('Resource counters unavailable');
 if(httpBytes>=PLAN.httpStop)return'http-stop';if(rtcBytes>=PLAN.rtcStop)return'rtc-stop';
 if(rssBytes>=PLAN.rssStop)return'rss-stop';if(memoryFreePercent<PLAN.minMemoryFreePercent)return'memory-pressure';return null;
}
export function releasedOwned({attempted,tracked,ownershipError,survivors,viteClosed}){
 return !ownershipError&&Array.isArray(survivors)&&survivors.length===0&&(!attempted||tracked===true)&&viteClosed===true;
}
const live=r=>r.sameGame&&r.sameRound&&r.sameIdentity&&!r.destroyed&&!r.closed&&!r.finished&&r.visible&&r.ingame&&r.hudVisible&&
 /^\d{2}:\d{2}$/.test(r.hudClock??'')&&r.renderSettings?.quality==='low'&&r.renderSettings.fps===30&&r.renderSettings.width===480&&r.renderSettings.height===300&&r.roster?.length===8;
const relay=p=>p?.state==='connected'&&p.policy==='relay'&&p.local==='relay'&&p.remote==='relay';
export function meshReady(rows,relayRequired=true){
 const connected=p=>relayRequired?relay(p):p?.state==='connected'&&['host','srflx','prflx','relay'].includes(p.local)&&['host','srflx','prflx','relay'].includes(p.remote);
 return rows?.length===8&&rows.every((r,i)=>live(r)&&r.micLive&&!r.playbackBlocked&&r.data.length===(i===0?7:1)&&r.audio.length===7&&
  new Set(r.audio.map(a=>a.peer)).size===7&&r.data.every(connected)&&r.audio.every(p=>connected(p)&&p.sent>0&&p.received>0))&&
  new Set(rows.map(r=>r.id)).size===8&&new Set(rows.map(r=>r.round)).size===1&&
  rows.every((r,i)=>r.roster.slice().sort().join()===rows.map(r=>r.id).sort().join()&&
   r.audio.map(p=>p.peer).sort().join()===rows.filter(p=>p.id!==r.id).map(p=>p.id).sort().join()&&
   r.data.map(p=>p.peer).sort().join()===(i===0?rows.slice(1).map(p=>p.id):[rows[0].id]).sort().join());
}
export function assessEight({before,after,fault,scope,relayMode}){
 const checks={},check=(k,v)=>{checks[k]=!!v;};check('eightActualGamesAndFullMesh',meshReady(before,relayMode==='required-relay')&&meshReady(after,relayMode==='required-relay'));
 check('knownScope',PLAN.scopes.includes(scope)&&PLAN.relayModes.includes(relayMode));
 if(!before||!after||before.length!==8||after.length!==8)return{passed:false,checks,history:'not-exercised'};
 check('sameInstancesRoundIdentities',after.every((r,i)=>live(r)&&r.id===before[i].id&&r.round===before[i].round));
 check('allAcceptedRevisionsAndClocksAdvance',after.every((r,i)=>r.revision>before[i].revision&&r.seconds>before[i].seconds+3));
 check('allRenderFramesAdvance',after.every((r,i)=>Number.isFinite(r.frames)&&r.frames>before[i].frames));
 check('allHudClocksAdvance',after.every((r,i)=>r.hudClock!==before[i].hudClock));
 check('all56AudioEndpointRtpDeltas',after.every((r,i)=>r.audio.every(a=>{const b=before[i].audio.find(p=>p.peer===a.peer);return b&&a.sent>b.sent&&a.received>b.received;})));
 check('matchingPreservedLifeLedgers',after.every((r,i)=>JSON.stringify(r.ledger)===JSON.stringify(after[0].ledger)&&before[i].ledger.every((e,j)=>JSON.stringify(e)===JSON.stringify(r.ledger[j]))));
 check('noRejectLossOrBye',after.every(r=>!r.rejects&&!r.hostLost&&!r.trace.some(t=>t.reason==='remote-bye'||t.code==='version-mismatch')));
 const index=fault?.index,g=after[index],b=before[index];
 check('oneActualGuestLinkFault',Number.isInteger(index)&&index>0&&index<8&&fault?.count===1&&after.reduce((n,r)=>n+r.faultCount,0)===1);
 check('newAdmittedLinkAndDirectedStartReady',!!g&&g.link>b.link&&g.admitted&&g.validStarts===1&&
  g.trace.some(t=>t.reason==='data-recovery-started')&&g.trace.some(t=>t.reason==='data-admitted'&&t.resumed)&&
  after[0].resumedPeers.includes(g.id)&&after[0].readyPeers.includes(g.id));
 let history='not-exercised';
 if(b&&g&&b.ledger.some(e=>e.actor===b.id&&e.reason==='ghost_capture')){
  const newLocal=g.ledger.slice(b.ledger.length).some(e=>e.actor===g.id&&e.reason==='ghost_capture');
  const quiet=!newLocal&&!b.faceActive&&g.captureCount===b.captureCount&&g.faceStarts===b.faceStarts&&b.audioReady&&g.audioReady;
  history=quiet?'observed-no-replay':'inconclusive-or-replay';
 }
 check('historyScopeSatisfied',scope==='resume'||history==='observed-no-replay');
 return{passed:Object.values(checks).every(Boolean),checks,history};
}
