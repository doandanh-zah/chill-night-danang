import { STREET_VERSION,STREET_LIMITS,VENDOR_CALL_RANGE } from './simulation.js';
import { finite,distance } from './routes.js';
import { streetText } from './copy.js';
import {createStreetPoseTrack,renderWindow} from './interpolation.js';
const cuePriority = kind => kind.startsWith('convoy_')?4:kind==='vendor_stopped'?3:kind==='vendor_braking'?2:1;
export function createStreetView({scene,assets,createActor=assets?.createActor,audio,quality='low',interpolationSeconds=.1,canInterpolate=assets?.canInterpolate,heightAt=assets?.heightAt??(()=>0),language=()=> 'vi',onCaption=()=>{},localActorId=()=>null,isSuppressed=()=>false}={}) {
  if(!scene?.add)throw new TypeError('street-scene');
  const actors=new Map(),missing=new Set(),seen=new Set(),handles=new Map(),tracks=new Map(),renderedPositions=new Map();
  const window=renderWindow(interpolationSeconds);
  let roundId=null,revision=-1,lastNow=-1,initialized=false,disposed=false,captionId=null,captionLanguage=null;
  const clearAudio=()=>{for(const h of handles.keys())h.stop?.();handles.clear();};
  const clearCaption=()=>{if(captionId!==null)onCaption(null);captionId=null;};
  function releaseActors(){for(const a of actors.values()){a.root?.removeFromParent();a.dispose?.();}actors.clear();tracks.clear();renderedPositions.clear();}
  function resetPresentation(){clearAudio();clearCaption();releaseActors();seen.clear();missing.clear();roundId=null;revision=-1;lastNow=-1;initialized=false;}
  function actorFor(kind,id) {
    if(actors.has(id))return actors.get(id);
    if(missing.has(kind))return null;
    if(typeof createActor!=='function'){missing.add(kind);return null;}
    let a;try{a=createActor({kind,id,assets,quality});}catch{missing.add(kind);return null;}
    if(!a?.root||typeof a.update!=='function'||typeof a.dispose!=='function'){a?.dispose?.();missing.add(kind);return null;}
    scene.add(a.root);actors.set(id,a);return a;
  }
  function valid(s) {
    if(!s||s.version!==STREET_VERSION||typeof s.roundId!=='string'||!s.roundId.length||s.roundId.length>96||!Number.isSafeInteger(s.revision)||s.revision<0||!finite(s.now)||s.now<0||typeof s.active!=='boolean'||!Array.isArray(s.tourists)||s.tourists.length>12||!Array.isArray(s.convoy?.riders)||s.convoy.riders.length>5||!Array.isArray(s.cues)||s.cues.length>12)return false;
    try{if(new TextEncoder().encode(JSON.stringify(s)).length>STREET_LIMITS.maxSnapshotBytes)return false;}catch{return false;}
    const list=[s.vendor,...s.tourists,...s.convoy.riders.filter(r=>r.active)];
    return list.every(p=>p&&typeof p.id==='string'&&p.id.length<=128&&finite(p.x)&&finite(p.z)&&finite(p.yaw))&&s.cues.every(e=>typeof e?.kind==='string'&&e.kind.length<=48&&typeof e.eventId==='string'&&e.eventId.length<=160&&finite(e.at)&&finite(e.expiresAt)&&(!e.position||(finite(e.position.x)&&finite(e.position.z)&&(e.position.y===undefined||finite(e.position.y))))&&(!e.actorIds||(Array.isArray(e.actorIds)&&e.actorIds.length<=8&&e.actorIds.every(id=>typeof id==='string'&&id.length<=96)))&&e.at<=s.now&&e.expiresAt>=e.at);
  }
  return {
    update(snapshot,dt,camera) {
      if(disposed||!valid(snapshot)||!Number.isFinite(dt)||dt<0)return false;
      if(roundId===snapshot.roundId&&(snapshot.revision<revision||snapshot.now<lastNow))return false;
      if(roundId!==snapshot.roundId){resetPresentation();roundId=snapshot.roundId;}
      revision=snapshot.revision;lastNow=snapshot.now;
      const listener=camera?.position??camera;
      const nearby=p=>!listener||distance(listener,p)<(quality==='low'?70:110);
      const activeIds=new Set();renderedPositions.clear();
      if(snapshot.active){
        const list=[{...snapshot.vendor,kind:'vendor_rider'},...snapshot.tourists.map(t=>({...t,kind:'tourist'})),...snapshot.convoy.riders.filter(r=>r.active).map(r=>({...r,kind:'rowdy_rider',state:snapshot.convoy.state}))];
        for(const p of list){
          activeIds.add(p.id);let a=actors.get(p.id);
          if(!nearby(p)){if(a)a.root.visible=false;tracks.delete(p.id);continue;}
          a=actorFor(p.kind,p.id);if(!a)continue;
          let track=tracks.get(p.id);if(!track){track=createStreetPoseTrack({seconds:window,canInterpolate});tracks.set(p.id,track);}
          const rendered=track.sample(p,p.kind,snapshot.now,dt),y=heightAt(rendered.x,rendered.z);
          a.root.visible=true;a.update({...p,...rendered,y,animation:p.kind==='tourist'?(p.state==='wandering'?'walk':'idle'):'ride',headlights:p.kind!=='tourist',propVisible:p.kind==='rowdy_rider'},Math.min(dt,.25));
          renderedPositions.set(p.id,{...rendered,y});
        }
      }
      for(const[id,a]of actors)if(!activeIds.has(id)){a.root.removeFromParent();a.dispose();actors.delete(id);tracks.delete(id);}
      const suppressed=!snapshot.active||isSuppressed();
      if(suppressed){clearAudio();clearCaption();tracks.clear();}
      for(const h of handles.keys())if(h.ended)handles.delete(h);
      const candidates=[];
      for(const e of snapshot.cues){
        const first=!seen.has(e.eventId);seen.add(e.eventId);
        if(e.kind==='vendor_call'&&snapshot.vendor.state==='stopped')continue;
        const convoyCue=['convoy_approach','convoy_near'].includes(e.kind);
        const audible=e.position&&listener&&distance(e.position,listener)<(convoyCue?90:VENDOR_CALL_RANGE);
        const relevant=audible||(e.kind==='convoy_approach'&&e.actorIds?.includes(localActorId()));
        if(suppressed||!relevant||e.expiresAt<=snapshot.now)continue;
        candidates.push(e);
        // First snapshot is a silent baseline; only newly observed fresh cues play.
        if(initialized&&first&&audible&&snapshot.now-e.at<.3&&handles.size<2){
          let h;
          if(e.kind==='vendor_call'&&snapshot.vendor.state!=='stopped'&&audio?.vendorSpeechReady===true)h=audio.playVendorCall?.({eventId:e.eventId,position:e.position,distance:distance(e.position,listener)});
          else if(convoyCue)h=audio?.playStreetCue?.('approach',{eventId:e.eventId,position:e.position});
          if(h)handles.set(h,{kind:e.kind,position:e.position});
        }
      }
      for(const [h,meta] of handles){
        if(meta.kind==='vendor_call'&&snapshot.vendor.state==='stopped'){h.stop?.();handles.delete(h);continue;}
        const authoritative=meta.kind==='vendor_call'?snapshot.vendor:(snapshot.convoy.riders.find(r=>r.active)??(snapshot.convoy.state==='approaching'?meta.position:null));
        const source=authoritative&&(renderedPositions.get(authoritative.id)??authoritative);
        if(h.ended){handles.delete(h);continue;}
        if(!source||!listener||distance(source,listener)>(meta.kind==='vendor_call'?VENDOR_CALL_RANGE:90)){h.stop?.();handles.delete(h);continue;}
        h.setPosition?.(source.x,(source.y??heightAt(source.x,source.z))+1.3,source.z);
      }
      while(seen.size>128)seen.delete(seen.values().next().value);
      const cap=candidates.sort((a,b)=>cuePriority(b.kind)-cuePriority(a.kind)||b.at-a.at)[0];
      const lang=language();
      if(cap&&!suppressed){const key=cap.kind==='tourist_reaction'?`tourist_${cap.outcome}`:cap.kind==='vendor_call'&&audio?.vendorSpeechReady!==true?'vendor_pass':cap.kind;if(captionId!==cap.eventId||captionLanguage!==lang){onCaption({eventId:cap.eventId,text:streetText(key,lang),position:cap.position,until:cap.expiresAt});captionId=cap.eventId;captionLanguage=lang;}}
      else clearCaption();
      initialized=true;return true;
    },
    reset(){if(disposed)return false;resetPresentation();return true;},
    lightSources(){return [...actors.values()].filter(a=>a.root.visible!==false&&a.on===true&&a.lightOrigin&&a.lightDir);},
    diagnostics(){return {actors:actors.size,missingKinds:[...missing],audioSpeechReady:audio?.vendorSpeechReady===true,seenCues:seen.size,smoothing:{seconds:window,hasCollisionQuery:typeof canInterpolate==='function',enabled:window>0&&typeof canInterpolate==='function',tracks:tracks.size,reasons:[...tracks.values()].map(t=>t.diagnostics().reason)}};},
    dispose(){if(disposed)return;disposed=true;resetPresentation();},
  };
}
