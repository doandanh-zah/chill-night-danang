// A-owned deterministic visual evidence; never changes production code or quest state.
// Requires Vite DEV plus Playwright/Sharp. Raw images and JSON are ignored.
import assert from 'node:assert/strict';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const runtime = '/Users/doandothanhdanh/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || `${runtime}/playwright/index.mjs`);
const { default: sharp } = await import(process.env.SHARP_MODULE || `${runtime}/sharp/dist/index.mjs`);
const phase = process.env.A_PHASE || (process.env.A_PREVIEW_ONLY ? 'previews' : 'before');
const seed = 48271, fixedTime = 12;
const out = `raw/verification/A-${phase}`;
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: process.env.DANANG_CHROMIUM || '/Users/doandothanhdanh/Library/Caches/ms-playwright/chromium-1234/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing', args: ['--autoplay-policy=no-user-gesture-required'] });
const report = { phase, seed, fixedTime, viewport: [1280, 720], qualities: {}, limits: 'Headless local Chromium; static visual captures freeze simulation. No proof of physical phone/GPU, actual listening, new quest or co-op.' };
try {
  for (const quality of ['high', 'low']) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.addInitScript(q => localStorage.setItem('cnd.settings', JSON.stringify({ quality: q, vol: 0, ambVol: 0 })), quality);
    // Test-only route fixes level and postprocessing time. No repository runtime hooks.
    await page.route('**/src/main.js*', async route => {
      const response = await route.fetch();
      const source = (await response.text()).replaceAll('randomSeed()', String(seed)).replace('elapsed += dt;', `elapsed = ${fixedTime};`);
      await route.fulfill({ response, body: source });
    });
    await page.goto(process.env.DANANG_URL || 'http://127.0.0.1:5179', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#title.show', { timeout: 90000 });
    await page.click('#btn-solo');
    await page.waitForFunction(() => window.__cnd?.game?.started, null, { timeout: 90000 });
    const info = await page.evaluate(() => {
      const g = __cnd.game, L = g.level;
      g.started = false; __cnd.input.enabled = false; g.me.camOverride = true;
      g.mview.root.visible = false;
      document.exitPointerLock?.();
      document.querySelectorAll('.screen, #hud, #touch, #lock-hint, #feed, #nav-map').forEach(e => e.style.display = 'none');
      return { seed: L.seed, spawn: L.center(L.spawnCell), sites: L.fuses, chunks: g.world.cityChunks?.length, streetDetails: g.world.streetDetailCounts, facadeDetails: g.world.facadeDetailCounts, landmarks: g.world.landmarks.children.map(o => o.name) };
    });
    assert.equal(info.seed, seed, 'test route fixes seed');
    if (process.env.A_PREVIEW_ONLY) {
      const preview=await page.evaluate(async()=> {
        const {buildShrineHall}=await import('/src/shrines.js');
        const g=__cnd.game,L=g.level,[x,z]=L.center(L.spawnCell),y=L.heightAt(x,z);
        const before=JSON.stringify({fuses:L.fuses,props:L.props,hides:L.hides});
        const hall=buildShrineHall(g.world,{id:'A-hall-preview',x,z,nx:0,nz:1});
        hall.setLit(true);for(let i=0;i<24;i++)hall.update(12+i/60,1/60);
        g.camera.position.set(x+5.6,y+2.7,z+7);g.camera.lookAt(x,y+1.9,z);
        g.flashlight.intensity=24;g.world.nextLightUpdate=-1;g.world.update(12,g.camera.position);__cnd.renderNow();
        window.__A_hall=hall;
        return {site:[x,y,z],footprint:hall.footprint,siteType:hall.siteType,noGameplayMutation:before===JSON.stringify({fuses:L.fuses,props:L.props,hides:L.hides})};
      });
      await page.screenshot({path:`${out}/${quality}-hall-model-preview.png`});
      await page.evaluate(async()=>{
        const THREE=await import('/node_modules/.vite/deps/three.js');
        const g=__cnd.game,hall=window.__A_hall;hall.group.visible=false;
        const [x,z]=g.level.center(g.level.spawnCell),y=g.level.heightAt(x,z);
        g.camera.position.set(x,y+1.7,z);g.camera.lookAt(x,y+1.7,z-1);
        const mv=g.mview;mv.root.position.set(x,y+0.08,z-.78);mv.root.rotation.y=0;mv.root.visible=true;
        mv.speedFactor=1;mv.play('attack',0,1.2);mv.reveal(false);mv.update(1/60);
        const face=mv.face.getWorldPosition(new THREE.Vector3());g.camera.position.set(face.x,face.y,face.z+.72);g.camera.lookAt(face);
        g.flashlight.intensity=24;g.world.nextLightUpdate=-1;g.world.update(12,g.camera.position);__cnd.renderNow();
      });
      await page.screenshot({path:`${out}/${quality}-monster-hair-preview.png`});
      const monster=await page.evaluate(async()=> {
        const THREE=await import('/node_modules/.vite/deps/three.js');
        const g=__cnd.game,mv=g.mview;mv.reveal(true);for(let i=0;i<18;i++)mv.update(1/60);
        const face=mv.face.getWorldPosition(new THREE.Vector3());g.camera.position.set(face.x,face.y,face.z+.58);g.camera.lookAt(face);g.flashlight.intensity=0;__cnd.renderNow();
        return {revealed:mv.face.visible,jawVisible:mv.jaw.visible,revealAmount:mv.revealAmount,jawRotation:mv.jaw.rotation.x,noGameJumpscare:g.jumpscare===null};
      });
      await page.screenshot({path:`${out}/${quality}-monster-reveal-preview.png`});
      assert(preview.noGameplayMutation && monster.revealed && monster.jawVisible && monster.noGameJumpscare,'Model preview contract');
      report.qualities[quality]={preview,monster,errors};await page.close();assert.equal(errors.length,0,errors.join('\n'));continue;
    }
    const cameras = [
      { name: 'street', position: [1085, 1.7, 340], target: [1160, 5, 340] },
      { name: 'river', position: [1062, 1.7, 445], target: [730, 20, 584] },
      { name: 'alley', position: [200.9, 1.7, 290.4], target: [188, 1.5, 365.4] },
      { name: 'shrine', shrine: true },
    ];
    const captures = [];
    for (const view of cameras) for (const flashlight of [false, true]) {
      const pose = await page.evaluate(({ view, flashlight, fixedTime }) => {
        const g = __cnd.game, L = g.level;
        let position = view.position, target = view.target;
        if (view.spawn) {
          const [x,z] = L.center(L.spawnCell);
          const path = L.path(L.spawnCell, L.fuses[0].cell);
          const [tx,tz] = L.center(path[Math.min(4,path.length-1)]);
          position = [x,L.heightAt(x,z)+1.7,z]; target = [tx,L.heightAt(tx,tz)+1.5,tz];
        }
        if (view.shrine) {
          const f = L.fuses[0], y = L.heightAt(f.x,f.z);
          position = [f.x+f.nx*3.4,y+1.7,f.z+f.nz*3.4]; target = [f.x,y+1.1,f.z];
        }
        g.camera.position.set(...position); g.camera.lookAt(...target);
        g.flashlight.intensity = flashlight ? 24 : 0;
        g.world.nextLightUpdate = -1;
        g.world.update(fixedTime,g.camera.position);
        g.renderer.info.autoReset=false;g.renderer.info.reset();
        __cnd.renderNow();
        const draw={...g.renderer.info.render};g.renderer.info.autoReset=true;
        return { position, target, draw, drawScope:"all EffectComposer passes including fullscreen postprocess", memory: {...g.renderer.info.memory}, visibleChunks: g.world.cityChunks?.filter(c=>c.group.visible).length, detailChunks: g.world.cityChunks?.filter(c=>c.group.visible && c.detail.visible).length };
      }, { view, flashlight, fixedTime });
      const path = `${out}/${quality}-${view.name}-${flashlight ? 'on' : 'off'}.png`;
      await page.screenshot({ path });
      const { data, info: imageInfo } = await sharp(path).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      let total=0, dark=0, white=0;
      for (let i=0;i<data.length;i+=imageInfo.channels) { const l=.2126*data[i]+.7152*data[i+1]+.0722*data[i+2];total+=l;if(l<8)dark++;if(l>245)white++; }
      const pixels=imageInfo.width*imageInfo.height;
      captures.push({ name: view.name, flashlight, path, ...pose, meanLuma: total/pixels, blackPercent: dark/pixels*100, clippedPercent: white/pixels*100, sha256:createHash('sha256').update(await readFile(path)).digest('hex') });
      console.log(`${phase} ${quality} ${view.name} ${flashlight?'on':'off'} luma=${(total/pixels).toFixed(1)} black=${(dark/pixels*100).toFixed(1)}%`);
    }
    const timing = await page.evaluate(async () => {
      const samples=[],intervals=[];let previous=null;
      for(let i=0;i<50;i++) await new Promise(resolve=>requestAnimationFrame(now=>{ if(previous!==null)intervals.push(now-previous);previous=now;const t=performance.now();__cnd.renderNow();samples.push(performance.now()-t);resolve(); }));
      samples.sort((a,b)=>a-b);intervals.sort((a,b)=>a-b);return { renderMedianMs:samples[25],renderP95Ms:samples[47],rafMedianMs:intervals[24],rafP95Ms:intervals[46], kind:'CPU command submission in headless browser, not measured GPU/display FPS' };
    });
    let apparition = null;
    if (phase !== 'before') {
      apparition = await page.evaluate(async () => {
        const { Apparitions } = await import('/src/apparitions.js');
        const g=__cnd.game, L=g.level, a=new Apparitions(g.scene,L,'A-test');
        const gameplay=()=>JSON.stringify({ fuses:L.fuses,props:L.props,hides:L.hides,ai:g.ai && {x:g.ai.x,z:g.ai.z,state:g.ai.state},completed:[...g.fuses] });
        const before=gameplay();
        for (const cell of L.walkable.filter((_,i)=>i%83===0).slice(0,150)) {
          const [x,z]=L.center(cell);g.camera.position.set(x,L.heightAt(x,z)+1.62,z);
          for(let yaw=0;yaw<6.28;yaw+=.78) {
            g.camera.lookAt(x+Math.sin(yaw)*30,g.camera.position.y,z+Math.cos(yaw)*30);
            a.nextAt=a.clock;a.update(.1,g.camera,{alive:true,realMonster:{x:-5000,z:-5000}});
            if(a.active)break;
          }
          if(a.active)break;
        }
        if(!a.active)throw new Error('No accessible peripheral apparition candidate');
        for(let i=0;i<8;i++)a.update(.1,g.camera,{alive:true});
        g.flashlight.intensity=0;g.world.nextLightUpdate=-1;g.world.update(12,g.camera.position);
        __cnd.renderNow();
        window.__A_apparition=a;
        return {camera:g.camera.position.toArray(),position:a.root.position.toArray(),opacity:a.materials[0].opacity,visible:a.root.visible,gameplayUnchanged:before===gameplay()};
      });
      await page.screenshot({path:`${out}/${quality}-apparition.png`});
      const lifecycle=await page.evaluate(()=> {
        const g=__cnd.game,a=window.__A_apparition,p=a.root.position.clone();
        g.camera.lookAt(p.x,g.camera.position.y,p.z);
        for(let i=0;i<4;i++)a.update(.1,g.camera,{alive:true});
        const dismissed=!a.root.visible,cooldown=a.nextAt-a.clock;
        a.update(.1,g.camera,{chasing:true});
        a.dispose();a.dispose();
        delete window.__A_apparition;
        return {dismissed,cooldown,disposed:a.root.parent===null};
      });
      Object.assign(apparition,lifecycle);
      assert(apparition.gameplayUnchanged && apparition.visible && apparition.dismissed && apparition.cooldown>=64 && apparition.disposed,'Apparition visual/ownership/cooldown lifecycle');
    }
    const replay = await page.evaluate(async () => {
      const g=__cnd.game, group=g.world.group;
      g.destroy();
      const disposed=group.parent===null;
      document.querySelector('#btn-solo').click();
      for(let i=0;i<500 && (__cnd.game===g || !__cnd.game?.started);i++) await new Promise(r=>setTimeout(r,20));
      const next=__cnd.game;next.started=false;
      let bridges=0;next.scene.traverse(o=>{if(o.name==='Cầu Sông Hàn')bridges++;});
      return { disposed, newWorld:next.world!==g.world, seed:next.level.seed, bridges };
    });
    assert(replay.disposed && replay.newWorld && replay.bridges===1,'World dispose/replay without duplicated landmarks');
    report.qualities[quality]={ info,captures,apparition,timing,replay,errors };
    await page.close();
    assert.equal(errors.length,0,errors.join('\n'));
  }
  if (phase !== 'before' && !process.env.A_PREVIEW_ONLY) {
    for (const quality of ['high','low']) {
      const layers=[];
      const names=['street','river','alley','shrine'];
      for(let row=0;row<names.length;row++)for(let col=0;col<2;col++) {
        const file=`raw/verification/A-${col?'after':'before'}/${quality}-${names[row]}-off.png`;
        layers.push({input:await sharp(file).resize(640,360).toBuffer(),left:col*640,top:32+row*384});
        const label=`${names[row]} - ${col?'AFTER':'BEFORE'} - ${quality} / flashlight OFF`;
        layers.push({input:Buffer.from(`<svg width="640" height="24"><rect width="640" height="24" fill="#10131a"/><text x="12" y="17" font-family="sans-serif" font-size="14" fill="#e5e9ed">${label}</text></svg>`),left:col*640,top:row*384+8});
      }
      await sharp({create:{width:1280,height:1568,channels:3,background:'#10131a'}}).composite(layers).png().toFile(`${out}/comparison-${quality}-off.png`);
    }
  }
  await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));
  console.log(`A visual checks passed: ${out}/report.json`);
} finally { await browser.close(); }
