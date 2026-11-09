import { validId, validEventId, validRoundId, positiveInt } from './validation.js';

// Consumes normalized cues from an already validated HOST snapshot. No new wire
// messages, RTC processing, continuous parameters or higher send frequency.
export function createOneShotGate({ roundId, hostPeerId, cueIds, now=()=>performance.now(), burst=4, perSecond=4,
  minGapMs=250, maxEvents=4096 }={}) {
  if(!validRoundId(roundId)||!validId(hostPeerId)||!Array.isArray(cueIds)||cueIds.length<1||cueIds.length>32||
    cueIds.some(id=>!validId(id))||new Set(cueIds).size!==cueIds.length||!positiveInt(burst,16)||!positiveInt(perSecond,16)||
    !Number.isFinite(minGapMs)||minGapMs<100||minGapMs>10000||!positiveInt(maxEvents,4096)||typeof now!=='function')throw Error('invalid-cue-gate');
  const seen=new Set(),lastCue=new Map(),allowed=new Set(cueIds);let tokens=burst,last=null,closed=false;
  const valid = (event) => event?.roundId===roundId&&validEventId(event?.eventId)&&allowed.has(event?.cueId);
  return {
    accept(peerId,event) {
      if(closed)return{accepted:false,reason:'closed'};
      if(peerId!==hostPeerId||!valid(event))return{accepted:false,reason:'invalid-host-cue'};
      if(seen.has(event.eventId))return{accepted:false,reason:'cue-replayed'};
      if(seen.size>=maxEvents)return{accepted:false,reason:'cue-ledger-full'};
      const at=now();if(!Number.isFinite(at)||at<0)return{accepted:false,reason:'invalid-cue-clock'};
      // Dropped/throttled IDs stay spent so retransmission cannot play them later.
      seen.add(event.eventId);
      if(last!==null)tokens=Math.min(burst,tokens+Math.max(0,at-last)*perSecond/1000);
      last=Math.max(last??at,at);
      if(tokens<1||at-(lastCue.get(event.cueId)??-Infinity)<minGapMs)return{accepted:false,reason:'cue-throttled'};
      tokens--;lastCue.set(event.cueId,at);return{accepted:true};
    },
    prime(peerId,events) {
      if(closed||peerId!==hostPeerId||!Array.isArray(events)||events.length>12||!events.every(valid))return{accepted:false,reason:'invalid-host-cue'};
      const incoming=new Set(events.map(e=>e.eventId));
      if(seen.size+[...incoming].filter(id=>!seen.has(id)).length>maxEvents)return{accepted:false,reason:'cue-ledger-full'};
      for(const id of incoming)seen.add(id);return{accepted:true};
    },
    close:()=>{closed=true;},count:()=>seen.size,
  };
}
