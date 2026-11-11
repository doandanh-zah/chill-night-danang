// Imported by the local page only after the actual Solo Game has started.
// The sole gameplay writes below are ordinary Input keys, edges and look deltas.
export async function installRotationObserver(plan) {
  const api=window.__cnd,g=api?.game;
  if(!g?.started || !g.net?.solo || window.__s01Rotation)throw Error('Fresh actual Solo required');
  const {createNavigator,drivePath}=await import('/tools/s02-coop-v2/tactics.mjs');
  const nav=createNavigator(g.level,g.worldAuthority),samples=[],events=[];
  const marker=document.createElement('canvas');marker.width=164;marker.height=16;
  marker.style.cssText='position:fixed;left:0;top:0;width:164px;height:16px;z-index:2147483647;pointer-events:none';
  marker.id='s01-video-timecode';document.body.append(marker);const ctx=marker.getContext('2d',{alpha:false});
  const label=document.createElement('div');label.style.cssText='position:fixed;left:168px;top:0;color:white;background:#111;font:11px monospace;z-index:2147483647;pointer-events:none';document.body.append(label);
  let station=0,phase='walk',torch=true,phaseAt=performance.now(),baseYaw=0,path=[],lastPlan=-Infinity,stopped=false,failure=null,raf,timer,lastRender=-1;
  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
  const segment=()=>phase==='turn'?`${plan.stations[station].id}:${torch?'on-cw':'off-ccw'}`:`${plan.stations[station]?.id??'done'}:${phase}`;
  const emit=value=>{void window.__s01RotationSink?.(value).catch(()=>{});};
  const event=kind=>{const row={kind,perfMs:performance.now(),epochMs:Date.now(),gameSeconds:g.elapsed,segment:segment()};events.push(row);emit({event:row});};
  function stop(reason) {if(stopped)return;stopped=true;failure=reason==='completed'?null:reason;clearInterval(timer);cancelAnimationFrame(raf);g.input.keys.clear();g.input.lookDX=g.input.lookDY=0;event(reason);}
  function beginTurn() {phase='torch-settle';phaseAt=performance.now();if(g.me.flash!==torch)g.input.edges.add('KeyF');event('torch-input');}
  function control() {
    try {
      if(stopped)return;
      if(api.game!==g||g.destroyed||g.finished)throw Error('Game ended/replaced');
      if(document.hidden||!g.input.enabled||g.dialogOpen)throw Error('Game controls/foreground unavailable');
      if((g.run.players[g.myId]?.recoverUntil??0)>g.now||g.capture.active)throw Error('Capture/recovery interrupted inspection');
      const now=performance.now(),target=plan.stations[station];
      if(phase==='walk') {
        if(Math.hypot(g.me.x-target.x,g.me.z-target.z)<.45){g.input.keys.clear();phase='settle';phaseAt=now;event('arrived');return;}
        if(now-lastPlan>1500||!path.length){const route=nav.path(g.me,target,{now:g.elapsed});if(!route)throw Error('No collision-clear path');path=route.points;lastPlan=now;}
        drivePath({me:g.me,path,input:g.input,world:g.worldAuthority,sprint:false,arrival:.35});
      } else if(phase==='settle') {g.input.keys.clear();if(now-phaseAt>750)beginTurn();}
      else if(phase==='torch-settle') {
        g.input.keys.clear();
        if(g.me.flash===torch&&now-phaseAt>=500){phase='turn';phaseAt=now;baseYaw=g.me.yaw;event('turn-start');}
        else if(now-phaseAt>1500)throw Error('Torch Input action not applied');
      } else if(phase==='turn') {
        g.input.keys.clear();const elapsed=now-phaseAt,sign=torch?1:-1;
        const wanted=baseYaw+sign*2*Math.PI*Math.min(1,elapsed/plan.turnMs);
        g.input.lookDX=wrap(g.me.yaw-wanted);
        if(elapsed>800 && g.me.flash!==torch)throw Error('Torch Input action not applied');
        if(elapsed>plan.turnMs && Math.abs(g.me.yaw-baseYaw)>=2*Math.PI-.015) {
          event('turn-complete');
          if(torch){torch=false;beginTurn();}
          else if(++station===plan.stations.length){phase='done';stop('completed');}
          else{phase='walk';torch=true;path=[];phaseAt=now;event('walk-start');}
        } else if(elapsed>plan.turnMs+1500)throw Error('Input rotation incomplete');
      }
    } catch(error){stop(error.message);}
  }
  function observe() {
    try {
      const renderer=api.post.renderer,renderFrame=renderer.info.render.frame;
      if(renderFrame!==lastRender && !stopped) {
        lastRender=renderFrame;const id=samples.length+1;
        if(id>24000)throw Error('Observation sample cap');
        const gl=renderer.getContext();
        const row={id,perfMs:performance.now(),epochMs:Date.now(),gameSeconds:g.elapsed,renderFrame,segment:segment(),yaw:g.me.yaw,cameraYaw:g.camera.rotation.y,pitch:g.me.pitch,position:[g.me.x,g.me.z],cameraPosition:g.camera.position.toArray(),quaternion:g.camera.quaternion.toArray(),near:g.camera.near,far:g.camera.far,flash:g.me.flash,localTorchOn:g.flashPool.lights[0].intensity>0,activeTorches:g.flashPool.lights.filter(l=>l.intensity>0).length,started:g.started,visible:!document.hidden,recovering:(g.run.players[g.myId]?.recoverUntil??0)>g.now,seed:g.seed,glError:gl.getError(),contextLost:gl.isContextLost(),settings:api.renderSettings};
        samples.push(row);emit({sample:row});
        const bytes=[0xa7,id>>>16,id>>>8&255,id&255];bytes.push(bytes.reduce((a,b)=>a^b));ctx.fillStyle='#000';ctx.fillRect(0,0,164,16);
        bytes.forEach((b,j)=>{for(let i=0;i<8;i++){ctx.fillStyle=(b>>>(7-i)&1)?'#fff':'#000';ctx.fillRect(2+(j*8+i)*4,2,4,12);}});
        label.textContent=`S01 id=${id} perf=${row.perfMs.toFixed(1)} game=${row.gameSeconds.toFixed(3)} ${row.segment}`;
        if(row.glError||row.contextLost)throw Error('WebGL error/context lost');
      }
      if(!stopped)raf=requestAnimationFrame(observe);
    }catch(error){stop(error.message);}
  }
  window.__s01Rotation={status:()=>({stopped,failure,phase,station,sampleCount:samples.length,latest:samples.at(-1)}),export:()=>({samples,events,seed:g.seed,stopped,failure,phase}),stop:()=>stop('cleanup')};
  event('installed');observe();timer=setInterval(control,50);
  return {seed:g.seed,position:[g.me.x,g.me.z],renderer:api.post.renderer.getContext().getParameter(api.post.renderer.getContext().getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL??0x1f01)};
}
