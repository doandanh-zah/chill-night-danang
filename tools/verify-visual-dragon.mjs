// A-owned fixed camera check: dragon LEDs must not illuminate the entire deck.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { DRAGON_SHOW, dragonShowAt } from '../src/dragon-show.js';
assert.equal(dragonShowAt(-0.001).mode,'idle');
for(let cycle=0;cycle<3;cycle++){
  const offset=cycle*DRAGON_SHOW.interval;
  for(const [time,mode,pulse] of [[0,'fire',1],[3,'idle',0],[5,'fire',2],[8,'idle',0],[10,'fire',3],[13,'idle',0],[18,'water',1],[23,'idle',0],[26,'water',2],[31,'idle',0],[34,'water',3],[39,'idle',0],[179.999,'idle',0]]){
    const actual=dragonShowAt(offset+time);assert.equal(actual.mode,mode);assert.equal(actual.pulse,pulse);assert.equal(actual.cycle,cycle);
  }
}
const runtime = '/Users/doandothanhdanh/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || `${runtime}/playwright/index.mjs`);
const phase = process.env.A_PHASE || 'after';
const out = `raw/verification/A-dragon-${phase}`;
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: process.env.DANANG_CHROMIUM || '/Users/doandothanhdanh/Library/Caches/ms-playwright/chromium-1234/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing' });
const report = { seed: 48271, time: 4, phase, qualities: {}, limits: 'Local headless Chromium, no physical device/GPU performance measurement.' };
try {
  for (const quality of ['high', 'low']) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.setDefaultTimeout(90000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && /shader|WebGLProgram|mergeGeometries/.test(m.text())) errors.push(m.text()); });
    await page.addInitScript(q => localStorage.setItem('cnd.settings', JSON.stringify({ quality: q, vol: 0, ambVol: 0 })), quality);
    await page.route('**/src/main.js*', async route => {
      const response = await route.fetch();
      await route.fulfill({ response, body: (await response.text()).replaceAll('randomSeed()', '48271').replace(/elapsed \+= (?:dt|raw);/, 'elapsed = 4;').replace('function frame(now) {', 'function frame(now) { if (window.__visualFreeze) return;') });
    });
    await page.goto(process.env.DANANG_URL || 'http://127.0.0.1:5179');
    await page.waitForSelector('#title.show', { timeout: 90000 });
    await page.click('#btn-solo');
    await page.waitForFunction(() => window.__cnd?.game?.started, null, { timeout: 90000 });
    const setup = await page.evaluate(async () => {
      const THREE = await import('/node_modules/.vite/deps/three.js');
      const g = __cnd.game;
      window.__visualFreeze = true;
      g.started = false; __cnd.input.enabled = false; g.me.camOverride = true;
      g.mview.root.visible = false; document.exitPointerLock?.();
      document.querySelectorAll('.screen, #hud, #touch, #lock-hint, #feed, #nav-map').forEach(e => e.style.display = 'none');
      const materials = [];
      g.world.tex.bridgeModel.traverse(o => {
        if (!o.isMesh) return;
        const b = new THREE.Box3().setFromObject(o);
        materials.push({ mesh: o.name, material: o.material.name, bounds: [b.min.toArray(), b.max.toArray()] });
      });
      return { materials, frame: { start: g.level.frame.start, end: g.level.frame.end } };
    });
    const captures = [];
    for (const view of ['side', 'deck', 'under']) for (const flashlight of [false, true]) {
      const result = await page.evaluate(({ view, flashlight }) => {
        const g = __cnd.game, w = g.world, L = g.level, f = L.frame, mid = (f.start + f.end) / 2;
        const p = f.world(view === 'side' ? mid : mid - 65, view === 'side' ? -360 : view === 'under' ? -25 : -11);
        const target = f.world(view === 'side' ? mid : mid + 120);
        const y = L.heightAt(p.x, p.z);
        g.camera.position.set(p.x, view === 'side' ? 17 : view === 'under' ? 1.7 : y + 1.7, p.z);
        g.camera.lookAt(target.x, view === 'side' ? 17 : view === 'under' ? 5 : y + 7, target.z);
        g.flashlight.intensity = flashlight ? 24 : 0;
        w.nextLightUpdate = -1; w.update(4, g.camera.position); __cnd.renderNow();
        let bridgeEmitters = 0;
        for (let c = 0; c < L.kind.length; c++) if (L.kind[c] === 5 && w.lightValue[c] > 0) bridgeEmitters++;
        const emissiveLayers = [];
        w.dragon.group.traverse(o => { if (o.isMesh && o.material.emissiveIntensity > 0 && o.material.emissive?.getHex() > 0) emissiveLayers.push(o.name); });
        return { position: g.camera.position.toArray(), target: [target.x, view === 'side' ? 17 : y + 7, target.z], bridgeEmitters, emissiveLayers, pool: w.pool.map(l => ({ intensity: l.intensity, cellKind: L.kind[L.cellAt(l.position.x, l.position.z)] })) };
      }, { view, flashlight });
      const path = `${out}/${quality}-${view}-${flashlight ? 'on' : 'off'}.png`;
      await page.screenshot({ path });
      captures.push({ view, flashlight, path, ...result });
      if (phase !== 'before') {
        assert.equal(result.bridgeEmitters, 0, 'Bridge deck cells never act as LED emitters');
        assert(result.pool.every(l => !l.intensity || l.cellKind !== 5), 'No artificial bridge LED point lights');
        assert(result.emissiveLayers.length > 0, 'Dragon still glows');
      }
    }
    if (phase !== 'before') {
      // Other lamps flicker over time; compare only the bridge interior, away from banks.
      const bridgeCheck = await page.evaluate(() => {
        const w = __cnd.game.world, L = w.level, f = L.frame, mid = (f.start + f.end) / 2;
        const p = f.world(mid), cell = L.cellAt(p.x, p.z);
        w.nextLightUpdate = -1; w.update(4, __cnd.game.camera.position);
        const a = [...w.lm.data.slice(cell * 4, cell * 4 + 3)], dragonGold = w.dragon.mat.emissive.toArray();
        w.nextLightUpdate = -1; w.update(30, __cnd.game.camera.position);
        const b = [...w.lm.data.slice(cell * 4, cell * 4 + 3)], dragonBlue = w.dragon.mat.emissive.toArray();
        return { gold: a, blue: b, dragonGold, dragonBlue };
      });
      assert.deepEqual(bridgeCheck.gold, [0, 0, 0]); assert.deepEqual(bridgeCheck.blue, [0, 0, 0]);
      assert.notDeepEqual(bridgeCheck.dragonGold, bridgeCheck.dragonBlue, 'Dragon LED color still cycles');
      setup.colorCheck = bridgeCheck;
      const leds = await page.evaluate(async () => {
        const { LED_PALETTE } = await import('/src/dragon.js');
        const d = __cnd.game.world.dragon, paint = d.mat.color.getHex();
        const samples = [0, 11, 13.5, 15, 26, 30, 41, 45].map(time => {
          d.update(time); return { time, color: d.ledColor.toArray(), paint: d.mat.color.getHex() };
        });
        d.setFire(true); d.update(15); const fireColor = d.ledColor.toArray(); d.setFire(false);
        const clearance = [], sourceUnmodified = [];
        d.group.traverse(o => {
          if (!o.isMesh || o.material !== d.mat) return;
          const a = o.geometry.getAttribute('dragonDeckClearance').array;
          clearance.push({ mesh: o.name, below: a.filter(v => v <= 0).length, above: a.filter(v => v >= 0.7).length });
        });
        d.world.tex.bridgeModel.traverse(o => { if (o.isMesh) sourceUnmodified.push(!o.geometry.hasAttribute('dragonDeckClearance')); });
        return { palette: LED_PALETTE, samples, fireColor, paint, clearance, sourceUnmodified, strength: d.mat.emissiveIntensity };
      });
      assert.equal(leds.palette.length, 3);
      assert.deepEqual(leds.samples[0].color, leds.palette[0]);
      assert.deepEqual(leds.samples[1].color, leds.palette[0]);
      assert.notDeepEqual(leds.samples[2].color, leds.palette[0]);
      assert.deepEqual(leds.samples[3].color, leds.palette[1]);
      assert.deepEqual(leds.samples[4].color, leds.palette[1]);
      assert.deepEqual(leds.samples[5].color, leds.palette[2]);
      assert.deepEqual(leds.samples[6].color, leds.palette[2]);
      assert.deepEqual(leds.samples[7].color, leds.palette[0]);
      assert(leds.samples.every(s => s.paint === leds.paint));
      assert.deepEqual(leds.fireColor, leds.palette[1], 'Fire does not introduce a red LED mode');
      assert(leds.clearance.some(c => c.below > 0) && leds.clearance.some(c => c.above > 0));
      assert(leds.sourceUnmodified.every(Boolean), 'Replay keeps the source model unchanged');
      assert(leds.strength < 0.2, 'LED emission stays subtle');
      setup.leds = leds;
      for (const time of [15, 30]) {
        await page.evaluate(time => {
          const g = __cnd.game, f = g.level.frame, p = f.world(30, -360), target = f.world(30);
          g.camera.position.set(p.x, 17, p.z); g.camera.lookAt(target.x, 17, target.z);
          g.flashlight.intensity = 0; g.world.update(time, g.camera.position); __cnd.renderNow();
        }, time);
        await page.screenshot({ path: `${out}/${quality}-side-${time === 15 ? 'green' : 'blue'}.png` });
      }
      setup.head = await page.evaluate(async () => {
        const THREE = await import('/node_modules/.vite/deps/three.js');
        const d = __cnd.game.world.dragon, f = d.world.level.frame;
        const mouth = f.local(d.mouth.x, d.mouth.z);
        const bounds = new THREE.Box3(), vertex = new THREE.Vector3();
        d.head.group.updateMatrixWorld(true);
        d.head.group.traverse(o => {
          if (!o.isMesh) return;
          const p=o.geometry.attributes.position;
          for(let i=0;i<p.count;i++) {
            vertex.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);
            const local=f.local(vertex.x,vertex.z);
            bounds.expandByPoint(new THREE.Vector3(local.s,vertex.y,local.d));
          }
        });
        let removed = 0;
        d.group.traverse(o => { removed += o.geometry?.userData.replacedHeadTriangles || 0; });
        const ledColors = [0, 15, 30].map(t => { d.update(t); return d.head.ledMaterial.emissive.toArray(); });
        const headLeds=[0,15,30].map(t=>{d.update(t);return d.head.ledMaterials.map(m=>m.emissive.toArray());});
        let maxBodyTriangleSpan=0;
        d.group.traverse(o=>{
          if(!o.isMesh||o.material!==d.mat)return;
          const p=o.geometry.attributes.position,ix=o.geometry.index;
          for(let i=0;i<(ix?.count??p.count);i+=3){
            const stations=[0,1,2].map(j=>{vertex.fromBufferAttribute(p,ix?ix.getX(i+j):i+j).applyMatrix4(o.matrixWorld);return f.local(vertex.x,vertex.z).s;});
            maxBodyTriangleSpan=Math.max(maxBodyTriangleSpan,Math.max(...stations)-Math.min(...stations));
          }
        });
        const neckProfiles=d.neckCurves.map(curve=>Array.from({length:21},(_,i)=>{const p=curve.getPoint(i/20);return [f.local(p.x,p.z).s,p.y];}));
        const neckFeet=d.neckCurves.map(curve=>curve.getPoint(0).toArray());
        let tailPeak=-Infinity;
        d.group.traverse(o=>{if(!o.isMesh||o.material!==d.mat)return;const p=o.geometry.attributes.position;for(let i=0;i<p.count;i++){vertex.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);if(f.local(vertex.x,vertex.z).s<-220)tailPeak=Math.max(tailPeak,vertex.y);}});
        const painted = d.head.group.children.filter(o => o.name.endsWith('thép vàng')).map(o => o.material.color.getHex());
        const masked = d.head.group.children.filter(o => o.material.emissiveIntensity > 0).map(o => {
          const a = o.geometry.getAttribute('dragonDeckClearance');
          return { mesh: o.name, count: a?.count, vertices: o.geometry.attributes.position.count };
        });
        d.startShow(0); d.lastT = 0;
        for (let i = 1; i <= 60; i++) d.update(i / 60);
        const particles = d.particles.filter(p => p.s.visible).map(p => ({
          forward: f.local(p.s.position.x, p.s.position.z).s - mouth.s,
          rise: p.s.position.y - d.mouth.y,
        }));
        d.setFire(false);
        d.startShow(100);d.lastT=100;
        const showPulses=[];let lastKey='idle',waterCheck;
        for(let i=0;i<=2400;i++){
          d.update(100+i/60);
          if(d.show.mode!=='idle'&&d.show.key!==lastKey)showPulses.push(d.show.mode);
          lastKey=d.show.mode==='idle'?'idle':d.show.key;
          if(i===19*60)waterCheck={drops:d.water.drops.filter(p=>p.life>0).length,mist:d.water.mist.filter(p=>p.s.visible).length,fireLight:d.fireLight.intensity,falls:d.water.drops.some(p=>p.v.y<0)};
        }
        for(let i=2401;i<=2700;i++)d.update(100+i/60);
        const particlesSettled=d.water.drops.every(p=>p.life<=0)&&d.water.mist.every(p=>!p.s.visible)&&d.particles.every(p=>!p.s.visible);
        return { removed, maxBodyTriangleSpan,neckProfiles,neckFeet, meshes: d.head.group.children.length, mouth: d.mouth.toArray(), along: mouth.s, ledColors, headLeds, elevation:d.elevation,tailPeak,showPulses,waterCheck,painted, masked, particles,
          particlesSettled,bounds:[bounds.min.toArray(),bounds.max.toArray()], originalBounds:[d.head.originalBounds.min.toArray(),d.head.originalBounds.max.toArray()], fittedBounds:[d.head.fittedBounds.min.toArray(),d.head.fittedBounds.max.toArray()] };
      });
      assert(setup.head.removed > 0, 'Original CAD head triangles are replaced');
      assert(setup.head.maxBodyTriangleSpan<50,'No wrapped tail vertices create a flat strip across the bridge');
      for(const profile of setup.head.neckProfiles){
        assert(profile.at(-1)[0]-profile[0][0]>(profile.at(-1)[1]-profile[0][1])*.8,'Neck slopes forward instead of standing upright');
        assert(profile.every((p,i)=>i===0||p[0]>profile[i-1][0]),'Neck never curls backwards into a hook');
      }
      for(let i=0;i<setup.head.neckFeet.length;i++)for(let j=0;j<i;j++){
        assert(Math.hypot(...setup.head.neckFeet[i].map((v,k)=>v-setup.head.neckFeet[j][k]))>1.1,'Each round neck tube has its own separated foot');
      }
      assert.equal(setup.head.meshes, 5, 'Head details merge into five material draws');
      for (let end=0;end<2;end++) for(let axis=0;axis<3;axis++) assert(Math.abs(setup.head.bounds[end][axis]-setup.head.fittedBounds[end][axis])<0.01, 'Head fits the reduced envelope within 1 cm');
      for(let axis=0;axis<3;axis++) assert(Math.abs((setup.head.bounds[1][axis]-setup.head.bounds[0][axis])/(setup.head.originalBounds[1][axis]-setup.head.originalBounds[0][axis])-0.72)<0.001, 'All three dimensions shrink by 28%');
      assert(Math.abs((setup.head.bounds[0][2]+setup.head.bounds[1][2]-setup.head.originalBounds[0][2]-setup.head.originalBounds[1][2])/2)<0.01, 'Lateral centre stays fixed');
      assert(Math.abs((setup.head.bounds[0][1]+setup.head.bounds[1][1])/2-setup.head.elevation.headDeck-setup.head.elevation.archClearance*.5)<.01,'Lowered head centre stands at half the body arch');
      assert(Math.abs(setup.head.tailPeak-setup.head.elevation.tailDeck-setup.head.elevation.archClearance*.5)<.01,'Lowered tail crest stands at half the body arch');
      assert(Math.abs(setup.head.bounds[0][0]-setup.head.originalBounds[0][0]-setup.head.elevation.headAdvance)<0.01, 'Head overhang matches the inclined neck');
      const [min,max]=setup.head.fittedBounds;
      assert(setup.head.along > min[0]+(max[0]-min[0])*0.9 && setup.head.along < max[0], 'Fire starts inside the front of the modeled mouth');
      assert.deepEqual(setup.head.ledColors, leds.palette);
      setup.head.headLeds.forEach((materials,i)=>materials.forEach(color=>assert.deepEqual(color,leds.palette[i],'Every gold head layer cycles with the body')));
      assert.deepEqual(setup.head.showPulses,['fire','fire','fire','water','water','water']);
      assert(setup.head.particlesSettled,'Fire and water particles settle during cooldown');
      assert(setup.head.waterCheck.drops>0&&setup.head.waterCheck.mist>0&&setup.head.waterCheck.falls,'Water has a jet, mist and gravity');
      assert(setup.head.waterCheck.fireLight<0.01,'Water does not emit fire light');
      assert.equal(setup.head.masked.length, 4);
      assert(setup.head.masked.every(m => m.count === m.vertices), 'Every emissive head surface is masked below the roadway');
      assert(setup.head.particles.length > 0 && setup.head.particles.every(p => p.forward >= 0 && p.rise >= 0), 'Fire exits forward from the mouth');
      setup.skyline = await page.evaluate(async()=>{
        const THREE=await import('/node_modules/.vite/deps/three.js');
        const g=__cnd.game.world.landmarks;
        return g.children.filter(o=>Array.isArray(o.userData.osm)).map(o=>({id:o.userData.osm[0],name:o.name,visible:o.visible&&g.visible,bounds:new THREE.Box3().setFromObject(o).max.toArray(),height:o.userData.height}));
      });
      assert.equal(setup.skyline.length,2,'Both missing skyline landmarks are restored');
      assert(setup.skyline.every(o=>o.visible),'Skyline landmarks are visible in both qualities');
      assert(setup.skyline.find(o=>o.id==='way/295178280').height===155&&setup.skyline.find(o=>o.id==='way/295178280').bounds[1]>=155,'Novotel restored to 155 m');
      assert(Math.abs(setup.skyline.find(o=>o.id==='way/295178275').bounds[1]-166.8)<0.01,'Administrative Centre restored to 166.8 m');
      for(const [view,x,z,y] of [['panorama',900,-260,110],['east-bank',920,-900,1.7]]) {
        await page.evaluate(({x,z,y})=>{
          const g=__cnd.game;g.camera.position.set(x,y,z);g.camera.lookAt(390,85,-1050);
          g.world.update(4,g.camera.position);__cnd.renderNow();
        },{x,z,y});
        await page.screenshot({path:`${out}/${quality}-skyline-${view}.png`});
      }
      setup.head.views = [];
      await page.evaluate(()=>{
        const g=__cnd.game,f=g.level.frame,p=f.world(24,120),target=f.world(24);
        g.camera.position.set(p.x,23,p.z);g.camera.lookAt(target.x,23,target.z);g.flashlight.intensity=0;
        g.world.update(4,g.camera.position);__cnd.renderNow();
      });
      await page.screenshot({path:`${out}/${quality}-body-profile.png`});
      for (const [view, s, offset, y, targetY] of [['profile',282,-37,27,26], ['opposite',282,37,27,26], ['oblique',309,-24,29,26], ['front',323,0.2,27,26], ['road',308,-10,9,26], ['underside',306,16,8.4,26], ['fire',325,-65,30,26], ['water',325,-65,30,26]]) {
        const camera = await page.evaluate(({view,s,offset,y,targetY}) => {
          const g = __cnd.game, d = g.world.dragon, f = g.level.frame, p = f.world(s+d.elevation.headAdvance,offset), target = f.world((view==='fire'||view==='water'?300:281)+d.elevation.headAdvance);
          g.camera.position.set(p.x,y,p.z); g.camera.lookAt(target.x,targetY,target.z);
          g.flashlight.intensity=0;
          for (const p of d.particles) { p.life=0; p.s.visible=false; }
          for(const p of d.water.mist){p.life=0;p.s.visible=false;}
          for(const p of d.water.drops)p.life=0;
          d.fireBudget=d.water.mistBudget=d.water.dropBudget=0;
          d.setFire(false);d.lastT=0;
          const showTime=view==='water'?19:1;
          if(view==='fire'||view==='water')d.startShow(0);
          for(let i=1;i<=60;i++) d.update(showTime-1+i/60);
          g.world.update(showTime,g.camera.position); __cnd.renderNow();
          return g.camera.position.toArray();
        }, {view,s,offset,y,targetY});
        const path = `${out}/${quality}-head-${view}.png`;
        await page.screenshot({path});
        setup.head.views.push({view,camera,path});
      }
      await page.evaluate(() => __cnd.game.world.dragon.setFire(false));
      setup.flags = [];
      for (const [view, x, z, y] of [['west-bank', 570, 20, 1.7], ['east-bank', 1120, 20, 1.7], ['bridge', 790, 595, null], ['north', 700, -1100, 1.7], ['reference', 900, -260, 110]]) {
        const flags = await page.evaluate(async ({x, z, y}) => {
          const {FLAG_TOWER}=await import('/src/landmark-data.js');
          const xs=FLAG_TOWER.points.map(p=>p[0]), x0=Math.min(...xs), width=Math.max(...xs)-x0;
          const g = __cnd.game;
          g.camera.position.set(x, y ?? g.level.heightAt(x, z) + 1.7, z); g.camera.lookAt(490, 95, -635);
          g.world.update(4, g.camera.position); __cnd.renderNow();
          const meshes = [];
          g.world.group.traverse(o => {
            if (!o.isMesh || !o.name.startsWith('M Landmark')) return;
            const item={ name:o.name,basic:!!o.material.isMeshBasicMaterial,depthTest:o.material.depthTest,visible:o.parent.visible,vertices:o.geometry.attributes.position.count,normalZ:o.geometry.attributes.normal.getZ(0) };
            if(o.name.endsWith('flagFront')) {
              const p=o.geometry.attributes.position, uv=o.geometry.attributes.uv;
              item.sharedProjection=Array.from({length:p.count},(_,i)=>Math.abs(uv.getX(i)-(p.getX(i)-x0)/width)<0.00001 && Math.abs(uv.getY(i)-p.getY(i)/FLAG_TOWER.height)<0.00001).every(Boolean);
              item.minNormalZ=Math.min(...Array.from({length:p.count},(_,i)=>o.geometry.attributes.normal.getZ(i)));
              item.starWorldCenterY=p.getY(0)+(0.5-uv.getY(0))*(p.getY(2)-p.getY(0))/(uv.getY(2)-uv.getY(0));
              const canvas=o.material.map.image, data=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
              let count=0,totalY=0;
              for(let i=0;i<data.length;i+=4) if(data[i]>120&&data[i+1]>80&&data[i+1]/data[i]>.6&&data[i+2]<130) {count++;totalY+=Math.floor(i/4/canvas.width);}
              item.starTextureCentroidY=totalY/count/canvas.height;
            }
            meshes.push(item);
          });
          return meshes;
        }, { x, z, y });
        assert.equal(flags.length, 4);
        const front = flags.filter(m => m.name.endsWith('flagFront'));
        assert.equal(front.length, 1, 'Only one facade carries a star');
        assert(front[0].vertices >= 4 && front[0].vertices % 4 === 0, 'Front follows the current OSM facade edges');
        assert(front[0].sharedProjection, 'All front edges share one star projection across the full tower');
        assert(front[0].minNormalZ > 0.7, 'Every star-bearing face points toward Han Bridge');
        assert(Math.abs(front[0].starWorldCenterY-75)<0.01, 'Star is centered halfway up the 150 m building');
        assert(Math.abs(front[0].starTextureCentroidY-0.5)<0.003, 'Star artwork is centered in its texture');
        assert(flags.every(m => m.depthTest && m.visible && m.vertices > 0));
        assert(flags.filter(m => !m.name.endsWith('flagRoof')).every(m => m.basic));
        await page.screenshot({path: `${out}/${quality}-flag-${view}.png`});
        setup.flags.push({view, meshes: flags});
      }
    }
    assert.deepEqual(errors, []);
    report.qualities[quality] = { ...setup, captures, errors };
    await page.close();
  }
  await writeFile(`${out}/report.json`, JSON.stringify(report, null, 2));
  console.log(`PASS ${out}/report.json`);
} finally { await browser.close(); }
