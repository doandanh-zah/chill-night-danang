import * as THREE from 'three';
import { createMiquangActor } from '../actors/index.js';
import { createCaptureSignal } from './capture-signal.js';

// Keep the selected face framed on narrow phones as well as landscape screens.
// All positions are in the actor's own isolated scene, never the live camera.
// How far back, in metres, the ghost starts its rush at the lens, and how long the rush takes.
const LUNGE = 1.1, LUNGE_SECONDS = .16;

export function captureFraming(aspect, clearance = .55, kick = 0) {
  aspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  clearance = Number.isFinite(clearance) ? Math.max(.55, clearance) : .55;
  kick = Number.isFinite(kick) ? THREE.MathUtils.clamp(kick, 0, 1) : 0;
  const distance = clearance + .13 - .06 * kick;
  const fov = Math.max(44, THREE.MathUtils.radToDeg(2 * Math.atan(.26 / (2 * distance * aspect))));
  return { distance, fov: Math.min(120, fov), offsetX: .018 * kick, roll: .025 * kick };
}

// Restore shared WebGLRenderer state even on shader/render failure. Never hold
// a different target across an await. Viewport/scissor here use renderer units.
export function withCaptureRendererState(renderer, draw) {
  const state = { target: renderer.getRenderTarget(), cube: renderer.getActiveCubeFace(),
    mip: renderer.getActiveMipmapLevel(), viewport: renderer.getViewport(new THREE.Vector4()),
    scissor: renderer.getScissor(new THREE.Vector4()), scissorTest: renderer.getScissorTest(),
    clearColor: renderer.getClearColor(new THREE.Color()), clearAlpha: renderer.getClearAlpha(),
    autoClear: renderer.autoClear, xr: renderer.xr.enabled };
  try { return draw(); }
  finally {
    renderer.setViewport(state.viewport); renderer.setScissor(state.scissor);
    renderer.setScissorTest(state.scissorTest); renderer.setClearColor(state.clearColor, state.clearAlpha);
    renderer.autoClear = state.autoClear; renderer.xr.enabled = state.xr;
    // Restore the target last: its physical viewport/scissor differ from the
    // screen's logical viewport when DPR is fractional.
    renderer.setRenderTarget(state.target, state.cube, state.mip);
  }
}

/**
 * Overlay after post.render(), using the existing renderer and asset bundle.
 * No DOM, extra WebGL context, gameplay state, world camera or live actor writes.
 * Construct once per round after assets finish loading; dispose before assets.
 */
export function createCapturePresentation({ renderer, assets, roundId, localActorId, quality = 'low',
  reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false } = {}) {
  const signal = createCaptureSignal({ roundId, localActorId, reducedMotion });
  const actor = createMiquangActor({ kind: 'pursuer', id: 'capture-portrait', assets, quality });
  actor.update({ x: 0, y: 0, z: 0, yaw: 0, animation: 'idle', visible: true, cameraDistance: 1 }, 0);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x050709); scene.add(actor.root);
  scene.add(new THREE.HemisphereLight(0xdce6ee, 0x211b18, 1.4));
  const key = new THREE.DirectionalLight(0xffe2c5, 3.2); key.position.set(.5, 2.2, 2);
  const rim = new THREE.DirectionalLight(0x7b9bb6, 1.2); rim.position.set(-1, 1.8, -2);
  scene.add(key, rim);
  // The ghost rushes the lens and screams; reduced motion gets one held frame of the same face.
  actor.root.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  const camera = new THREE.PerspectiveCamera(44, 1, .03, 10);
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: true });
  target.texture.name = 'miquang-capture-portrait';
  const material = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false,
    uniforms: { portrait: { value: target.texture }, opacity: { value: 0 }, flash: { value: 0 },
      tear: { value: 0 }, resolution: { value: new THREE.Vector2(1, 1) }, portraitSize: { value: new THREE.Vector2(1, 1) } },
    vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}',
    fragmentShader: `
      uniform sampler2D portrait;
      uniform float opacity, flash, tear;
      uniform vec2 resolution, portraitSize;
      varying vec2 vUv;
      void main(){
        vec2 halfPixel=.5/portraitSize;
        vec2 uv=vUv;
        uv.x+=tear/resolution.x*step(.68,uv.y)*step(uv.y,.70);
        vec3 col=texture2D(portrait,clamp(uv,halfPixel,1.0-halfPixel)).rgb;
        col+=vec3(flash)*vec3(1.0,.8,.65);
        gl_FragColor=vec4(col,opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const composite = new THREE.Scene(); composite.add(quad);
  const screenCamera = new THREE.Camera();
  const size = new THREE.Vector2(), cssSize = new THREE.Vector2();
  const portrait = { x: 0, y: 0, z: 0, yaw: 0, visible: true, cameraDistance: 1 };
  const anchor = actor.revealAnchor.clone();
  let disposed = false, lastElapsed, reduced = reducedMotion;

  function resize() {
    renderer.getDrawingBufferSize(size); renderer.getSize(cssSize);
    const cap = quality === 'low' ? 512 : 768;
    const ratio = Math.min(1, cap / Math.max(size.x, size.y));
    const w = Math.max(1, Math.round(size.x * ratio)), h = Math.max(1, Math.round(size.y * ratio));
    if (target.width !== w || target.height !== h) target.setSize(w, h);
    material.uniforms.resolution.value.copy(size);
    material.uniforms.portraitSize.value.set(w, h);
    camera.aspect = size.x / Math.max(1, size.y);
  }
  function frameCamera(kick) {
    const f = captureFraming(camera.aspect, actor.cameraClearance, kick);
    camera.fov = f.fov;
    camera.position.copy(anchor).add(new THREE.Vector3(f.offsetX, 0, f.distance));
    camera.up.set(Math.sin(f.roll), Math.cos(f.roll), 0);
    camera.lookAt(anchor); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  }
  // Settle out of the previous scream, then restart it so every capture plays from its first frame.
  function restartScream() {
    for (let i = 0; i < 3; i++) actor.update({ ...portrait, animation: 'idle' }, .1);
    actor.update({ ...portrait, animation: 'scream', z: reduced ? 0 : -LUNGE }, 0);
    if (reduced) for (let i = 0; i < 9; i++) actor.update({ ...portrait, animation: 'scream' }, .1);
    anchor.copy(actor.revealAnchor).setZ(actor.revealAnchor.z - actor.root.position.z);
  }
  function animatePortrait(elapsed, dt) {
    if (reduced) return;
    const remaining = Math.max(0, 1 - elapsed / LUNGE_SECONDS);
    actor.update({ ...portrait, animation: 'scream', z: -LUNGE * remaining * remaining }, dt);
    // The lagging lens lets the head's crouch read on screen instead of being cancelled out.
    const target = actor.revealAnchor.clone().setZ(actor.revealAnchor.z - actor.root.position.z);
    anchor.lerp(target, 1 - Math.exp(-10 * dt));
  }
  const api = {
    trigger: receipt => !disposed && signal.trigger(receipt),
    get active() { return !disposed && signal.active; },
    get timeRemaining() { return disposed ? 0 : signal.timeRemaining; },
    get assetStatus() { return actor.assetStatus; },
    setReducedMotion: value => { reduced = value === true; signal.setReducedMotion(value); },
    cancel: () => signal.cancel(),
    // Call during the existing loading shader warmup, under the same GPU grant.
    // Both compile dispatches restore state synchronously before promises settle.
    async prepare() {
      if (disposed) return false;
      resize(); frameCamera(0);
      const jobs = [];
      try {
        withCaptureRendererState(renderer, () => {
          renderer.xr.enabled = false;
          renderer.setRenderTarget(target);
          jobs.push(renderer.compileAsync(scene, camera));
          renderer.setRenderTarget(null);
          jobs.push(renderer.compileAsync(composite, screenCamera));
        });
      } catch (error) {
        // The second dispatch can throw while the first readiness job is still
        // running. Observe its rejection without stranding the loading error.
        for (const job of jobs) Promise.resolve(job).catch(() => {});
        throw error;
      }
      await Promise.all(jobs);
      return !disposed;
    },
    render(t) {
      const frame = signal.sample(t);
      if (!frame.active) lastElapsed = undefined;
      if (disposed || !frame.active || frame.opacity <= 0) return frame;
      if (lastElapsed === undefined) restartScream();
      else animatePortrait(frame.elapsed, Math.max(0, frame.elapsed - lastElapsed));
      lastElapsed = frame.elapsed;
      resize(); frameCamera(frame.kick);
      material.uniforms.opacity.value = frame.opacity;
      material.uniforms.flash.value = frame.flash;
      material.uniforms.tear.value = frame.tear;
      withCaptureRendererState(renderer, () => {
        renderer.xr.enabled = false; renderer.autoClear = false; renderer.setScissorTest(false);
        // setRenderTarget applies target.viewport in physical pixels. Calling
        // setViewport here would multiply it by the screen DPR a second time.
        renderer.setRenderTarget(target);
        renderer.setClearColor(scene.background, 1); renderer.clear(true, true, false);
        renderer.render(scene, camera);
        renderer.setRenderTarget(null); renderer.setViewport(0, 0, cssSize.x, cssSize.y);
        renderer.render(composite, screenCamera);
      });
      return frame;
    },
    dispose() {
      if (disposed) return;
      disposed = true; signal.dispose(); actor.dispose(); target.dispose();
      quad.geometry.dispose(); material.dispose(); scene.clear(); composite.clear();
    },
  };
  return api;
}
