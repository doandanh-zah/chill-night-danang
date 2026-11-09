// Serialized by Playwright into the actual frozen DEV Game. No imports/patches
// of Game/main/world source. Main owner supplies the two bounded DEV hooks.
export async function runActualGameCase(config) {
  window.__s04BenchPartial={id:config.id,stage:'starting-solo'};
  const {createStreetMotionTracker}=await import(config.metricsModuleUrl);
  const api=window.__cnd,bench=api?.benchmarkV1;
  if(bench?.version!==1||typeof bench.setManualFrames!=='function'||typeof bench.startSolo!=='function')throw Error('Missing S02 benchmarkV1 DEV hooks');
  await bench.setManualFrames(true);
  const compile=[];
  const post=api.post,originalCompile=post.compileSceneAsync;
  if(typeof originalCompile!=='function')throw Error('Missing reviewed PostFX HDR compile helper');
  post.compileSceneAsync=async function(...args){const start=performance.now();try{return await originalCompile.apply(this,args);}finally{compile.push(performance.now()-start);}};
  let extras=[],g,originalAI;
  const started=performance.now();
  try{
    await bench.startSolo({seed:config.seed});
    if(api.post!==post)throw Error('PostFX replaced during seeded start; revise the harness against frozen hooks');
    g=api.game;
    if(!g?.started||!g.net.solo||g.seed!==config.seed)throw Error('Benchmark must use a fresh seeded actual solo round');
    if(g.elapsed>.05)throw Error('Automatic simulation advanced before the manual driver');
    const roundLoadMs=performance.now()-started;
    const {cullTiny}=await import('/src/culling.js');
    const R=g.renderer,scene=g.scene,camera=g.camera,gl=R.getContext();
    const settings=api.renderSettings;
    if(settings.quality!==config.quality)throw Error('Actual quality differs from requested case');
    post.setAnalog({enabled:true,intensity:{off:0,light:.35,retro:.7}[config.analog],reducedMotion:false});post.resetAnalog();
    if(config.torches===8)for(let i=0;i<7;i++){
      const actor=g.modules.actors.createMiquangActor({kind:'player',id:`s04-render-fixture-${i}`,assets:g.actorAssets,appearance:{index:i+1},quality:g.quality});
      scene.add(actor.root);g.flashPool.prepare(actor.root);extras.push(actor);
    }
    const fixtureCompileStart=performance.now();
    await post.compileSceneAsync(scene,camera);
    const fixtureCompileMs=performance.now()-fixtureCompileStart;
    const goals=(g.anchors.shops||[]).map(anchor=>anchor.approach??anchor).filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.z));
    const startCell=g.level.openCellAt(g.me.x,g.me.z);
    const options=goals.map(goal=>({goal,d:Math.hypot(goal.x-g.me.x,goal.z-g.me.z)})).filter(p=>p.d>30&&p.d<200).sort((a,b)=>b.d-a.d);
    let cells;
    for(const {goal}of options){const path=g.level.path(startCell,g.level.openCellAt(goal.x,goal.z));if(path?.length>5){cells=path;break;}}
    if(!cells)throw Error('No approved reachable walking route; report instead of teleporting');
    const waypoints=cells.map(cell=>{const[x,z]=g.level.center(cell);return{x,z};});
    const route=[...waypoints,...waypoints.slice(1,-1).toReversed()];let waypoint=1;
    const ai={updates:0,distance:0,activeDistance:0,states:{}};
    originalAI=g.ai.update;
    g.ai.update=function(...args){const x=this.x,z=this.z;const result=originalAI.apply(this,args);const d=Math.hypot(this.x-x,this.z-z);ai.updates++;ai.distance+=d;if(this.active)ai.activeDistance+=d;ai.states[this.state]=(ai.states[this.state]||0)+1;return result;};
    const pixels=new Uint8Array(4),rows=[],path=[],queryQueue=[],queryExt=gl.getExtension('EXT_disjoint_timer_query_webgl2');
    window.__s04BenchPartial={id:config.id,stage:'natural-prelude',rows,path,ai};
    let disjointSamples=0,distance=0,last=[g.me.x,g.me.z],streetDistance=0;
    const streetMotion=createStreetMotionTracker();
    const sampleStreet=()=>{streetDistance=streetMotion.sample(g.modules.street.streetSnapshot(g.run.street));};
    function control(){
      const goal=route[waypoint];if(Math.hypot(goal.x-g.me.x,goal.z-g.me.z)<1.2)waypoint=(waypoint+1)%route.length;
      const next=route[waypoint],desired=Math.atan2(-(next.x-g.me.x),-(next.z-g.me.z));
      const delta=Math.atan2(Math.sin(desired-g.me.yaw),Math.cos(desired-g.me.yaw));
      g.me.look(-Math.max(-.08,Math.min(.08,delta)),g.me.pitch);
      g.input.enabled=true;g.input.keys.clear();g.input.keys.add('KeyW');
    }
    function fixtures(){
      const forward={x:-Math.sin(g.me.yaw),z:-Math.cos(g.me.yaw)},right={x:Math.cos(g.me.yaw),z:-Math.sin(g.me.yaw)};
      const remotes=extras.map((actor,i)=>{const ahead=5+(i%3)*2,side=(i-3)*.65,x=g.me.x+forward.x*ahead+right.x*side,z=g.me.z+forward.z*ahead+right.z*side;
        actor.update({x,y:g.level.visualHeightAt(x,z),z,yaw:g.me.yaw+Math.PI,speed:2.5,torchOn:true,visible:true,cameraDistance:Math.hypot(ahead,side)},config.dt);
        return{id:actor.id,on:true,origin:actor.lightOrigin,direction:actor.lightDir};});
      // Render workload only: normal street simulation/view still ran in Game.
      // Exact active torch count excludes its ordinary pooled street headlights.
      g.flashPool.update({local:{on:true},remotes});
    }
    function draw(){cullTiny(scene,camera,innerHeight,g.quality==='low'?3:1.5);post.render(g.time,g.fear,g.hit,g.deadFx);}
    function drainQueries(){
      if(queryExt&&queryQueue.length&&gl.getParameter(queryExt.GPU_DISJOINT_EXT)){
        disjointSamples+=queryQueue.length;for(const {query}of queryQueue)gl.deleteQuery(query);queryQueue.length=0;return;
      }
      while(queryQueue.length&&gl.getQueryParameter(queryQueue[0].query,gl.QUERY_RESULT_AVAILABLE)){
        const {query,row}=queryQueue.shift();
        if(row)row.gpuMs=gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6;
        gl.deleteQuery(query);
      }
    }
    for(let i=0;i<config.warmupTicks;i++){
      if(g.finished)throw Error('Actual round ended during natural prelude; no AI/time bypass allowed');
      control();g.update(config.dt,{});fixtures();sampleStreet();
      if(i%60===0){draw();gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixels);await new Promise(resolve=>setTimeout(resolve,0));}
    }
    const measuredStart={x:g.me.x,z:g.me.z,elapsed:g.elapsed,lives:g.run.teamLives,phase:g.run.phase,ai:{...g.mon},streetRevision:g.run.street?.revision};
    const aiAtMeasure={...ai,states:{...ai.states}},streetAtMeasure=streetDistance;
    last=[g.me.x,g.me.z];distance=0;
    post.resetAnalog();
    window.__s04BenchPartial.stage='measuring';
    let lastRaf;
    for(let i=0;i<config.measuredTicks;i++){
      const raf=await new Promise(resolve=>requestAnimationFrame(resolve));
      if(g.finished)throw Error('Actual round ended during measurement; no terminal frames counted');
      control();R.info.autoReset=false;R.info.reset();const start=performance.now();
      g.update(config.dt,{});const updated=performance.now();fixtures();const posed=performance.now();
      cullTiny(scene,camera,innerHeight,g.quality==='low'?3:1.5);const culled=performance.now();
      let query;
      if(queryExt&&queryQueue.length<24){query=gl.createQuery();gl.beginQuery(queryExt.TIME_ELAPSED_EXT,query);}
      post.render(g.time,g.fear,g.hit,g.deadFx);if(query)gl.endQuery(queryExt.TIME_ELAPSED_EXT);const submitted=performance.now();
      gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixels);const end=performance.now();
      const row={step:i,updateMs:updated-start,fixtureMs:posed-updated,cullMs:culled-posed,renderSubmitMs:submitted-culled,syncMs:end-submitted,totalMs:end-start,rafIntervalMs:lastRaf===undefined?null:raf-lastRaf,calls:R.info.render.calls,triangles:R.info.render.triangles,gpuMs:null,elapsed:g.elapsed,lives:g.run.teamLives,aiState:g.mon.s,torches:g.flashPool.lights.filter(light=>light.intensity>0).length};
      lastRaf=raf;
      rows.push(row);if(query)queryQueue.push({query,row});drainQueries();R.info.autoReset=true;
      if(row.torches!==config.torches)throw Error('Actual active torch count differs from render workload');
      sampleStreet();distance+=Math.hypot(g.me.x-last[0],g.me.z-last[1]);last=[g.me.x,g.me.z];path.push([+g.me.x.toFixed(4),+g.me.z.toFixed(4),+g.me.yaw.toFixed(5)]);
    }
    for(let i=0;i<20&&queryQueue.length;i++){await new Promise(resolve=>setTimeout(resolve,10));drainQueries();}
    for(const {query}of queryQueue)gl.deleteQuery(query);
    const debug=gl.getExtension('WEBGL_debug_renderer_info');
    const result={id:config.id,rows,path,route:waypoints,roundLoadMs,fixtureCompileMs,compile,measuredStart,end:{elapsed:g.elapsed,phase:g.run.phase,lives:g.run.teamLives},distance,
      ai:{...ai,measuredUpdates:ai.updates-aiAtMeasure.updates,measuredDistance:ai.distance-aiAtMeasure.distance,measuredActiveDistance:ai.activeDistance-aiAtMeasure.activeDistance},
      street:{...streetMotion.snapshot(),distance:streetDistance-streetAtMeasure,revision:g.run.street?.revision,diagnostics:g.streetView.diagnostics?.()},
      environment:{renderer:debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),vendor:debug?gl.getParameter(debug.UNMASKED_VENDOR_WEBGL):gl.getParameter(gl.VENDOR),webgl:gl.getParameter(gl.VERSION),glsl:gl.getParameter(gl.SHADING_LANGUAGE_VERSION),canvas:[R.domElement.width,R.domElement.height],dpr:R.getPixelRatio(),quality:g.quality,programs:R.info.programs.length,memory:{...R.info.memory},passes:post.composer.passes.length,gpuTimerAvailable:!!queryExt,disjointSamples,heapBytes:performance.memory?.usedJSHeapSize??null,playerAssetStatus:g.actorAssets.status.player},glError:gl.getError()};
    if(result.ai.measuredUpdates<config.measuredTicks||result.ai.measuredActiveDistance<=0)throw Error('AI did not actually update/move after natural grace');
    if(!Number.isFinite(result.street.distance)||result.street.distance<=0)throw Error('Street simulation did not actually move with finite coordinates');
    if(distance<1)throw Error('Controller path blocked; do not claim walking performance');
    window.__s04BenchPartial.stage='returned-for-validation';
    return result;
  }finally{
    if(g){g.input.keys.clear();g.renderer.info.autoReset=true;if(originalAI)g.ai.update=originalAI;}
    for(const actor of extras)actor.dispose();
    post.compileSceneAsync=originalCompile;
    // Keep automatic frames suspended between cases. The next startSolo tears
    // down the prior round normally. Closing the owned context ends the fixture.
  }
}
