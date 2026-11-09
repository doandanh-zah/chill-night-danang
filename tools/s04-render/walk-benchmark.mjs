// Real Game.update + walking input + rapid alternating camera yaw. No teleport,
// frozen AI or render-only-as-FPS claim. Uses a private Vite cache in raw/.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { relative, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { ROOT, openRuntime, gamePage } from './browser-runtime.mjs';

const runtime = await openRuntime();
const scenario = process.env.SCENARIO || 'prologue';
assert(['prologue','seek'].includes(scenario),'SCENARIO must be prologue or seek');
const baselineRef = process.env.BASE_REF || '3aa8be7274339bcdc73161251b81d9a9ed1dc9d7';
const baselineFile = `${runtime.runDir}/postfx-baseline.js`;
await writeFile(baselineFile, execFileSync('git', ['show', `${baselineRef}:src/postfx.js`], { cwd: ROOT }));
const baselineUrl = `/${relative(ROOT, baselineFile)}`;
const output = resolve(ROOT, process.env.OUT || `raw/verification/s04-render/walk${scenario==='seek'?'-seek':''}`);
await mkdir(output, { recursive: true });
const report = { baselineRef, scenario, setup:scenario==='seek'?'Labelled initial fixture: quest.stage=seek, dreamAt=0, elapsed/time=60s (casual grace45s exhausted), normal blackout/cast update. No forced AI state/position or further teleport; controller drives all measured movement. Requires S02 Night1 integration.':'Natural initial prologue; AI update path runs but AI is dormant/grace, not active-pursuit acceptance.', seed: 48271, viewport: [1000, 700], fixedDt: 1 / 60,
  conditions: 'Independent fresh solo Game per variant; identical scripted W input + +/-8 degree yaw alternating every 6 ticks. Main automatic frames/hidden ticker paused to avoid duplicate stepping; Game.update, AI, collision, world, HUD, network timers run normally. 480 simulation ticks (8s), first30 excluded from timing summaries. totalMs includes actual update+cull+render+GPU readPixels barrier; rafIntervalMs includes browser scheduling. Neither is labelled FPS. Same current cullTiny in both variants; comparison isolates committed baseline PostFX vs no-bloom/no-warp candidate. No production or phone acceptance.', qualities: {} };
const pct = (a, p) => [...a].sort((a,b) => a-b)[Math.min(a.length-1, Math.floor(a.length*p))];
try {
  for (const quality of (process.env.QUALITIES || (scenario==='seek'?'high':'high,medium,low')).split(',')) {
    const runs = {};
    for (const variant of ['before', 'after']) {
      const { page, errors } = await gamePage(runtime, quality);
      const run = await page.evaluate(async ({ variant, baselineUrl, scenario }) => {
        const s = __s04, g = s.game, R = s.renderer, gl = R.getContext();
        const { cullTiny } = await import('/src/culling.js');
        const { PostFX } = await import(variant === 'before' ? baselineUrl : '/src/postfx.js');
        const rng = __rngGet(); s.post.dispose();
        const post = new PostFX(R, s.scene, s.camera, g.quality); s.setPost(post);
        post.setSize(innerWidth, innerHeight, R.getPixelRatio()); __rngSet(rng);
        g.input.enabled = true; g.input.keys.clear(); g.input.keys.add('KeyW');
        g.me.yaw = -Math.PI / 2 - Math.PI * 24 / 180; g.me.pitch = 0; g.me.applyCamera(g.time);
        if(scenario==='seek'){
          if(!g.nightView)throw new Error('seek fixture requires S02 Night1 Game, not the S04-only base gameplay');
          Object.assign(g.quest,{stage:'seek',showAt:-1,dreamAt:0});g.time=g.elapsed=60;
          g.blackout();g.update(0,{});g.me.applyCamera(g.time);
        }
        const start = { x:g.me.x, z:g.me.z, time:g.time, elapsed:g.elapsed, stage:g.quest.stage };
        const pixel = new Uint8Array(4), sync = () => gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        const draw = () => { cullTiny(s.scene,s.camera,innerHeight,g.quality==='low'?3:g.quality==='medium'?2:1.5); post.render(g.time,g.fear,g.hit,g.deadFx); };
        g.world.update(g.time,s.camera.position);
        for(let i=0;i<6;i++){draw();sync();}
        let aiUpdates=0,aiDistance=0,eggDistance=0;const aiStates=new Set(),aiStart=g.ai?.snapshot();
        if(g.ai){const update=g.ai.update.bind(g.ai);g.ai.update=(...args)=>{const x=g.ai.x,z=g.ai.z;aiUpdates++;const value=update(...args);aiDistance+=Math.hypot(g.ai.x-x,g.ai.z-z);aiStates.add(g.ai.state);return value;};}
        let eggs=g.nightView?.eggs.map(o=>[o.position.x,o.position.z])||[];
        const rows=[], path=[]; let distance=0, last=[g.me.x,g.me.z], lastRaf;
        for(let i=0;i<480;i++){
          const raf=await new Promise(r=>requestAnimationFrame(r));
          g.input.enabled=true; g.me.look(-(Math.floor(i/6)%2?-1:1)*Math.PI*8/180,0);
          R.info.autoReset=false;R.info.reset();const t=performance.now();
          g.update(1/60,{});const updated=performance.now();draw();const submitted=performance.now();sync();const end=performance.now();
          rows.push({step:i,simulationMs:updated-t,renderMs:end-updated,totalMs:end-t,cpuSubmitMs:submitted-updated,rafIntervalMs:lastRaf?raf-lastRaf:null,calls:R.info.render.calls,triangles:R.info.render.triangles});
          R.info.autoReset=true;lastRaf=raf;distance+=Math.hypot(g.me.x-last[0],g.me.z-last[1]);last=[g.me.x,g.me.z];
          const nextEggs=g.nightView?.eggs.map(o=>[o.position.x,o.position.z])||[];nextEggs.forEach((p,j)=>{if(eggs[j])eggDistance+=Math.hypot(p[0]-eggs[j][0],p[1]-eggs[j][1]);});eggs=nextEggs;
          path.push([+g.me.x.toFixed(4),+g.me.z.toFixed(4),+g.me.yaw.toFixed(6)]);
        }
        g.input.keys.clear();
        const debug=gl.getExtension('WEBGL_debug_renderer_info');
        return { start, end:{x:g.me.x,z:g.me.z,time:g.time,elapsed:g.elapsed,stage:g.quest.stage}, distance, aiUpdates, aiDistance, aiStates:[...aiStates],aiStart,aiEnd:g.ai?.snapshot(),eggDistance,rows,path,
          env:{gpu:debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),dpr:R.getPixelRatio(),canvas:[R.domElement.width,R.domElement.height],samples:post.composer.renderTarget1.samples,passes:post.composer.passes.length,memory:{...R.info.memory}},
          overlay:{fade:Number(document.querySelector('#fade')?.style.opacity||0),hide:document.querySelector('#hide-overlay')?.classList.contains('hidden')??true} };
      }, { variant, baselineUrl, scenario });
      assert.deepEqual(errors, []); assert(run.distance>8, 'controller must actually walk, not remain blocked');
      assert(Math.abs((run.end.elapsed-run.start.elapsed)-8)<1e-6,'simulation must advance all8 seconds');
      assert(run.aiUpdates>400,'AI update path remains active, even while its state is in grace');
      if(scenario==='seek'){assert(run.aiDistance>1,'after-grace keeper must actually move');assert(run.aiStates.every(s=>!['dormant','watch'].includes(s)));assert.equal(run.end.stage,'seek');}
      assert.equal(run.overlay.fade,0);assert(run.overlay.hide);
      run.pathHash=createHash('sha256').update(JSON.stringify(run.path)).digest('hex');
      run.summary=Object.fromEntries(['simulationMs','renderMs','totalMs','cpuSubmitMs','rafIntervalMs','calls','triangles'].map(k=>[k,{p50:pct(run.rows.slice(30).map(r=>r[k]),.5),p95:pct(run.rows.slice(30).map(r=>r[k]),.95)}]));
      await page.locator('#game').screenshot({path:`${output}/${quality}-${variant}.jpg`,type:'jpeg',quality:82});
      await writeFile(`${output}/${quality}-${variant}-frames.json`,JSON.stringify(run));
      delete run.rows;delete run.path;runs[variant]=run;await page.close();
    }
    assert.equal(runs.before.pathHash,runs.after.pathHash,'same deterministic route for both pipelines');
    assert(Math.abs(runs.before.aiDistance-runs.after.aiDistance)<1e-6,'same deterministic AI movement');
    assert.deepEqual(runs.before.env.canvas,runs.after.env.canvas);
    report.qualities[quality]=runs;console.log(quality,JSON.stringify(Object.fromEntries(Object.entries(runs).map(([k,r])=>[k,{summary:r.summary,distance:r.distance,aiUpdates:r.aiUpdates,pathHash:r.pathHash}]))));
    await writeFile(`${output}/summary.json`,JSON.stringify(report,null,2));
  }
  // Pin tested candidate source without machine paths or copied source dumps.
  const hashes={};for(const path of ['src/culling.js','src/postfx.js','src/web-demo/render/quality.js','src/main.js','src/game.js','src/world.js','src/level.js'])hashes[path]=createHash('sha256').update(await readFile(resolve(ROOT,path))).digest('hex');
  await writeFile(`${output}/source-hashes.json`,JSON.stringify(hashes,null,2));
} finally { await runtime.close(); }
