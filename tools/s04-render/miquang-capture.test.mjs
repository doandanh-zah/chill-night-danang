import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { readFile } from 'node:fs/promises';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createCaptureSignal, CAPTURE_DURATION } from '../../src/miquang/render/capture-signal.js';
import { createCapturePresentation, captureFraming, withCaptureRendererState } from '../../src/miquang/render/capture.js';
import { loadMiquangCharacterAssets } from '../../src/miquang/actors/index.js';

const receipt = (extra = {}) => ({ accepted: true, roundId: 'round-a', actorId: 'me',
  reason: 'ghost_capture', eventId: 'ghost:round-a:1', ...extra });
const makeSignal = extra => createCaptureSignal({ roundId: 'round-a', localActorId: 'me', ...extra });

test('only a local confirmed ghost capture can reveal; replay and overlapping receipts are consumed', () => {
  const s = makeSignal();
  for (const bad of [{ accepted: false }, { reason: 'convoy_hit' }, { reason: 'tourist_overprice' },
    { actorId: 'teammate' }, { roundId: 'previous' }, { eventId: '' }, { eventId: 1 }]) assert(!s.trigger(receipt(bad)));
  assert(!s.trigger({ teamLives: 2 }));
  assert(s.trigger(receipt())); assert.equal(s.timeRemaining, 1.1); assert(!s.trigger(receipt()));
  assert(!s.trigger(receipt({ eventId: 'overlap' })));
  s.sample(10); s.sample(12);
  assert(!s.trigger(receipt({ eventId: 'overlap' })));
  assert(!s.trigger(receipt({ eventId: 'cooldown' })));
  s.sample(13); assert(s.trigger(receipt({ eventId: 'second' })));
  s.cancel(); assert(!s.active); assert.equal(s.timeRemaining, 0); assert(!s.trigger(receipt({ eventId: 'second' })));
  s.dispose(); assert(!s.trigger(receipt({ eventId: 'third' }))); assert(!s.sample(20).active);
});

test('visible hold lasts independently of FPS and has one bounded motion/exposure impulse', () => {
  for (const fps of [20, 30, 60, 144]) {
    const s = makeSignal(); s.sample(10); assert(s.trigger(receipt()));
    let visible = 0, previousKick = 1, previousFlash = .045;
    for (let i = 0; i <= Math.ceil(CAPTURE_DURATION * fps); i++) {
      const f = s.sample(10 + i / fps);
      if (!f.active) continue;
      if (f.opacity > .95) visible++;
      assert(f.kick <= previousKick && f.flash <= previousFlash);
      assert(f.opacity >= 0 && f.opacity <= 1 && f.tear >= 0 && f.tear <= 3);
      previousKick = f.kick; previousFlash = f.flash;
    }
    assert(visible / fps > .65, `${fps}Hz readable face hold`);
    assert(!s.sample(12).active); assert(!s.active);
  }
});

test('reduced motion holds the same face with smooth fade and zero jolt/flash/tear', () => {
  const s = makeSignal({ reducedMotion: true }); assert(s.trigger(receipt())); s.sample(0);
  let peak = 0;
  for (let i = 0; i <= 120; i++) {
    const f = s.sample(i / 100); peak = Math.max(peak, f.opacity);
    assert.equal(f.kick, 0); assert.equal(f.flash, 0); assert.equal(f.tear, 0);
  }
  assert.equal(peak, 1);
  const live = makeSignal(); live.sample(5); live.trigger(receipt());
  assert(live.sample(5.01).kick > 0); live.setReducedMotion(true); assert.equal(live.sample(5.02).kick, 0);
});

test('invalid/backward clocks cannot poison, rewind or replay; long background gaps expire', () => {
  const s = makeSignal(); s.trigger(receipt());
  for (const t of [NaN, Infinity, -1, 1e30]) assert(!s.sample(t).active);
  assert(s.sample(5).active); const f = s.sample(5.4);
  for (const t of [5, NaN, Infinity, 1e30]) assert.deepEqual(s.sample(t), f);
  assert(!s.sample(1000).active); assert(!s.sample(6).active); assert(!s.trigger(receipt()));
});

function rendererFixture() {
  let target = null, cube = 2, mip = 1, scissorTest = true, clearAlpha = .4;
  const viewport = new T.Vector4(4, 5, 700, 500), scissor = new T.Vector4(2, 3, 600, 400);
  const clearColor = new T.Color(0xabc123), physical = new T.Vector4();
  const renders = [];
  const r = {
    autoClear: true, xr: { enabled: true }, renders,
    getRenderTarget: () => target, getActiveCubeFace: () => cube, getActiveMipmapLevel: () => mip,
    getViewport: v => v.copy(viewport), getScissor: v => v.copy(scissor), getScissorTest: () => scissorTest,
    getClearColor: c => c.copy(clearColor), getClearAlpha: () => clearAlpha,
    getDrawingBufferSize: v => v.set(600, 450), getSize: v => v.set(800, 600),
    setViewport(...args) { args[0]?.isVector4 ? viewport.copy(args[0]) : viewport.set(...args); physical.copy(viewport).multiplyScalar(.75); },
    setScissor(v) { scissor.copy(v); }, setScissorTest(v) { scissorTest = v; },
    setClearColor(c, a) { clearColor.copy(c); clearAlpha = a; },
    setRenderTarget(t, c = 0, m = 0) { target = t; cube = c; mip = m; physical.copy(t?.viewport ?? viewport.clone().multiplyScalar(.75)); },
    clear() {},
    render(scene, camera) { renders.push({ scene, camera, target, physical: physical.clone() }); },
    compileAsync: () => Promise.resolve(),
    snapshot: () => ({ target, cube, mip, viewport: viewport.toArray(), scissor: scissor.toArray(), scissorTest,
      clearColor: clearColor.getHex(), clearAlpha, autoClear: r.autoClear, xr: r.xr.enabled, physical: physical.toArray() }),
  };
  r.setRenderTarget(null, cube, mip); return r;
}

test('renderer exception restores target, fractional-DPR viewport/scissor, clear, XR and flags', () => {
  for (const useTarget of [false, true]) {
    const r = rendererFixture(), outer = new T.WebGLRenderTarget(31, 19);
    if (useTarget) r.setRenderTarget(outer, 3, 2);
    const before = r.snapshot();
    assert.throws(() => withCaptureRendererState(r, () => {
      r.setRenderTarget(null); r.setViewport(0, 0, 99, 88); r.setScissor(new T.Vector4());
      r.setScissorTest(false); r.setClearColor(new T.Color(), 0); r.autoClear = false; r.xr.enabled = false;
      throw Error('draw failed');
    }), /draw failed/);
    assert.deepEqual(r.snapshot(), before); outer.dispose();
  }
});

async function realAssets() {
  // CPU geometry/skin only: omit image references without changing any mesh,
  // accessor, transform, animation or binary buffer. No texture/GPU claim.
  const loadAsync = async url => {
    const b = await readFile(new URL(`../../public/${url}`, import.meta.url)), length = b.readUInt32LE(12);
    const json = JSON.parse(b.subarray(20, 20 + length)), binary = b.subarray(28 + length);
    json.materials = json.materials?.map(m => ({ name: m.name, doubleSided: m.doubleSided }));
    delete json.images; delete json.textures;
    const raw = Buffer.from(JSON.stringify(json)), padded = Buffer.concat([raw, Buffer.alloc((4 - raw.length % 4) % 4, 32)]);
    const header = Buffer.alloc(20), binHeader = Buffer.alloc(8);
    header.writeUInt32LE(0x46546c67, 0); header.writeUInt32LE(2, 4); header.writeUInt32LE(28 + padded.length + binary.length, 8);
    header.writeUInt32LE(padded.length, 12); header.writeUInt32LE(0x4e4f534a, 16);
    binHeader.writeUInt32LE(binary.length, 0); binHeader.writeUInt32LE(0x004e4942, 4);
    const out = Buffer.concat([header, padded, binHeader, binary]);
    return new GLTFLoader().parseAsync(out.buffer.slice(out.byteOffset, out.byteOffset + out.length), '');
  };
  return loadMiquangCharacterAssets({ loader: { loadAsync } });
}

test('real selected asset renders only during capture, warms both targets and releases its clone', async () => {
  const assets = await realAssets(), r = rendererFixture(), before = r.snapshot();
  const p = createCapturePresentation({ renderer: r, assets, roundId: 'round-a', localActorId: 'me' });
  assert.equal(assets.activeActors, 1); assert.equal(p.assetStatus, 'selected-ghost-rigged-derivative');
  p.render(10); assert.equal(r.renders.length, 0);
  const compiles = [], ready = [];
  r.compileAsync = (scene, camera) => { compiles.push({ scene, camera, target: r.getRenderTarget() }); return new Promise(resolve => ready.push(resolve)); };
  const preparing = p.prepare(); assert.equal(compiles.length, 2); assert(compiles[0].target?.isWebGLRenderTarget);
  assert.equal(compiles[1].target, null); assert.deepEqual(r.snapshot(), before);
  ready.forEach(resolve => resolve()); assert(await preparing);
  assert(p.trigger(receipt())); p.render(10.1);
  assert.equal(r.renders.length, 2); assert.equal(r.renders[0].target.width, 512);
  assert.deepEqual(r.renders[0].physical.toArray(), [0, 0, 512, 384], 'RT viewport is never multiplied by .75 DPR');
  assert.equal(r.renders[1].target, null); assert.deepEqual(r.renders[1].physical.toArray(), [0, 0, 600, 450]);
  assert.deepEqual(r.snapshot(), before);
  const portrait = r.renders[0], actor = portrait.scene.getObjectByName('miquang:pursuer:capture-portrait');
  assert(actor); assert.deepEqual(actor.position.toArray(), [0, 0, -1.1], 'the rush starts behind the lens target');
  p.render(12); assert.equal(r.renders.length, 2);
  r.compileAsync = () => { throw Error('compile failed'); };
  await assert.rejects(p.prepare(), /compile failed/); assert.deepEqual(r.snapshot(), before);
  r.compileAsync = () => Promise.reject(Error('readiness failed'));
  await assert.rejects(p.prepare(), /readiness failed/); assert.deepEqual(r.snapshot(), before);
  let draws = 0; r.render = () => { draws++; throw Error('GPU failure fixture'); };
  p.render(14); assert(p.trigger(receipt({ eventId: 'second' })));
  assert.throws(() => p.render(14.1), /GPU failure fixture/); assert.deepEqual(r.snapshot(), before);
  p.dispose(); p.dispose(); assert.equal(assets.activeActors, 0); assert(!p.trigger(receipt()));
  p.render(20); assert.equal(draws, 1); assert.equal(await p.prepare(), false);
  assets.dispose(); assert(assets.disposed);
});

test('both real LOD heads fit phone/desktop framing and camera stays outside the selected mesh', async t => {
  const assets = await realAssets();
  for (const quality of ['low', 'high']) {
    // Reduced motion holds the one still frame, so the framing is measured on the real scream pose.
    const r = rendererFixture(), p = createCapturePresentation({ renderer: r, assets, roundId: 'round-a', localActorId: 'me', quality, reducedMotion: true });
    p.render(0); p.trigger(receipt()); p.render(.3);
    const { scene, camera } = r.renders[0], actor = scene.getObjectByName('miquang:pursuer:capture-portrait');
    const points = [], face = [], v = new T.Vector3(), triangle = new T.Triangle(), closest = new T.Vector3(), target = new T.Vector3();
    let nearest = Infinity;
    actor.updateMatrixWorld(true);
    const anchor = target.copy(camera.position).setZ(camera.position.z - captureFraming(camera.aspect, .55, 0).distance);
    actor.traverse(mesh => {
      if (!mesh.isMesh) return;
      for (let parent = mesh; parent && parent !== actor; parent = parent.parent) if (!parent.visible) return;
      mesh.skeleton?.update(); const count = mesh.geometry.attributes.position.count, index = mesh.geometry.index;
      for (let i = 0; i < count; i++) {
        mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld);
        const fromFace = v.distanceTo(anchor); if (fromFace < .16) points.push(v.clone()); if (fromFace < .1) face.push(v.clone());
      }
      for (let i = 0; i < (index?.count ?? count); i += 3) {
        for (const [k, dest] of [[0, triangle.a], [1, triangle.b], [2, triangle.c]]) mesh.getVertexPosition(index ? index.getX(i + k) : i + k, dest).applyMatrix4(mesh.matrixWorld);
        triangle.closestPointToPoint(camera.position, closest); nearest = Math.min(nearest, closest.distanceTo(camera.position));
      }
    });
    assert(points.length > 50); assert(nearest > camera.near + .1, `${quality} camera clears actual deformed surfaces: ${nearest}`);
    let minCoverage = 1;
    for (const aspect of [320 / 700, 390 / 844, 4 / 3, 16 / 9, 21 / 9]) for (const kick of [0, 1]) {
      const f = captureFraming(aspect, .55, kick); assert(f.distance >= .55);
      camera.aspect = aspect; camera.fov = f.fov; camera.position.copy(anchor).add(new T.Vector3(f.offsetX, 0, f.distance));
      camera.up.set(Math.sin(f.roll), Math.cos(f.roll), 0); camera.lookAt(anchor); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      const projected = points.map(v => v.clone().project(camera));
      const b = new T.Box3().setFromPoints(projected), f2 = new T.Box3().setFromPoints(face.map(v => v.clone().project(camera)));
      assert(f2.min.x > -.95 && f2.max.x < .95 && f2.min.y > -.95 && f2.max.y < .95, `${quality} face in frame ${aspect}: ${JSON.stringify(f2)}`);
      assert(b.max.y - b.min.y > .75, 'head occupies at least 37.5% of viewport height');
      minCoverage = Math.min(minCoverage, (b.max.y - b.min.y) / 2);
    }
    t.diagnostic(`${quality}: ${points.length} head vertices; nearest surface ${nearest.toFixed(4)}m; minimum head height ${(minCoverage * 100).toFixed(1)}% over five aspect ratios and both kick endpoints`);
    p.dispose();
  }
  assets.dispose();
});
