import {composeHorror} from './horror-score.js';
import {RECORDINGS,APPROVED_VENDOR_SPEECH} from './manifest.js';
export {APPROVED_VENDOR_SPEECH} from './manifest.js';
export const AUDIO_VERSION='cnd-mi-quang-1/audio1';
export const AUDIO_LIMITS=Object.freeze({sources:8,ambience:2,kitchen:2,oneShots:4,events:256,duck:.38,vendorCooldown:18,vendorGain:.42,vendorDuck:.4,captureCooldown:.75,scareDuration:2.4,vendorRange:220,vendorRef:18,vendorMuffleBeyond:90,spottedCooldown:4});
const clamp=(n,lo=0,hi=1)=>Number.isFinite(n)?Math.min(hi,Math.max(lo,n)):lo;
const position=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z)&&Math.abs(p.x)<100000&&Math.abs(p.z)<100000;
const idValid=id=>typeof id==='string'&&id.length>0&&id.length<=160;
// This graph never connects to engine.voice or MediaStream/RTC nodes.
export function createMiquangAudio({engine,recordings=RECORDINGS,fetcher=globalThis.fetch,vendorSpeech=APPROVED_VENDOR_SPEECH,horror=true}={}) {
  if(!engine?.ctx||!engine?.sfx||!engine?.ambLevel)throw new TypeError('miquang-audio-engine');
  const c=engine.ctx,buffers=new Map(),sources=new Set(),loops=new Map(),ids=new Set(),times=new Map();
  const ambience=c.createGain();ambience.gain.value=1;ambience.connect(engine.ambLevel);
  const vendorLevel=c.createGain();vendorLevel.gain.value=1;vendorLevel.connect(engine.sfx);
  const horrorLevel=c.createGain();horrorLevel.gain.value=1;horrorLevel.connect(engine.sfx);
  // The scare skips the mix bus so it lands harder than anything else in the round.
  const scareLevel=c.createGain();scareLevel.gain.value=1;const scareLimit=c.createDynamicsCompressor();scareLimit.threshold.value=-2;scareLimit.knee.value=0;scareLimit.ratio.value=20;scareLimit.attack.value=.001;scareLimit.release.value=.12;scareLevel.connect(scareLimit);scareLimit.connect(c.destination);
  const masterVolume=()=>{const v=engine.master?.gain?.value;return Number.isFinite(v)?v:1;};
  let localThreatBound=false,horrorState='calm',captureCount=0,horrorReady=false,captureHasScream=false;
  let disposed=false,running=false,prepared=false,generation=0,roundId=null,river=0,pursuit=false,ghost=null,lastBreath=-Infinity,ducked=false,speech=false,interactionActive=false,peakSources=0,abort=null;
  const missing=new Set();
  const canRun=()=>!disposed&&running&&(c.state==='running'||typeof c.startRendering==='function');
  const gainTo=(param,value,seconds=.2)=>{param.cancelScheduledValues(c.currentTime);param.setTargetAtTime(value,c.currentTime,seconds);};
  function cleanup(h){if(h.ended)return;h.ended=true;sources.delete(h);if(h.loopKey&&loops.get(h.loopKey)===h)loops.delete(h.loopKey);for(const n of h.nodes)n.disconnect();}
  function source(name,{group='oneshot',volume=.2,at=c.currentTime,duration,loop=false,pos=null,occluded=false,rate=1,loopKey=null,offset=0,priority=0,ref=3,maxDistance=90,attack=.25,release=.25,bus=null,rolloff=null}={}) {
    const buf=buffers.get(name)??engine.buffers?.[name];
    if(!canRun()||!buf)return null;
    const budget=group==='ambience'?2:group==='kitchen'?2:4;
    if(sources.size>=AUDIO_LIMITS.sources||[...sources].filter(h=>h.group===group).length>=budget){
      const victim=[...sources].filter(h=>h.group==='oneshot'&&h.priority<priority).sort((a,b)=>a.priority-b.priority)[0];
      if(!victim)return null;victim.stop(true);
    }
    const src=c.createBufferSource(),g=c.createGain(),nodes=[src,g];src.buffer=buf;src.loop=loop;src.playbackRate.value=clamp(rate,.7,1.3);
    const start=Math.max(c.currentTime,at),dur=clamp(duration??buf.duration,.05,buf.duration),vol=clamp(volume,0,bus==='scare'?1:.5);g.gain.setValueAtTime(0,start);g.gain.linearRampToValueAtTime(vol,start+Math.min(attack,dur*.15));
    if(!loop){g.gain.setValueAtTime(vol,start+Math.max(dur*.2,dur-release));g.gain.linearRampToValueAtTime(0,start+dur);}
    let out=src;
    if(occluded){const lp=c.createBiquadFilter();lp.type='lowpass';lp.frequency.value=1800;nodes.push(lp);src.connect(lp);out=lp;}
    out.connect(g);out=g;let pan=null;
    if(position(pos)){pan=engine.panner(pos.x,pos.y??1.2,pos.z,ref,maxDistance);pan.panningModel='equalpower';if(rolloff!==null)pan.rolloffFactor=rolloff;nodes.push(pan);g.connect(pan);out=pan;}
    out.connect(bus==='scare'?scareLevel:bus==='horror'?horrorLevel:name==='vendor'?vendorLevel:(group==='ambience'||group==='kitchen')?ambience:engine.sfx);
    const h={name,group,priority,nodes,src,loopKey,ended:false,stopping:false,
      setPosition(x,y,z){if(h.ended||!pan||!position({x,z}))return;const t=c.currentTime;if(pan.positionX){pan.positionX.setTargetAtTime(x,t,.05);pan.positionY.setTargetAtTime(clamp(y,-1000,1000),t,.05);pan.positionZ.setTargetAtTime(z,t,.05);}else pan.setPosition(x,y,z);},
      setVolume(v){if(!h.ended&&!h.stopping)gainTo(g.gain,clamp(v,0,.5));},
      stop(immediate=false){if(h.ended)return;if(h.stopping){if(immediate){try{src.stop();}catch{}cleanup(h);}return;}h.stopping=true;if(typeof g.gain.cancelAndHoldAtTime==='function')g.gain.cancelAndHoldAtTime(c.currentTime);else{const value=g.gain.value;g.gain.cancelScheduledValues(c.currentTime);g.gain.setValueAtTime(value,c.currentTime);}g.gain.linearRampToValueAtTime(0,c.currentTime+(immediate?0:.12));try{src.stop(c.currentTime+(immediate?0:.12));}catch{}if(immediate)cleanup(h);},
    };
    src.onended=()=>cleanup(h);sources.add(h);peakSources=Math.max(peakSources,sources.size);if(loopKey)loops.set(loopKey,h);
    src.start(start,clamp(offset,0,Math.max(0,buf.duration-.05)));if(!loop)src.stop(start+dur+.01);return h;
  }
  function event(kind,id,cooldown) {
    if(!canRun()||!idValid(id)||!id.startsWith(`${roundId}:`)||ids.has(id)||c.currentTime-(times.get(kind)??-Infinity)<cooldown)return false;
    ids.add(id);times.set(kind,c.currentTime);while(ids.size>AUDIO_LIMITS.events)ids.delete(ids.values().next().value);return true;
  }
  function syncLoop(key,name,group,volume,pos,extra={}){let h=loops.get(key);if(volume<=.001){h?.stop();return;}if(!h||h.stopping)h=source(name,{group,volume,loop:true,pos,loopKey:key,...extra});else{h.setVolume(volume);if(pos)h.setPosition(pos.x,pos.y??.6,pos.z);}return h;}
  const api={
    version:AUDIO_VERSION,
    get vendorCredit(){return vendorSpeech?.approved===true?{text:vendorSpeech.attribution??'',sourceURL:vendorSpeech.sourceURL,permissionURL:vendorSpeech.permissionURL??null,license:vendorSpeech.license}:null;},
    get vendorSpeechReady(){return vendorSpeech?.approved===true&&buffers.has('vendor');},
    async prepare(){
      if(disposed)return false;const gen=++generation;abort?.abort();abort=new AbortController();
      const entries=Object.entries(recordings);if(vendorSpeech?.approved===true&&vendorSpeech.url&&vendorSpeech.sourceURL&&vendorSpeech.license)entries.push(['vendor',vendorSpeech.url]);
      await Promise.all(entries.map(async([name,url])=>{try{const r=await fetcher(url,{signal:abort.signal});if(!r.ok)throw Error(`HTTP ${r.status}`);const data=await r.arrayBuffer();const decoded=await c.decodeAudioData(data);if(!disposed&&gen===generation){buffers.set(name,decoded);missing.delete(name);}}catch{if(!disposed&&gen===generation)missing.add(name);}}));
      if(disposed||gen!==generation)return false;
      if(horror){const score=composeHorror(c,{wind:buffers.get('wind'),wood:engine.buffers?.creak1,metal:engine.buffers?.metalhit,breath:engine.buffers?.moan1,scream:engine.buffers?.fscream2,screams:[engine.buffers?.fscream1,engine.buffers?.fscream3,engine.buffers?.squeal,engine.buffers?.fscream2].filter(Boolean),shriek:engine.buffers?.howl});for(const key of ['night','chase','capture','failure','spotted'])buffers.set(`horror:${key}`,score[key]);horrorReady=true;captureHasScream=score.captureHasScream;}
      prepared=true;return true;
    },
    start(options={}){
      const next=options.roundId??roundId;if(!idValid(next)||disposed||!prepared)return false;
      if(running&&roundId===next)return true;
      for(const h of [...sources])h.stop(true);ids.clear();times.clear();lastBreath=-Infinity;river=0;pursuit=false;ghost=null;ducked=false;speech=false;interactionActive=false;horrorState='calm';localThreatBound=false;captureCount=0;for(const param of [ambience.gain,vendorLevel.gain,horrorLevel.gain]){param.cancelScheduledValues(c.currentTime);param.setValueAtTime(1,c.currentTime);}roundId=next;running=true;
      if(c.state!=='running'&&typeof c.startRendering!=='function'){running=false;return false;}
      syncLoop('wind',horrorReady?'horror:night':'wind','ambience',.2);syncLoop('river','river','ambience',.03);return true;
    },
    update({speaking,interaction,riverProximity,ghostPosition,pursuit:chasing,threat,kitchen}={}){
      if(!canRun())return false;
      if(riverProximity!==undefined)river=clamp(riverProximity);if(chasing!==undefined)pursuit=!!chasing;if(ghostPosition!==undefined)ghost=position(ghostPosition)?ghostPosition:null;
      if(speaking!==undefined)speech=!!speaking;if(interaction!==undefined)interactionActive=!!interaction;
      const duck=speech||interactionActive;if(duck!==ducked){ducked=duck;gainTo(ambience.gain,duck?AUDIO_LIMITS.duck:1,duck ? .12 : .45);gainTo(vendorLevel.gain,duck?AUDIO_LIMITS.vendorDuck:1,duck ? .08 : .25);}
      syncLoop('river','river','ambience',.03+river*.18);syncLoop('wind',horrorReady?'horror:night':'wind','ambience',.2);
      if(kitchen!==undefined){const p=position(kitchen?.position)?kitchen.position:null;syncLoop('fire','fire','kitchen',p&&kitchen.burning ? .22 : 0,p);syncLoop('simmer','simmer','kitchen',p&&kitchen.simmering ? .23 : 0,p);}
      // Explicit local threat supplied by Game wins over legacy global chase.
      // No automatic capture event is inferred from threat, proximity or fear.
      if(threat!==undefined){localThreatBound=true;horrorState=['calm','near','chase'].includes(threat)?threat:'calm';}else if(!localThreatBound&&chasing!==undefined)horrorState=pursuit?'chase':'calm';
      if(horrorReady){const active=horrorState==='chase'||horrorState==='near';syncLoop('horror:chase','horror:chase','oneshot',active?(horrorState==='chase'?.5:.1):0,null,{priority:1,bus:'horror',attack:.18});}
      else if(pursuit&&ghost&&c.currentTime-lastBreath>=12){lastBreath=c.currentTime;source('moan1',{pos:ghost,volume:.13,duration:1.6,occluded:false,priority:1});}
      return true;
    },
    playVendorCall({eventId,position:pos,distance=0}={}){if(!api.vendorSpeechReady||!position(pos)||!event('vendor',eventId,AUDIO_LIMITS.vendorCooldown))return null;return source('vendor',{pos,volume:AUDIO_LIMITS.vendorGain,duration:vendorSpeech.duration??buffers.get('vendor').duration,priority:2,ref:AUDIO_LIMITS.vendorRef,maxDistance:AUDIO_LIMITS.vendorRange,rolloff:.9,occluded:distance>AUDIO_LIMITS.vendorMuffleBeyond,attack:.02,release:.08});},
    playStreetCue(kind,{eventId,position:pos,occluded=false}={}){
      if(!position(pos)||!['approach','motorbike','pot','coin','package','hinge','breath','water','fire'].includes(kind)||!event(kind,eventId,{approach:12,motorbike:6,breath:12}[kind]??.5))return null;
      const names={approach:'motorbike',motorbike:'motorbike',pot:'metallight',coin:'click',package:'latch',hinge:'creak1',breath:'moan1',water:'river',fire:'fire'};
      return source(names[kind],{pos,occluded,ref:kind==='approach'?16:kind==='motorbike'?8:3,maxDistance:kind==='approach'?120:90,priority:kind==='approach'?3:kind==='breath'?1:0,volume:kind==='approach'?.36:kind==='motorbike'?.22:.13,duration:kind==='approach'?7:kind==='motorbike'?6:kind==='breath'?1.6:1.3});
    },
    playFootstep(name='step0'){if(!/^step[0-4]$/.test(name)||!canRun()||c.currentTime-(times.get('step')??-Infinity)<.15)return null;times.set('step',c.currentTime);return source(name,{volume:.2,duration:.6});},
    playLegacy(name,opts={}){
      if(/^step[0-4]$/.test(name))return api.playFootstep(name);
      if(!['click','uiclick','uiselect','pickup','uierror','latch','creak1','creak2','dooropen','doorclose','metalhit','metallight'].includes(name))return null;
      if(!canRun()||c.currentTime-(times.get(`legacy:${name}`)??-Infinity)<.15)return null;times.set(`legacy:${name}`,c.currentTime);
      const pos=Array.isArray(opts.pos)?{x:opts.pos[0],y:opts.pos[1],z:opts.pos[2]}:null;
      return source(name,{pos,volume:clamp(opts.vol??.18,0,.3),duration:Math.min(opts.duration??1.5,2),occluded:!!opts.muffled});
    },
    event(kind,opts={}){
      if(['capture','jumpscare'].includes(kind)){
        if(!horrorReady||!event('horror:capture',opts.id,AUDIO_LIMITS.captureCooldown))return false;
        const h=source('horror:capture',{volume:Math.max(.8,masterVolume())*(masterVolume()>0?1:0),duration:AUDIO_LIMITS.scareDuration,priority:4,attack:.003,release:.3,bus:'scare'});
        if(!h)return false;captureCount++;for(const param of [horrorLevel.gain,ambience.gain]){param.cancelScheduledValues(c.currentTime);param.setValueAtTime(.05,c.currentTime);param.setTargetAtTime(1,c.currentTime+1.7,.25);}return true;
      }
      if(kind==='spotted'){if(!horrorReady||!event('horror:spotted',opts.id,AUDIO_LIMITS.spottedCooldown))return false;return !!source('horror:spotted',{volume:(opts.local?.8:.22)*(masterVolume()>0?Math.max(.7,masterVolume()):0),duration:1.9,priority:3,attack:.004,release:.3,bus:'scare'});}
      if(kind==='omen'){const pos=Array.isArray(opts.pos)?{x:opts.pos[0],y:opts.pos[1],z:opts.pos[2]}:null;if(!pos||!event('horror:omen',opts.id,8))return false;return !!source('howl',{pos,volume:.34,duration:2.4,ref:40,maxDistance:300,rolloff:.8,occluded:true,priority:2,attack:.3,release:.8});}
      // Generic team-life loss is deliberately a non-vocal body contact, not a
      // fabricated ghost capture. Root must bind capture only to its real cause.
      if(kind==='failure'&&horrorReady){if(!event('horror:failure',opts.id,1))return false;return !!source('horror:failure',{volume:.36,duration:1.1,priority:3,attack:.008,release:.25});}
      const map={apparition:'breath',ritual:'pot',escape:'hinge',clue:'hinge'};if(!map[kind])return false;const pos=Array.isArray(opts.pos)?{x:opts.pos[0],y:opts.pos[1],z:opts.pos[2]}:null;return !!api.playStreetCue(map[kind],{eventId:opts.id,position:pos});
    },
    stop({preserveCapture=false}={}){running=false;for(const h of [...sources])if(!preserveCapture||h.name!=='horror:capture')h.stop();pursuit=false;ghost=null;horrorState='calm';},
    diagnostics(){return {version:AUDIO_VERSION,prepared,running,roundId,activeSources:sources.size,peakSources,ambience:[...sources].filter(h=>h.group==='ambience').length,events:ids.size,missing:[...missing],vendorSpeechReady:api.vendorSpeechReady,vendorClipId:vendorSpeech?.approved===true?vendorSpeech.id??null:null,vendorDuration:buffers.get('vendor')?.duration??0,horrorReady,horrorState,captureCount,captureHasScream,horrorLoop:loops.has('horror:chase'),ducked};},
    dispose(){if(disposed)return;api.stop();disposed=true;generation++;abort?.abort();for(const h of [...sources])h.stop(true);for(const h of [...sources])cleanup(h);ambience.disconnect();vendorLevel.disconnect();horrorLevel.disconnect();scareLevel.disconnect();scareLimit.disconnect();buffers.clear();ids.clear();times.clear();loops.clear();},
  };
  return api;
}
